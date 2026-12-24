<template lang="pug">
dt#play {{ $t('setting__play') }}
dd
  h3#basic_source {{ $t('setting__basic_source') }}
  div
    //- 内置源：主源单选
    .gap-top(v-for="item in builtinSources" :key="item.id")
      base-checkbox(
        :id="`setting_api_source_${item.id}`" name="setting_api_source"
        need :model-value="appSetting['common.apiSource']" :disabled="item.disabled" :value="item.id" :aria-label="item.label" @update:model-value="updateSetting({'common.apiSource': $event})")
        span(:class="$style.sourceLabel")
          | {{ item.name }}
          span(v-if="item.desc" :class="$style.desc") {{ item.desc }}
          span(v-if="item.statusLabel" :class="$style.status") {{ item.statusLabel }}
    //- 自定义源：卡片式列表，左侧信息、右侧操作，互不重叠
    template(v-if="customSources.length")
      h3#basic_source_custom {{ $t('setting__basic_source_custom') }}
      .p(:class="$style.tip") {{ $t('setting__basic_source_custom_tip') }}
      div(:class="$style.sourceCards")
        div(
          v-for="item in customSources" :key="item.id"
          :class="[$style.sourceCard, { [$style.sourceCardActive]: appSetting['common.apiSource'] == item.id }]"
          :data-source-id="item.id"
        )
          div(:class="$style.sourceCardInfo")
            div(:class="$style.sourceCardHead")
              strong(:class="$style.sourceCardName" :title="item.name") {{ item.name }}
              span(v-if="item.desc" :class="$style.versionBadge" :title="item.desc") {{ item.desc }}
              span(
                v-if="appSetting['common.apiSource'] == item.id"
                :class="[$style.statusBadge, statusKind === 'success' ? $style.statusSuccess : statusKind === 'initing' ? $style.statusIniting : $style.statusFailed]"
              ) {{ getApiStatus() }}
            p(v-if="item.description || item.author" :class="$style.sourceCardDesc" :title="[item.author, item.description].filter(Boolean).join(' · ')") {{ [item.author, item.description].filter(Boolean).join(' · ') }}
          div(:class="$style.sourceCardActions")
            base-checkbox(
              :id="`setting_api_source_${item.id}`" name="setting_api_source"
              need :model-value="appSetting['common.apiSource']" :value="item.id"
              :aria-label="`${item.name} · ${$t('setting__basic_source')}`"
              @update:model-value="updateSetting({'common.apiSource': $event})")
              span(:class="$style.radioLabel") {{ $t('setting__basic_source') }}
            label(:class="$style.candidateToggle" :title="$t('setting__basic_source_candidate')")
              input(
                :id="`setting_enabled_api_source_${item.id}`" type="checkbox"
                :checked="isSourceEnabled(item.id)"
                :aria-label="`${item.name} · ${$t('setting__basic_source_candidate')}`"
                @change="toggleSource(item.id, $event.target.checked)")
              span(:class="$style.toggleTrack")
              span(:class="$style.toggleCaption") {{ $t('setting__basic_source_candidate') }}
    .p.gap-top
      base-btn.btn(min @click="isShowUserApiModal = true") {{ $t('setting__basic_source_user_api_btn') }}
