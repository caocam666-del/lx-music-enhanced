# 第三阶段实施进度

基线：313934d（进度条普通样式颜色修复），此前为 b9ddca8。

## 本阶段已实现

- PlayDetail 是 plain Less 样式，模板曾引用 `$style.artworkSquare`。展开分支执行时 `$style` 未定义，导致渲染失败。改用与其 plain CSS 匹配的 `artworkSquare` class。
- 详情根节点增加稳定的 `data-player-detail` 属性，后续浏览器验证直接检查 overlay，而非仅检查 store 值。
- SearchInput 内部输入声明由容器负责 focus ring，全局 focus-visible 排除这个输入；其余按钮和输入的键盘焦点不变。
- 首页卡片读取 getListMusics 的第一首，不用名字首字代替真实图片。已有 picUrl 直接显示，缺失则复用 getPicPath（已有本地内嵌/在线解析入口）。最多三个并发 worker；用 revision 丢弃过期结果，监听 myListUpdate 刷新，卸载移除监听。
- 首页 cover URL 写入独立 reactive map，不依赖 markRaw 的歌曲对象被直接修改后触发渲染。

## 可重复测试

- `node scripts/test-detail-template.cjs`：Pug 使用 HTML doctype 编译，真实模板通过 Vue SSR 测试关闭/展开圆盘/展开方形；展开时歌词和底栏同时存在。
- `node scripts/test-home-covers.cjs`：执行实际 Home setup block，注入歌单和图片解析依赖；覆盖首曲而非第二首、已有封面、解析缺图、本地内嵌、空歌单、列表事件刷新、并发上限与卸载清理。
- ESLint：Home、PlayDetail、SearchInput 已通过。

## 封面与任务业务后续进展

- 本地歌曲接入有界封面队列，接受内嵌 data:image URL。列表图片始终有 DOM 节点，完成回调对当前消费者写入 src，解决 markRaw 歌曲元数据不触发重绘的问题。
- 新增 list.localCoverOnline，默认关闭；启用后仅查询标题、歌手、专辑，查询对象剥离 filePath/songId/原始本地id。关闭时不执行在线查询。
- 本地图片 worker 将大图缩为最长边512px；不支持离屏画布时返回内嵌 data URL，而非无法在HTTP renderer读取的原始临时路径。
- 移除下载任务只停止选中任务，修正原逻辑同时停止其他运行任务的问题。
- `node scripts/test-local-covers.cjs` 和 `node scripts/test-download-removal.cjs` 已通过；本地封面相关源码 ESLint通过。主渲染器集成构建已成功（期间修正新歌单模板索引类型）。
- 下载页及在线歌单页已由 scoped 实现完成、定向lint通过，目前留在工作区待主代理审查和真实窗口验收，尚未作为已交付界面。

## 页面、布局与控件整合进展

- 下载页已实测五种任务状态；舒适槽高84px/卡片76px、紧凑槽高68px/卡片60px；单行不超过三个操作入口；切换到失败筛选后不会保留隐藏任务选择。
- 在线歌单网格与详情hero重排完成。实际鼠标点击卡片进入详情后，hero、标题、返回按钮和歌曲可见；当前测试路径未复现空白，但失败来源/网络回归仍需补。
- 我的列表新导航/窄窗抽屉/语义键盘/动态索引拖拽实现完成；删除左侧重复搜索框，保留歌曲搜索。函数和模板回归通过，窄窗真实窗口仍待检。
- 设置页按10类/17独立组件重排，已访问面板保留挂载。真实浏览器验证旧query、类别数量、控件点击绑定、面板DOM保留和色源搜索分类。三语言无重复键。
- 主播放栏独立设置 common.playBarColorSource=theme/cover。12组合浏览器检查进度、时间、收藏、桌面歌词、音量和循环色值一致，重复添加入口只剩一个。
- 详情封面模式按钮合入左下工具组，新增常规/左右两栏布局切换。实测布局切换保留同一歌词DOM和当前歌曲，旧独立按钮区域不存在。
- 详情实际鼠标入口、overlay尺寸、图标、底栏和Esc关闭已通过；不再依赖直接改ref验证。
- 新流光六色场和真实频谱律动已接入，算法/生命周期回归通过；需进一步视觉和实际播放验收。
- 灵动岛复位审计发现清理偏移遗漏及普通窗口尺寸误覆盖，已修正renderer清空display/offset以及主进程按mode复位。
- 最新主进程与主渲染器生产构建均exit0。未打新安装包，未推送或发布。

