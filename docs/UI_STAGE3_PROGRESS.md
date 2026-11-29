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

## 仍待完成（不得视为交付完成）

- 真实 Electron 鼠标点击所有详情入口、过渡和关闭的验证。
- 本地歌曲列表封面队列接入、持久化联网匹配开关及匹配失败策略。
- 下载、歌单、我的列表、设置页完整视觉重设计与可达性回归。
- 波浪/胶囊/普通进度条与控件同色及主题切换验证。
- 设置重启保存、全量构建、性能、打包和安装后冒烟。

本阶段仅进行本地提交，无推送或发布。
