/**
 * Dynamic feed methods adapted from HyperBilibili's dynamic client.
 */
export const BilibiliClientDynamicMethods = {
  async getDynamicList(hostMid = 0, offset = '') {
    let url = 'https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/all?platform=web';
    if (hostMid) url += '&host_mid=' + encodeURIComponent(String(hostMid));
    if (offset) url += '&offset=' + encodeURIComponent(String(offset));

    const response = await this.getRequest(url);
    const payload = response && response.data;
    if (!payload || payload.code !== 0 || !payload.data ||
        !Array.isArray(payload.data.items)) {
      const error = new Error(
        payload && (payload.message || payload.msg)
          ? (payload.message || payload.msg)
          : '动态接口返回内容无效'
      );
      error.kind = 'api';
      throw error;
    }

    return payload.data.items;
  }
};
