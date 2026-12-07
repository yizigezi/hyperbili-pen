<template>
  <div class="page">
    <div class="main-content">
      <scroll class="home-scroll" scroll-y="true">
        <div class="welcome">
          <image class="avatar" :src="accountInfo && accountInfo.face ? accountInfo.face + '@96w_96h' : '/assets/fullgray.png'" />
          <div class="welcome-copy">
            <text class="title">{{ accountInfo ? accountInfo.uname : '澎湃哔哩' }}</text>
            <text class="description">{{ accountInfo ? '账号已验证' : '本地凭证已解锁' }}</text>
          </div>
          <div class="message-shortcut" @click="OpenMessages">
            <text class="feature-title">私信</text>
          </div>
        </div>

        <div class="feed-heading">
          <text class="feed-title">推荐视频</text>
          <div class="feed-refresh" @click="LoadRecommendations">
            <text class="feed-refresh-text">{{ recommendationsLoading ? '加载中…' : '刷新' }}</text>
          </div>
        </div>
        <div class="feed-state" v-if="recommendationsLoading && videos.length === 0">
          <text class="feed-state-text">正在加载推荐视频…</text>
        </div>
        <div class="feed-state" v-else-if="recommendationsError && videos.length === 0">
          <text class="feed-state-text">{{ recommendationsError }}</text>
        </div>
        <div class="feed-state" v-else-if="recommendationsLoaded && videos.length === 0">
          <text class="feed-state-text">暂时没有推荐视频</text>
        </div>
        <div class="video-grid" v-else>
          <div class="video-row" v-for="(row, rowIndex) in videoRows" :key="rowIndex">
            <div class="video-card" v-for="video in row" :key="video.bvid">
              <div class="video-card-content" @click="OpenVideoActions(video)">
                <image class="video-cover" :src="VideoCover(video)" />
                <div class="video-copy">
                  <text class="video-title">{{ video.title || '标题暂缺' }}</text>
                  <text class="video-owner" v-if="VideoOwner(video)">{{ VideoOwner(video) }}</text>
                  <text class="video-views" v-if="VideoViews(video)">播放 {{ VideoViews(video) }}</text>
                </div>
              </div>
            </div>
          </div>
        </div>
        <text class="offline-status" v-if="status">{{ status }}</text>
      </scroll>
    </div>
    <BottomNav active="home" />
    <div class="action-overlay" v-if="actionPanelVisible">
      <div class="action-panel">
        <div class="action-header">
          <text class="action-header-title">视频与UP主</text>
          <text class="action-close" @click="CloseActionPanel">关闭</text>
        </div>
        <div class="action-tabs">
          <div
            class="action-tab"
            :class="activeActionTab === 'video' ? 'action-tab-active' : ''"
            @click="SetActionTab('video')"
          >
            <text class="action-tab-text">视频</text>
          </div>
          <div
            class="action-tab"
            :class="activeActionTab === 'uploader' ? 'action-tab-active' : ''"
            @click="SetActionTab('uploader')"
          >
            <text class="action-tab-text">UP主</text>
          </div>
        </div>
        <scroll class="action-scroll" scroll-y="true">
          <div v-if="activeActionTab === 'video'">
            <text class="action-video-title">{{ videoDetail ? videoDetail.title : '正在读取视频…' }}</text>
            <text class="action-state" v-if="videoActionLoading">正在读取操作状态…</text>
            <div v-else-if="videoActionLoaded">
              <div class="action-row" @click="RunVideoAction('like')">
                <text class="action-label">{{ videoActionState.liked ? '取消点赞' : '点赞' }}</text>
                <text class="action-value">{{ FormatCount(videoDetail.stat && videoDetail.stat.like) }}</text>
              </div>
              <div
                class="action-row"
                :class="videoActionState.coined ? 'action-row-disabled' : ''"
                @click="RunVideoAction('coin')"
              >
                <text class="action-label">{{ videoActionState.coined ? '已投币' : '投币' }}</text>
                <text class="action-value">{{ FormatCount(videoDetail.stat && videoDetail.stat.coin) }}</text>
              </div>
              <div class="action-row" @click="RunVideoAction('favorite')">
                <text class="action-label">{{ videoActionState.favoriteFolderIds.length ? '取消收藏' : '收藏到默认收藏夹' }}</text>
                <text class="action-value">{{ FormatCount(videoDetail.stat && videoDetail.stat.favorite) }}</text>
              </div>
            </div>
            <text class="action-state" v-else-if="videoDetail">操作状态不可用，暂不能安全操作</text>
          </div>
          <div v-else>
            <text class="action-state" v-if="uploaderLoading">正在读取UP主资料…</text>
            <div v-else-if="uploaderInfo" class="uploader-info">
              <image class="uploader-avatar" :src="UploaderFace(uploaderInfo.face)" />
              <text class="uploader-name">{{ uploaderInfo.name || uploaderInfo.uname || 'UP主' }}</text>
              <text class="uploader-sign">{{ uploaderInfo.sign || '暂无个人简介' }}</text>
              <text class="uploader-stat">
                粉丝 {{ FormatCount(uploaderStats && uploaderStats.follower) }}
                · 关注 {{ FormatCount(uploaderStats && uploaderStats.following) }}
              </text>
              <div class="uploader-message" @click="OpenUploaderMessages">
                <text class="uploader-message-text">给UP主发私信</text>
              </div>
            </div>
          </div>
          <text class="action-error" v-if="actionError">{{ actionError }}</text>
          <text class="action-message" v-if="actionMessage">{{ actionMessage }}</text>
          <text class="action-busy" v-if="actionBusy">正在提交操作…</text>
        </scroll>
      </div>
    </div>
  </div>
