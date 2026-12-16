<template>
  <div class="vdp-root">
    <div class="vdp-back-col">
      <div class="vdp-back-btn" @click="GoBack">
        <image class="vdp-back-icon" src="/assets/icons/back.png" />
      </div>
    </div>

    <div class="vdp-body">
      <div class="vdp-cover-col">
        <image class="vdp-cover" :src="CoverUrl(detail)" />
        <text class="vdp-title">{{ TitleText }}</text>
        <text class="vdp-hint" v-if="StatusText">{{ StatusText }}</text>
      </div>

      <div class="vdp-info-col">
        <div class="vdp-up-row">
          <image class="vdp-avatar" :src="AvatarUrl(detail && detail.owner ? detail.owner.face : '')" />
          <div class="vdp-up-text">
            <text class="vdp-up-name">{{ UpName }}</text>
            <text class="vdp-up-time">{{ PublishLabel }}</text>
          </div>
        </div>

        <div class="vdp-stats-row">
          <text class="vdp-stat">播放 {{ Count(detail && detail.stat ? detail.stat.view : 0) }}</text>
          <text class="vdp-stat">弹幕 {{ Count(detail && detail.stat ? detail.stat.danmaku : 0) }}</text>
          <text class="vdp-stat">收藏 {{ Count(detail && detail.stat ? detail.stat.favorite : 0) }}</text>
        </div>

        <text class="vdp-desc">{{ DescText }}</text>

        <div class="vdp-parts">
          <text class="vdp-parts-title">{{ PartsTitle }}</text>
          <div class="vdp-parts-clip">
            <scroller class="vdp-parts-scroll" :style="{flexDirection: 'row'}" scroll-direction="horizontal" show-scrollbar="false">
              <div class="vdp-parts-row">
                <div
                  v-for="(part, index) in pages"
                  :key="part.cid || index"
                  :class="selectedPage === index ? 'vdp-part-active' : 'vdp-part'"
                  @click="SelectPart(index)"
                >
                  <text :class="selectedPage === index ? 'vdp-part-no-active' : 'vdp-part-no'">{{ 'P' + (index + 1) }}</text>
                  <text class="vdp-part-name">{{ PartName(part, index) }}</text>
                </div>
              </div>
            </scroller>
          </div>
        </div>
      </div>
    </div>

    <div class="vdp-rail">
      <div class="vdp-rail-play" @click="PlaySelected">
        <image class="vdp-rail-play-icon" src="/assets/icons/play.png" />
      </div>
      <div :class="isFavorited ? 'vdp-rail-fav-on' : 'vdp-rail-fav'" @click="ToggleFavorite">
        <image class="vdp-rail-icon" src="/assets/icons/favorite.png" />
      </div>
      <div class="vdp-rail-share" @click="ShareVideo">
        <image class="vdp-rail-icon" src="/assets/icons/share.png" />
      </div>
      <div class="vdp-rail-more" @click="ToggleMorePanel">
        <image class="vdp-rail-icon" src="/assets/icons/more.png" />
      </div>
    </div>

    <div class="vdp-mask" v-if="moreOpen" @click="CloseMorePanel">
      <div class="vdp-sheet">
        <div class="vdp-sheet-head">
          <text class="vdp-sheet-title">{{ TitleText }}</text>
          <div class="vdp-sheet-close" @click="CloseMorePanel">
            <text class="vdp-sheet-close-label">关闭</text>
          </div>
        </div>
        <div class="vdp-sheet-row" @click="DoLike">
          <text class="vdp-sheet-label">{{ isLiked ? '取消点赞' : '点赞' }}</text>
        </div>
        <div class="vdp-sheet-row" @click="DoCoin">
          <text class="vdp-sheet-label">投币</text>
        </div>
        <div class="vdp-sheet-row" @click="Reload">
          <text class="vdp-sheet-label">刷新详情</text>
        </div>
      </div>
    </div>

    <div class="vdp-toast" v-if="toast">
      <text class="vdp-toast-text">{{ toast }}</text>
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
      favFolders: [],
      isFavorited: false,
      favoriteBusy: false,
      isLiked: false,
      moreOpen: false,
      toast: ''
    }
  },
  computed: {
    TitleText() {
      if (this.detail && this.detail.title) return String(this.detail.title)
      return this.initialTitle || '正在加载视频…'
    },
    UpName() {
      return this.detail && this.detail.owner && this.detail.owner.name
        ? String(this.detail.owner.name)
        : 'UP主'
    },
    PublishLabel() {
      const day = this.PublishDate(this.detail)
      return day ? '发布于 ' + day : ''
    },
    DescText() {
      return this.detail && this.detail.desc ? String(this.detail.desc) : '暂无简介'
    },
    PartsTitle() {
      return this.pages.length > 1 ? '选集 · ' + this.pages.length + ' P' : '选集'
    },
    StatusText() {
      if (this.error) return this.error
      if (this.loading && !this.detail) return '正在加载视频详情…'
      return ''
    }
  },
  methods: {
    onLoad(options) {
      this.applyOptions(options)
      this.ensureDetailLoaded()
    },
    onShow(options) {
      this.applyOptions(options)
      this.ensureDetailLoaded()
    },
    onNewOptions(options) {
      this.applyOptions(options)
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
          : [{ cid: detail.cid, part: '正片' }]
        this.selectedPage = 0
        this.LoadInteractionState()
      } catch (error) {
        this.error = error && error.message ? error.message : '加载视频详情失败'
      } finally {
        this.loading = false
      }
    },
    Mid() {
      return biliclient.accountInfo && biliclient.accountInfo.mid
        ? String(biliclient.accountInfo.mid)
        : ''
    },
    Aid(detail) {
      const value = detail && detail.aid
      return value ? String(value) : ''
    },
    HasCredential() {
      return !!(biliclient.sessData && biliclient.biliJct)
    },
    async LoadInteractionState() {
      const aid = this.Aid(this.detail)
      if (!this.HasCredential() || !aid) {
        this.favFolders = []
        this.isFavorited = false
        this.isLiked = false
        return
      }
      try {
        const payload = await biliclient.getUserFavouriteFoldersWithVideoState(this.Mid(), aid)
        const list = payload && Array.isArray(payload.list) ? payload.list : []
        this.favFolders = list
        this.isFavorited = list.some(folder => Number(folder.fav_state) === 1 || folder.favorited === true)
      } catch (error) {
        this.favFolders = []
        this.isFavorited = false
      }
      try {
        this.isLiked = await biliclient.isVideoLikedByBVID(this.bvid)
      } catch (error) {
        this.isLiked = false
      }
    },
    GoBack() {
      if (this.$page && typeof this.$page.finish === 'function') this.$page.finish()
      else $falcon.navTo('home')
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
      this.showToast('已选中 ' + this.PartName(part, this.selectedPage) + '，播放器尚未接入')
    },
    async ToggleFavorite() {
      if (this.favoriteBusy) return
      if (!this.detail) {
        this.showToast('视频详情尚未加载完成')
        return
      }
      const aid = this.Aid(this.detail)
      if (!aid || !this.HasCredential()) {
        this.showToast('需要登录后才能收藏')
        return
      }
      this.favoriteBusy = true
      try {
        if (!this.favFolders.length) await this.LoadInteractionState()
        if (!this.favFolders.length) throw new Error('没有可用的收藏夹')
        if (this.isFavorited) {
          const stored = this.favFolders.filter(folder => Number(folder.fav_state) === 1)
          const ids = (stored.length ? stored : this.favFolders).map(folder => folder.id)
          await biliclient.unstarVideoFromFavFolders(aid, ids)
          this.isFavorited = false
          this.showToast('已取消收藏')
        } else {
          const folder = this.favFolders[0]
          await biliclient.starVideoToFavFolders(aid, [folder.id])
          this.isFavorited = true
          this.showToast('已收藏到「' + (folder.title || '默认收藏夹') + '」')
        }
        this.LoadInteractionState()
      } catch (error) {
        this.showToast(error && error.message ? error.message : '收藏操作失败')
      } finally {
        this.favoriteBusy = false
      }
    },
    ShareVideo() {
      if (!this.bvid) {
        this.showToast('视频链接尚未就绪')
        return
      }
      this.showToast('链接 https://www.bilibili.com/video/' + this.bvid)
    },
    ToggleMorePanel() {
      if (!this.detail) {
        this.showToast('视频详情尚未加载完成')
        return
      }
      this.moreOpen = !this.moreOpen
    },
    CloseMorePanel() {
      this.moreOpen = false
    },
    async DoLike() {
      this.moreOpen = false
      if (!this.HasCredential()) {
        this.showToast('需要登录后才能点赞')
        return
      }
      try {
        await biliclient.LikeVideo(this.bvid, this.isLiked ? 2 : 1)
        this.isLiked = !this.isLiked
        this.showToast(this.isLiked ? '已点赞' : '已取消点赞')
      } catch (error) {
        this.showToast(error && error.message ? error.message : '点赞操作失败')
      }
    },
    async DoCoin() {
      this.moreOpen = false
      if (!this.HasCredential()) {
        this.showToast('需要登录后才能投币')
        return
      }
      try {
        await biliclient.CoinVideo(this.bvid, 1)
        this.showToast('已投 1 枚币')
      } catch (error) {
        this.showToast(error && error.message ? error.message : '投币失败')
      }
    },
    Reload() {
      this.moreOpen = false
      this.LoadDetail()
    },
    PartName(part, index) {
      const name = part && part.part ? String(part.part) : ''
      return name || ('第 ' + (index + 1) + ' 部分')
    },
    CoverUrl(detail) {
      const value = detail && detail.pic ? String(detail.pic) : ''
      if (!value) return '/assets/fullgray.png'
      return value.indexOf('//') === 0 ? 'https:' + value : value
    },
    AvatarUrl(value) {
      if (!value) return '/assets/fullgray.png'
      const url = String(value)
      return url.indexOf('//') === 0 ? 'https:' + url : url
    },
    PublishDate(detail) {
      const value = detail && (detail.pubdate || detail.pub_date)
      if (!value) return ''
      const date = new Date(Number(value) * 1000)
      if (isNaN(date.getTime())) return ''
      return date.getFullYear() + '-' + ('0' + (date.getMonth() + 1)).slice(-2) + '-' + ('0' + date.getDate()).slice(-2)
    },
    Count(value) {
      const count = Math.max(0, parseInt(value, 10) || 0)
      if (count >= 100000000) return (count / 100000000).toFixed(1) + '亿'
      return count >= 10000 ? (count / 10000).toFixed(1) + '万' : String(count)
    },
    showToast(message) {
      this.toast = message
      this.$page.setTimeout(() => { this.toast = '' }, 2600)
    }
  }
}
</script>

