/**
 * 登录相关方法（挂到 BiliClient.prototype 的 mixin）。
 * 移植自 HyperBilibili (GPL-3.0) src/bilibiliclient/account/login.ts。
 *
 * 账号 Cookie 只通过 hyperCredential 原生加密凭证库读写；不使用 Falcon Storage。
 * 原版 session 失效跳错误页（router），此处返回对应结果由页面处理。
 */
import credential from '../utils/credential.js';
import logger from '../utils/logger.js';
import http from '../utils/http.js';

function buildQrResponsePreview(response) {
  // getRequest() returns { code: HTTP status, data: parsed API body, headers, rawText }.
  // Show the API body itself so its code/message/ttl/data fields are visible,
  // rather than the transport envelope.
  const payload = response && response.data && typeof response.data === 'object'
    ? response.data
    : response;
  return JSON.stringify(sanitizeQrLog(payload, '', 0), null, 2);
}

function buildHttpResponseLogPreview(response) {
  const bodyText = response && typeof response.bodyText === 'string' ? response.bodyText : '';
  let body;
  if (bodyText) {
    try {
      body = sanitizeQrLog(JSON.parse(bodyText), '', 0);
    } catch (_) {
      // HTML/text 响应也记录，但先脱敏并限制长度，避免日志无限增长。
      body = sanitizeQrLog(bodyText.slice(0, 16000), 'body', 0);
    }
  } else {
    body = '(empty)';
  }

  const headers = response && response.headers
    ? sanitizeQrLog(response.headers, 'headers', 0)
    : '(not exposed by Falcon)';
  const raw = response && response.rawResponse;
  return JSON.stringify({
    status: response ? response.status : null,
    source: response ? response.source : null,
    headers,
    rawResponseKeys: raw && typeof raw === 'object' ? Object.keys(raw) : [],
    bodyLength: bodyText.length,
    body
  }, null, 2);
}

