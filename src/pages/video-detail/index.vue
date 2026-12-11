<template>
  <div class="video-detail-page">
    <div class="detail-back" @click="$page.finish()"><text class="back-label">返回</text></div>

    <div class="detail-left">
      <image class="detail-cover" :src="CoverUrl(detail)" />
      <text class="detail-title">{{ detail ? detail.title : (initialTitle || '正在加载视频…') }}</text>
      <text class="detail-error" v-if="error">{{ error }}</text>
    </div>

    <div class="detail-main">
      <div class="creator-row">
        <image class="creator-avatar" :src="AvatarUrl(detail && detail.owner ? detail.owner.face : '')" />
        <div class="creator-copy">
          <text class="creator-name">{{ detail && detail.owner ? detail.owner.name : 'UP主' }}</text>
          <text class="creator-time">{{ PublishTime(detail) }}</text>
        </div>
      </div>

      <div class="stats-row">
        <text class="stats-text">播放 {{ Count(detail && detail.stat ? detail.stat.view : 0) }}</text>
        <text class="stats-text">弹幕 {{ Count(detail && detail.stat ? detail.stat.danmaku : 0) }}</text>
        <text class="stats-text">收藏 {{ Count(detail && detail.stat ? detail.stat.favorite : 0) }}</text>
      </div>

      <scroller class="detail-scroll" scroll-y="true" show-scrollbar="false" v-if="!showComments">
        <text class="description">{{ detail && detail.desc ? detail.desc : '暂无简介' }}</text>
        <div class="section-heading-row"><text class="section-title">选集</text><text class="section-subtitle">{{ pages.length }} P</text></div>
        <div class="parts-list">
          <div v-for="(part, index) in pages" :key="part.cid || index"
            :class="selectedPage === index ? 'part-card part-card-active' : 'part-card'"
            @click="SelectPart(index)">
            <text class="part-number">P{{ index + 1 }}</text>
            <text class="part-title">{{ part.part || ('第 ' + (index + 1) + ' 部分') }}</text>
            <text class="part-duration">{{ Duration(part.duration) }}</text>
          </div>
        </div>
      </scroller>

      <scroller class="detail-scroll comments-scroll" scroll-y="true" show-scrollbar="false" v-else>
        <text class="section-title">评论区</text>
        <text class="comment-status" v-if="commentsLoading">正在加载评论…</text>
        <text class="comment-status" v-else-if="commentsError">{{ commentsError }}</text>
        <text class="comment-status" v-else-if="comments.length === 0">暂时没有评论</text>
        <div class="comment-row" v-for="item in comments" :key="item.rpid">
          <image class="comment-avatar" :src="AvatarUrl(item.member && item.member.avatar)" />
          <div class="comment-content">
            <text class="comment-user">{{ item.member ? item.member.uname : '用户' }}</text>
            <text class="comment-message">{{ item.content ? item.content.message : '' }}</text>
            <text class="comment-meta">{{ Count(item.like) }} 赞</text>
          </div>
        </div>
      </scroller>
    </div>

    <div class="detail-actions">
      <div class="action-primary" @click="PlaySelected"><text class="action-primary-label">播放</text></div>
      <div class="action-item" @click="ToggleComments"><text class="action-label">{{ showComments ? '详情' : '评论' }}</text></div>
      <div class="action-item" @click="ToggleFavorite"><text class="action-label">收藏</text></div>
      <div class="action-item" @click="ShowMore"><text class="action-label">更多</text></div>
    </div>

    <div class="detail-toast" v-if="toast"><text class="toast-label">{{ toast }}</text></div>
  </div>
</template>

<script>
import biliclient from '../../bilibiliclient/index.js'

