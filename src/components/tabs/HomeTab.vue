<template>
  <div class="home-tab">

    <div class="page-body video-page">
      <div class="video-layout">
        <div class="video-content">
          <scroller class="video-scroll" scroll-y="true" show-scrollbar="false">
            <div class="feed-toolbar">
              <text class="section-heading">推荐视频</text>
              <div class="feed-refresh" @click="LoadRecommendations">
                <text class="feed-refresh-text">{{ recommendationsLoading ? '加载中…' : '刷新' }}</text>
              </div>
            </div>
            <div class="local-status" v-if="recommendationsLoading && videos.length === 0"><text class="empty-text">正在加载推荐视频…</text></div>
            <div class="local-status" v-else-if="recommendationsError && videos.length === 0"><text class="error-text">{{ recommendationsError }}</text></div>
            <div class="local-status" v-else-if="recommendationsLoaded && videos.length === 0"><text class="empty-text">暂时没有推荐视频</text></div>
            <div class="video-grid" v-else>
              <div class="video-row" v-for="(row, rowIndex) in videoRows" :key="rowIndex">
                <div class="video-card" v-for="video in row" :key="video.bvid" @click="OpenVideoDetail(video)">
                  <div class="video-cover-wrap">
                    <image class="video-cover" :src="VideoCover(video)" />
                    <div class="video-duration"><text class="video-duration-text">{{ VideoDuration(video) }}</text></div>
                  </div>
                  <div class="video-copy">
                    <text class="video-title">{{ video.title || '标题暂缺' }}</text>
                    <text class="video-owner" v-if="VideoOwner(video)">{{ VideoOwner(video) }}</text>
                    <text class="video-meta">{{ VideoDate(video) }}{{ VideoViews(video) ? ' · ' + VideoViews(video) + ' 播放' : '' }}</text>
                  </div>
                </div>
              </div>
            </div>
            <text class="offline-status" v-if="status">{{ status }}</text>
          </scroller>
        </div>
        <div v-if="actionPanelVisible" class="file-detail-panel video-detail-panel">
          <div class="file-detail-heading">
            <text class="file-detail-name">{{ videoDetail ? videoDetail.title : '视频' }}</text>
            <div class="video-panel-close" @click="CloseActionPanel"><text class="video-panel-close-label">×</text></div>
          </div>
          <div class="file-detail-tabs">
            <div :class="activeActionTab === 'video' ? 'file-detail-tab file-detail-tab-active' : 'file-detail-tab'" @click="SetActionTab('video')">
              <text :class="activeActionTab === 'video' ? 'file-detail-tab-active-label' : 'file-detail-tab-label'">视频</text>
            </div>
            <div :class="activeActionTab === 'uploader' ? 'file-detail-tab file-detail-tab-active' : 'file-detail-tab'" @click="SetActionTab('uploader')">
              <text :class="activeActionTab === 'uploader' ? 'file-detail-tab-active-label' : 'file-detail-tab-label'">UP主</text>
            </div>
          </div>
          <scroller class="file-detail-scroll" scroll-y="true" show-scrollbar="false">
            <div v-if="activeActionTab === 'video'" class="file-open-list">
              <text class="file-property-label" v-if="videoDetail">{{ VideoOwner(videoDetail) }} · {{ VideoDuration(videoDetail) }}</text>
              <text class="file-property-label" v-if="videoActionLoading">正在读取操作状态…</text>
              <div v-else-if="videoActionLoaded">
                <div class="file-open-row" :class="!videoActionState.likeAvailable ? 'file-open-row-disabled' : ''" @click="RunVideoAction('like')"><text class="file-open-label">{{ !videoActionState.likeAvailable ? '点赞状态不可用' : (videoActionState.liked ? '取消点赞' : '点赞') }} · {{ FormatCount(videoDetail.stat && videoDetail.stat.like) }}</text></div>
                <div class="file-open-row" :class="!videoActionState.coinAvailable || videoActionState.coined ? 'file-open-row-disabled' : ''" @click="RunVideoAction('coin')"><text class="file-open-label">{{ !videoActionState.coinAvailable ? '投币状态不可用' : (videoActionState.coined ? '已投币' : '投币') }} · {{ FormatCount(videoDetail.stat && videoDetail.stat.coin) }}</text></div>
                <div class="file-open-row" :class="!videoActionState.favoriteAvailable ? 'file-open-row-disabled' : ''" @click="RunVideoAction('favorite')"><text class="file-open-label">{{ !videoActionState.favoriteAvailable ? '收藏状态不可用' : (videoActionState.favoriteFolderIds.length ? '取消收藏' : '收藏到默认收藏夹') }} · {{ FormatCount(videoDetail.stat && videoDetail.stat.favorite) }}</text></div>
              </div>
            </div>
            <div v-else class="file-properties">
              <text class="file-property-label" v-if="uploaderLoading">正在读取UP主资料…</text>
              <image v-if="uploaderInfo" class="detail-uploader-avatar" :src="UploaderFace(uploaderInfo.face)" />
              <text class="detail-uploader-name" v-if="uploaderInfo">{{ uploaderInfo.name || uploaderInfo.uname || 'UP主' }}</text>
              <text class="file-property-value" v-if="uploaderInfo">{{ uploaderInfo.sign || '' }}</text>
              <text class="file-property-label" v-if="uploaderInfo">粉丝 {{ FormatCount(uploaderStats && uploaderStats.follower) }} · 关注 {{ FormatCount(uploaderStats && uploaderStats.following) }}</text>
              <div class="file-open-row" v-if="uploaderInfo" @click="OpenUploaderMessages"><text class="file-open-label">发私信</text></div>
            </div>
            <text class="error-text" v-if="actionError">{{ actionError }}</text>
            <text class="file-property-value" v-if="actionMessage">{{ actionMessage }}</text>
            <text class="file-property-label" v-if="actionBusy">正在提交操作…</text>
          </scroller>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import biliclient from '../../bilibiliclient/index.js'