function sanitizeQrLog(value, key, depth) {
  const sensitiveKey = /cookie|sessdata|bili.?jct|dede.?userid|(^|[_-])sid$|token|authorization|csrf|credential|password|qrcode.?key|ticket/i;
  if (key && sensitiveKey.test(key)) return '[REDACTED]';
  if (depth > 8) return '[MAX_DEPTH]';
  if (value === null || value === undefined || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    return value
      .replace(/(SESSDATA|bili_jct|DedeUserID(?:__ckMd5)?|sid)=([^;,\s"'&]+)/gi, '$1=[REDACTED]')
      .replace(/((?:access_token|refresh_token|csrf|bili_jct|sessdata|dedeuserid|qrcode_key|ticket)\s*["']?\s*[:=]\s*["']?)([^"',\s&}]+)/gi, '$1[REDACTED]');
  }
  if (Array.isArray(value)) {
    return value.map(item => sanitizeQrLog(item, '', depth + 1));
  }
  if (typeof value === 'object') {
    const result = {};
    Object.keys(value).forEach(name => {
      result[name] = sanitizeQrLog(value[name], name, depth + 1);
    });
    return result;
  }
  return String(value);
}

export const BilibiliClientLoginMethods = {
  // 更新账号信息（返回是否登录有效）
  async updateAccountInfo() {
    const accountInfoResponse = await this.getRequest('https://api.bilibili.com/x/web-interface/nav');
    const payload = accountInfoResponse && accountInfoResponse.data;
    if (!payload || typeof payload !== 'object') {
      const error = new Error('账号验证接口返回内容无效');
      error.kind = 'response';
      throw error;
    }
    if (payload.code === -101 ||
        (payload.code === 0 && payload.data && payload.data.isLogin === false)) {
      logger.log('updateAccountInfo: 登录态无效');
      this.accountInfo = null;
      return false;
    }
    if (payload.code !== 0 || !payload.data || typeof payload.data.isLogin !== 'boolean') {
      const error = new Error('账号验证接口返回异常');
      error.kind = 'response';
      throw error;
    }

    this.accountInfo = accountInfoResponse.data.data;
    return true;
  },

  // 刷新BUVID
  async updateBUVID() {
    const response = await this.getRequest('https://api.bilibili.com/x/frontend/finger/spi');
    if (response && response.data && response.data.data) {
      this.buvid3 = response.data.data.b_3;
      this.buvid4 = response.data.data.b_4;
    }
  },

  // 获取二维码信息
  async loginQR() {
    logger.log('请求登录二维码');
    // QR generation preserves transport errors and HTTP/API diagnostics.
    let response;
    try {
      response = await http.getJson(
        'https://passport.bilibili.com/x/passport-login/web/qrcode/generate',
        this.getHeaders()
      );
    } catch (error) {
      logger.error('二维码请求网络失败：', error);
      throw new Error('二维码请求网络失败：' + (error && error.message ? error.message : String(error)));
    }

    if (!response || response.status < 200 || response.status >= 300) {
      const status = response && typeof response.status === 'number' ? response.status : '未知';
      logger.error('二维码接口 HTTP 状态异常：', status);
      throw new Error('二维码接口 HTTP 状态异常（' + status + '）');
    }

    const payload = response.json;
    if (!payload || typeof payload !== 'object') {
      logger.error('二维码接口返回非 JSON：', response.bodyText ? response.bodyText.slice(0, 160) : '(empty)');
      throw new Error('二维码接口返回内容无法解析');
    }
    if (payload.code !== 0) {
      const message = payload.message || payload.msg || '未知接口错误';
      logger.error('二维码接口业务错误：', payload.code, message);
      throw new Error('B站二维码接口错误：' + message + '（' + payload.code + '）');
    }

    const data = payload.data;
    if (!data || typeof data.url !== 'string' || !data.url ||
        typeof data.qrcode_key !== 'string' || !data.qrcode_key) {
      logger.error('二维码接口缺少必要字段');
      throw new Error('B站二维码接口未返回二维码地址或 key');
    }

    this.qrCodeKey = data.qrcode_key;
    return { url: data.url, qrcode_key: data.qrcode_key };
  },

  // 登录：优先本地存储的账号数据；send_req=true 时轮询扫码结果
  async login(send_req = false, vaultPassword = null) {
    const accountData = send_req ? null : await this.getStoredAccountData(vaultPassword);
    if (accountData) {
      this.sessData = accountData.sessData;
      this.biliJct = accountData.biliJct;
      this.dedeUserID = accountData.dedeUserID;
      this.dedeUserID__ckMd5 = accountData.dedeUserID__ckMd5 || null;
      this.sid = accountData.sid;

      // A valid SESSDATA can make read-only endpoints such as /nav succeed
      // even when the stored bili_jct is absent. Do not enter the app with a
      // partial credential set: every authenticated write would then fail CSRF.
      const credentialState = {
        sessData: !!this.sessData,
        biliJct: !!this.biliJct,
        dedeUserID: !!this.dedeUserID,
        sid: !!this.sid
      };
      logger.log('本地凭证字段检查：' + JSON.stringify(credentialState));
      const missingCredentials = Object.keys(credentialState).filter(key => !credentialState[key]);
      if (missingCredentials.length) {
        this.accountInfo = null;
        return {
          success: false,
          authInvalid: true,
          credentialIncomplete: true,
          message: '本地凭证缺少必要字段（' + missingCredentials.join(', ') + '），请重新扫码登录'
        };
      }

      logger.log('使用存储的账号数据登录');
      this.accountInfo = null;
      let valid;
      try {
        valid = await this.updateAccountInfo();
      } catch (error) {
        if (!error || error.kind !== 'transport') throw error;
        logger.log('网络不可用；使用本地加密凭证进入离线模式');
        return { success: true, offline: true, message: '本地凭证已解锁，网络验证暂不可用' };
      }
      if (!valid) {
        return { success: false, authInvalid: true, message: '登录已失效，请重新扫码' };
      }
      try {
        await this.updateBUVID();
      } catch (error) {
        if (!error || error.kind !== 'transport') throw error;
        logger.log('BUVID 更新网络不可用；保留已验证的本地凭证');
        return { success: true, offline: true, message: '本地凭证有效，网络暂不可用' };
      }
      return { success: true, message: '登录成功' };
    }

    if (send_req) {
      const response = await this.getRequest(
        `https://passport.bilibili.com/x/passport-login/web/qrcode/poll?qrcode_key=${this.qrCodeKey}`
      );
      if (response && response.data && response.data.data) {
        const d = response.data.data;
        if (d.code === 0) {
          // 扫码确认返回内容：脱敏后写入 console 和持久化 app.log，并交给页面展示。
          // 不记录响应头，避免 Set-Cookie 等认证信息泄露。
          const responsePreview = buildQrResponsePreview(response);
          logger.log('二维码扫码确认接口返回内容：\\n' + responsePreview);
          // logger 使用异步队列；在继续登录/页面跳转前等待本条日志落盘。
          await logger.flush();

          // poll 成功返回的 URL 是跨域登录票据交换地址；请求它以完成登录态同步。
          // URL 含 ticket，禁止直接写日志。
          const crossDomainUrl = response.data.data.url;
          if (typeof crossDomainUrl !== 'string' || !crossDomainUrl.startsWith('https://passport.biligame.com/x/passport-login/web/crossDomain?')) {
            logger.error('扫码成功响应缺少有效的跨域交换地址');
            return { success: false, message: '登录失败：跨域交换地址无效', code: 0, responsePreview };
          }

          let crossDomainResponse;
          try {
            const crossHeaders = this.getHeaders();
            // Let curl's cookie engine handle redirect cookies; do not forward a
            // manually supplied Cookie header to a different redirect host.
            delete crossHeaders.Cookie;
            delete crossHeaders.cookie;
            crossDomainResponse = await http.rawRequest({ url: crossDomainUrl, method: 'GET', headers: crossHeaders, transport: 'native' });
            logger.log('跨域登录交换接口返回内容（敏感字段已脱敏）：\\n' + buildHttpResponseLogPreview(crossDomainResponse));
            await logger.flush();
          } catch (error) {
            logger.error('跨域登录交换请求失败：', error && error.message ? error.message : String(error));
            return { success: false, message: '登录失败：跨域交换请求失败', code: 0, responsePreview };
          }

          // poll 与 crossDomain 两次响应都可能携带 Cookie，合并解析。
          const pollSetCookie = response.headers && (response.headers['set-cookie'] || response.headers['Set-Cookie']);
          const crossSetCookie = crossDomainResponse.headers && (crossDomainResponse.headers['set-cookie'] || crossDomainResponse.headers['Set-Cookie']);
          const setCookie = [];
          [pollSetCookie, crossSetCookie].forEach(value => {
            if (Array.isArray(value)) setCookie.push(...value);
            else if (typeof value === 'string') setCookie.push(value);
          });
          if (setCookie.length) {
            this.extractCookiesFromResponse(setCookie);
            if (!this.sessData || !this.biliJct || !this.dedeUserID || !this.sid) {
              return { success: false, message: '登录失败：Set-Cookie 缺少必要字段', code: 0, responsePreview };
            }
            const accountValid = await this.updateAccountInfo();
            if (!accountValid) {
              return { success: false, message: '登录失败：账号状态验证未通过', code: 0, responsePreview };
            }
            await this.updateBUVID();
            await this.storeAccountData(vaultPassword);
            logger.log('二维码登录并验证账号状态成功');
            return { success: true, message: '登录成功', code: 0, responsePreview };
          }
          return { success: false, message: '登录失败：跨域交换响应未提供必要 Cookie', code: 0, responsePreview };
        }
        // qrcode/poll 业务码：86101 未扫码 / 86090 已扫码待确认 / 86038 二维码过期
        const msg =
          d.code === 86101 ? '等待扫码...' :
          d.code === 86090 ? '请在手机上确认登录' :
          d.code === 86038 ? '二维码已过期' :
          '等待用户操作...';
        return { success: false, message: msg, code: d.code };
      }
      return { success: false, message: '等待用户操作...', code: -1 };
    }

    return { success: false, message: '未登录' };
  },

  // 退出登录（删除本地存储的账号数据）
  async logOut() {
    this.sessData = null;
    this.biliJct = null;
    this.dedeUserID = null;
    this.dedeUserID__ckMd5 = null;
    this.sid = null;
    this.accountInfo = null;
    await credential.remove();
  },

  // 从响应头中提取Cookies
  extractCookiesFromResponse(setCookieHeaders) {
    const cookieLines = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
    cookieLines.forEach((cookie) => {
      if (typeof cookie !== 'string') return;
      const sessData = this.parseCookie(cookie, 'SESSDATA');
      const biliJct = this.parseCookie(cookie, 'bili_jct');
      const dedeUserID = this.parseCookie(cookie, 'DedeUserID');
      const dedeUserID__ckMd5 = this.parseCookie(cookie, 'DedeUserID__ckMd5');
      const sid = this.parseCookie(cookie, 'sid');
      if (sessData) this.sessData = sessData;
      if (biliJct) this.biliJct = biliJct;
      if (dedeUserID) this.dedeUserID = dedeUserID;
      if (dedeUserID__ckMd5) this.dedeUserID__ckMd5 = dedeUserID__ckMd5;
      if (sid) this.sid = sid;
    });
  },

  // 辅助函数，用于解析cookie字符串
  parseCookie(cookie, name) {
    const match = cookie.match(new RegExp(`(?:^|[;,]\\s*)${name}=([^;]+)`));
    return match ? match[1] : null;
  },

  // 检查凭证库是否已创建
  async hasCredentialVault() {
    return credential.exists();
  },

  // 获取本地存储的账号数据
  async getStoredAccountData(password) {
    if (!password) return null;
    return credential.load(password);
  },

  // 保存账号数据到本地存储
  async storeAccountData(password) {
    if (this.sessData && this.biliJct && this.dedeUserID && this.sid) {
      const accountData = {
        sessData: this.sessData,
        biliJct: this.biliJct,
        dedeUserID: this.dedeUserID,
        dedeUserID__ckMd5: this.dedeUserID__ckMd5,
        sid: this.sid
      };
      if (!password) throw new Error('请先设置凭证库密码');
      await credential.store(password, JSON.stringify(accountData));
      logger.log('加密凭证保存成功');
    }
  }
};
