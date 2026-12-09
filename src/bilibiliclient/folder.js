/**
 * Favorite-folder queries adapted from HyperBilibili's folder client.
 */
export const BilibiliClientFolderMethods = {
  async getUserFavouriteFoldersWithVideoState(mid, aid) {
    const url = 'https://api.bilibili.com/x/v3/fav/folder/created/list-all?up_mid=' +
      encodeURIComponent(String(mid)) + '&type=2&rid=' + encodeURIComponent(String(aid));
    const response = await this.getRequest(url);
    const payload = response && response.data;
    if (!payload || payload.code !== 0 || !payload.data ||
        !Array.isArray(payload.data.list)) {
      const error = new Error(
        payload && (payload.message || payload.msg)
          ? (payload.message || payload.msg)
          : '收藏夹接口返回内容无效'
      );
      error.kind = 'api';
      throw error;
    }
    return payload.data;
  }
};
