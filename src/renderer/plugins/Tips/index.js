import tips from './Tips'

let instance
let previousText = ''
let pendingTimer
let isDragging = false
let generation = 0

// A control with aria-label already has an accessible name. Use the in-app
// tooltip only; leaving native title active creates a second browser bubble.
export const normalizeTipElement = element => {
  if (!element?.matches?.('[title][aria-label]')) return
  if (!element.getAttribute('aria-label')?.trim()) return
  element.removeAttribute('title')
  if (element.matches('button, a, [role="button"]')) element.removeAttribute('ignore-tip')
}
const normalizeTree = element => {
  normalizeTipElement(element)
  element?.querySelectorAll?.('[title][aria-label]').forEach(normalizeTipElement)
}
const getTips = target => {
  let element = target?.nodeType === 1 ? target : target?.parentElement
  while (element && element !== document.documentElement) {
    const text = element.getAttribute('aria-label')?.trim()
    if (text && !element.hasAttribute('ignore-tip')) return text
    element = element.parentElement
  }
  return ''
}
const hideTips = () => {
  ++generation
  clearTimeout(pendingTimer)
  instance?.cancel()
  instance = null
  previousText = ''
}
const scheduleTip = event => {
  normalizeTree(event.target)
  const text = getTips(event.target)
  if (isDragging || !text) { hideTips(); return }
  if (instance && previousText === text) return
  hideTips()
  const request = generation
  const x = event.clientX
  const y = event.clientY
  pendingTimer = setTimeout(() => {
    if (request !== generation || isDragging || !event.target?.isConnected) return
    previousText = text
    instance = tips({ message: text, autoCloseTime: 10000, position: { top: y + 12, left: x + 8 } }, {
      beforeClose(closed) {
        if (instance !== closed) return
        instance = null
        previousText = ''
      },
    })
  }, 400)
}
setTimeout(() => {
  normalizeTree(document.body)
  // Component updates may reintroduce a bound title. Remove it before the
  // browser can open a tooltip. Observing only these attributes avoids polling.
  const observer = new window.MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') normalizeTipElement(record.target)
      else for (const node of record.addedNodes) normalizeTree(node)
    }
  })
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['title', 'aria-label'] })
  document.body.addEventListener('mouseover', scheduleTip, true)
  document.body.addEventListener('mousemove', scheduleTip, { passive: true })
  document.body.addEventListener('mouseleave', hideTips)
  document.body.addEventListener('click', hideTips, true)
  document.body.addEventListener('contextmenu', hideTips, true)
  window.app_event.on('focus', hideTips)
  window.app_event.on('dragStart', () => { isDragging = true; hideTips() })
  window.app_event.on('dragEnd', () => { isDragging = false })
  window.addEventListener('pagehide', () => { hideTips(); observer.disconnect() }, { once: true })
})