</template>

<script>
import biliclient from '../../bilibiliclient/index.js'
import BottomNav from '../../components/BottomNav.vue'

export default {
  name: 'home',
  components: { BottomNav },
  data() {
    return {
      accountInfo: null,
      status: '',
      videos: [],
      recommendationsLoading: false,
      recommendationsLoaded: false,
      recommendationsError: '',
      recommendationGeneration: 0,
      actionPanelVisible: false,
      activeActionTab: 'video',
      actionGeneration: 0,
      videoDetail: null,
      videoActionLoading: false,
      videoActionLoaded: false,
      videoActionState: { liked: false, coined: false, favoriteFolderIds: [] },
      favoriteFolders: [],
      uploaderInfo: null,
      uploaderStats: null,
      uploaderLoading: false,
      uploaderLoaded: false,
      actionBusy: false,
      actionError: '',
      actionMessage: ''
    }
  },
  computed: {
    videoRows() {
      const rows = []
      for (let index = 0; index < this.videos.length; index += 2) {
        rows.push(this.videos.slice(index, index + 2))
      }
      return rows
    }
  },
  methods: {
    onShow() {
      this.accountInfo = biliclient.accountInfo
      if (!this.accountInfo) this.LoadAccountInfo()
      if (!this.recommendationsLoaded) this.LoadRecommendations()
    },
    onHide() {
      this.recommendationGeneration += 1
      this.recommendationsLoading = false
      this.CloseActionPanel()
    },
    onDestroy() {
      this.CloseActionPanel()
    },
    onUnload() {
      this.CloseActionPanel()
    },
    async LoadAccountInfo() {
      try {
        const valid = await biliclient.updateAccountInfo()
        if (valid) {
          this.accountInfo = biliclient.accountInfo
          this.status = ''
          return
        }
        this.status = '账号状态无效，请重新登录'
        $falcon.navTo('index')
      } catch (error) {
        this.status = error && error.kind === 'transport'
          ? '网络不可用；本地加密凭证已保留，可联网后继续使用'
          : '账号信息暂不可用'
      }
    },
    async LoadRecommendations() {
      if (this.recommendationsLoading) return
      this.recommendationsLoading = true
      this.recommendationsError = ''
      const generation = ++this.recommendationGeneration
      try {
        const videos = await biliclient.getMainPageRecommendVideos(3, 10)
        if (generation !== this.recommendationGeneration) return
        this.videos = videos
        this.recommendationsLoaded = true
      } catch (error) {
        if (generation === this.recommendationGeneration) {
          this.recommendationsError = error && error.message
            ? error.message
            : '加载推荐视频失败'
        }
      } finally {
        if (generation === this.recommendationGeneration) {
          this.recommendationsLoading = false
        }
      }
    },
    VideoCover(video) {
      const cover = video && video.pic ? String(video.pic) : ''
      if (!cover) return '/assets/fullgray.png'
      const source = cover.indexOf('//') === 0 ? 'https:' + cover : cover
      return source + '@160w_90h'
    },
    VideoOwner(video) {
      return video && video.owner && video.owner.name ? video.owner.name : ''
    },
    VideoViews(video) {
      const count = video && video.stat ? parseInt(video.stat.view, 10) : 0
      if (!count || count < 0) return ''
      return count >= 10000 ? (count / 10000).toFixed(1) + ' 万' : String(count)
    },
    FormatCount(value) {
      const count = parseInt(value, 10)
      if (!count || count < 0) return '0'
      return count >= 10000 ? (count / 10000).toFixed(1) + ' 万' : String(count)
    },
    UploaderFace(face) {
      if (!face) return '/assets/fullgray.png'
      return String(face).indexOf('//') === 0 ? 'https:' + face : face
    },
    async OpenVideoActions(video) {
      if (!video || !video.bvid) return
      const generation = ++this.actionGeneration
      this.videoDetail = null
      this.videoActionLoading = true
      this.videoActionLoaded = false
      this.videoActionState = { liked: false, coined: false, favoriteFolderIds: [] }
      this.favoriteFolders = []
      this.uploaderInfo = null
      this.uploaderStats = null
      this.uploaderLoading = false
      this.uploaderLoaded = false
      this.actionBusy = false
      this.actionError = ''
      this.actionMessage = ''
      this.activeActionTab = 'video'
      this.actionPanelVisible = true
      try {
        const detail = await biliclient.getVideoInfoByBVID(video.bvid)
        if (generation !== this.actionGeneration) return
        this.videoDetail = detail
        const mid = detail.owner && detail.owner.mid
        if (!mid || !detail.aid) throw new Error('视频缺少UP主或视频编号')
        const results = await Promise.all([
          biliclient.isVideoLikedByBVID(video.bvid),
          biliclient.isVideoCoinedByBVID(video.bvid),
          biliclient.getUserFavouriteFoldersWithVideoState(mid, detail.aid)
        ])
        if (generation !== this.actionGeneration) return
        this.favoriteFolders = results[2].list
        this.videoActionState = {
          liked: !!results[0],
          coined: !!results[1],
          favoriteFolderIds: results[2].list
            .filter(folder => Number(folder.fav_state) === 1)
            .map(folder => folder.id)
        }
        this.videoActionLoaded = true
      } catch (error) {
        if (generation === this.actionGeneration) {
          this.actionError = error && error.message ? error.message : '读取视频操作状态失败'
        }
      } finally {
        if (generation === this.actionGeneration) this.videoActionLoading = false
      }
    },
    async RefreshVideoActionState(generation) {
      if (!this.videoDetail || generation !== this.actionGeneration) return
      const bvid = this.videoDetail.bvid
      const mid = this.videoDetail.owner && this.videoDetail.owner.mid
      const aid = this.videoDetail.aid
      const results = await Promise.all([
        biliclient.isVideoLikedByBVID(bvid),
        biliclient.isVideoCoinedByBVID(bvid),
        biliclient.getUserFavouriteFoldersWithVideoState(mid, aid)
      ])
      if (generation !== this.actionGeneration) return
      this.favoriteFolders = results[2].list
      this.videoActionState = {
        liked: !!results[0],
        coined: !!results[1],
        favoriteFolderIds: results[2].list
          .filter(folder => Number(folder.fav_state) === 1)
          .map(folder => folder.id)
      }
    },
    async RunVideoAction(action) {
      if (this.actionBusy || this.videoActionLoading || !this.videoActionLoaded || !this.videoDetail) return
      if (action === 'coin' && this.videoActionState.coined) return
      const generation = this.actionGeneration
      const detail = this.videoDetail
      this.actionBusy = true
      this.actionError = ''
      this.actionMessage = ''
      try {
        if (action === 'like') {
          await biliclient.LikeVideo(detail.bvid, this.videoActionState.liked ? 2 : 1)
        } else if (action === 'coin') {
          await biliclient.CoinVideo(detail.bvid, 1)
        } else if (action === 'favorite') {
          const currentFolders = this.videoActionState.favoriteFolderIds
          if (currentFolders.length) {
            await biliclient.unstarVideoFromFavFolders(detail.aid, currentFolders)
          } else {
            const defaultFolder = this.favoriteFolders.find(folder =>
              folder.title === '默认收藏夹'
            )
            if (!defaultFolder || defaultFolder.id === undefined) {
              throw new Error('未找到可用的默认收藏夹')
            }
            await biliclient.starVideoToFavFolders(detail.aid, [defaultFolder.id])
          }
        } else {
          return
        }
        if (generation !== this.actionGeneration) return
        try {
          await this.RefreshVideoActionState(generation)
          if (generation === this.actionGeneration) this.actionMessage = '操作成功，状态已更新'
        } catch (refreshError) {
          if (generation === this.actionGeneration) {
            this.videoActionLoaded = false
            this.actionError = '操作已成功，但状态刷新失败；请稍后重试'
          }
        }
      } catch (error) {
        if (generation === this.actionGeneration) {
          this.actionError = error && error.message ? error.message : '操作失败'
        }
      } finally {
        if (generation === this.actionGeneration) this.actionBusy = false
      }
    },
    async SetActionTab(tab) {
      this.activeActionTab = tab
      if (tab !== 'uploader' || this.uploaderLoaded || this.uploaderLoading) return
      const owner = this.videoDetail && this.videoDetail.owner
      if (!owner || !owner.mid) {
        this.actionError = '未能读取UP主编号'
        return
      }
      const generation = this.actionGeneration
      this.uploaderLoading = true
      this.actionError = ''
      this.actionMessage = ''
      try {
        const results = await Promise.all([
          biliclient.getUserInfoByUID(owner.mid),
          biliclient.getUserStatByUID(owner.mid)
        ])
        if (generation !== this.actionGeneration) return
        this.uploaderInfo = results[0]
        this.uploaderStats = results[1]
        this.uploaderLoaded = true
      } catch (error) {
        if (generation === this.actionGeneration) {
          this.actionError = error && error.message ? error.message : '读取UP主资料失败'
        }
      } finally {
        if (generation === this.actionGeneration) this.uploaderLoading = false
      }
    },
    OpenUploaderMessages() {
      if (!this.uploaderInfo || !this.accountInfo) return
      const targetId = this.videoDetail && this.videoDetail.owner
        ? this.videoDetail.owner.mid
        : ''
      if (!targetId) return
      const targetPic = this.uploaderInfo.face || ''
      const myId = this.accountInfo.mid || biliclient.accountInfo.mid
      const myPic = this.accountInfo.face || biliclient.accountInfo.face || ''
      this.CloseActionPanel()
      $falcon.navTo('dmpage', {
        myId,
        targetId,
        myPic,
        targetPic
      })
    },
    CloseActionPanel() {
      this.actionGeneration += 1
      this.actionPanelVisible = false
      this.videoDetail = null
      this.videoActionLoaded = false
      this.videoActionState = { liked: false, coined: false, favoriteFolderIds: [] }
      this.favoriteFolders = []
      this.uploaderInfo = null
      this.uploaderStats = null
      this.videoActionLoading = false
      this.uploaderLoading = false
      this.actionBusy = false
      this.actionError = ''
      this.actionMessage = ''
    },
    OpenMessages() {
      $falcon.navTo('dmlist')
    }
  }
}
</script>