export default {
  name: 'HomeTab',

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
      videoActionState: { liked: false, coined: false, favoriteFolderIds: [], likeAvailable: false, coinAvailable: false, favoriteAvailable: false },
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
  beforeDestroy() {
    this.recommendationGeneration += 1
    this.recommendationsLoading = false
    this.CloseActionPanel()
  },
  created() {
    this.accountInfo = biliclient.accountInfo
    if (!this.accountInfo) this.LoadAccountInfo()
    if (!this.recommendationsLoaded) this.LoadRecommendations()
  },
  methods: {
    OpenVideoDetail(video) {
      if (!video || !video.bvid) return
      $falcon.navTo('videodetail', { bvid: String(video.bvid) })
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
    VideoDuration(video) {
      const value = video && video.duration;
      if (typeof value === 'string' && value) return value;
      const seconds = Math.max(0, parseInt(value, 10) || 0);
      const minutes = Math.floor(seconds / 60);
      const remainder = seconds % 60;
      return minutes + ':' + (remainder < 10 ? '0' : '') + remainder;
    },
    VideoDate(video) {
      const value = video && (video.pubdate || video.ctime);
      if (!value) return '';
      const date = new Date(Number(value) * 1000);
      if (isNaN(date.getTime())) return '';
      return date.getFullYear() + '-' +
        ('0' + (date.getMonth() + 1)).slice(-2) + '-' +
        ('0' + date.getDate()).slice(-2);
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
      this.videoActionState = { liked: false, coined: false, favoriteFolderIds: [], likeAvailable: false, coinAvailable: false, favoriteAvailable: false }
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
        const stateErrors = []
        const state = {
          liked: false,
          coined: false,
          favoriteFolderIds: [],
          likeAvailable: false,
          coinAvailable: false,
          favoriteAvailable: false
        }
        await Promise.all([
          biliclient.isVideoLikedByBVID(video.bvid).then(value => {
            state.liked = !!value
            state.likeAvailable = true
          }).catch(error => stateErrors.push('点赞状态：' + (error && error.message ? error.message : '读取失败'))),
          biliclient.isVideoCoinedByBVID(video.bvid).then(value => {
            state.coined = !!value
            state.coinAvailable = true
          }).catch(error => stateErrors.push('投币状态：' + (error && error.message ? error.message : '读取失败'))),
          biliclient.getUserFavouriteFoldersWithVideoState(mid, detail.aid).then(data => {
            this.favoriteFolders = data.list
            state.favoriteFolderIds = data.list
              .filter(folder => Number(folder.fav_state) === 1)
              .map(folder => folder.id)
            state.favoriteAvailable = true
          }).catch(error => stateErrors.push('收藏状态：' + (error && error.message ? error.message : '读取失败')))
        ])
        if (generation !== this.actionGeneration) return
        this.videoActionState = state
        this.videoActionLoaded = true
        if (stateErrors.length) this.actionError = stateErrors.join('；')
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
      const state = {
        liked: this.videoActionState.liked,
        coined: this.videoActionState.coined,
        favoriteFolderIds: this.videoActionState.favoriteFolderIds.slice(),
        likeAvailable: false,
        coinAvailable: false,
        favoriteAvailable: false
      }
      const stateErrors = []
      await Promise.all([
        biliclient.isVideoLikedByBVID(bvid).then(value => {
          state.liked = !!value
          state.likeAvailable = true
        }).catch(error => stateErrors.push('点赞状态：' + (error && error.message ? error.message : '读取失败'))),
        biliclient.isVideoCoinedByBVID(bvid).then(value => {
          state.coined = !!value
          state.coinAvailable = true
        }).catch(error => stateErrors.push('投币状态：' + (error && error.message ? error.message : '读取失败'))),
        biliclient.getUserFavouriteFoldersWithVideoState(mid, aid).then(data => {
          this.favoriteFolders = data.list
          state.favoriteFolderIds = data.list
            .filter(folder => Number(folder.fav_state) === 1)
            .map(folder => folder.id)
          state.favoriteAvailable = true
        }).catch(error => stateErrors.push('收藏状态：' + (error && error.message ? error.message : '读取失败')))
      ])
      if (generation !== this.actionGeneration) return
      this.videoActionState = state
      if (stateErrors.length) this.actionError = stateErrors.join('；')
    },
    async RunVideoAction(action) {
      if (this.actionBusy || this.videoActionLoading || !this.videoActionLoaded || !this.videoDetail) return
      if (action === 'like' && !this.videoActionState.likeAvailable) return
      if (action === 'coin' && (!this.videoActionState.coinAvailable || this.videoActionState.coined)) return
      if (action === 'favorite' && !this.videoActionState.favoriteAvailable) return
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
      this.videoActionState = { liked: false, coined: false, favoriteFolderIds: [], likeAvailable: false, coinAvailable: false, favoriteAvailable: false }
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
      this.$emit('change-tab', 'dmlist')
    }
  }
}
</script>

<style lang="less">
@import '../../styles/hyper.less';
@import '../../styles/material.less';
.home-tab { width: 100%; height: 0; flex: 1; min-height: 0; flex-direction: column; font-family: "HarmonyOS Sans"; background-color: #000000; }
.video-page { height: 0; flex: 1; width: 100%; min-height: 0; flex-direction: column; padding: 8px 12px 10px; }
.video-layout { width: 100%; height: 0; flex: 1; flex-direction: row; min-height: 0; }
.video-content { flex: 1; width: 0; height: 100%; min-width: 0; min-height: 0; flex-direction: column; }
.video-scroll { width: 100%; height: 0; flex: 1; min-height: 0; flex-direction: column; }
.feed-toolbar { width: 100%; height: 36px; flex-direction: row; align-items: center; justify-content: space-between; padding: 0 4px; }
.feed-refresh { height: 32px; padding: 0 14px; border-radius: 16px; align-items: center; justify-content: center; background-color: #29202a; }
.feed-refresh-text { color: #ff7da8; font-size: 13px; font-weight: bold; }
.video-grid { width: 100%; flex-direction: column; }
.video-row { width: 100%; flex-direction: row; justify-content: space-between; margin-bottom: 8px; }
.video-card { width: 49%; height: 88px; flex-shrink: 0; padding: 8px; border-radius: 18px; background-color: #171717; flex-direction: row; align-items: center; }
.video-cover-wrap { width: 124px; height: 70px; flex-shrink: 0; position: relative; border-radius: 12px; overflow: hidden; background-color: #242424; }
.video-cover { width: 124px; height: 70px; object-fit: cover; }
.video-duration { position: absolute; right: 4px; bottom: 4px; padding: 2px 5px; border-radius: 6px; background-color: rgba(0,0,0,0.78); }
.video-duration-text { color: #ffffff; font-size: 10px; }
.video-copy { flex: 1; min-width: 0; height: 70px; margin-left: 9px; justify-content: space-between; }
.video-title { color: #f5f5f5; font-size: 13px; font-weight: bold; max-height: 34px; text-overflow: ellipsis; }
.video-owner { color: #ff9fbd; font-size: 11px; max-height: 16px; text-overflow: ellipsis; }
.video-meta { color: #999999; font-size: 10px; max-height: 14px; text-overflow: ellipsis; }
.offline-status { color: #ffb4ce; font-size: 12px; margin: 8px 4px; }
.video-detail-panel { width: 246px; margin-left: 10px; }
.video-panel-close { width: 30px; height: 30px; flex-shrink: 0; border-radius: 15px; align-items: center; justify-content: center; background-color: #353535; }
.video-panel-close-label { color: #ffffff; font-size: 20px; }
.detail-uploader-avatar { width: 58px; height: 58px; border-radius: 29px; margin: 8px 0; }
.detail-uploader-name { color: #ffffff; font-size: 16px; font-weight: bold; margin-bottom: 6px; }
.file-open-row-disabled { opacity: 0.55; }
</style>