dd
  .gap-top
    base-checkbox(id="setting_player_startup_auto_play" :model-value="appSetting['player.startupAutoPlay']" :label="$t('setting__play_startup_auto_play')" @update:model-value="updateSetting({'player.startupAutoPlay': $event})")
  .gap-top
    base-checkbox(id="setting_player_power_save_blocker" :model-value="appSetting['player.powerSaveBlocker']" :label="$t('setting__play_power_save_blocker')" @update:model-value="handleUpdatePowerSaveBlocker")
  .gap-top
    base-checkbox(id="setting_player_save_play_time" :model-value="appSetting['player.isSavePlayTime']" :label="$t('setting__play_save_play_time')" @update:model-value="updateSetting({'player.isSavePlayTime': $event})")
  .gap-top
    base-checkbox(id="setting_player_auto_clean_played_list" :model-value="appSetting['player.isAutoCleanPlayedList']" :label="$t('setting__play_auto_clean_played_list')" @update:model-value="updateSetting({'player.isAutoCleanPlayedList': $event})")
    svg-icon(class="help-icon" name="help-circle-outline" :aria-label="$t('setting__play_auto_clean_played_list_tip')")
  .gap-top
    base-checkbox(id="setting_player_lyric_transition" :model-value="appSetting['player.isShowLyricTranslation']" :label="$t('setting__play_lyric_transition')" @update:model-value="updateSetting({'player.isShowLyricTranslation': $event})")
  .gap-top
    base-checkbox(id="setting_player_lyric_roma" :model-value="appSetting['player.isShowLyricRoma']" :label="$t('setting__play_lyric_roma')" @update:model-value="updateSetting({'player.isShowLyricRoma': $event})")
  .gap-top
    base-checkbox(id="setting_player_awap_lyric_trans_roma" :model-value="appSetting['player.isSwapLyricTranslationAndRoma']" :label="$t('setting__player_swap_lyric_trans_roma')" @update:model-value="updateSetting({'player.isSwapLyricTranslationAndRoma': $event})")
  .gap-top
    base-checkbox(id="setting_player_auto_skip_on_error" :model-value="appSetting['player.autoSkipOnError']" :label="$t('setting__play_auto_skip_on_error')" @update:model-value="updateSetting({'player.autoSkipOnError': $event})")
    common-setting-reset-btn(setting-key="player.autoSkipOnError" :label="$t('setting__play_auto_skip_on_error')" :modified="modifiedSet.has('player.autoSkipOnError')")
  .gap-top
    base-checkbox(id="setting_player_auto_switch_source_on_error" :model-value="appSetting['player.autoSwitchSourceOnError']" :label="$t('setting__play_auto_switch_source_on_error')" @update:model-value="updateSetting({'player.autoSwitchSourceOnError': $event})")
    common-setting-reset-btn(setting-key="player.autoSwitchSourceOnError" :label="$t('setting__play_auto_switch_source_on_error')" :modified="modifiedSet.has('player.autoSwitchSourceOnError')")
  //- Luminous Harmonic: 换源时限规则 —— 每个音源等多久 / 整轮换源多久止损
  h3#play_source_switch_timeout {{ $t('setting__play_source_switch_timeout') }}
  div
    .gap-top
      label(:class="$style.rangeLabel")
        span {{ $t('setting__play_source_timeout') }}
        span(:class="$style.rangeValue") {{ appSetting['player.sourceSwitch.sourceTimeout'] }}s
        common-setting-reset-btn(setting-key="player.sourceSwitch.sourceTimeout" :label="$t('setting__play_source_timeout')" :modified="modifiedSet.has('player.sourceSwitch.sourceTimeout')")
      input(
        type="range" :value="appSetting['player.sourceSwitch.sourceTimeout']"
        min="3" max="20" step="1" :class="$style.range"
        @input="updateSetting({'player.sourceSwitch.sourceTimeout': Number($event.target.value)})")
      .p(:class="$style.tip") {{ $t('setting__play_source_timeout_tip') }}
    .gap-top
      label(:class="$style.rangeLabel")
        span {{ $t('setting__play_source_budget') }}
        span(:class="$style.rangeValue") {{ appSetting['player.sourceSwitch.totalBudget'] }}s
        common-setting-reset-btn(setting-key="player.sourceSwitch.totalBudget" :label="$t('setting__play_source_budget')" :modified="modifiedSet.has('player.sourceSwitch.totalBudget')")
      input(
        type="range" :value="appSetting['player.sourceSwitch.totalBudget']"
        min="8" max="60" step="1" :class="$style.range"
        @input="updateSetting({'player.sourceSwitch.totalBudget': Number($event.target.value)})")
      .p(:class="$style.tip") {{ $t('setting__play_source_budget_tip') }}
    .gap-top
      label(:class="$style.rangeLabel")
        span {{ $t('setting__play_max_consecutive_failures') }}
        span(:class="$style.rangeValue") {{ appSetting['player.maxConsecutiveFailures'] }}
      input(
        type="range" :value="appSetting['player.maxConsecutiveFailures']"
        min="1" max="10" step="1" :class="$style.range"
        @input="updateSetting({'player.maxConsecutiveFailures': Number($event.target.value)})")
      .p(:class="$style.tip") {{ $t('setting__play_max_consecutive_failures_tip') }}
  .gap-top
    base-checkbox(id="setting_player_lyric_s2t" :model-value="appSetting['player.isS2t']" :label="$t('setting__play_lyric_s2t')" @update:model-value="updateSetting({'player.isS2t': $event})")
  .gap-top
    base-checkbox(id="setting_player_lyric_play_lxlrc" :model-value="appSetting['player.isPlayLxlrc']" :label="$t('setting__play_lyric_lxlrc')" @update:model-value="updateSetting({'player.isPlayLxlrc': $event})")
    svg-icon(class="help-icon" name="help-circle-outline" :aria-label="$t('setting__play_lyric_lxlrc_tip')")
  .gap-top
    base-checkbox(id="setting_player_showTaskProgess" :model-value="appSetting['player.isShowTaskProgess']" :label="$t('setting__play_task_bar')" @update:model-value="updateSetting({'player.isShowTaskProgess': $event})")
  .gap-top(v-if="isMac")
    base-checkbox(id="setting_player_showStatusBarLyric" :model-value="appSetting['player.isShowStatusBarLyric']" :label="$t('setting__play_statusbar_lyric')" @update:model-value="updateSetting({'player.isShowStatusBarLyric': $event})")
    svg-icon(class="help-icon" name="help-circle-outline" :aria-label="$t('setting__play_statusbar_lyric_tip')")
  .gap-top
    base-checkbox(id="setting_player_isMaxOutputChannelCount" :model-value="isMaxOutputChannelCount" :label="$t('setting__play_max_output_channel_count')" @update:model-value="handleUpdateMaxOutputChannelCount")
  .gap-top
    base-checkbox(id="setting_player_isMediaDeviceRemovedStopPlay" :model-value="appSetting['player.isMediaDeviceRemovedStopPlay']" :label="$t('setting__play_mediaDevice_remove_stop_play')" @update:model-value="updateSetting({'player.isMediaDeviceRemovedStopPlay': $event})")