<style lang="less">
@import '../../styles/hyper.less';

.welcome {
  width: 100%;
  min-height: 76px;
  flex-direction: row;
  align-items: center;
  padding: 12px;
}

.main-content {
  width: 100%;
  flex: 1;
}

.home-scroll {
  width: 100%;
  height: 100%;
}

.welcome-copy {
  flex: 1;
  margin-left: 10px;
}

.avatar {
  width: 72px;
  height: 72px;
  border-radius: 36px;
}

.message-shortcut {
  padding: 8px 12px;
  border-radius: 7px;
  background-color: #26171d;
}

.feature-title {
  font-size: 20px;
  font-weight: 600;
  color: #ff7da8;
}

.feed-heading {
  width: 100%;
  height: 42px;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
}

.feed-title {
  font-size: 17px;
  font-weight: 600;
  color: #ffffff;
}

.feed-refresh {
  padding: 6px 10px;
}

.feed-refresh-text {
  font-size: 13px;
  color: #ff7da8;
}

.feed-state {
  width: 100%;
  min-height: 70px;
  align-items: center;
  justify-content: center;
  padding: 10px;
}

.feed-state-text {
  font-size: 13px;
  color: #aaaaaa;
}

.video-grid {
  width: 100%;
  padding: 0 8px;
}

