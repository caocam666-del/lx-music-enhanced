# 体验与性能修复：本地测试记录

## 发布边界

用户明确要求：先交本地测试包，用户手动测试且再次明确通知后才能发布。本轮不推送代码或标签、不修改 GitHub Release、不上传资产或更新自动更新清单。版本号暂不修改。

## 基线

- 仓库基线：5ac662f（2.14.0）。
- 优化前现有生产主入口 renderer.js：2,028,880 bytes。
- 原组件注册在启动时同步 require 全局功能组件；原路由静态 require 所有页面。
- 尚未量测新构建冷启动时间；不能仅凭包拆分声称启动提速百分比。

## 已落地、待整合验收

- 窗口最大化/还原使用显式记忆真实窗口位置尺寸、当前显示器工作区（包含负坐标）；修复透明无边框窗口 unmaximize 无效。几何回归覆盖四次切换和已被 OS 原生最大化的恢复路径。
- 顶栏新增显式 no-drag 空白区接收双击，上沿保留8px原生拖动条。避免依赖drag区域不可靠的DOM事件或同时使用mousedown计时器/dblclick造成重复切换。
- tooltip：带aria-label的控件保留应用内提示，移除原生title重复提示；组件重新绑定title时同样归一化。取消离开后仍排队弹出的提示，保留aria可访问名称。
- 四个定位工具栏分支均紧邻添加回顶部，复用原scrollTo(0,true)，保留原定位闪烁。
- 功能组件使用按需异步加载，基础控件保留同步注册；路由懒加载正在整合。
- 三种播放栏共享频谱开关，和详情/设置复用输出设备确认，更新两个既有可视化gate。
- 方形封面底部28柱真实频谱；双栏波长8.4/幅度1.8而常规保持4.17/2.4；双栏歌词滚动锚点0.5并修正半行高度及对称占位。
- 详情主播放按钮纯色轻阴影，工具组件根元素统一hover/focus发光缩放。
- 全局封面取色off/soft/strong，在主区域按35%/60%柔和混合，生成完整accent阶梯、不修改正文可读性色；写入main可逆层而不是污染root主题，关闭恢复所有原始值和important优先级。空闲不保留动画帧。

## 当前可复跑测试

- `node scripts/test-window-geometry.cjs`
- `node scripts/test-single-tooltips.cjs`
- `node scripts/test-global-cover.cjs`
- `node scripts/test-visual-polish-v2.cjs`
- `node scripts/test-toggle-visualization.cjs`

这些测试已通过；生产窗口交互、可视化设备确认、统计持久化/筛选、动态组件路由、冷启动对比与本地安装包仍需收口。
