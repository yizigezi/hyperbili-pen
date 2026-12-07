<template>
  <div class="page">
    <div class="welcome">
      <image class="avatar" :src="accountInfo && accountInfo.face ? accountInfo.face + '@96w_96h' : '/assets/fullgray.png'" />
      <text class="title">{{ accountInfo ? accountInfo.uname : '澎湃哔哩' }}</text>
      <text class="description">已通过加密凭证登录</text>
    </div>

    <div class="feature" @click="OpenMessages">
      <text class="feature-title">私信</text>
      <text class="feature-description">查看会话并继续聊天</text>
    </div>

    <text class="status" v-if="status">{{ status }}</text>
  </div>
</template>

<script>
import biliclient from '../../bilibiliclient/index.js'

export default {
  name: 'home',
  data() {
    return {
      accountInfo: null,
      status: ''
    }
  },
  methods: {
    onShow() {
      this.accountInfo = biliclient.accountInfo
      if (!this.accountInfo) this.LoadAccountInfo()
    },
    async LoadAccountInfo() {
      try {
        const valid = await biliclient.updateAccountInfo()
        if (valid) {
          this.accountInfo = biliclient.accountInfo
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
  align-items: center;
  justify-content: center;
  padding: 24px 12px;
}

.avatar {
  width: 72px;
  height: 72px;
  border-radius: 36px;
}

.feature {
  width: 92%;
  margin-top: 16px;
  padding: 16px;
  border-radius: 12px;
  background-color: #24242b;
}

.feature-title {
  font-size: 20px;
  font-weight: 600;
  color: #ff7da8;
}

.feature-description {
  margin-top: 6px;
  font-size: 14px;
  color: #dddddd;
}
</style>
