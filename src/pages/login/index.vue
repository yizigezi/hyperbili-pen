<template>
  <div class="page">
    <div class="login-progress" v-if="loginInProgress">
      <text class="progress-title">正在登录</text>
      <text class="progress-description">{{ loginProgressText }}</text>
    </div>

    <!-- 第 1 页：凭证密钥 -->
    <div class="screen" v-if="!loginInProgress && currentStep !== 'qr'">
      <div class="key-info">
        <text class="title">{{ currentStep === 'confirm' ? '确认凭证密钥' : '凭证密钥' }}</text>
        <text class="description">{{ currentStep === 'confirm' ? '请再次输入刚才设置的数字密钥。' : '首次使用需要设置密钥；已有凭证库请输入原密钥。' }}</text>
        <text class="description">每次启动都需要输入，忘记后无法找回。</text>
        <div class="password-display">
          <text class="password-dots">{{ vaultPassword ? '● '.repeat(vaultPassword.length) : (currentStep === 'confirm' ? '再次输入 8–32 位数字' : '输入 8–32 位数字') }}</text>
          <text class="password-count">{{ vaultPassword.length }}/32</text>
        </div>
        <text class="status">{{ status }}</text>
        <div class="login-actions">
          <div class="primary-button" @click="UnlockVault">
            <text class="button-text">{{ currentStep === 'confirm' ? '确认密钥并继续' : '确认' }}</text>
          </div>
          <div class="preview-button" @click="PreviewDM">
            <text class="button-text">测试私聊界面</text>
          </div>
        </div>
      </div>

      <div class="keypad">
        <div class="key-row">
          <div class="number-key" :class="pressedKey === '1' ? 'number-key-pressed' : ''" @click="AppendDigit('1')"><text class="number-key-text">1</text></div>
          <div class="number-key" :class="pressedKey === '2' ? 'number-key-pressed' : ''" @click="AppendDigit('2')"><text class="number-key-text">2</text></div>
          <div class="number-key" :class="pressedKey === '3' ? 'number-key-pressed' : ''" @click="AppendDigit('3')"><text class="number-key-text">3</text></div>
        </div>
        <div class="key-row">
          <div class="number-key" :class="pressedKey === '4' ? 'number-key-pressed' : ''" @click="AppendDigit('4')"><text class="number-key-text">4</text></div>
          <div class="number-key" :class="pressedKey === '5' ? 'number-key-pressed' : ''" @click="AppendDigit('5')"><text class="number-key-text">5</text></div>
          <div class="number-key" :class="pressedKey === '6' ? 'number-key-pressed' : ''" @click="AppendDigit('6')"><text class="number-key-text">6</text></div>
        </div>
        <div class="key-row">
          <div class="number-key" :class="pressedKey === '7' ? 'number-key-pressed' : ''" @click="AppendDigit('7')"><text class="number-key-text">7</text></div>
          <div class="number-key" :class="pressedKey === '8' ? 'number-key-pressed' : ''" @click="AppendDigit('8')"><text class="number-key-text">8</text></div>
          <div class="number-key" :class="pressedKey === '9' ? 'number-key-pressed' : ''" @click="AppendDigit('9')"><text class="number-key-text">9</text></div>
        </div>
        <div class="key-row">
          <div class="number-key number-key-action" :class="pressedKey === 'clear' ? 'number-key-pressed' : ''" @click="ClearPassword"><text class="number-key-small">清空</text></div>
          <div class="number-key" :class="pressedKey === '0' ? 'number-key-pressed' : ''" @click="AppendDigit('0')"><text class="number-key-text">0</text></div>
          <div class="number-key number-key-action" :class="pressedKey === 'backspace' ? 'number-key-pressed' : ''" @click="Backspace"><text class="number-key-small">退格</text></div>
        </div>
      </div>
    </div>

    <!-- 第 2 页：二维码登录 -->
    <div class="screen qr-screen" v-else-if="!loginInProgress">
      <div class="qr-card">
        <FlQrcode v-if="show_qr" :text="qr_value" :size="184" />
        <text v-else class="qr-placeholder">{{ qrLoading ? '二维码加载中…' : (qrError || '二维码暂不可用') }}</text>
      </div>
      <div class="qr-info">
        <text class="title">扫码登录哔哩哔哩</text>
        <text class="description">{{ hint }}</text>
        <text class="status">{{ status }}</text>
        <text class="key-ready">凭证密钥已设置 · {{ vaultPassword.length }} 位</text>
        <div class="response-panel" v-if="qrResponse">
          <text class="response-title">扫码接口返回内容</text>
          <scroller class="response-scroll" scroll-y="true">
            <text class="response-content">{{ qrResponse }}</text>
          </scroller>
        </div>
        <div class="actions">
          <div class="secondary-button" @click="BackToKey"><text class="button-text">返回</text></div>
          <div class="primary-button action-primary" v-if="show_retry" @click="GetQR"><text class="button-text">刷新二维码</text></div>
        </div>
      </div>
    </div>

    <div class="toast" v-if="toast">
      <text class="toast-text">{{ toast }}</text>
    </div>
  </div>
