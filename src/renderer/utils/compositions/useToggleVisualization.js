import { ref } from '@common/utils/vueTools'
import { dialog } from '@renderer/plugins/Dialog'
import { setMediaDeviceId } from '@renderer/plugins/player'
import { appSetting, updateSetting, saveMediaDeviceId, setEnableAudioVisualization } from '@renderer/store/setting'

// Shared pending flag prevents concurrent device-confirm dialogs from the
// playback bar and detail toolbar, both of which may be mounted together.
const pending = ref(false)
export const useToggleVisualization = () => {
  const toggleAudioVisualization = async(value) => {
    if (pending.value) return
    pending.value = true
    try {
      const enabled = typeof value === 'boolean' ? value : !appSetting['player.audioVisualization']
      if (enabled && appSetting['player.mediaDeviceId'] !== 'default') {
        const confirmed = await dialog.confirm({
          message: window.i18n.t('setting__player_audio_visualization_tip'),
          cancelButtonText: window.i18n.t('cancel_button_text'),
          confirmButtonText: window.i18n.t('confirm_button_text'),
        })
        if (!confirmed) return
        try { await setMediaDeviceId('default') } catch { return }
        saveMediaDeviceId('default')
      }
      updateSetting({ 'common.playBarVisualization': enabled })
      setEnableAudioVisualization(enabled)
    } finally { pending.value = false }
  }
  return { toggleAudioVisualization, visualizationPending: pending }
}
