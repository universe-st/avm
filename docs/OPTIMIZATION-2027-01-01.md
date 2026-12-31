# 2027-01-01 全面性能优化轮（0.1.145 / versionCode 146）

> 状态：已落地（记录） · 日期：2027-01-01
> 目标：不改玩法数值、剧情、存档、碰撞、界面语义，消除探索场景每帧常驻与周期性卡顿源。
> 方法：真 Chromium（390×844 DPR2，Playwright + CDP CPU Profiler 200µs 采样 + 逐 Graphics 渲染耗时探查 + 页面内方法包裹计时）对比优化前后；每项独立 commit + push + 邮件汇报 kuangthree@qq.com。

## 基线热点（真 Chromium 探针）

- 慈宁宫 idle：30 个 Graphics 中，四狮水槽 `channels` 2640 条指令 ≈1.25ms/帧、5 座门框各 725 条合计 ≈1.55ms/帧、双闩槽 267 条约 0.2ms/帧、落瓣 2886 条约 0.19ms/帧、摇杆 base/knob 约 0.45ms/帧。
- 坤宁宫：两只可见石狮常态喷水各 1506 条指令合计 ≈0.99ms/帧；水纹 2836 条 + 落瓣 1040 条；13 只巡逻每帧 revealFor `hasLineOfSight` ≈90µs/帧 idle；宫门每帧最多 4 次 LOS。
- 慈宁宫/坤宁宫移动：白雾每 100ms 全量重画并整张 576×864 `texImage2D` 上传，单次 `refresh()` ≈5.2ms（本机 headless，手机更慢）。
- 原因归类：Phaser 4 `GraphicsWebGLRenderer` 每帧都会遍历 commandBuffer 重新三角化路径（earcut/描边细分）；CanvasTexture 每次 `refresh()` 全量上传。

## 六项优化

| # | commit | 内容 | 实测 |
| --- | --- | --- | --- |
| 1 | `38a236b` | 新增 `src/render/graphics-bake.ts`：解析 commandBuffer 求包围盒（支持 SAVE/TRANSLATE/SCALE/ROTATE/LINE_STYLE，未知指令回退），把静态 Graphics 一次性烘焙为 CanvasTexture + Image；超 4096 边长或 4M 像素预算回退 Graphics；接入四狮水槽 `WaterwayVisual`（状态变化原地重烘）、`GateVisual` 门框、`DoubleBoltsVisual` 闩槽、坤宁宫 `KunningPuzzles` 两座门框与 feederStone | 慈宁宫 idle Phaser 脚本占比 20.51%→16.24%；单对象渲染 四狮水槽 151.5→0ms/2s、5 门框 187.3→0ms/2s、闩槽 23.7→0ms/2s |
| 2 | `806db62` | `CiningLionVisual` 喷水弧 `strokeRoundPolyline` 改连续 `beginPath/moveTo/lineTo/strokePath` + 两端圆帽（Phaser StrokePath 自带连接四边形） | 喷水 Graphics 指令 1506→741（−51%）；两只可见狮喷水渲染 0.99→0.60ms/帧（−39%） |
| 3 | `07db5a7` | `CiningFog`：探索遮罩改普通离屏 canvas（不再创建/刷新纹理）；白雾改 4×4 分块（每块 144×216），纯函数几何相交判定（视野多边形/命中墙格/环境光圆/新揭示格圆），只重画并 refresh 脏块；上一帧画过的块一并恢复；refresh/rebuild/销毁保留全量语义 | 每次更新平均 4/16 块；上传像素 1.9M→0.5M/次（−74%）；单次雾更新 6.3→4.8ms，refresh 5.2→3.3ms；走一圈后增量雾面与 refresh() 全量重画逐像素 0 差异 |
| 4 | `3e703d2` | `FieldEnemies.revealFor(key,pos)` 加缓存：视野版本号/visible 大小/房间/玩家 10px/实体 4px 失效；无 visionRevision 的测试上下文不缓存；`KunningPuzzles.gateNearAndSeen` 缓存宫门 LOS（10px 量化），`drawBarrier` 未显形提前返回；`DataMapScene` 敌人上下文补 visionRevision | revealFor 累计 12.5→6.2ms/2.5s（−50%）；drawBarrier 22→10µs/帧 |
| 5 | `e02f2d2` | `VirtualJoystick` base/knob 从 Graphics 改 Image，按「模式 × 按下态」缓存烘焙贴图（base 248²、knob 92²），临时 Graphics 不入显示列表；原 `paintBase/paintKnob` 矢量画法不变；交互/禁用变暗/引导拖拽/销毁清理全部保留 | 摇杆约 0.45ms/帧→0（depth 3200/3201 Graphics 条目消失）；guideDrag/setMode/setEnabled 实测正常；截图摇杆区仅抗锯齿像素差异 |
| 6 | `1c60442` | `FieldGarden` 水纹/落瓣按相机 worldView+160px 裁剪（streak/椭圆涟漪/漂移落瓣/环境落瓣；池整块离屏时跳过 explored 扫描；无相机假场景不裁剪）；涟漪 `strokeEllipse` 32→16 点、落瓣 `fillEllipse` 32→12 点、环境落瓣 32→10 点 | 坤宁宫水池处水纹指令 2836→1492（−47%）、落瓣 1560→570（−63%）；慈宁宫落瓣 2886→1326（−54%）；远离水域裁剪为 0；视觉差异 ≤0.18% 小椭圆抗锯齿边缘 |

## 最终 profile（真 Chromium 390×844 DPR2）

| 场景 | Phaser 脚本占比 前→后 | 备注 |
| --- | --- | --- |
| 慈宁宫 idle | 20.51% → 11.1% | −46% |
| 慈宁宫 move | 21.66% → 12.39% | −43% |
| 坤宁宫 idle | 15.43% → 14.9% | 主要受 60fps vsync 封顶影响 |
| 坤宁宫 move | 14.67% → 10.29% | −30% |
| 御膳房 move | 11.95% → 9.79% | −18% |

## 护栏与验证

- 新增：`test/graphics-bake.test.ts`、`test/cining-fog-tiles.test.ts`、`test/joystick-image-bake.test.ts`、`test/field-garden-fx-perf.test.ts`；更新 `test/cining-enemies-wiring.test.ts`、`test/cining-petals.test.ts`、`test/kunning-water-geometry.test.ts` 旧实现细节断言（保留语义与阈值意图）。
- 最终 `pnpm check`：358 文件 / 3908 用例 + vendor 281/314/426/404 + assets pass。
- 真 Chromium 证据（gitignored）：`.evidence/perf-20270101/`（profile before/after JSON、每项截图对比、雾面增量 vs 全量 0 差异校验、摇杆交互日志）。

## 已知边界

- 海量不可见对象（雾未揭示的立物/overhead，坤宁宫约 3100 个 `visible=false`）仍参与 Phaser 显示列表按深度排序（约 1% 采样），本轮未改显示列表结构以保持零行为风险。
- 慈宁宫/坤宁宫外景的 CanvasTexture 动态文本（HUD 秒数等）与战斗场景动画本轮未改；战斗场景不是本次卡顿来源，保持原样。
