/**
 * 网络适配层：统一不同运行环境的 HTTP 能力。
 *
 * 网络通道：Falcon HTTP / http 模块用于普通请求；跨域登录明确使用自带 native hyperHttp，
 * 由 C worker 直接 fork/exec curl argv，不依赖系统 execShell，且不跟随 3xx。
 *
 * 对外：
 *   rawRequest({url, method, headers, body}) -> {status, headers, bodyText, rawResponse, source}
 *   getJson(url, headers)                     -> {status, json, raw}
 *   postForm(url, formBody, headers)          -> 同上（application/x-www-form-urlencoded）
 */
import logger from './logger.js';

// 日志中隐藏跨域登录票据等 URL 查询凭据。
function sanitizeUrlForLog(url) {
  const parts = String(url).split('?');
  if (parts.length < 2) return String(url);
  const query = parts.slice(1).join('?').split('&').map(item => {
    const pair = item.split('=');
    const name = decodeURIComponent(pair[0] || '').toLowerCase();
    if (['ticket', 'token', 'access_token', 'refresh_token', 'qrcode_key'].includes(name)) pair[1] = '[REDACTED]';
    return pair.join('=');
  });
  return parts[0] + '?' + query.join('&');
}

// ---- 响应归一化 ----

// 从 jsapi 回调的未知形状里扒出响应头（找不到返回 null，留给真机探针确认）
function extractHeaders(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const h = raw.headers || raw.header || raw.Headers || null;
  if (!h || typeof h !== 'object') return null;
  // 归一为小写键，但保留原始值（Set-Cookie 可能是数组）
  const out = {};
  for (const k of Object.keys(h)) {
    out[k.toLowerCase()] = h[k];
  }
  return out;
}

// 从 jsapi 回调的未知形状里扒出响应体文本
function extractBodyText(raw) {
  if (typeof raw === 'string') return raw;
  if (!raw || typeof raw !== 'object') return '';
  for (const key of ['result', 'body', 'text', 'data', 'response']) {
    const v = raw[key];
    if (typeof v === 'string') return v;
    if (v && typeof v === 'object') return JSON.stringify(v);
  }
  return '';
}

function extractStatus(raw, headers) {
  if (raw && typeof raw === 'object') {
    for (const key of ['status', 'statusCode', 'code']) {
      const v = raw[key];
      if (typeof v === 'number' && v >= 100 && v <= 599) return v;
    }
  }
  if (headers && typeof headers[':status'] === 'number') return headers[':status'];
  return 200; // 拿不到就当成功，靠业务 code 兜底
}

// ---- 三级请求实现 ----

async function requestViaFalconHttp({ url, method, headers, body }) {
  const http = (typeof $falcon !== 'undefined' && $falcon.jsapi && $falcon.jsapi.http)
    ? $falcon.jsapi.http
    : null;
  if (!http || typeof http.request !== 'function') {
    throw new Error('no $falcon.jsapi.http');
  }
  return new Promise((resolve, reject) => {
    const opts = {
      url,
      method: method || 'GET',
      header: headers || {}
    };
    if (body != null) opts.data = body;
    try {
      http.request(opts, (response) => {
        const head = extractHeaders(response);
        resolve({
          status: extractStatus(response, head),
          headers: head,
          bodyText: extractBodyText(response),
          rawResponse: response,
          source: 'falcon.jsapi.http'
        });
      });
    } catch (err) {
      reject(err);
    }
  });
}

async function requestViaHttpModule({ url, method, headers, body }) {
  const module = await import('http');
  const http = module.default || module;
  const fn = http.request || http.fetch || http.send;
  if (typeof fn !== 'function') throw new Error('http module has no request()');
  const response = await fn.call(http, {
    url,
    method: method || 'GET',
    header: headers || {},
    data: body != null ? body : undefined
  });
  const head = extractHeaders(response);
  return {
    status: extractStatus(response, head),
    headers: head,
    bodyText: extractBodyText(response),
    rawResponse: response,
    source: 'import(http)'
  };
}

