import { computed, ref } from '@common/utils/vueTools'
import { downloadStatus } from '@renderer/store/download/state'

// Keep the historical "runing" id: useListInfo and saved consumers depend on it.
export default (listAll = ref([]), activeTab = ref('all')) => {
  const tabs = computed(() => {
    const tasks = listAll.value
    return [
      { label: window.i18n.t('download__all'), id: 'all', count: tasks.length },
      { label: window.i18n.t('download__running'), id: 'runing', count: tasks.filter(task => task.status === downloadStatus.RUN || task.status === downloadStatus.WAITING).length },
      { label: window.i18n.t('download__paused'), id: 'paused', count: tasks.filter(task => task.status === downloadStatus.PAUSE).length },
      { label: window.i18n.t('download__error'), id: 'error', count: tasks.filter(task => task.status === downloadStatus.ERROR).length },
      { label: window.i18n.t('download__finished'), id: 'finished', count: tasks.filter(task => task.status === downloadStatus.COMPLETED).length },
    ]
  })

  return { tabs, activeTab }
}
