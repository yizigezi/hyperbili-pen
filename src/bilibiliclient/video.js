/**
 * Video recommendation methods adapted from HyperBilibili's video client.
 */
function readVideoApiData(response, operation) {
  const payload = response && response.data;
  if (!payload || payload.code !== 0 || payload.data === undefined || payload.data === null) {
    const error = new Error(
      payload && (payload.message || payload.msg)
        ? (payload.message || payload.msg)
        : operation + '接口返回内容无效'
    );
    error.kind = 'api';
    throw error;
  }
  return payload.data;
}

export const BilibiliClientVideoMethods = {
  async getMainPageRecommendVideos(freshType = 3, pageSize = 10) {
    const url = 'https://api.bilibili.com/x/web-interface/index/top/rcmd?fresh_type=' +
      encodeURIComponent(String(freshType)) + '&ps=' +
      encodeURIComponent(String(pageSize)) + '&version=1';
    const data = readVideoApiData(await this.getRequest(url), '视频推荐');
    if (!Array.isArray(data.item)) throw new Error('视频推荐接口未返回列表');
    return data.item;
  },

  async getVideoInfoByBVID(bvid) {
    const url = 'https://api.bilibili.com/x/web-interface/view?bvid=' +
      encodeURIComponent(String(bvid));
    return readVideoApiData(await this.getRequest(url), '视频详情');
  },

  async getVideoComments(aid, page = 1, pageSize = 20) {
    const url = 'https://api.bilibili.com/x/v2/reply?type=1&oid=' +
      encodeURIComponent(String(aid)) + '&pn=' +
      encodeURIComponent(String(page)) + '&ps=' +
      encodeURIComponent(String(pageSize)) + '&sort=2';
    const data = readVideoApiData(await this.getRequest(url), '视频评论');
    return {
      replies: Array.isArray(data.replies) ? data.replies : [],
      page: data.page || null
    };
  },

  async isVideoLikedByBVID(bvid) {
    const url = 'https://api.bilibili.com/x/web-interface/archive/has/like?bvid=' +
      encodeURIComponent(String(bvid));
    return !!readVideoApiData(await this.getRequest(url), '视频点赞状态');
  },

  async isVideoCoinedByBVID(bvid) {
    const url = 'https://api.bilibili.com/x/web-interface/archive/coins?bvid=' +
      encodeURIComponent(String(bvid));
    const data = readVideoApiData(await this.getRequest(url), '视频投币状态');
    return !!(data && data.multiply);
  }
};