## 歌单统一滚动与窄窗焦点回归

- VirtualizedList 新增普通 header 与 sticky 插槽，头部高度参与可见行计算；歌曲 content 明确 relative，scrollToIndex 加入头部偏移。新增渲染帧取消/卸载保护和滚动取消的空回调保护。
- 在线歌单详情将返回、封面、标题、简介一起放入虚拟滚动 header，搜索工具栏放在 sticky 插槽。加载/筛选空态时仍保留页面头部。
- 实测 header 高306px、滚动606px时 header 上划606px；工具栏 top=滚动区 top=92px；首个可见索引5与数学预期相同。scrollToIndex(10) 行顶与工具栏底误差0.11px，回到顶部hero复原。无头部下载列表行高和多选回归仍通过。
- 歌单卡片保存所选元数据后再进入详情；加载时立即显示所选头部。store 的过期失败不再清空新歌单；当前失败保留 id/标题/返回入口，叶节点 catch 防止未处理路由错误。`test-playlist-load-races.cjs`通过。
- 760px真实鼠标抽屉测试发现nextTick聚焦早于CSS可见性生效，已改为绘制帧后聚焦并在关闭/卸载取消帧。重新实测打开后焦点进入关闭按钮，Esc关闭恢复触发按钮，导航inert正确，页面仅一个歌曲搜索。
- 开发热更新会因旧的ESLint类型诊断保留旧模板；本轮已完整刷新后检查实际组件/插槽，避免测到旧页面。未为消除缓存诊断而更改设置API签名。

- 额外修复启动迁移：原逻辑在persisted存在时丢弃migrateSetting结果。现在从最新已提交快照迁移，并通过merge跳过undefined，保留0/false/default值与并发新修改；隐藏启动tray安全在merge后应用。真实迁移代码单测 `test-setting-store.cjs`通过，主进程生产构建exit0。
- 本轮最终滚动/抽屉源码ESLint通过，主渲染器生产构建exit0。

## 统一悬浮玻璃搜索与固定返回（最新要求）

- 顶部主搜索、在线歌曲搜索、我的列表歌曲搜索、设置搜索、Ctrl+F旧浮动搜索均使用data-search-glass共享外框：14%主题表面染色、20px背景模糊、独立阴影与14px圆角。
- 聚焦仅通过外框focus-within画3px外晕；内部input/button不再叠outline/box-shadow，输入背景透明。旧搜索整体外壳去底板，建议列表分离为8px间距的独立玻璃浮层；空建议不留边框残线。
- 吸顶工具栏本身背景透明，不用整块底板与搜索框相粘连。
- 按最新要求把返回区从虚拟header移出，独立占据页面顶部空间；封面/简介仍自然滚动，歌曲搜索仍吸顶。实测backFixed/backHit/backOutsideScroll全true，滚动时返回按钮坐标不变且命中仍是返回按钮。
- `test-search-glass.cjs`已在实际页面覆盖所有五类搜索入口，计算样式均为alpha0.14+blur20px、内部outline:none/boxShadow:none、外框3px高亮。`test-playlist-sticky.cjs`验证虚拟行和固定返回几何仍正确。

## 仍待完成（不得视为交付完成）

- 真实 Electron 鼠标点击所有详情入口、过渡和关闭的验证。
- 本地歌曲内嵌图/在线开关在真实窗口和重启后的验证，封面缓存/超时的进一步测试。
- 歌单空白的更多音源/网络故障实机及返回路径回归（已完成竞态单测和成功路径真实点击）。
- 下载、歌单、我的列表、设置页窄窗/缩放/主题可达性和真实视觉回归。
- 波浪/胶囊/普通进度条与控件同色及主题切换验证。
- 设置重启保存、全量构建、性能、打包和安装后冒烟。

本阶段仅进行本地提交，无推送或发布。