</template>

<script>
import FlQrcode from 'falcon-ui/src/packages/qr-code/index.vue'
import biliclient from '../../bilibiliclient/index.js'

const POLL_MS = 1500

export default {
  name: 'login',
  components: { FlQrcode },
  data() {
    return {
      currentStep: 'key',
      qr_value: '',
      show_qr: false,
      show_retry: false,
      qrLoading: false,
      qrError: '',
      status: '请输入凭证库密钥。',
      hint: '请使用手机哔哩哔哩扫描二维码',
      vaultPassword: '',
      firstPassword: '',
      toast: '',
      pollToken: null,
      polling: false,
      qrResponse: '',
      loginInProgress: false,
      loginProgressText: '正在验证账号状态…',
      unlockInFlight: false,
      pollRequestInFlight: false,
      pollGeneration: 0,
      pressedKey: '',
      pressToken: null
    }
  },
  methods: {
    showToast(msg) {
      this.toast = msg
      this.$page.setTimeout(() => { this.toast = '' }, 3000)
    },
    onShow() {
      if (this.loginInProgress && biliclient.accountInfo) {
        this.loginInProgress = false
        return
      }
      this.status = '请输入凭证库密钥。'
    },
    onDestroy() {
      this.StopPolling()
      if (this.pressToken !== null) {
        this.$page.clearTimer(this.pressToken)
        this.pressToken = null
      }
    },
    PreviewDM() {
      $falcon.navTo('dmpage', { preview: true })
    },
    AppendDigit(digit) {
      this.SetPressedKey(digit)
      if (this.vaultPassword.length >= 32) return
      this.vaultPassword += digit
    },
    Backspace() {
      this.SetPressedKey('backspace')
      this.vaultPassword = this.vaultPassword.slice(0, -1)
    },
    ClearPassword() {
      this.SetPressedKey('clear')
      this.vaultPassword = ''
    },
    SetPressedKey(key) {
      if (this.pressToken !== null) this.$page.clearTimer(this.pressToken)
      this.pressedKey = key
      this.pressToken = this.$page.setTimeout(() => {
        this.pressedKey = ''
        this.pressToken = null
      }, 120)
    },
    StopPolling() {
      this.pollGeneration += 1
      this.qrLoading = false
      if (this.pollToken !== null) {
        this.$page.clearTimer(this.pollToken)
        this.pollToken = null
      }
      this.polling = false
    },
    BackToKey() {
      this.StopPolling()
      this.currentStep = 'key'
      this.show_qr = false
      this.show_retry = false
      this.firstPassword = ''
      this.currentStep = 'key'
      this.status = '请输入凭证库密钥。'
      this.hint = '请使用手机哔哩哔哩扫描二维码'
    },
    async UnlockVault() {
      if (this.unlockInFlight) return
      this.unlockInFlight = true
      try {
        await this.UnlockVaultOnce()
      } finally {
        this.unlockInFlight = false
      }
    },
    async UnlockVaultOnce() {
      if (this.vaultPassword.length < 8) {
        this.showToast('数字密钥至少需要 8 位')
        return
      }

      if (this.currentStep === 'confirm') {
        if (this.vaultPassword !== this.firstPassword) {
          this.vaultPassword = ''
          this.status = '两次输入不一致，请重新确认。'
          this.showToast('两次密钥不一致')
          return
        }
        this.firstPassword = ''
        await this.GetQR()
        return
      }

      this.status = '正在检查凭证库…'
      try {
        const exists = await biliclient.hasCredentialVault()
        if (!exists) {
          this.firstPassword = this.vaultPassword
          this.vaultPassword = ''
          this.currentStep = 'confirm'
          this.status = '请再次输入密钥以确认。'
          return
        }

        this.status = '正在解锁凭证库…'
        this.loginInProgress = true
        this.loginProgressText = '正在解锁加密凭证并验证账号…'
        const result = await biliclient.login(false, this.vaultPassword)
        if (result && result.success) {
          this.vaultPassword = ''
          $falcon.navTo('home')
          return
        }
        this.loginInProgress = false
        this.status = '凭证库中没有可用账号，请重新登录。'
        await this.GetQR()
      } catch (error) {
        this.loginInProgress = false
        this.status = '解锁失败，请检查密钥是否正确。'
        this.showToast(error && error.message ? error.message : String(error))
      }
    },
    async GetQR() {
      if (this.qrLoading) return
      this.StopPolling()
      const generation = this.pollGeneration
      this.currentStep = 'qr'
      this.show_retry = false
      this.show_qr = false
      this.qrResponse = ''
      this.qrLoading = true
      this.qrError = ''
      this.status = '正在获取登录二维码…'
      try {
        const result = await biliclient.loginQR()
        if (generation !== this.pollGeneration) return
        this.qr_value = result.url
        this.show_qr = true
        this.qrLoading = false
        this.hint = '打开手机哔哩哔哩，扫描左侧二维码并确认登录。'
        this.polling = true
        this.pollToken = this.$page.setInterval(() => this.PollQR(), POLL_MS)
        this.status = '等待扫码…'
      } catch (error) {
        if (generation !== this.pollGeneration) return
        this.qrLoading = false
        const message = error && error.message ? error.message : String(error)
        this.qrError = message
        this.status = '二维码获取失败：' + message
        this.show_retry = true
        this.showToast(message)
      }
    },
    async PollQR() {
      if (!this.polling || this.pollRequestInFlight) return
      this.pollRequestInFlight = true
      const generation = this.pollGeneration
      try {
        const result = await biliclient.login(true, this.vaultPassword)
        if (generation !== this.pollGeneration || !this.polling) return
        if (result.responsePreview) {
          this.qrResponse = result.responsePreview
        }
        if (result.success) {
          this.StopPolling()
          this.vaultPassword = ''
          this.loginInProgress = true
          this.loginProgressText = '扫码已确认，正在进入主页…'
          this.status = '扫码登录成功。'
          $falcon.navTo('home')
        } else {
          this.hint = result.message || '等待扫码…'
          if (result.responsePreview) {
            this.StopPolling()
            this.status = result.message || '扫码已确认，接口响应内容已显示。'
            this.show_retry = true
          }
          if (result.code === 86038) {
            this.StopPolling()
            this.status = '二维码已过期，请刷新。'
            this.show_retry = true
          }
        }
      } catch (error) {
        if (generation === this.pollGeneration) {
          this.StopPolling()
          this.status = '登录或加密保存失败，请检查后重试。'
          this.show_retry = true
          this.showToast(error && error.message ? error.message : String(error))
        }
      } finally {
        this.pollRequestInFlight = false
      }
    }
  }
}
</script>