dd
  h3#basic_play_quality {{ $t('setting__play_playQuality') }}
  div
    base-checkbox.gap-left(
      v-for="item in playQualityList" :id="`setting_play_quality_${item}`" :key="item"
      name="setting_play_quality" need :model-value="appSetting['player.playQuality']" :value="item" :label="item"
      @update:model-value="updateSetting({'player.playQuality': $event})")

dd
  h3#play_song_transition {{ $t('setting__play_song_transition') }}
  div(:class="$style.transitionRow")
    div(:class="$style.transitionInfo")
      p(:class="$style.transitionDesc") {{ $t('setting__play_song_transition_' + appSetting['player.songTransition'] + '_desc') }}
    div(:class="$style.transitionGroup" role="radiogroup" :aria-label="$t('setting__play_song_transition')")
      button(
        v-for="mode in songTransitionModes" :key="mode.id" type="button" role="radio"
        :aria-checked="appSetting['player.songTransition'] == mode.id"
        :class="[$style.transitionBtn, { [$style.transitionBtnActive]: appSetting['player.songTransition'] == mode.id }]"
        @click="updateSetting({'player.songTransition': mode.id})"
      ) {{ $t('setting__play_song_transition_' + mode.id) }}
dd(:aria-label="$t('setting__play_mediaDevice_title')")
  h3#play_mediaDevice {{ $t('setting__play_mediaDevice') }}
  div
    base-selection.gap-left(v-model="mediaDeviceId" :list="mediaDevices" item-key="deviceId" item-name="label" @click="getMediaDevice" @change="handleMediaDeviceIdChnage")
user-api-modal(v-model="isShowUserApiModal")
</template>

<script>
import { ref, computed, onMounted, onBeforeUnmount, watch } from '@common/utils/vueTools'
import { hasInitedAdvancedAudioFeatures, setMediaDeviceId } from '@renderer/plugins/player'
import { dialog } from '@renderer/plugins/Dialog'
import { useI18n } from '@renderer/plugins/i18n'
import { appSetting, saveMediaDeviceId, updateSetting } from '@renderer/store/setting'
import { setPowerSaveBlocker } from '@renderer/core/player/utils'
import { isPlay } from '@renderer/store/player/state'
import { TRY_QUALITYS_LIST } from '@renderer/core/music/utils'
import { isMac } from '@common/utils'
import apiSourceInfo from '@renderer/utils/musicSdk/api-source-info'
import { userApi } from '@renderer/store'
import UserApiModal from './UserApiModal.vue'
import { useSettingReset } from '@renderer/utils/compositions/useSettingReset'
import { SETTING_KEYS_BY_COMPONENT } from '@renderer/utils/settingKeys'

