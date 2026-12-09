<template>
  <div class="app-page">
    <TopNav :active="activeTab" @change="ChangeTab" />
    <div class="main-content">
      <HomeTab v-if="activeTab === 'home'" @change-tab="ChangeTab" />
      <DynamicTab v-else-if="activeTab === 'dynamic'" />
      <DMListTab v-else-if="activeTab === 'dmlist'" />
      <MyPageTab v-else-if="activeTab === 'mypage'" @change-tab="ChangeTab" />
    </div>
  </div>
</template>

<script>
import TopNav from '../../components/TopNav.vue'
import HomeTab from '../../components/tabs/HomeTab.vue'
import DynamicTab from '../../components/tabs/DynamicTab.vue'
import DMListTab from '../../components/tabs/DMListTab.vue'
import MyPageTab from '../../components/tabs/MyPageTab.vue'

export default {
  name: 'home',
  components: { TopNav, HomeTab, DynamicTab, DMListTab, MyPageTab },
  data() {
    return { activeTab: 'home' }
  },
  methods: {
    ChangeTab(tab) {
      if (tab === 'home' || tab === 'dynamic' || tab === 'dmlist' || tab === 'mypage') {
        if (tab !== this.activeTab) this.activeTab = tab
      }
    }
  }
}
</script>

<style lang="less">
@import '../../styles/hyper.less';
@import '../../styles/material.less';
.app-page { width: 100%; height: 100%; min-height: 0; flex-direction: column; font-family: "HarmonyOS Sans"; background-color: #000000; }
.main-content { width: 100%; height: 0; flex: 1; min-height: 0; flex-direction: column; }
</style>
