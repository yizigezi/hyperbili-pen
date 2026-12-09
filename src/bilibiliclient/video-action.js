/**
 * Video action methods adapted from HyperBilibili's video action client.
 */
function requireCsrf(client) {
  if (!client.biliJct) throw new Error('缺少 CSRF 凭证，请重新登录');
}

function requireSuccess(response, action) {
  const result = response && response.data;
  if (!result || result.code !== 0) {
    throw new Error(
      action + '失败' +
      (result && result.code !== undefined ? '（' + result.code + '）' : '') +
      (result && (result.message || result.msg) ? '：' + (result.message || result.msg) : '')
    );
  }
  return result;
}

function createFavoriteBody(aid, folderIds, add, csrf) {
  if (!Array.isArray(folderIds) || folderIds.length === 0) {
    throw new Error('未选择有效收藏夹');
  }
  const ids = folderIds.map(id => encodeURIComponent(String(id))).join(',');
  return 'rid=' + encodeURIComponent(String(aid)) +
    '&csrf=' + encodeURIComponent(String(csrf)) +
    '&type=2&add_media_ids=' + (add ? ids : '') +
    '&del_media_ids=' + (add ? '' : ids);
}

export const BilibiliClientVideoActionMethods = {
  async LikeVideo(bvid, like) {
    if (like !== 1 && like !== 2) throw new RangeError('like 必须为 1（点赞）或 2（取消点赞）');
    requireCsrf(this);
    const body = 'bvid=' + encodeURIComponent(String(bvid)) +
      '&like=' + like + '&csrf=' + encodeURIComponent(this.biliJct);
    const response = await this.postRequest(
      'https://api.bilibili.com/x/web-interface/archive/like',
      body,
      'application/x-www-form-urlencoded'
    );
    return requireSuccess(response, '点赞操作');
  },

  async CoinVideo(bvid, multiply = 1) {
    if (multiply !== 1 && multiply !== 2) throw new RangeError('multiply 必须为 1 或 2');
    requireCsrf(this);
    const body = 'bvid=' + encodeURIComponent(String(bvid)) +
      '&multiply=' + multiply + '&csrf=' + encodeURIComponent(this.biliJct);
    const response = await this.postRequest(
      'https://api.bilibili.com/x/web-interface/coin/add',
      body,
      'application/x-www-form-urlencoded'
    );
    return requireSuccess(response, '投币');
  },

  async starVideoToFavFolders(aid, folderIds) {
    requireCsrf(this);
    const response = await this.postRequest(
      'https://api.bilibili.com/x/v3/fav/resource/deal',
      createFavoriteBody(aid, folderIds, true, this.biliJct),
      'application/x-www-form-urlencoded'
    );
    return requireSuccess(response, '收藏');
  },

  async unstarVideoFromFavFolders(aid, folderIds) {
    requireCsrf(this);
    const response = await this.postRequest(
      'https://api.bilibili.com/x/v3/fav/resource/deal',
      createFavoriteBody(aid, folderIds, false, this.biliJct),
      'application/x-www-form-urlencoded'
    );
    return requireSuccess(response, '取消收藏');
  }
};
