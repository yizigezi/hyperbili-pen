/**
 * Video recommendation methods adapted from HyperBilibili's video client.
 */
export const BilibiliClientVideoMethods = {
  async getMainPageRecommendVideos(freshType = 3, pageSize = 10) {
    const url = 'https://api.bilibili.com/x/web-interface/index/top/rcmd?fresh_type=' +
      encodeURIComponent(String(freshType)) + '&ps=' +
      encodeURIComponent(String(pageSize)) + '&version=1';
    const response = await this.getRequest(url);
    const payload = response && response.data;
    if (!payload || payload.code !== 0 || !payload.data ||
        !Array.isArray(payload.data.item)) {
      const error = new Error(
        payload && (payload.message || payload.msg)
          ? (payload.message || payload.msg)
          : '视频推荐接口返回内容无效'
      );
      error.kind = 'api';
      throw error;
    }

    return payload.data.item;
  }
};