<style lang="less">
// 视频详情页 —— 按 Figma「视频详情页 - 完整版」#12:21 还原（X5 横屏 800×254）。
// 设计栅格：页面左右内边距 10；左栏 80 / 封面列 233 / 信息列 387 / 右栏 80。
// Weex 只认单类选择器，故每个状态类自带完整尺寸与文字颜色，不写继承与复合选择器。
.vdp-root {
  width: 100%;
  height: 100%;
  flex-direction: row;
  align-items: stretch;
  padding-left: 10px;
  padding-right: 10px;
  background-color: #000000;
  font-family: "HarmonyOS Sans";
  position: relative;
}

/* 返回区 #12:22：列内边距 10，按钮 60×60、圆角 20、白色 15% 底 */
.vdp-back-col {
  width: 80px;
  height: 100%;
  flex-shrink: 0;
  padding-top: 10px;
  flex-direction: column;
  align-items: center;
}
.vdp-back-btn {
  width: 60px;
  height: 60px;
  border-radius: 20px;
  background-color: rgba(255, 255, 255, 0.15);
  align-items: center;
  justify-content: center;
}
.vdp-back-icon { width: 30px; height: 30px; object-fit: contain; }

.vdp-body {
  flex: 1;
  width: 0;
  min-width: 0;
  height: 100%;
  flex-direction: row;
  align-items: center;
}