export default {
  name: 'VideoDetailPage',
  data() {
    return {
      bvid: '',
      initialTitle: '',
      detail: null,
      pages: [],
      selectedPage: 0,
      comments: [],
      commentsLoading: false,
      commentsLoaded: false,
      commentsError: '',
      showComments: false,
      loading: false,
      error: '',
      toast: ''
    }
  },
  methods: {
    onLoad(options) {
      this.applyOptions(options)
      this.ensureDetailLoaded()
    },
    onShow() {
      this.applyOptions()
      this.ensureDetailLoaded()
    },
    applyOptions(options) {
      const opts = options || (this.$page && this.$page.options) || {}
      if (opts.bvid) this.bvid = String(opts.bvid)
      if (opts.title) this.initialTitle = String(opts.title)
    },
    ensureDetailLoaded() {
      if (!this.bvid) {
        this.error = '缺少视频编号'
        return
      }
      if (!this.detail && !this.loading) this.LoadDetail()
    },
    async LoadDetail() {
      if (this.loading || !this.bvid) return
      this.loading = true
      this.error = ''
      try {
        const detail = await biliclient.getVideoInfoByBVID(this.bvid)
        this.detail = detail
        this.pages = Array.isArray(detail.pages) && detail.pages.length
          ? detail.pages
          : [{ cid: detail.cid, part: '正片', duration: detail.duration }]
        this.selectedPage = 0
      } catch (error) {
        this.error = error && error.message ? error.message : '加载视频详情失败'
      } finally {
        this.loading = false
      }
    },
    async ToggleComments() {
      this.showComments = !this.showComments
      if (!this.showComments || this.commentsLoaded || this.commentsLoading) return
      if (!this.detail || !this.detail.aid) {
        this.commentsError = '视频信息尚未加载完成'
        return
      }
      this.commentsLoading = true
      this.commentsError = ''
      try {
        const result = await biliclient.getVideoComments(this.detail.aid, 1, 20)
        this.comments = result.replies
        this.commentsLoaded = true
      } catch (error) {
        this.commentsError = error && error.message ? error.message : '加载评论失败'
      } finally {
        this.commentsLoading = false
      }
    },
    SelectPart(index) {
      if (index < 0 || index >= this.pages.length) return
      this.selectedPage = index
    },
    PlaySelected() {
      const part = this.pages[this.selectedPage]
      if (!this.detail || !part) {
        this.showToast('视频详情尚未加载完成')
        return
      }
      this.showToast('已选择 ' + (part.part || ('P' + (this.selectedPage + 1))) + '，播放器接口下一步接入')
    },
    ToggleFavorite() {
      this.showToast('收藏操作将在详情页功能完善阶段接入')
    },
    ShowMore() {
      this.showToast('更多操作后续接入')
    },
    CoverUrl(detail) {
      const value = detail && detail.pic ? String(detail.pic) : ''
      if (!value) return '/assets/fullgray.png'
      return value.indexOf('//') === 0 ? 'https:' + value : value
    },
    AvatarUrl(value) {
      if (!value) return '/assets/fullgray.png'
      return String(value).indexOf('//') === 0 ? 'https:' + value : value
    },
    PublishTime(detail) {
      const value = detail && detail.pubdate
      if (!value) return ''
      const date = new Date(Number(value) * 1000)
      if (isNaN(date.getTime())) return ''
      return date.getFullYear() + '-' + ('0' + (date.getMonth() + 1)).slice(-2) + '-' + ('0' + date.getDate()).slice(-2)
    },
    Count(value) {
      const count = Math.max(0, parseInt(value, 10) || 0)
      return count >= 10000 ? (count / 10000).toFixed(1) + '万' : String(count)
    },
    Duration(value) {
      const seconds = Math.max(0, parseInt(value, 10) || 0)
      const minutes = Math.floor(seconds / 60)
      const remainder = seconds % 60
      return minutes + ':' + (remainder < 10 ? '0' : '') + remainder
    },
    showToast(message) {
      this.toast = message
      this.$page.setTimeout(() => { this.toast = '' }, 2400)
    }
  }
}
</script>

