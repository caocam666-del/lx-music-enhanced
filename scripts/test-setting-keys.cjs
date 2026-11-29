const fs = require('node:fs')
const assert = require('node:assert/strict')
const files = ['zh-cn', 'zh-tw', 'en-us']
const catalogs = {}
for (const locale of files) {
  const source = fs.readFileSync(`src/lang/${locale}.json`, 'utf8')
  const keys = [...source.matchAll(/^\s*"([^"\\]+)"\s*:/gm)].map(match => match[1])
  assert.equal(new Set(keys).size, keys.length, `${locale} has duplicate translation keys`)
  catalogs[locale] = JSON.parse(source)
}
const source = fs.readFileSync('src/renderer/views/Setting/settingCategories.js', 'utf8').replace(/export const /g, 'const ')
const { categories, legacy } = new Function(source + ';return {categories:SETTING_CATEGORIES,legacy:LEGACY_SETTING_CATEGORIES}')()
assert.equal(categories.length, 10)
assert.equal(new Set(categories.map(item => item.id)).size, 10)
const components = categories.flatMap(item => item.components)
assert.equal(components.length, 17)
assert.equal(new Set(components).size, components.length, 'one settings component must not be mounted in multiple categories')
for (const [alias, id] of Object.entries(legacy)) assert.ok(categories.some(item => item.id === id), `${alias} points to unknown category`)
for (const locale of files) {
  for (const category of categories) assert.ok(catalogs[locale][category.titleKey], `${locale}: missing ${category.titleKey}`)
  for (const key of ['setting__play_detail_window_controls', 'setting__play_detail_window_controls_always', 'setting__play_detail_window_controls_auto', 'setting__play_detail_window_controls_tip', 'setting__playbar_color_source', 'setting__playbar_color_theme', 'setting__playbar_color_cover', 'setting__playbar_color_tip', 'ui_detail_layout_standard', 'ui_detail_layout_split', 'setting__list_local_cover_online', 'ui_playlist_track_count']) assert.ok(catalogs[locale][key], `${locale}: missing ${key}`)
}
assert.ok(categories.find(item => item.id === 'appearance_window').prefixes.includes('setting__playbar_'))
assert.ok(categories.find(item => item.id === 'playback_audio').excludePrefixes.includes('setting__playbar_'))
console.log('PASS: no duplicate locale keys; 10 categories, 17 unique components; legacy routes and new control labels present in all languages')
