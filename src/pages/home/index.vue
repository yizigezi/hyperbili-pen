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
              <image class="video-cover" :src="VideoCover(video)" />
              <div class="video-copy">
                <text class="video-title">{{ video.title || '标题暂缺' }}</text>
                <text class="video-owner" v-if="VideoOwner(video)">{{ VideoOwner(video) }}</text>
                <text class="video-views" v-if="VideoViews(video)">播放 {{ VideoViews(video) }}</text>
              </div>
            </div>
          </div>
        </div>
        <text class="offline-status" v-if="status">{{ status }}</text>
      </scroll>
    </div>
    <BottomNav active="home" />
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
      recommendationGeneration: 0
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
</style>