/* 封面列 #12:26：233 宽，内容垂直居中 */
.vdp-cover-col {
  width: 233px;
  height: 100%;
  flex-shrink: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.vdp-cover {
  width: 213px;
  height: 120px;
  border-radius: 10px;
  object-fit: cover;
  background-color: #1F2126;
}
.vdp-title {
  width: 213px;
  height: 48px;
  color: #FFFFFF;
  font-size: 20px;
  line-height: 24px;
  lines: 2;
  text-overflow: ellipsis;
}
.vdp-hint {
  width: 213px;
  height: 28px;
  color: #FF9B9B;
  font-size: 11px;
  line-height: 14px;
  lines: 2;
  text-overflow: ellipsis;
}

/* 信息列 #12:29：左边距 12；行间距按设计稿 y 坐标 12 / 65 / 94 / 145 推算 */
.vdp-info-col {
  flex: 1;
  width: 0;
  min-width: 0;
  height: 100%;
  padding-left: 12px;
  padding-right: 8px;
  padding-top: 12px;
  flex-direction: column;
}
.vdp-up-row {
  width: 100%;
  height: 42px;
  flex-shrink: 0;
  flex-direction: row;
  align-items: center;
}
.vdp-avatar {
  width: 42px;
  height: 42px;
  border-radius: 21px;
  flex-shrink: 0;
  background-color: #FFFFFF;
}
.vdp-up-text {
  flex: 1;
  width: 0;
  min-width: 0;
  margin-left: 10px;
  height: 38px;
  flex-direction: column;
  justify-content: center;
}
.vdp-up-name {
  width: 100%;
  height: 22px;
  color: #FFFFFF;
  font-size: 15px;
  lines: 1;
  text-overflow: ellipsis;
}
.vdp-up-time {
  width: 100%;
  height: 16px;
  color: #9499A3;
  font-size: 11px;
  lines: 1;
  text-overflow: ellipsis;
}
.vdp-stats-row {
  width: 100%;
  height: 18px;
  flex-shrink: 0;
  margin-top: 11px;
  flex-direction: row;
  align-items: center;
}
.vdp-stat {
  color: #B8BDC7;
  font-size: 12px;
  margin-right: 14px;
}
.vdp-desc {
  width: 100%;
  height: 38px;
  flex-shrink: 0;
  margin-top: 11px;
  color: #D1D4DB;
  font-size: 12px;
  line-height: 19px;
  lines: 2;
  text-overflow: ellipsis;
}

/* 选集 #18:13：标题 18 高，卡片 108×56、卡片间距 11，横向滚动 */
.vdp-parts {
  width: 100%;
  flex: 1;
  min-height: 0;
  margin-top: 13px;
  flex-direction: column;
}
.vdp-parts-title {
  width: 100%;
  height: 18px;
  flex-shrink: 0;
  color: #FFFFFF;
  font-size: 13px;
}
.vdp-parts-clip {
  width: 100%;
  height: 60px;
  flex-shrink: 0;
  flex-direction: row;
}
.vdp-parts-scroll {
  width: 0;
  flex: 1;
  height: 56px;
}
.vdp-parts-row {
  height: 56px;
  flex-direction: row;
  align-items: flex-start;
}
.vdp-part {
  width: 108px;
  height: 56px;
  flex-shrink: 0;
  margin-right: 11px;
  padding-top: 8px;
  padding-bottom: 6px;
  padding-left: 9px;
  padding-right: 9px;
  border-radius: 8px;
  background-color: #1F2126;
  flex-direction: column;
}
.vdp-part-active {
  width: 108px;
  height: 56px;
  flex-shrink: 0;
  margin-right: 11px;
  padding-top: 8px;
  padding-bottom: 6px;
  padding-left: 9px;
  padding-right: 9px;
  border-radius: 8px;
  border-width: 1px;
  border-color: #73ADFF;
  background-color: #2E4057;
  flex-direction: column;
}
.vdp-part-no {
  width: 88px;
  height: 16px;
  color: #C7C9D1;
  font-size: 12px;
  lines: 1;
  text-overflow: ellipsis;
}
.vdp-part-no-active {
  width: 88px;
  height: 16px;
  color: #A6C9FF;
  font-size: 12px;
  lines: 1;
  text-overflow: ellipsis;
}
.vdp-part-name {
  width: 90px;
  height: 15px;
  margin-top: 5px;
  color: #B2B8C2;
  font-size: 10px;
  lines: 1;
  text-overflow: ellipsis;
}

/* 右栏 #12:30：宽 80；按钮中心对齐设计稿 y=40 / 111.5 / 170 / 222 */
.vdp-rail {
  width: 80px;
  height: 100%;
  flex-shrink: 0;
  flex-direction: column;
  align-items: center;
}
.vdp-rail-play {
  width: 60px;
  height: 60px;
  margin-top: 10px;
  flex-shrink: 0;
  border-radius: 18px;
  background-color: #385C8C;
  align-items: center;
  justify-content: center;
}
.vdp-rail-play-icon { width: 30px; height: 30px; object-fit: contain; }
.vdp-rail-fav {
  width: 44px;
  height: 44px;
  margin-top: 20px;
  flex-shrink: 0;
  border-radius: 22px;
  align-items: center;
  justify-content: center;
}
.vdp-rail-fav-on {
  width: 44px;
  height: 44px;
  margin-top: 20px;
  flex-shrink: 0;
  border-radius: 22px;
  background-color: rgba(255, 125, 168, 0.22);
  align-items: center;
  justify-content: center;
}
.vdp-rail-share {
  width: 44px;
  height: 44px;
  margin-top: 15px;
  flex-shrink: 0;
  border-radius: 22px;
  align-items: center;
  justify-content: center;
}
.vdp-rail-more {
  width: 44px;
  height: 44px;
  margin-top: 8px;
  flex-shrink: 0;
  border-radius: 22px;
  align-items: center;
  justify-content: center;
}
.vdp-rail-icon { width: 24px; height: 24px; object-fit: contain; }

/* 更多操作面板（设计稿未画，沿用同页暗色卡片语言，贴在右栏下方） */
.vdp-mask {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background-color: rgba(0, 0, 0, 0.45);
  align-items: flex-end;
  justify-content: flex-end;
}
.vdp-sheet {
  width: 250px;
  margin-right: 10px;
  margin-bottom: 8px;
  padding: 10px;
  border-radius: 16px;
  background-color: #1F2126;
  flex-direction: column;
}
.vdp-sheet-head {
  width: 100%;
  height: 18px;
  flex-shrink: 0;
  flex-direction: row;
  align-items: center;
}
.vdp-sheet-title {
  flex: 1;
  width: 0;
  min-width: 0;
  height: 18px;
  color: #B2B8C2;
  font-size: 11px;
  lines: 1;
  text-overflow: ellipsis;
}
.vdp-sheet-close {
  width: 44px;
  height: 18px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
}
.vdp-sheet-close-label {
  color: #B2B8C2;
  font-size: 11px;
}
.vdp-sheet-row {
  width: 100%;
  height: 40px;
  margin-top: 8px;
  border-radius: 10px;
  background-color: #2A2D33;
  align-items: center;
  justify-content: center;
}
.vdp-sheet-label {
  color: #FFFFFF;
  font-size: 13px;
}

.vdp-toast {
  position: absolute;
  left: 20%;
  right: 20%;
  bottom: 8px;
  padding: 7px 12px;
  border-radius: 12px;
  background-color: rgba(255, 255, 255, 0.15);
  align-items: center;
}
.vdp-toast-text {
  color: #FFFFFF;
  font-size: 11px;
  text-align: center;
}
</style>
