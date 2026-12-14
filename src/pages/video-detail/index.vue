<template>
  <div class="video-detail-page">
    <div class="detail-back" @click="$page.finish()">
      <image class="back-icon" src="/assets/icons/back.png" />
    </div>

    <div class="detail-content">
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
            <text class="creator-time">{{ PublishTime(detail) ? '发布于 ' + PublishTime(detail) : '' }}</text>
          </div>
        </div>

        <div class="stats-row">
          <text class="stats-text">播放 {{ Count(detail && detail.stat ? detail.stat.view : 0) }}</text>
          <text class="stats-text">弹幕 {{ Count(detail && detail.stat ? detail.stat.danmaku : 0) }}</text>
          <text class="stats-text">收藏 {{ Count(detail && detail.stat ? detail.stat.favorite : 0) }}</text>
        </div>

        <text class="description">{{ detail && detail.desc ? detail.desc : '暂无简介' }}</text>

        <div class="parts-section">
          <div class="section-heading-row">
            <text class="section-title">选集</text>
            <text class="section-subtitle">{{ pages.length }} P</text>
          </div>
          <scroller class="parts-scroll" scroll-y="true" show-scrollbar="false">
            <div class="parts-list">
              <div
                v-for="(part, index) in pages"
                :key="part.cid || index"
                :class="selectedPage === index ? 'part-card part-card-active' : 'part-card'"
                @click="SelectPart(index)"
              >
                <text :class="selectedPage === index ? 'part-number part-number-active' : 'part-number'">P{{ index + 1 }}</text>
                <text class="part-title">{{ part.part || ('第 ' + (index + 1) + ' 部分') }}</text>
              </div>
            </div>
          </scroller>
        </div>
      </div>
    </div>

    <div class="detail-actions">
      <div class="action-primary" @click="PlaySelected">
        <image class="action-primary-icon" src="/assets/icons/play.png" />
        <text class="action-primary-label">播放</text>
      </div>
      <div class="action-item" @click="ToggleFavorite">
        <image class="action-icon" src="/assets/icons/favorite.png" />
        <text class="action-label">收藏</text>
      </div>
      <div class="action-item" @click="OpenComments">
        <image class="action-icon" src="/assets/icons/comment.png" />
        <text class="action-label">评论</text>
      </div>
      <div class="action-item" @click="ShowMore">
        <image class="action-icon" src="/assets/icons/more.png" />
        <text class="action-label">更多</text>
      </div>
    </div>

    <div class="detail-toast" v-if="toast">
      <text class="toast-label">{{ toast }}</text>
    </div>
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
    OpenComments() {
      this.showToast('评论页面后续接入')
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

.video-detail-page {
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 10px;
  flex-direction: row;
  align-items: stretch;
  background-color: #000000;
  font-family: "HarmonyOS Sans";
}
.detail-back {
  width: 60px;
  height: 60px;
  flex-shrink: 0;
  margin-right: 10px;
  border-radius: 20px;
  background-color: #ffffff26;
  align-items: center;
  justify-content: center;
}
.back-icon { width: 24px; height: 24px; }
.detail-content {
  flex: 1;
  min-width: 0;
  min-height: 0;
  height: 100%;
  flex-direction: row;
  align-items: center;
}
.detail-left {
  width: 233px;
  height: 100%;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  flex-direction: column;
}
.detail-cover {
  width: 213px;
  height: 120px;
  border-radius: 10px;
  background-color: #1f2126;
  object-fit: cover;
}
.detail-title {
  width: 213px;
  height: 48px;
  margin-top: 4px;
  color: #ffffff;
  font-size: 20px;
  text-overflow: ellipsis;
}
.detail-error {
  width: 213px;
  color: #ff9b9b;
  font-size: 10px;
  margin-top: 2px;
}
.detail-main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  height: 100%;
  padding: 10px 8px 4px 12px;
  flex-direction: column;
}
.creator-row {
  width: 100%;
  height: 42px;
  flex-shrink: 0;
  flex-direction: row;
  align-items: center;
}
.creator-avatar {
  width: 42px;
  height: 42px;
  border-radius: 21px;
  background-color: #252525;
}
.creator-copy {
  flex: 1;
  min-width: 0;
  margin-left: 10px;
  flex-direction: column;
  justify-content: center;
}
.creator-name { color: #ffffff; font-size: 15px; }
.creator-time { color: #9499a3; font-size: 11px; margin-top: 2px; }
.stats-row {
  width: 100%;
  height: 27px;
  flex-shrink: 0;
  margin-top: 2px;
  flex-direction: row;
  align-items: center;
}
.stats-text { color: #b8bdc7; font-size: 12px; margin-right: 16px; }
.description {
  width: 100%;
  height: 43px;
  flex-shrink: 0;
  color: #d1d4db;
  font-size: 12px;
  text-overflow: ellipsis;
}
.parts-section {
  flex: 1;
  min-height: 0;
  width: 100%;
  margin-top: 4px;
  flex-direction: column;
}
.section-heading-row {
  width: 100%;
  height: 23px;
  flex-shrink: 0;
  flex-direction: row;
  align-items: center;
}
.section-title { color: #ffffff; font-size: 13px; }
.section-subtitle { color: #888888; font-size: 10px; margin-left: 6px; }
.parts-scroll { flex: 1; min-height: 0; width: 100%; }
.parts-list {
  width: 100%;
  flex-direction: row;
  flex-wrap: wrap;
  align-items: flex-start;
}
.part-card {
  width: 108px;
  height: 56px;
  flex-shrink: 0;
  margin: 0 11px 8px 0;
  padding: 7px 9px;
  border-radius: 8px;
  background-color: #1f2126;
  flex-direction: column;
}
.part-card-active {
  background-color: #2e4057;
  border: 1px solid #73adff;
}
.part-number { color: #c7c9d1; font-size: 12px; }
.part-number-active { color: #a6c9ff; }
.part-title {
  width: 90px;
  color: #b2b8c2;
  font-size: 10px;
  margin-top: 5px;
  text-overflow: ellipsis;
}
.detail-actions {
  width: 80px;
  height: 100%;
  flex-shrink: 0;
  align-items: center;
  flex-direction: column;
  padding-top: 10px;
}
.action-primary {
  width: 60px;
  height: 60px;
  flex-shrink: 0;
  border-radius: 18px;
  background-color: #385c8c;
  align-items: center;
  justify-content: center;
}
.action-primary-icon { width: 22px; height: 22px; margin-bottom: 3px; }
.action-primary-label { color: #ffffff; font-size: 12px; font-weight: bold; }
.action-item {
  width: 60px;
  height: 38px;
  flex-shrink: 0;
  margin-top: 12px;
  align-items: center;
  justify-content: center;
}
.action-icon { width: 20px; height: 20px; margin-bottom: 2px; }
.action-label { color: #dce4f0; font-size: 11px; }
.detail-toast {
  position: absolute;
  left: 260px;
  bottom: 8px;
  padding: 6px 10px;
  border-radius: 8px;
  background-color: #252525;
}
.toast-label { color: #ffffff; font-size: 11px; }
</style>