// Luminous Harmonic: 本组件涉及的设置键（统一登记在 utils/settingKeys.ts）
const SETTING_KEYS = SETTING_KEYS_BY_COMPONENT.SettingPlay


export default {
  name: 'SettingPlay',
  components: {
    UserApiModal,
  },
  setup() {
    // Luminous Harmonic: 设置单项恢复默认（本页涉及的设置键统一登记在 utils/settingKeys.ts）
    const { modifiedSet } = useSettingReset(SETTING_KEYS)
    const songTransitionModes = [
      { id: 'none' },
      { id: 'fade' },
      { id: 'crossfade' },
      { id: 'smart' },
    ]
    const t = useI18n()
    // Luminous Harmonic: 自定义源选择 (自 SettingBasic 平移)
    const isShowUserApiModal = ref(false)
    const getApiStatus = () => {
      let status
      if (userApi.status) status = t('setting__basic_source_status_success')
      else if (userApi.message == 'initing') status = t('setting__basic_source_status_initing')
      else status = t('setting__basic_source_status_failed')
      return status
    }
    // 状态徽标类型：与 getApiStatus() 的判断保持一致
    const statusKind = computed(() => {
      if (userApi.status) return 'success'
      if (userApi.message == 'initing') return 'initing'
      return 'failed'
    })
    const apiSources = computed(() => {
      return [
        ...apiSourceInfo.map(api => ({
          id: api.id,
          name: api.name,
          label: api.name,
          disabled: api.disabled,
        })),
        ...userApi.list.map(api => ({
          id: api.id,
          name: api.name,
          label: `${api.name}${api.id == appSetting['common.apiSource'] ? `[${getApiStatus()}]` : ''}`,
          desc: [/^\d/.test(api.version) ? `v${api.version}` : api.version].filter(Boolean).join(', '),
          description: api.description ?? '',
          author: api.author ?? '',
          statusLabel: api.id == appSetting['common.apiSource'] ? `[${getApiStatus()}]` : '',
          status: api.status,
          message: api.message,
          disabled: false,
        })),
      ]
    })

    const builtinSources = computed(() => apiSources.value.filter(item => !item.id.startsWith('user_api')))
    const customSources = computed(() => apiSources.value.filter(item => item.id.startsWith('user_api')))
    const enabledSourceIds = computed(() => {
      const raw = appSetting['common.enabledApiSources']
      return raw?.trim() ? new Set(raw.split(',').map(id => id.trim()).filter(Boolean)) : new Set(userApi.list.map(api => api.id))
    })
    const isSourceEnabled = id => enabledSourceIds.value.has(id)
    const toggleSource = (id, enabled) => {
      // 空字符串表示全部勾选；首次取消勾选时展开成显式列表
      const next = new Set(enabledSourceIds.value)
      if (enabled) next.add(id)
      else next.delete(id)
      updateSetting({ 'common.enabledApiSources': [...next].join(',') })
    }
    const playQualityList = [...TRY_QUALITYS_LIST, '128k'].reverse()

    const defaultDevice = computed(() => ({ deviceId: 'default', label: t('setting__play_media_device_default') }))
    const mediaDevices = ref([{ deviceId: 'default', label: '' }])
    const getMediaDevice = async() => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        const audioDevices = devices
          .filter(device => device.kind === 'audiooutput')
          .map((device, index) => ({
            deviceId: device.deviceId || `output_${index}`,
            label: device.label || (device.deviceId === 'default' ? defaultDevice.value.label : `${t('setting__play_mediaDevice')} ${index + 1}`),
          }))
        // 默认输出置顶，其余保持系统顺序
        audioDevices.sort((a, b) => (a.deviceId === 'default' ? -1 : b.deviceId === 'default' ? 1 : 0))
        mediaDevices.value = audioDevices.length ? audioDevices : [defaultDevice.value]
      } catch (err) {
        console.warn('[setting] enumerate audio devices failed', err)
        mediaDevices.value = [defaultDevice.value]
      }
    }
    // 进入「播放与音频」设置页时枚举一次，保证下拉框始终有当前设备；启动时仍不枚举以避免常驻 AudioService
    onMounted(() => {
      void getMediaDevice()
    })

    navigator.mediaDevices.addEventListener('devicechange', getMediaDevice)
    onBeforeUnmount(() => {
      navigator.mediaDevices.removeEventListener('devicechange', getMediaDevice)
    })

    const mediaDeviceId = ref(appSetting['player.mediaDeviceId'])
    const handleMediaDeviceIdChnage = async() => {
      if (hasInitedAdvancedAudioFeatures()) {
        await dialog({
          message: t('setting__play_media_device_error_tip'),
          confirmButtonText: t('alert_button_text'),
        })
        mediaDeviceId.value = appSetting['player.mediaDeviceId']
      } else if (appSetting['player.audioVisualization']) {
        const confirm = await dialog.confirm({
          message: t('setting__play_media_device_tip'),
          cancelButtonText: t('cancel_button_text'),
          confirmButtonText: t('confirm_button_text'),
        })
        if (confirm) {
          updateSetting({
            'player.audioVisualization': false,
            'player.mediaDeviceId': mediaDeviceId.value,
          })
        } else {
          mediaDeviceId.value = appSetting['player.mediaDeviceId']
        }
      } else {
        appSetting['player.mediaDeviceId'] = mediaDeviceId.value
      }
    }
    watch(() => appSetting['player.mediaDeviceId'], val => {
      mediaDeviceId.value = val
    })

    const handleUpdatePowerSaveBlocker = (enabled) => {
      if (enabled) {
        if (isPlay.value) setPowerSaveBlocker(true, true)
      } else {
        setPowerSaveBlocker(false, true)
      }
      updateSetting({ 'player.powerSaveBlocker': enabled })
    }

    const isMaxOutputChannelCount = ref(appSetting['player.isMaxOutputChannelCount'])
    const handleUpdateMaxOutputChannelCount = async(enabled) => {
      isMaxOutputChannelCount.value = enabled
      if (appSetting['player.mediaDeviceId'] != 'default') {
        const confirm = await dialog.confirm({
          message: t('setting__play_advanced_audio_features_tip'),
          cancelButtonText: t('cancel_button_text'),
          confirmButtonText: t('confirm_button_text'),
        })
        if (!confirm) {
          isMaxOutputChannelCount.value = false
          return
        }
        await setMediaDeviceId('default').catch(_ => _)
        saveMediaDeviceId('default')
      }
      updateSetting({ 'player.isMaxOutputChannelCount': enabled })
    }


    return {
      songTransitionModes,
      appSetting,
      updateSetting,
      apiSources,
      getApiStatus,
      statusKind,
      builtinSources,
      customSources,
      isSourceEnabled,
      toggleSource,
      isShowUserApiModal,
      mediaDevices,
      mediaDeviceId,
      handleMediaDeviceIdChnage,
      handleUpdatePowerSaveBlocker,
      isMaxOutputChannelCount,
      handleUpdateMaxOutputChannelCount,
      playQualityList,
      isMac,
      // Luminous Harmonic: 设置恢复默认
      modifiedSet,
    }
  },
}
</script>