async function requestViaNative({ url, method, headers, body }) {
  const mod = await import('hyperHttp');
  const api = mod.default || mod;
  if (!api || typeof api.submit !== 'function' || typeof api.poll !== 'function') {
    throw new Error('原生 hyperHttp 模块不可用');
  }
  const headerLines = Object.keys(headers || {}).map(k => k + ': ' + headers[k]);
  const id = api.submit(String(url), method || 'GET', headerLines, body == null ? null : String(body));
  const task = await new Promise((resolve, reject) => {
    const started = Date.now();
    const poll = () => {
      let result;
      try { result = api.poll(id); } catch (error) { reject(error); return; }
      if (result === null) {
        if (Date.now() - started > 35000) { reject(new Error('原生 HTTP 请求等待超时')); return; }
        setTimeout(poll, 30);
        return;
      }
      if (!result.ok) { reject(new Error(result.error || '原生 curl 请求失败')); return; }
      resolve(result.raw || '');
    };
    poll();
  });
  // curl -i -L emits one HTTP header block for every redirect hop.
  // Keep Set-Cookie from every hop, but expose ordinary headers/status from the final hop.
  const statusRe = /^HTTP\\/[^\\r\\n]+/gm;
  const blocks = [];
  let statusMatch;
  while ((statusMatch = statusRe.exec(task)) !== null) {
    const headerStart = statusMatch.index + statusMatch[0].length;
    let sep = task.indexOf('\\r\\n\\r\\n', headerStart);
    let sepLength = 4;
    if (sep < 0) { sep = task.indexOf('\\n\\n', headerStart); sepLength = 2; }
    if (sep < 0) continue;
    blocks.push({
      statusLine: statusMatch[0],
      headerText: task.slice(headerStart, sep),
      bodyStart: sep + sepLength
    });
  }
  const head = {};
  const allSetCookies = [];
  for (let b = 0; b < blocks.length; b++) {
    const target = b === blocks.length - 1 ? head : null;
    for (const line of blocks[b].headerText.split(/\\r?\\n/)) {
      const idx = line.indexOf(':');
      if (idx <= 0) continue;
      const k = line.slice(0, idx).trim().toLowerCase();
      const v = line.slice(idx + 1).trim();
      if (k === 'set-cookie') allSetCookies.push(v);
      else if (target) {
        if (target[k]) target[k] = Array.isArray(target[k]) ? target[k].concat(v) : [target[k], v];
        else target[k] = v;
      }
    }
  }
  if (allSetCookies.length) head['set-cookie'] = allSetCookies;
  const finalBlock = blocks.length ? blocks[blocks.length - 1] : null;
  const match = finalBlock && finalBlock.statusLine.match(/HTTP\\/[\\d.]+\\s+(\\d{3})/);
  return {
    status: match ? parseInt(match[1], 10) : 0,
    headers: head,
    bodyText: finalBlock ? task.slice(finalBlock.bodyStart) : '',
    rawResponse: task,
    source: 'native.hyperHttp(curl redirect chain)'
  };
}

// ---- 对外接口 ----

export async function rawRequest({ url, method, headers, body, transport }) {
  // crossDomain 明确指定 native：必须走 C JSAPI + 系统 curl，不能回退到 Falcon。
  // 普通 API 请求仍优先使用 Falcon，只有其不可用时才尝试原生传输。
  const tiers = (transport === 'native' || transport === 'curl')
    ? [requestViaNative]
    : [requestViaFalconHttp, requestViaHttpModule, requestViaNative];
  let lastErr = null;
  for (const tier of tiers) {
    try {
      const res = await tier({ url, method, headers, body });
      logger.log('http[' + res.source + ']', method || 'GET', sanitizeUrlForLog(url), '->', res.status,
        res.headers === null ? '(headers 不可见)' : '');
      return res;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('所有网络通道均不可用');
}

export async function getJson(url, headers) {
  const res = await rawRequest({ url, method: 'GET', headers });
  try {
    res.json = res.bodyText ? JSON.parse(res.bodyText) : null;
  } catch (e) {
    res.json = null;
  }
  return res;
}

export async function postForm(url, formBody, headers) {
  const h = Object.assign({ 'Content-Type': 'application/x-www-form-urlencoded' }, headers || {});
  return rawRequest({ url, method: 'POST', headers: h, body: formBody });
}

export default { rawRequest, getJson, postForm };