.video-row {
  width: 100%;
  flex-direction: row;
  justify-content: space-between;
}

.video-card {
  width: 47%;
  min-height: 76px;
  margin-top: 7px;
  padding: 6px;
  flex-direction: row;
  align-items: center;
  border-radius: 8px;
  background-color: #191919;
}

.video-card-content {
  width: 100%;
  min-height: 64px;
  flex-direction: row;
  align-items: center;
}

.video-cover {
  width: 72px;
  height: 52px;
  border-radius: 5px;
  object-fit: scale-down;
}

.video-copy {
  flex: 1;
  margin-left: 6px;
}

.video-title {
  max-height: 32px;
  font-size: 12px;
  font-weight: 600;
  color: #eeeeee;
  text-overflow: ellipsis;
}

.video-owner {
  margin-top: 4px;
  font-size: 10px;
  color: #ff9fbd;
  text-overflow: ellipsis;
}

.video-views {
  margin-top: 2px;
  font-size: 10px;
  color: #999999;
}

.offline-status {
  margin: 14px 18px;
  font-size: 13px;
  color: #ffb4ce;
}

.action-overlay {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background-color: #080808;
}

.action-panel {
  position: absolute;
  top: 0;
  right: 0;
  width: 76%;
  height: 100%;
  flex-direction: column;
  background-color: #111111;
}

