import { defineAsyncComponent } from 'vue'
import upperFirst from 'lodash/upperFirst'
import camelCase from 'lodash/camelCase'

// Keep tiny primitives synchronous. Feature components (dialogs, file/tag
// tools, download helpers) are not evaluated before the first window frame.
const primitives = require.context('./base', true, /\.vue$/)
const features = require.context('./', true, /^\.\/(?:common|material|layout)\/.*\.vue$/, 'lazy')
const vueFileRxp = /\.vue$/
export const isGlobalComponentPath = filePath => filePath.split('/').every((path, index, arr) => {
  const char = path.charAt(0)
  return vueFileRxp.test(path) || char.toUpperCase() !== char || arr[index + 1] === 'index.vue'
})
const componentName = filePath => upperFirst(camelCase(filePath.replace(/\.vue$/, ''))).replace(/Index$/, '')

export default app => {
  for (const path of primitives.keys()) {
    const filePath = `base/${path.replace(/^\.\//, '')}`
    if (!isGlobalComponentPath(filePath)) continue
    const component = primitives(path)
    app.component(componentName(filePath), component.default || component)
  }
  for (const path of features.keys()) {
    const filePath = path.replace(/^\.\//, '')
    if (!isGlobalComponentPath(filePath)) continue
    app.component(componentName(filePath), defineAsyncComponent({
      loader: async() => {
        const component = await features(path)
        return component.default || component
      },
      // Late dialogs have no placeholder flicker and retain all Vue attributes.
      delay: 0,
      suspensible: false,
    }))
  }
}
