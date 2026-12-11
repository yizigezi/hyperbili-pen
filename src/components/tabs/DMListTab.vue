<template>
  <div class="dm-list-tab">

    <div class="page-body dm-list-body">
      <div class="local-status" v-if="loading"><text class="empty-text">正在加载私信会话…</text></div>
      <div class="local-status" v-else-if="error">
        <text class="error-text">{{ error }}</text>
        <div class="dm-retry" @click="InitSessions"><text class="dm-retry-label">重试</text></div>
      </div>
      <div class="local-status" v-else-if="viewSessions.length === 0"><text class="empty-text">暂时没有私信会话</text></div>
      <div class="dm-list-content" v-else>
        <scroller class="dm-list-scroll" :style="{flexDirection: 'row'}" scroll-direction="horizontal" show-scrollbar="false">
          <div class="dm-card" v-for="item in viewSessions" :key="item.talker_id" @click="GoDMPage(item.talker_id)">
            <image class="dm-avatar" :src="(session_cards[item.talker_id] && session_cards[item.talker_id].face ? session_cards[item.talker_id].face + '@75w_75h' : '/assets/fullgray.png')" />
            <text class="dm-name">{{ (session_cards[item.talker_id] && session_cards[item.talker_id].name) || item.talker_id }}</text>
            <div class="unread-dot" v-if="HasUnread(item)"></div>
          </div>
        </scroller>
      </div>
    </div>
    <div class="toast" v-if="toast"><text class="toast-text">{{ toast }}</text></div>
  </div>
</template>

<script>
import biliclient from '../../bilibiliclient/index.js'

export default {
  name: 'DMListTab',

  data() {
    return {
      sessions: [],
      session_cards: {},
      loading: false,
      error: '',
      toast: ''
    }
  },
  computed: {
    viewSessions() {
      return this.sessions
    }
  },
  created() {
    this.InitSessions()
  },
  methods: {
    showToast(msg) {
      this.toast = msg
      this.$page.setTimeout(() => { this.toast = '' }, 3000)
    },
    HasUnread(item) {
      return Number(item && item.unread_count) > 0
    },
    async InitSessions() {
      if (this.loading) return
      this.loading = true
      this.error = ''
      try {
        // 页面独立启动时（含 web 预览）账号信息可能还没拉过
        if (!biliclient.accountInfo) {
          const ok = await biliclient.updateAccountInfo()
          if (!ok) {
            $falcon.navTo('index')
            return
          }
        }
        const dmData = await biliclient.getDMSessions(1, 2)
        const sessionsData = (dmData && dmData.session_list ? dmData.session_list : []).slice(0, 10)

        const session_uids = []
        const filteredSessions = []
        sessionsData.forEach((session) => {
          if (session.talker_id) {
            filteredSessions.push(session)
            session_uids.push(session.talker_id)
          }
        })
        this.sessions = filteredSessions

        if (session_uids.length > 0) {
          this.session_cards = (await biliclient.getMultiUserInfoByUID(session_uids)) || {}
        }
      } catch (e) {
        this.error = '加载私信失败：' + (e && e.message ? e.message : e)
        this.showToast(this.error)
      } finally {
        this.loading = false
      }
    },
    GoDMPage(targetId) {
      if (!biliclient.accountInfo || !targetId) {
        this.showToast('账号信息不可用，请重新登录')
        return
      }
      const card = this.session_cards[`${targetId}`] || {}
      $falcon.navTo('dmpage', {
        myId: String(biliclient.accountInfo.mid),
        targetId: String(targetId),
        myPic: String(biliclient.accountInfo.face || ''),
        targetPic: String(card.face || '')
      })
    }
  }
}
</script>

<style lang="less">
@import '../../styles/hyper.less';
@import '../../styles/material.less';
.dm-list-tab { width: 100%; flex: 1; min-height: 0; flex-direction: column; font-family: "HarmonyOS Sans"; background-color: #000000; }
.dm-list-body { flex: 1; width: 100%; padding: 8px 16px; min-height: 0; flex-direction: column; }
.dm-list-content { width: 100%; flex: 1; min-height: 0; flex-direction: row; }
.dm-list-scroll { width: 0; flex: 1; min-height: 0; }
.dm-retry { margin-top: 8px; padding: 7px 16px; border-radius: 16px; background-color: #29202a; }
.dm-retry-label { color: #ff7da8; font-size: 13px; }

.dm-card { position: relative; width: 174px; height: 154px; flex-shrink: 0; margin-right: 10px; padding: 12px; border-radius: 20px; background-color: #171717; flex-direction: column; align-items: center; justify-content: center; }
.dm-avatar { width: 62px; height: 62px; border-radius: 31px; }
.dm-name { width: 100%; margin-top: 12px; color: #f5f5f5; font-size: 15px; font-weight: bold; text-align: center; text-overflow: ellipsis; }
.unread-dot { position: absolute; top: 10px; right: 10px; width: 10px; height: 10px; border-radius: 5px; background-color: #ff4d67; }
</style>