<style lang="less">
@import '../../styles/hyper.less';
@import '../../styles/material.less';

.page {
  font-family: "HarmonyOS Sans";
  background-color: #000000;
  width: 100%;
  height: 100%;
  padding: 0;
  justify-content: center;
}

.login-progress {
  width: 100%;
  height: 100%;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.progress-title {
  font-size: 22px;
  font-weight: bold;
  color: #ffffff;
  text-align: center;
}

.progress-description {
  margin-top: 12px;
  font-size: 14px;
  color: #dddddd;
  text-align: center;
}

.screen {
  width: 100%;
  height: 100%;
  padding: 10px 16px;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}

.key-info {
  width: 47%;
  height: 100%;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  padding-right: 12px;
}

.title {
  font-size: 22px;
  font-weight: bold;
  color: #ffffff;
}

.description {
  margin-top: 6px;
  font-size: 14px;
  color: #dddddd;
}

.password-display {
  width: 100%;
  height: 36px;
  margin-top: 10px;
  padding: 6px 10px;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  background-color: #ffffff;
  border-radius: 6px;
}

.password-dots {
  font-size: 16px;
  color: #222222;
}

.password-count {
  font-size: 13px;
  color: #777777;
}

.status {
  margin-top: 7px;
  font-size: 13px;
  color: #ffb4ce;
}

.login-actions {
  flex-direction: row;
  align-items: center;
  margin-top: 2px;
}

.preview-button {
  height: 34px;
  min-width: 124px;
  margin-top: 9px;
  margin-left: 8px;
  padding: 0 10px;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background-color: #50505a;
}

.primary-button {
  height: 34px;
  min-width: 150px;
  margin-top: 9px;
  padding: 0 14px;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background-color: #ff7da8;
}

.button-text {
  font-size: 14px;
  font-weight: 600;
  color: #ffffff;
}

.keypad {
  width: 51%;
  height: 100%;
  flex-direction: column;
  justify-content: center;
  padding-left: 10px;
}

.key-row {
  width: 100%;
  height: 42px;
  margin-top: 4px;
  flex-direction: row;
  justify-content: space-between;
}

.number-key {
  width: 32%;
  height: 38px;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background-color: #34343b;
}

.number-key-action {
  background-color: #50505a;
}

.number-key-pressed {
  background-color: #ff7da8;
}

.number-key-text {
  font-size: 20px;
  color: #ffffff;
}

.number-key-small {
  font-size: 13px;
  color: #ffffff;
}

.qr-screen {
  justify-content: flex-start;
}

.qr-card {
  width: 204px;
  height: 204px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background-color: #ffffff;
}

.qr-placeholder {
  font-size: 14px;
  color: #585858;
}

.response-panel {
  width: 100%;
  height: 118px;
  margin-top: 8px;
  padding: 6px;
  background-color: #24242b;
  border-radius: 6px;
  flex-direction: column;
}

.response-title {
  font-size: 12px;
  color: #ffb4ce;
}

.response-scroll {
  width: 100%;
  height: 88px;
  flex: 1;
  min-height: 0;
  margin-top: 4px;
}

.response-content {
  font-size: 10px;
  color: #eeeeee;
}\n\n.qr-info {
  flex: 1;
  height: 100%;
  margin-left: 22px;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
}

.key-ready {
  margin-top: 8px;
  font-size: 12px;
  color: #9c9ca5;
}

.actions {
  width: 100%;
  margin-top: 10px;
  flex-direction: row;
  align-items: center;
}

.secondary-button {
  height: 32px;
  min-width: 76px;
  padding: 0 14px;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background-color: #50505a;
}

.action-primary {
  min-width: 112px;
  height: 32px;
  margin-top: 0;
  margin-left: 10px;
}

.toast {
  left: 16px;
  right: 16px;
  bottom: 8px;
  padding: 7px 10px;
}

.toast-text {
  font-size: 13px;
}

/* HyperFile index visual language with HyperBili's pink accent. */
.screen { font-family: "HarmonyOS Sans"; }
.key-info { padding: 14px; border-radius: 24px; background-color: #171717; }
.keypad { padding: 10px 12px; border-radius: 24px; background-color: #171717; }
.key-row { height: 48px; margin-top: 4px; }
.number-key { height: 44px; border-radius: 14px; background-color: #303030; }
.number-key-action { background-color: #222222; }
.number-key-pressed { background-color: #ff7da8; }
.primary-button { background-color: #ff7da8; border-radius: 22px; }
.preview-button { background-color: #303030; border-radius: 22px; }
.qr-card { border-radius: 22px; }
.response-panel { background-color: #171717; border-radius: 18px; }
</style>
