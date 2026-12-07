<template lang="pug">
material-modal(:show="modelValue" bg-close teleport="#root" @close="handleClose")
  main.scroll(:class="$style.main")
    h2 {{ $t('user_api__title') }}
    ul.scroll(v-if="apiList.length" :class="$style.content")
      li(v-for="(api, index) in apiList" :key="api.id" :class="[$style.listItem, {[$style.active]: appSetting['common.apiSource'] == api.id}]")
        div(:class="$style.listLeft")
          h3
            | {{ api.name }}
            span(v-if="api.version") {{ /^\d/.test(api.version) ? `v${api.version}` : api.version }}
            span(v-if="api.author") {{ api.author }}
          p {{ api.description }}
          div
            base-checkbox(:id="`user_api_${api.id}`" v-model="api.allowShowUpdateAlert" :class="$style.checkbox" :label="$t('user_api__allow_show_update_alert')" @change="handleChangeAllowUpdateAlert(api, $event)")
        base-btn(:class="$style.listBtn" outline :aria-label="$t('user_api__btn_remove')" @click.stop="handleRemove(index)")
          svg(v-once version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" viewBox="0 0 212.982 212.982" space="preserve")
            use(xlink:href="#icon-delete")
    div(v-else :class="$style.content")
      div(:class="$style.noitem") {{ $t('user_api__noitem') }}
      .notice(v-if="checking" :class="$style.checking") {{ checking }}
    div(:class="$style.note")
      p(:class="[$style.ruleLink]")
        | {{ $t('user_api__readme') }}
        span.hover.underline(aria-label="https://lxmusic.toside.cn/desktop/custom-source" @click="handleOpenUrl('https://lyswhut.github.io/lx-music-doc/desktop/custom-source')") FAQ
      p {{ $t('user_api__note') }}
    div(:class="$style.footer")
      base-btn(:class="$style.footerBtn" :disabled="!!checking" @click="checkAllSources") {{ $t('user_api__btn_check_all') }}
      base-btn(:class="$style.footerBtn" @click="isShowOnlineImportModal = true") {{ $t('user_api__btn_import_online') }}
      base-btn(:class="$style.footerBtn" @click="handleImport") {{ $t('user_api__btn_import') }}
      //- base-btn(:class="$style.footerBtn" @click="handleExport") {{ $t('user_api__btn_export') }}
    UserApiOnlineImportModal(v-model:show="isShowOnlineImportModal" @import="importUserApi")
</template>

<script>
import { importUserApi, removeUserApi, showSelectDialog, setAllowShowUserApiUpdateAlert, getUserApiStatus, onUserApiStatus, setUserApi } from '@renderer/utils/ipc'
import { readFile } from '@common/utils/nodejs'
import { openUrl } from '@common/utils/electron'
import apiSourceInfo from '@renderer/utils/musicSdk/api-source-info'
import { userApi } from '@renderer/store'
import { appSetting, updateSetting } from '@renderer/store/setting'
import { computed, ref } from '@common/utils/vueTools'
import { dialog } from '@renderer/plugins/Dialog'

import UserApiOnlineImportModal from './UserApiOnlineImportModal.vue'

export default {
  components: {
    UserApiOnlineImportModal,
  },
  props: {
    modelValue: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['update:modelValue'],
  setup() {
    const isShowOnlineImportModal = ref(false)
    const apiList = computed(() => userApi.list)

    return {
      userApi,
      apiList,
      appSetting,
      isShowOnlineImportModal,
    }
  },
  data() {
    return {
      checking: '',
    }
  },
  methods: {
    /** 检测指定源：加载并读取初始化状态，不改变用户主源选择 */
    async checkSource(id) {
      const previousStatus = await getUserApiStatus().catch(() => null)
      let off = () => {}
      const statusPromise = new Promise(resolve => {
        off = onUserApiStatus(({ params }) => { resolve(params) })
      })
      try {
        await setUserApi(id)
        // 最多等待 6 秒初始化广播
        const timeout = new Promise(resolve => setTimeout(() => { resolve(null) }, 6000))
        return await Promise.race([statusPromise, timeout]) ?? previousStatus ?? { status: false }
      } finally {
        off()
      }
    },
    async checkAllSources() {
      if (this.checking) return
      const list = this.apiList
      if (!list.length) return
      const originalSource = appSetting['common.apiSource']
      const results = []
      try {
        for (let i = 0; i < list.length; i++) {
          const api = list[i]
          this.checking = this.$t('user_api__checking', { current: i + 1, total: list.length, name: api.name })
          const status = await this.checkSource(api.id)
          results.push({ name: api.name, ok: !!status?.status, message: status?.message })
        }
      } finally {
        // 恢复检测前的主源
        if (originalSource && originalSource !== appSetting['common.apiSource']) await setUserApi(originalSource).catch(() => {})
        this.checking = ''
      }
      const success = results.filter(r => r.ok).length
      const failed = results.length - success
      const lines = [this.$t('user_api__check_result', { success, failed })]
        .concat(results.filter(r => !r.ok).map(r => `${r.name}: ${r.message ?? ''}`))
      void dialog(lines.join('\n'))
    },
    async importUserApi(script) {
      return importUserApi(script).then(async({ apiList, apiInfo }) => {
        userApi.list = apiList
        // 导入后自动初始化检测新源，省去手动点击开启
        if (apiInfo?.id) await setUserApi(apiInfo.id).catch(() => {})
      }).catch((err) => {
        void dialog(this.$t('user_api_import__failed', { message: err.message }))
      })
    },
    async handleImport() {
      if (userApi.list.length > 20) {
        this.$dialog({
          message: this.$t('user_api__max_tip'),
          confirmButtonText: this.$t('ok'),
        })
        return
      }
      const result = await showSelectDialog({
        title: this.$t('user_api__import_file'),
        // 允许一次选择多个脚本，逐个导入
        properties: ['openFile', 'multiSelections'],
        filters: [
          { name: 'LX API File', extensions: ['js'] },
          { name: 'All Files', extensions: ['*'] },
        ],
      }).catch(() => null)
      if (!result || result.canceled) return
      const filePaths = result.filePaths ?? []
      if (!filePaths.length) return
      // 先按「现有数量 + 选中数量」预检，避免导入到一半才发现超限
      if (userApi.list.length + filePaths.length > 20) {
        this.$dialog({
          message: this.$t('user_api__max_tip'),
          confirmButtonText: this.$t('ok'),
        })
        return
      }
      const failures = []
      let imported = 0
      let lastImportedId = ''
      for (const filePath of filePaths) {
        const name = filePath.split(/[/\\]/).pop() ?? filePath
        try {
          const data = await readFile(filePath)
          const { apiList, apiInfo } = await importUserApi(data.toString())
          userApi.list = apiList
          if (apiInfo?.id) lastImportedId = apiInfo.id
          imported++
        } catch (err) {
          // 单个文件读取或导入失败不能中断其余文件
          failures.push({ name, message: err?.message ?? String(err) })
        }
      }
      // 导入后自动初始化检测最后一个新源，省去手动点击开启
      if (lastImportedId) await setUserApi(lastImportedId).catch(() => {})
      if (failures.length) {
        const summary = [this.$t('user_api_import__summary', { success: imported, failed: failures.length })]
          .concat(failures.map(item => `${item.name}: ${item.message}`))
          .join('\n')
        void dialog(this.$t('user_api_import__failed', { message: summary }))
      }
    },
    handleExport() {

    },
    async handleRemove(index) {
      const api = this.apiList[index]
      if (!api) return
      if (appSetting['common.apiSource'] == api.id) {
        let backApi = apiSourceInfo.find(api => !api.disabled)
        if (!backApi) backApi = userApi.list[0]
        updateSetting({ 'common.apiSource': backApi?.id ?? '' })
      }
      userApi.list = await removeUserApi([api.id])
    },
    handleClose() {
      this.$emit('update:modelValue', false)
    },
    handleOpenUrl(url) {
      void openUrl(url)
    },
    handleChangeAllowUpdateAlert(api, enable) {
      void setAllowShowUserApiUpdateAlert(api.id, enable)
    },
  },
}
</script>


<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.main {
  padding: 15px 8px;
  max-width: 550px;
  min-width: 300px;
  display: flex;
  flex-flow: column nowrap;
  min-height: 0;
  // max-height: 100%;
  // overflow: hidden;
  h2 {
    font-size: 16px;
    color: var(--color-font);
    line-height: 1.3;
    text-align: center;
  }
}

.name {
  color: var(--color-primary);
}

.checkbox {
  margin-top: 3px;
  font-size: 14px;
  opacity: .86;
}

.content {
  flex: auto;
  min-height: 80px;
  max-height: 100%;
  margin-top: 15px;
  padding: 0 7px;
}
.listItem {
  display: flex;
  flex-flow: row nowrap;
  align-items: center;
  transition: background-color 0.2s ease;
  padding: 15px 10px;
  border-radius: @radius-border;
  &:hover {
    background-color: var(--color-primary-background-hover);
  }
  &.active {
    background-color: var(--color-primary-background-active);
  }
  h3 {
    font-size: 15px;
    color: var(--color-font);
    word-break: break-all;
    span {
      font-size: 12px;
      color: var(--color-font-label);
      margin-left: 6px;
    }
  }
  p {
    margin-top: 5px;
    font-size: 14px;
    color: var(--color-font-label);
    word-break: break-all;
  }
}
.noitem {
  height: 100px;
  font-size: 18px;
  color: var(--color-font-label);
  display: flex;
  justify-content: center;
  align-items: center;
}
.listLeft {
  flex: auto;
  min-width: 0;
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
}
.listBtn {
  flex: none;
  height: 30px;
  width: 30px;
  padding: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  svg {
    width: 60%;
  }
}
.checking { color: var(--color-primary); font-size: 12px; padding: 8px 0; text-align: center; }
.note {
  padding: 0 7px;
  margin-top: 15px;
  font-size: 12px;
  line-height: 1.25;
  color: var(--color-font);
  p {
    + p {
      margin-top: 5px;
    }
  }
}
.footer {
  padding: 0 7px;
  margin-top: 15px;
  display: flex;
  flex-flow: row nowrap;
}
.footerBtn {
  flex: auto;
  height: 36px;
  line-height: 36px;
  padding: 0 10px !important;
  width: 150px;
  .mixin-ellipsis-1();
  + .footerBtn {
    margin-left: 15px;
  }
}
.ruleLink {
  .mixin-ellipsis-1();
}

</style>