<style lang="less" module>
// Luminous Harmonic: 切歌过渡模式选择 (复刻 pure-music 分段按钮样式)
.transitionRow {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.transitionInfo {
  flex: 1 1 auto;
  min-width: 200px;
}
.transitionDesc {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--color-font-label);
  line-height: 1.5;
}
.transitionGroup {
  flex: none;
  display: flex;
  border: 1px solid color-mix(in srgb, var(--color-font) 18%, transparent);
  border-radius: 8px;
  overflow: hidden;
}
.transitionBtn {
  padding: 7px 16px;
  border: none;
  background: transparent;
  color: var(--color-font);
  font-size: 13px;
  cursor: pointer;
  transition: background-color 180ms cubic-bezier(0.4, 0, 0.2, 1), color 180ms cubic-bezier(0.4, 0, 0.2, 1);

  & + & {
    border-left: 1px solid color-mix(in srgb, var(--color-font) 14%, transparent);
  }

  &:hover {
    background: color-mix(in srgb, var(--color-font) 6%, transparent);
  }

  &.transitionBtnActive {
    background: color-mix(in srgb, var(--color-primary) 22%, transparent);
    color: var(--color-primary-font);
    font-weight: 500;
  }
}

// ============ 自定义源卡片列表 ============
.sourceCards {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 4px;
}

