import { onBeforeUnmount, ref, watch, type Ref, useCssModule } from '@common/utils/vueTools'
import { updateUserListPosition } from '@renderer/store/list/action'
import useDrag from '@renderer/utils/compositions/useDrag'

export default ({ dom_lists_list, handleSaveListName, handleMenuClick, canDrag = () => true }: {
  dom_lists_list: Ref<HTMLElement | null>
  handleSaveListName: () => Promise<void> | void
  handleMenuClick: () => void
  canDrag?: () => boolean
}) => {
  const isModDown = ref(false)
  const styles = useCssModule()
  let originalIds: Array<string | undefined> = []
  const { setDisabled } = useDrag({
    dom_list: dom_lists_list,
    dragingItemClassName: styles.dragingItem,
    filter: 'default-list',
    onStart() {
      // Derive the dragged id from the real DOM rather than subtracting a
      // fragile fixed number of section headings/system rows from oldIndex.
      originalIds = [...(dom_lists_list.value?.children ?? [])].map(node => (node as HTMLElement).dataset.listId)
    },
    onUpdate(_newIndex: number, oldIndex: number) {
      if (!canDrag()) return
      const id = originalIds[oldIndex]
      const users = [...(dom_lists_list.value?.querySelectorAll<HTMLElement>('.user-list') ?? [])]
      const position = users.findIndex(node => node.dataset.listId === id)
      if (id && position >= 0) void updateUserListPosition({ ids: [id], position })
    },
    onEnd() { reset() },
  })
  const reset = () => { isModDown.value = false; setDisabled(true) }
  const handle_key_mod_down = ({ event }: LX.KeyDownEevent) => {
    const target = event?.target as HTMLElement | null
    if (!target || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable || !canDrag()) return
    if (!isModDown.value) {
      isModDown.value = true
      setDisabled(false)
      void handleSaveListName()
    }
    handleMenuClick()
  }
  watch(canDrag, allowed => { if (!allowed) reset() })
  window.key_event.on('key_mod_down', handle_key_mod_down)
  window.key_event.on('key_mod_up', reset)
  window.addEventListener('blur', reset)
  onBeforeUnmount(() => {
    window.key_event.off('key_mod_down', handle_key_mod_down)
    window.key_event.off('key_mod_up', reset)
    window.removeEventListener('blur', reset)
    setDisabled(true)
  })
  return { isModDown }
}
