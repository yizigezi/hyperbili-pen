/**
 * 网络适配层：统一不同运行环境的 HTTP 能力。
 *
 * 三级降级（纯前端，不依赖原生模块）：
 *   1) `$falcon.jsapi.http.request(opts, cb)` —— 笔上 Falcon 的 http jsapi
 *      （weatheronyddictpen 实证存在；响应形状未完全公开，故 rawResponse 原样保留）
 *   2) `import('http')` —— 若固件把它注册成 jsapi 模块
 *   3) `global.execShell('curl ...')` —— PenMusic 文档化的 shell 桥，curl -i 保头
 *
 * 对外：
 *   rawRequest({url, method, headers, body}) -> {status, headers, bodyText, rawResponse, source}
 *   getJson(url, headers)                     -> {status, json, raw}
 *   postForm(url, formBody, headers)          -> 同上（application/x-www-form-urlencoded）
 */
import logger from './logger.js';

// ---- execShell 桥（与 readex-nt FileSystem.js 同思路）----

async function getExecShell() {
  if (typeof global !== 'undefined' && global && typeof global.execShell === 'function') {
    return global.execShell.bind(global);
  }
  if (typeof globalThis !== 'undefined' && typeof globalThis.execShell === 'function') {
    return globalThis.execShell.bind(globalThis);
  }
  try {
    const module = await import('global');
    const Global = module.default || module.Global;
    const api = Global && typeof Global === 'function' ? new Global() : (Global || module);
    if (api && typeof api.execShell === 'function') {
      return api.execShell.bind(api);
    }
  } catch (e) {
    // fallthrough
  }
  throw new Error('当前环境无 execShell');
}

function shellQuote(value) {
  return "'" + String(value).replace(/'/g, "'\\''") + "'";
}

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
  const parts = task.split(/\\r?\\n\\r?\\n/);
  let headBlock = '', bodyStart = 0;
  for (let i = 0; i < parts.length; i++) {
    if (/^HTTP\\//.test(parts[i])) { headBlock = parts[i]; bodyStart = i + 1; break; }
  }
  const head = {};
  const lines = headBlock.split(/\\r?\\n/);
  const statusLine = lines.shift() || '';
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const k = line.slice(0, idx).trim().toLowerCase();
    const v = line.slice(idx + 1).trim();
    if (k === 'set-cookie') {
      if (!Array.isArray(head[k])) head[k] = [];
      head[k].push(v);
    } else if (head[k]) {
      head[k] = Array.isArray(head[k]) ? head[k].concat(v) : [head[k], v].join(', ');
    } else head[k] = v;
  }
  const match = statusLine.match(/HTTP\\/[\\d.]+\\s+(\\d{3})/);
  return {
    status: match ? parseInt(match[1], 10) : 0,
    headers: head,
    bodyText: parts.slice(bodyStart).join('\\n\\n'),
    rawResponse: task,
    source: 'native.hyperHttp(curl argv)'
  };
}

// ---- 对外接口 ----

export async function rawRequest({ url, method, headers, body, transport }) {
  // 显式指定 curl 时只走 execShell(curl)，绝不回退到可能自动跟随重定向的 Falcon。
  // curl 默认不跟随 3xx；这里也不添加 -L/--location。
  const tiers = transport === 'curl'
    ? [requestViaCurl]
    : [requestViaFalconHttp, requestViaHttpModule, requestViaCurl];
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
