<template>
  <div class="page">
    <div class="page-header">
      <text class="page-title">动态</text>
      <div class="refresh-button" @click="LoadDynamics">
        <text class="refresh-text">{{ loading ? '加载中…' : '刷新' }}</text>
      </div>
    </div>

    <scroll class="dynamic-scroll" scroll-y="true">
      <div class="state-panel" v-if="loading && items.length === 0">
        <text class="state-text">正在加载关注动态…</text>
      </div>
      <div class="state-panel" v-else-if="error && items.length === 0">
        <text class="state-text">{{ error }}</text>
        <div class="retry-button" @click="LoadDynamics">
          <text class="retry-text">重试</text>
        </div>
      </div>
      <div class="state-panel" v-else-if="items.length === 0">
        <text class="state-text">暂时没有可显示的动态</text>
      </div>

      <div class="dynamic-list" v-else>
        <div class="dynamic-card" v-for="(item, index) in items" :key="item.id_str || item.id || index">
          <div class="author-row">
            <image class="author-face" :src="AuthorFace(item)" />
            <div class="author-info">
              <text class="author-name">{{ AuthorName(item) }}</text>
              <text class="author-action">{{ AuthorAction(item) }}</text>
            </div>
            <text class="publish-time">{{ PublishTime(item) }}</text>
          </div>
          <text class="dynamic-text" v-if="DynamicText(item)">{{ DynamicText(item) }}</text>
          <image class="dynamic-image" v-if="DynamicImage(item)" :src="DynamicImage(item)" />
        </div>
        <div class="list-footer">
          <text class="footer-text" v-if="loading">正在更新…</text>
          <text class="footer-text" v-else-if="error">{{ error }}</text>
        </div>
      </div>
    </scroll>

    <BottomNav active="dynamic" />
  </div>
</template>

<script>
import biliclient from '../../bilibiliclient/index.js'
import BottomNav from '../../components/BottomNav.vue'

export default {
  name: 'dynamic',
  components: { BottomNav },
  data() {
    return {
      items: [],
      loading: false,
      loaded: false,
      error: ''
    }
  },
  methods: {
    onShow() {
      if (!this.loaded) this.LoadDynamics()
    },
    async LoadDynamics() {
      if (this.loading) return
      this.loading = true
      this.error = ''
      try {
        if (!biliclient.accountInfo) {
          const valid = await biliclient.updateAccountInfo()
          if (!valid) {
            $falcon.navTo('index')
            return
          }
        }
        this.items = await biliclient.getDynamicList()
        this.loaded = true
      } catch (error) {
        this.error = error && error.message ? error.message : '加载动态失败'
      } finally {
        this.loading = false
      }
    },
    AuthorFace(item) {
      const author = item && item.modules && item.modules.module_author
      return author && author.face ? author.face + '@75w_75h' : '/assets/fullgray.png'
    },
    AuthorName(item) {
      const author = item && item.modules && item.modules.module_author
      return author && author.name ? author.name : '动态作者'
    },
    AuthorAction(item) {
      const author = item && item.modules && item.modules.module_author
      if (author && author.pub_action) return author.pub_action
      const labels = {
        DYNAMIC_TYPE_AV: '投稿了视频',
        DYNAMIC_TYPE_DRAW: '发布了图文动态',
        DYNAMIC_TYPE_WORD: '发布了文字动态',
        DYNAMIC_TYPE_ARTICLE: '投稿了专栏',
        DYNAMIC_TYPE_FORWARD: '转发了动态'
      }
      return labels[item && item.type] || '发布了动态'
    },
    PublishTime(item) {
      const author = item && item.modules && item.modules.module_author
      return author && author.pub_time ? author.pub_time : ''
    },
    DynamicText(item) {
      const dynamic = item && item.modules && item.modules.module_dynamic
      if (!dynamic) return ''
      if (dynamic.desc && dynamic.desc.text) return dynamic.desc.text
      const major = dynamic.major || {}
      if (major.archive && major.archive.title) return major.archive.title
      if (major.pgc && major.pgc.title) return major.pgc.title
      if (major.article && major.article.title) return major.article.title
      return ''
    },
    DynamicImage(item) {
      const dynamic = item && item.modules && item.modules.module_dynamic
      const major = dynamic && dynamic.major
      if (!major) return ''
      if (major.draw && major.draw.items && major.draw.items.length) {
        return major.draw.items[0].src || ''
      }
      if (major.archive && major.archive.cover) return major.archive.cover
      if (major.pgc && major.pgc.cover) return major.pgc.cover
      if (major.article && major.article.covers && major.article.covers.length) {
        return major.article.covers[0]
      }
      return ''
    }
  }
}
</script>

<style lang="less">
@import '../../styles/hyper.less';

.page-header {
  width: 100%;
  height: 54px;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
}

.page-title {
  font-size: 21px;
  font-weight: 600;
  color: #ffffff;
}

.refresh-button {
  padding: 8px 12px;
}

.refresh-text {
  font-size: 15px;
  color: #ff7da8;
}

.dynamic-scroll {
  width: 100%;
  flex: 1;
}

.state-panel {
  width: 100%;
  min-height: 120px;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.state-text {
  font-size: 15px;
  color: #aaaaaa;
  text-align: center;
}

.retry-button {
  margin-top: 12px;
  padding: 8px 16px;
  border-radius: 6px;
  background-color: #ff7da8;
}

.retry-text {
  font-size: 14px;
  color: #ffffff;
}

.dynamic-list {
  width: 100%;
  padding: 0 12px;
}

.dynamic-card {
  width: 100%;
  margin-top: 10px;
  padding: 12px;
  border-radius: 10px;
  background-color: #191919;
}

.author-row {
  width: 100%;
  flex-direction: row;
  align-items: center;
}

.author-face {
  width: 38px;
  height: 38px;
  border-radius: 19px;
}

.author-info {
  flex: 1;
  margin-left: 9px;
}

.author-name {
  font-size: 15px;
  font-weight: 600;
  color: #ffffff;
}

.author-action {
  margin-top: 3px;
  font-size: 12px;
  color: #aaaaaa;
}

.publish-time {
  font-size: 11px;
  color: #777777;
}

.dynamic-text {
  margin-top: 10px;
  font-size: 14px;
  color: #eeeeee;
}

.dynamic-image {
  width: 100%;
  height: 120px;
  margin-top: 8px;
  border-radius: 6px;
  object-fit: cover;
}

.list-footer {
  width: 100%;
  min-height: 34px;
  align-items: center;
  justify-content: center;
}

.footer-text {
  font-size: 12px;
  color: #999999;
}
</style>
