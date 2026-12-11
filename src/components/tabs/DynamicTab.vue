<template>
  <div class="dynamic-tab">

    <div class="page-body dynamic-body">
      <div class="local-status" v-if="loading && items.length === 0"><text class="empty-text">正在加载关注动态…</text></div>
      <div class="local-status" v-else-if="error && items.length === 0">
        <text class="error-text">{{ error }}</text>
        <div class="dynamic-retry" @click="LoadDynamics"><text class="dynamic-retry-label">重试</text></div>
      </div>
      <div class="local-status" v-else-if="items.length === 0"><text class="empty-text">暂时没有可显示的动态</text></div>
      <div class="dynamic-content" v-else>
        <scroller class="dynamic-scroll" :style="{flexDirection: 'row'}" scroll-direction="horizontal" show-scrollbar="false">
          <div class="dynamic-card" v-for="(item, index) in items" :key="item.id_str || item.id || index">
            <div class="author-row">
              <image class="author-face" :src="AuthorFace(item)" />
              <div class="author-info"><text class="author-name">{{ AuthorName(item) }}</text><text class="author-action">{{ AuthorAction(item) }}</text></div>
              <text class="publish-time">{{ PublishTime(item) }}</text>
            </div>
            <text class="dynamic-text" v-if="DynamicText(item)">{{ DynamicText(item) }}</text>
            <image class="dynamic-image" v-if="DynamicImage(item)" :src="DynamicImage(item)" />
          </div>
          <div class="list-footer" v-if="items.length"><text class="footer-text" v-if="loading">正在更新…</text><text class="footer-text" v-else-if="error">{{ error }}</text></div>
        </scroller>
      </div>
      <div class="dynamic-refresh" @click="LoadDynamics"><text class="dynamic-refresh-label">{{ loading ? '加载中…' : '刷新' }}</text></div>
    </div>
  </div>
</template>

<script>
import biliclient from '../../bilibiliclient/index.js'

export default {
  name: 'DynamicTab',

  data() {
    return {
      items: [],
      loading: false,
      loaded: false,
      error: ''
    }
  },
  created() {
    if (!this.loaded) this.LoadDynamics()
  },
  methods: {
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
@import '../../styles/material.less';
.dynamic-tab { width: 100%; flex: 1; min-height: 0; flex-direction: column; font-family: "HarmonyOS Sans"; background-color: #000000; }
.dynamic-body { flex: 1; width: 100%; padding: 8px 14px; min-height: 0; flex-direction: column; }
.dynamic-content { width: 100%; flex: 1; min-height: 0; flex-direction: row; }
.dynamic-scroll { width: 0; flex: 1; min-height: 0; }
.dynamic-retry { margin-top: 8px; padding: 7px 16px; border-radius: 16px; background-color: #29202a; }
.dynamic-retry-label { color: #ff7da8; font-size: 13px; }
.dynamic-card { width: 300px; height: 172px; flex-shrink: 0; margin-right: 10px; padding: 10px; border-radius: 20px; background-color: #171717; flex-direction: column; }
.author-row { width: 100%; flex-direction: row; align-items: center; }
.author-face { width: 42px; height: 42px; border-radius: 21px; }
.author-info { flex: 1; margin-left: 10px; }
.author-name { color: #ffffff; font-size: 15px; font-weight: bold; }
.author-action { color: #aaa0a5; font-size: 11px; margin-top: 3px; }
.publish-time { color: #8c8589; font-size: 10px; }
.dynamic-text { color: #eeeeee; font-size: 13px; max-height: 36px; margin-top: 6px; text-overflow: ellipsis; }
.dynamic-image { width: 100%; height: 56px; margin-top: 6px; border-radius: 12px; object-fit: cover; }
.list-footer { width: 96px; min-height: 28px; flex-shrink: 0; align-items: center; justify-content: center; }
.footer-text { color: #999999; font-size: 11px; }
.dynamic-refresh { position: absolute; right: 16px; top: 8px; height: 34px; padding: 0 14px; border-radius: 17px; align-items: center; justify-content: center; background-color: #29202a; }
.dynamic-refresh-label { color: #ff7da8; font-size: 12px; font-weight: bold; }
</style>