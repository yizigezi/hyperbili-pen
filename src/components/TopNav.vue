<template>
  <div class="app-topbar">
    <text class="app-title">HyperBili</text>
    <div class="nav-segment">
      <div :class="active === 'home' ? 'nav-item nav-item-active' : 'nav-item'" @click="Navigate('home')">
        <text :class="active === 'home' ? 'nav-label nav-label-active' : 'nav-label'">首页</text>
      </div>
      <div :class="active === 'dynamic' ? 'nav-item nav-item-active' : 'nav-item'" @click="Navigate('dynamic')">
        <text :class="active === 'dynamic' ? 'nav-label nav-label-active' : 'nav-label'">动态</text>
      </div>
      <div :class="active === 'dmlist' ? 'nav-item nav-item-active' : 'nav-item'" @click="Navigate('dmlist')">
        <text :class="active === 'dmlist' ? 'nav-label nav-label-active' : 'nav-label'">消息</text>
      </div>
      <div :class="active === 'mypage' ? 'nav-item nav-item-active' : 'nav-item'" @click="Navigate('mypage')">
        <text :class="active === 'mypage' ? 'nav-label nav-label-active' : 'nav-label'">我的</text>
      </div>
    </div>
    <div class="top-spacer"></div>
  </div>
</template>
<script>
export default {
  name: 'TopNav',
  props: { active: { type: String, default: 'home' } },
  methods: {
    Navigate(page) {
      if (page !== this.active) $falcon.navTo(page)
    }
  }
}
</script>
<style lang="less">
@import '../styles/material.less';
.app-topbar { font-family: "HarmonyOS Sans"; background-color: #000000; }
</style>