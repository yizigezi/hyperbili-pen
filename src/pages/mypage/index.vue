<template>
  <div class="app-page">
    <TopNav active="mypage" />
    <div class="page-body profile-body">
      <scroller class="profile-scroll" scroll-y="true" show-scrollbar="false">
      <div class="profile-card">
        <image class="profile-avatar" :src="accountInfo && accountInfo.face ? accountInfo.face + '@106w_106h' : '/assets/fullgray.png'" />
        <div class="profile-copy">
          <text class="profile-name">{{ accountInfo ? accountInfo.uname : '我的账号' }}</text>
          <text class="profile-id" v-if="accountInfo">UID {{ accountInfo.mid }}</text>
          <text class="profile-sign" v-if="accountInfo && accountInfo.sign">{{ accountInfo.sign }}</text>
        </div>
      </div>
      <div class="profile-actions"><div class="profile-action-card" @click="OpenMessages"><text class="profile-action-title">私信</text></div></div>
      <text class="profile-status" v-if="status">{{ status }}</text>
      </scroller>
    </div>
  </div>
</template>

<script>
import biliclient from '../../bilibiliclient/index.js'
import TopNav from '../../components/TopNav.vue'

export default {
  name: 'mypage',
  components: { TopNav },
  data() {
    return {
      accountInfo: null,
      status: ''
    }
  },
  methods: {
    onShow() {
      this.accountInfo = biliclient.accountInfo
      this.status = ''
      if (!this.accountInfo) this.LoadAccountInfo()
    },
    async LoadAccountInfo() {
      try {
        const valid = await biliclient.updateAccountInfo()
        if (valid) {
          this.accountInfo = biliclient.accountInfo
        } else {
          this.status = '登录状态已失效，请重新登录'
          $falcon.navTo('index')
        }
      } catch (error) {
        this.status = error && error.kind === 'transport'
          ? '网络不可用；本地加密凭证已保留'
          : '暂时无法读取账号信息'
      }
    },
    OpenMessages() {
      $falcon.navTo('dmlist')
    }
  }
}
</script>

<style lang="less">
@import '../../styles/hyper.less';
@import '../../styles/material.less';
.app-page { width: 100%; height: 100%; min-height: 0; flex-direction: column; font-family: "HarmonyOS Sans"; background-color: #000000; }
.profile-body { flex: 1; width: 100%; min-height: 0; padding: 12px 16px; flex-direction: column; }
.profile-scroll { width: 100%; flex: 1; min-height: 0; }
.profile-card { width: 100%; min-height: 112px; padding: 16px 20px; border-radius: 24px; background-color: #171717; flex-direction: row; align-items: center; }
.profile-avatar { width: 76px; height: 76px; border-radius: 38px; }
.profile-copy { flex: 1; margin-left: 16px; }
.profile-name { color: #ffffff; font-size: 21px; font-weight: bold; }
.profile-id { color: #aaa0a5; font-size: 12px; margin-top: 6px; }
.profile-sign { color: #c5bfc4; font-size: 12px; margin-top: 6px; }
.profile-actions { width: 100%; flex-direction: row; margin-top: 10px; }
.profile-action-card { width: 220px; height: 76px; padding: 16px; border-radius: 20px; background-color: #171717; justify-content: center; }
.profile-action-title { color: #ff7da8; font-size: 17px; font-weight: bold; }
.profile-status { color: #ffb4ce; font-size: 12px; margin-top: 10px; }
</style>