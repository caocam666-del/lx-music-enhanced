const fs = require('node:fs')
const assert = require('node:assert/strict')
const ts = require('typescript')
const { parse, compileTemplate, compileStyleAsync } = require('@vue/compiler-sfc')
const { ref, watch, nextTick } = require('vue')
const files = ['src/renderer/views/List/index.vue', 'src/renderer/views/List/MyList/index.vue', 'src/renderer/views/List/MusicList/index.vue']
for (const filename of files) {
  const { descriptor } = parse(fs.readFileSync(filename, 'utf8'))
  const compiled = compileTemplate({ source: descriptor.template.content, filename, id: 'test-mylist' })
  assert.deepEqual(compiled.errors, [], filename + ' compiles')
}
const source = fs.readFileSync(files[1], 'utf8')
assert.ok(!source.includes('listSearch'), 'no duplicate playlist search field/state')
assert.ok(source.includes(':data-index="entry.index"'), 'original index preserved for rename/menu')
assert.ok(source.includes(':data-list-id="entry.item.id"'))
const selected = []
const options = ['default', 'love', 'user'].map(id => ({ dataset: { listId: id }, focus() { selected.push('focus:' + id) } }))
let queried = 0
const keyboardCode = source.slice(source.indexOf('    const handleListKeydown ='), source.indexOf('\n    const handleMenuClick ='))
const handleKey = new Function('dom_lists_list', 'handleListToggle', keyboardCode + '\nreturn handleListKeydown')({ value: { querySelectorAll: selector => { queried++; assert.equal(selector, '[role="option"][data-list-id]'); return options } } }, id => selected.push(id))
function key(key, index, tagName = 'LI') { let prevented = false; handleKey({ key, target: { tagName, closest: () => options[index] }, preventDefault() { prevented = true } }); return prevented }
assert.ok(key('ArrowDown', 0)); assert.equal(selected.pop(), 'focus:love')
assert.ok(key('End', 0)); assert.equal(selected.pop(), 'focus:user')
assert.ok(key('Home', 2)); assert.equal(selected.pop(), 'focus:default')
assert.ok(key('Enter', 1)); assert.equal(selected.pop(), 'love')
assert.ok(key(' ', 2)); assert.equal(selected.pop(), 'user')
const beforeQueries = queried; assert.equal(key('Home', 1, 'INPUT'), false); assert.equal(queried, beforeQueries)

function loadTs(file, require, extras = {}) {
  const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const exports = {}; new Function('exports', 'require', 'window', out)(exports, require, extras.window)
  return exports.default
}
const cleanups = []; const listeners = new Map(); let dragOptions; let disabled = true; const positionUpdates = []; let allowed = true
const rows = [{ dataset: {} }, { dataset: { listId: 'default' } }, { dataset: { listId: 'love' } }, { dataset: {} }, { dataset: { listId: 'A' } }, { dataset: { listId: 'B' } }]
const container = { children: rows, querySelectorAll: () => rows.filter(row => ['A', 'B'].includes(row.dataset.listId)) }
const useDrag = loadTs('src/renderer/views/List/MyList/useDarg.ts', id => {
  if (id === '@common/utils/vueTools') return { ref, watch, onBeforeUnmount: fn => cleanups.push(fn), useCssModule: () => ({ dragingItem: 'drag-hashed' }) }
  if (id === '@renderer/store/list/action') return { updateUserListPosition: async value => positionUpdates.push(value) }
  if (id === '@renderer/utils/compositions/useDrag') return { default: opts => { dragOptions = opts; return { setDisabled: value => { disabled = value } } } }
  throw Error(id)
}, { window: { key_event: { on: (name, fn) => listeners.set(name, fn), off: name => listeners.delete(name) }, addEventListener() {}, removeEventListener() {} } })
const drag = useDrag({ dom_lists_list: { value: container }, handleSaveListName() {}, handleMenuClick() {}, canDrag: () => allowed })
listeners.get('key_mod_down')({ event: { target: { tagName: 'INPUT' } } }); assert.equal(disabled, true)
listeners.get('key_mod_down')({ event: { target: { tagName: 'LI' } } }); assert.equal(disabled, false)
dragOptions.onStart(); const a = rows.splice(4, 1)[0]; rows.push(a); dragOptions.onUpdate(5, 4)
assert.deepEqual(positionUpdates, [{ ids: ['A'], position: 1 }])
allowed = false; dragOptions.onUpdate(4, 5); assert.equal(positionUpdates.length, 1)
dragOptions.onEnd(); assert.equal(drag.isModDown.value, false)
listeners.get('key_mod_down')({ event: { target: { tagName: 'LI' } } }); assert.equal(disabled, true)
for (const cleanup of cleanups) cleanup(); assert.equal(listeners.size, 0)

