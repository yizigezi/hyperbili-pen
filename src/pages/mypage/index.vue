<template>
  <div class="page">
    <scroll class="profile-scroll" scroll-y="true">
      <div class="profile-header">
        <image class="profile-avatar" :src="accountInfo && accountInfo.face ? accountInfo.face + '@106w_106h' : '/assets/fullgray.png'" />
        <text class="profile-name">{{ accountInfo ? accountInfo.uname : '我的账号' }}</text>
        <text class="profile-id" v-if="accountInfo">UID {{ accountInfo.mid }}</text>
        <text class="profile-sign" v-if="accountInfo && accountInfo.sign">{{ accountInfo.sign }}</text>
      </div>

      <div class="profile-action" @click="OpenMessages">
        <text class="action-icon">信</text>
        <div class="action-copy">
          <text class="action-title">私信</text>
          <text class="action-description">打开真实私信会话列表</text>
        </div>
        <text class="action-arrow">›</text>
      </div>

      <text class="profile-status" v-if="status">{{ status }}</text>
    </scroll>
    <BottomNav active="mypage" />
  </div>
</template>

<script>
import biliclient from '../../bilibiliclient/index.js'
import BottomNav from '../../components/BottomNav.vue'

export default {
  name: 'mypage',
  components: { BottomNav },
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

.profile-scroll {
  width: 100%;
  flex: 1;
}

.profile-header {
  width: 100%;
  align-items: center;
  padding: 22px 18px;
}

.profile-avatar {
  width: 78px;
  height: 78px;
  border-radius: 39px;
}

.profile-name {
  margin-top: 10px;
  font-size: 21px;
  font-weight: 600;
  color: #ffffff;
}

.profile-id {
  margin-top: 5px;
  font-size: 13px;
  color: #999999;
}

.profile-sign {
  margin-top: 8px;
  font-size: 13px;
  color: #cccccc;
  text-align: center;
}

.profile-action {
  width: 94%;
  min-height: 62px;
  margin: 8px 3%;
  padding: 10px 12px;
  flex-direction: row;
  align-items: center;
  border-radius: 8px;
  background-color: #191919;
}

.action-icon {
  width: 34px;
  height: 34px;
  padding-top: 7px;
  border-radius: 17px;
  background-color: #2a1a21;
  font-size: 14px;
  color: #ff7da8;
  text-align: center;
}

.action-copy {
  flex: 1;
  margin-left: 10px;
}

.action-title {
  font-size: 15px;
  color: #ffffff;
}

.action-description {
  margin-top: 4px;
  font-size: 12px;
  color: #999999;
}

.action-arrow {
  font-size: 22px;
  color: #888888;
}

.profile-status {
  margin: 14px 18px;
  font-size: 13px;
  color: #ffb4ce;
}
</style>