.action-header {
  width: 100%;
  height: 46px;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  border-bottom-width: 1px;
  border-bottom-color: #2a2a2a;
}

.action-header-title {
  font-size: 16px;
  font-weight: 600;
  color: #ffffff;
}

.action-close {
  padding: 8px;
  font-size: 13px;
  color: #ff7da8;
}

.action-tabs {
  width: 100%;
  height: 42px;
  flex-direction: row;
  border-bottom-width: 1px;
  border-bottom-color: #292929;
}

.action-tab {
  flex: 1;
  align-items: center;
  justify-content: center;
  border-bottom-width: 2px;
  border-bottom-color: #292929;
}

.action-tab-active {
  border-bottom-color: #ff7da8;
}

.action-tab-text {
  font-size: 14px;
  color: #dddddd;
}

.action-scroll {
  width: 100%;
  flex: 1;
  padding: 12px;
}

.action-video-title {
  margin-bottom: 10px;
  font-size: 14px;
  font-weight: 600;
  color: #ffffff;
}

.action-state {
  margin-top: 16px;
  font-size: 13px;
  color: #aaaaaa;
}

.action-row {
  width: 100%;
  min-height: 42px;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 0 10px;
  margin-top: 8px;
  border-radius: 6px;
  background-color: #202020;
}

.action-row-disabled {
  background-color: #181818;
}

.action-label {
  font-size: 13px;
  color: #ff9fbd;
}

.action-value {
  font-size: 12px;
  color: #aaaaaa;
}

.uploader-info {
  width: 100%;
  align-items: center;
  padding: 10px 0;
}

.uploader-avatar {
  width: 68px;
  height: 68px;
  border-radius: 34px;
}

.uploader-name {
  margin-top: 10px;
  font-size: 16px;
  font-weight: 600;
  color: #ffffff;
}

.uploader-sign {
  margin-top: 8px;
  font-size: 12px;
  color: #bbbbbb;
}

.uploader-stat {
  margin-top: 10px;
  font-size: 12px;
  color: #999999;
}

.uploader-message {
  width: 100%;
  min-height: 40px;
  align-items: center;
  justify-content: center;
  margin-top: 16px;
  border-radius: 6px;
  background-color: #301d26;
}

.uploader-message-text {
  font-size: 13px;
  color: #ff7da8;
}

.action-error {
  margin-top: 14px;
  font-size: 12px;
  color: #ff8a8a;
}

.action-message {
  margin-top: 12px;
  font-size: 12px;
  color: #a4d6a4;
}

.action-busy {
  margin-top: 12px;
  font-size: 12px;
  color: #aaaaaa;
}
</style>