.sourceCard {
  position: relative;
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
  padding: 12px 14px 12px 16px;
  border: 1px solid var(--ui-border, color-mix(in srgb, var(--color-font) 12%, transparent));
  border-radius: 14px;
  background: var(--ui-panel, color-mix(in srgb, var(--color-content-background) 84%, transparent));
  box-sizing: border-box;
  overflow: hidden;
  transition: background-color 180ms cubic-bezier(0.4, 0, 0.2, 1), border-color 180ms cubic-bezier(0.4, 0, 0.2, 1);

  // 主源选中态的左侧色条
  &::before {
    content: '';
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 3px;
    background: transparent;
    transition: background-color 180ms cubic-bezier(0.4, 0, 0.2, 1);
  }

  &:hover {
    background: var(--ui-hover, color-mix(in srgb, var(--color-font) 6%, transparent));
    border-color: color-mix(in srgb, var(--color-primary) 30%, var(--ui-border, transparent));
  }
}

.sourceCardActive {
  border-color: color-mix(in srgb, var(--color-primary) 55%, transparent);
  background: color-mix(in srgb, var(--color-primary) 8%, var(--ui-panel, transparent));

  &::before {
    background: var(--color-primary);
  }
}

.sourceCardInfo {
  flex: 1 1 auto;
  min-width: 0;
}

.sourceCardHead {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}

.sourceCardName {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 100%;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--color-font);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.versionBadge {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 45%;
  padding: 2px 7px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--color-font) 8%, transparent);
  color: var(--color-font-label);
  font-size: 10px;
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.statusBadge {
  flex: none;
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 10px;
  line-height: 1.5;
  white-space: nowrap;
}

.statusSuccess {
  color: color-mix(in srgb, #2e7d32 75%, var(--color-font));
  background: color-mix(in srgb, currentColor 12%, transparent);
}

.statusFailed {
  color: color-mix(in srgb, #d32f2f 75%, var(--color-font));
  background: color-mix(in srgb, currentColor 12%, transparent);
}

.statusIniting {
  color: var(--color-font-label);
  background: color-mix(in srgb, var(--color-font) 8%, transparent);
}

.sourceCardDesc {
  margin: 5px 0 0;
  font-size: 11px;
  line-height: 1.5;
  color: var(--ui-muted, var(--color-font-label));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sourceCardActions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 14px;
}

.radioLabel {
  font-size: 12px;
  color: var(--color-font);
  white-space: nowrap;
  cursor: pointer;
}

.candidateToggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;

  input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }

  .toggleTrack {
    flex: none;
    position: relative;
    width: 34px;
    height: 19px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--color-font) 20%, transparent);
    border: 1px solid color-mix(in srgb, var(--color-font) 14%, transparent);
    box-sizing: border-box;
    transition: background-color 180ms cubic-bezier(0.4, 0, 0.2, 1), border-color 180ms cubic-bezier(0.4, 0, 0.2, 1);

    &::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 13px;
      height: 13px;
      border-radius: 50%;
      background: var(--color-font);
      box-shadow: 0 1px 3px rgb(0 0 0 / .2);
      transition: transform 180ms cubic-bezier(0.4, 0, 0.2, 1), background-color 180ms cubic-bezier(0.4, 0, 0.2, 1);
    }
  }

  input:checked + .toggleTrack {
    background: color-mix(in srgb, var(--color-primary) 65%, transparent);
    border-color: var(--color-primary);

    &::after {
      transform: translateX(15px);
      background: var(--color-primary-font, #fff);
    }
  }

  input:focus-visible + .toggleTrack {
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 45%, transparent);
  }

  .toggleCaption {
    font-size: 12px;
    color: var(--ui-muted, var(--color-font-label));
    white-space: nowrap;
  }
}

@media (max-width: 720px) {
  .sourceCard {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }
  .sourceCardActions {
    justify-content: flex-end;
  }
}

// Luminous Harmonic: 换源时限规则 — 滑块行
.rangeLabel {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  padding: 2px 0;
}
.rangeValue {
  color: var(--color-primary);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
.range {
  width: 100%;
  accent-color: var(--color-primary);
}
.tip {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--color-font-label);
  line-height: 1.5;
}
</style>
