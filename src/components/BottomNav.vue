<template>
  <div class="bottom-nav">
    <div class="nav-tab" :class="{ 'nav-tab-active': active === 'home' }" @click="Navigate('home')">
      <text class="nav-icon" :class="{ 'nav-icon-active': active === 'home' }">首</text>
      <text class="nav-label" :class="{ 'nav-label-active': active === 'home' }">首页</text>
    </div>
    <div class="nav-tab" :class="{ 'nav-tab-active': active === 'dynamic' }" @click="Navigate('dynamic')">
      <text class="nav-icon" :class="{ 'nav-icon-active': active === 'dynamic' }">动</text>
      <text class="nav-label" :class="{ 'nav-label-active': active === 'dynamic' }">动态</text>
    </div>
    <div class="nav-tab" :class="{ 'nav-tab-active': active === 'dmlist' }" @click="Navigate('dmlist')">
      <text class="nav-icon" :class="{ 'nav-icon-active': active === 'dmlist' }">信</text>
      <text class="nav-label" :class="{ 'nav-label-active': active === 'dmlist' }">私信</text>
    </div>
    <div class="nav-tab" :class="{ 'nav-tab-active': active === 'mypage' }" @click="Navigate('mypage')">
      <text class="nav-icon" :class="{ 'nav-icon-active': active === 'mypage' }">我</text>
      <text class="nav-label" :class="{ 'nav-label-active': active === 'mypage' }">我的</text>
    </div>
  </div>
</template>

<script>
export default {
  name: 'BottomNav',
  props: {
    active: {
      type: String,
      default: 'home'
    }
  },
  methods: {
    Navigate(page) {
      if (page !== this.active) $falcon.navTo(page)
    }
  }
}
</script>

<style lang="less">
.bottom-nav {
  width: 100%;
  height: 54px;
  flex-direction: row;
  align-items: center;
  justify-content: space-around;
  background-color: #111111;
  border-top-width: 1px;
  border-top-color: #292929;
}

.nav-tab {
  flex: 1;
  height: 54px;
  align-items: center;
  justify-content: center;
}

.nav-tab-active {
  background-color: #1b1015;
}

.nav-icon {
  font-size: 15px;
  font-weight: 600;
  color: #888888;
}

.nav-label {
  margin-top: 2px;
  font-size: 11px;
  color: #888888;
}

.nav-icon-active {
  color: #ff7da8;
}

.nav-label-active {
  color: #ff7da8;
}
</style>