<style lang="less">
@import '../../styles/hyper.less';
@import '../../styles/material.less';
.video-detail-page { width: 100%; height: 100%; min-height: 0; flex-direction: row; align-items: stretch; background-color: #000000; padding: 10px; font-family: "HarmonyOS Sans"; }
.detail-back { width: 60px; height: 60px; flex-shrink: 0; margin-right: 10px; border-radius: 18px; background-color: #242424; align-items: center; justify-content: center; }
.back-label { color: #ffffff; font-size: 18px; }
.detail-left { width: 233px; height: 100%; flex-shrink: 0; flex-direction: column; }
.detail-cover { width: 213px; height: 120px; border-radius: 10px; background-color: #202124; object-fit: cover; }
.detail-title { width: 213px; max-height: 70px; margin-top: 8px; color: #ffffff; font-size: 18px; font-weight: bold; text-overflow: ellipsis; }
.detail-error { color: #ff9b9b; font-size: 10px; }
.detail-main { width: 0; flex: 1; min-width: 0; min-height: 0; margin-left: 0; padding: 2px 10px 0 0; flex-direction: column; }
.creator-row { width: 100%; height: 44px; flex-shrink: 0; flex-direction: row; align-items: center; }
.creator-avatar { width: 30px; height: 30px; border-radius: 15px; background-color: #252525; }
.creator-copy { margin-left: 8px; flex: 1; flex-direction: column; }
.creator-name { color: #ffffff; font-size: 14px; font-weight: bold; }
.creator-time { color: #8d8d8d; font-size: 10px; margin-top: 2px; }
.stats-row { width: 100%; height: 24px; flex-shrink: 0; flex-direction: row; align-items: center; }
.stats-text { color: #b7b7b7; font-size: 10px; margin-right: 12px; }
.detail-scroll { width: 0; flex: 1; min-height: 0; flex-direction: column; }
.description { color: #c8c8c8; font-size: 11px; max-height: 46px; margin: 5px 0 8px; text-overflow: ellipsis; }
.section-heading-row { width: 100%; flex-direction: row; align-items: baseline; margin: 4px 0 8px; }
.section-title { color: #ffffff; font-size: 13px; font-weight: bold; }
.section-subtitle { color: #888888; font-size: 10px; margin-left: 6px; }
.parts-list { width: 100%; flex-direction: row; flex-wrap: wrap; }
.part-card { width: 112px; height: 54px; flex-shrink: 0; margin: 0 8px 7px 0; padding: 7px; border-radius: 8px; background-color: #1d1f23; flex-direction: column; }
.part-card-active { background-color: #2d4057; border: 1px solid #76aaff; }
.part-number { color: #b8cce8; font-size: 11px; }
.part-title { color: #eeeeee; font-size: 10px; max-height: 15px; text-overflow: ellipsis; margin-top: 2px; }
.part-duration { color: #888888; font-size: 9px; }
.detail-actions { width: 70px; flex-shrink: 0; align-items: center; flex-direction: column; }
.action-primary { width: 54px; height: 54px; margin: 0 0 8px; border-radius: 16px; background-color: #385f91; align-items: center; justify-content: center; }
.action-primary-label { color: #ffffff; font-size: 13px; font-weight: bold; }
.action-item { width: 54px; height: 42px; margin-top: 6px; align-items: center; justify-content: center; }
.action-label { color: #ffffff; font-size: 12px; }
.comments-scroll { padding-top: 2px; }
.comment-status { color: #9a9a9a; font-size: 11px; margin: 6px 0; }
.comment-row { width: 100%; flex-direction: row; margin-bottom: 9px; }
.comment-avatar { width: 25px; height: 25px; border-radius: 13px; flex-shrink: 0; }
.comment-content { flex: 1; min-width: 0; margin-left: 7px; flex-direction: column; }
.comment-user { color: #aeb8c6; font-size: 10px; }
.comment-message { color: #eeeeee; font-size: 11px; margin-top: 2px; }
.comment-meta { color: #777777; font-size: 9px; margin-top: 2px; }
.detail-toast { position: absolute; left: 260px; bottom: 8px; padding: 6px 10px; border-radius: 8px; background-color: #252525; }
.toast-label { color: #ffffff; font-size: 11px; }
</style>