let selector; const classes = new Set(); const renamed = []; const input = { value: 'Renamed', focus() { input.focused = true } }
const row = { dataset: { index: '1' }, classList: { add: value => classes.add(value), remove: value => classes.delete(value) }, querySelector: () => input }
const lists = [{ id: 'A', name: 'Alpha' }, { id: 'B', name: 'Beta' }]
const editList = loadTs('src/renderer/views/List/MyList/useEditList.ts', id => {
  if (id === '@common/utils/vueTools') return { ref, nextTick, useCssModule: () => ({ editing: 'edit-hashed', listsInput: 'input-hashed' }) }
  if (id === '@renderer/store/list/state') return { userLists: lists }
  if (id === '@renderer/store/list/action') return { updateUserList: async values => renamed.push(values), createUserList() {} }
  if (id === '@renderer/plugins/Dialog') return { dialog: {} }
  throw Error(id)
})({ dom_lists_list: { value: { querySelector: value => { selector = value; return row } } } })

const parentSource = fs.readFileSync(files[0], 'utf8')
const parentScript = parse(parentSource).descriptor.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
const document = { activeElement: null }
const Parent = new Function('getListPrevSelectId', 'MyList', 'MusicList', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', parentScript)(async () => 'saved', {}, {}, document, fn => { fn(); return 1 }, () => {})
let focused = ''
const first = { disabled: false, getClientRects: () => [1], focus() { focused = 'first' } }
const last = { disabled: false, getClientRects: () => [1], focus() { focused = 'last' } }
const ctx = { isNarrow: true, drawerOpen: false, $refs: { navigationPanel: { getBoundingClientRect: () => ({}), querySelector: () => first, querySelectorAll: () => [first, last] }, drawerTrigger: { focus() { focused = 'trigger' } } }, $nextTick: fn => fn() }
for (const [name, method] of Object.entries(Parent.methods)) ctx[name] = method.bind(ctx)
ctx.openDrawer(); assert.equal(ctx.drawerOpen, true); assert.equal(focused, 'first')
document.activeElement = last; let prevented = false; ctx.handleDrawerKeydown({ key: 'Tab', shiftKey: false, preventDefault() { prevented = true } }); assert.ok(prevented); assert.equal(focused, 'first')
document.activeElement = first; ctx.handleDrawerKeydown({ key: 'Tab', shiftKey: true, preventDefault() {} }); assert.equal(focused, 'last')
let stopped = false; ctx.handleDrawerKeydown({ key: 'Escape', preventDefault() {}, stopPropagation() { stopped = true } }); assert.equal(ctx.drawerOpen, false); assert.equal(focused, 'trigger'); assert.ok(stopped)
assert.ok(parentSource.includes(':inert="isNarrow && !drawerOpen"'))
assert.ok(parentSource.includes('@click="closeDrawer"'))
;(async () => {
  editList.handleRename(1); await nextTick(); assert.equal(selector, '.user-list[data-index="1"]'); assert.equal(input.focused, true); assert.equal(editList.editIndex.value, 1)
  await editList.handleSaveListName(); assert.equal(renamed[0][0].id, 'B'); assert.equal(renamed[0][0].name, 'Renamed'); assert.equal(editList.editIndex.value, -1)
  const music = fs.readFileSync(files[2], 'utf8')
  const scrollSource = music.slice(music.indexOf('    const handleListViewportScroll ='), music.indexOf('    watch(() => props.listId'))
  const hero = ref(false)
  const onScroll = new Function('heroCollapsed', scrollSource + '\nreturn handleListViewportScroll')(hero)
  onScroll({ target: { classList: { contains: () => true }, scrollTop: 80 } }); assert.equal(hero.value, true)
  onScroll({ target: { classList: { contains: () => true }, scrollTop: 0 } }); assert.equal(hero.value, false)
  assert.equal((music.match(/<base-virtualized-list/g) || []).length, 2)
  assert.ok(music.includes('position: sticky; top: 0'))
  const style = parse(music).descriptor.styles[0].content.replace(/@import[^;]+;/, '')
  const css = await compileStyleAsync({ source: style, filename: files[2], id: 'test-mylist', modules: true, preprocessLang: 'less' })
  assert.deepEqual(css.errors, [])
  assert.ok(/\.list-item\.selected\s*\{/.test(css.code), 'selection class must remain global, not CSS-module hashed')
  assert.ok(/\.list-item\.active\s*\{/.test(css.code), 'current playing class must remain global')
  console.log('PASS: 3 Vue templates; semantic keyboard navigation; rename uses original index; semantic drag reorder/disabled guards; drawer focus loop/Escape/restore; hero collapse preserves 2 virtualized branches and pinned search')
})().catch(error => { console.error(error); process.exitCode = 1 })
