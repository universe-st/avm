# CG 视频性能：为什么不用 Phaser Video GameObject

> 状态：有效 · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

> 2026-10-29。真机反馈：开场 CG 在手机上播放明显卡顿（掉帧、和音轨不同步）。
> 排查后改成「DOM `<video>` 直显 + canvas 只画 UI」，帧不再经过 canvas。

## 1. 现象与根因

| | |
| --- | --- |
| 现象 | 手机上开场 CG 播放卡顿；视频本身 720p / 2.06 Mbps / 24fps / 3.4 MB，规格很轻 |
| 根因 | `this.add.video()` 每帧把 720×1280 的画面**上传成 GPU 纹理**再重绘 canvas（`requestVideoFrameCallback` → `texImage2D` → 整屏 redraw）。解码器跟得上，时间全花在上传和重绘上。中低端 Android WebView 的 GPU/主线程顶不住 |

规格本身没问题，所以**转码降码率只能缓解、不能根治**。

## 2. 现在的做法

```text
<body>
  <video>    ← position: fixed; object-fit: contain; z-index: 0; pointer-events: none
  <canvas>   ← 透明（main.ts 的 transparent: true），z-index: 1，只画 UI
```

- 视频帧由**浏览器合成器直接输出**，不经过 canvas，纹理上传成本归零。
- Phaser 侧不再创建 Video GameObject；只从 `this.cache.video.get(key).url` 取地址，自己建 `<video>`。
- 场景 camera 背景设 `rgba(0,0,0,0)`，把下面的视频露出来。
- UI（状态文案 / 跳过 / 开启声音）仍在 Compose 里，叠在透明 canvas 上。

## 3. 三个必须记住的坑

1. **canvas 默认是普通文档流**，`<video>` 是 `position: fixed`。定位元素永远画在非定位元素上面，
   **跟 DOM 顺序无关**——只把 video 插在 canvas 前面，结果是「视频能看、按钮全被盖住」。
   必须在挂载时给 canvas 加 `position: relative; z-index: 1`，场景 shutdown 再还原。
2. **`this.cache.video.get(key)` 返回的不是 `<video>` 元素**（Phaser 4 只存 `{ url, noAudio, crossOrigin }`）。
   自己建元素时从 `.url` 取地址；写 `element.setAttribute(...)` 会报 `element.setAttribute is not a function`。
3. **透明 canvas 是全局的**：`main.ts` 的 `transparent: true` 之后，每个内容场景都要自己铺不透明背景色，
   否则会透出 body 的渐变。目前只有 `ch01-opening` 设成透明。

## 4. 收益与代价

- 收益：视频播放期间的每帧 GPU 上传消失，手机上只剩合成器硬解 + UI 重绘。
- 代价：视频画在 canvas 下面，**Phaser 的滤镜/相机特效加不到视频上**；要做画面特效用 CSS filter 或后期视频。
- 兼容：`playsinline` / `webkit-playsinline` 必须给，否则 iOS 会强制全屏播放。
  未挂载到 DOM 的 `<video>` 在 iOS 上不解码，表现是「有进度、没画面」。

## 5. 验证清单

- `?stage=scene.ch01.open`：视频可见、右下「跳过」可见、canvas 透明、播完自动进寝室。
- 进寝室后 `canvas.style.zIndex` 应恢复成空（`getComputedStyle` 为 `auto`）。
- 手机上重点看：开头 3 秒是否掉帧、音画是否同步、切场景时画面是否闪黑。

## 6. 2026-10-31 补充：9:16 视频的上下黑边（2026-12-12 改成近墨色画框）

`720×1280` 的成片放进 `390×844`（9:19.5）视口时，`contain` 会在上下各留约 75 CSS px 黑边。解决方案不是重出视频，而是 `src/ui/video-surface.ts` 的双层挂载：

- 背景层：同源 `<video>`，`object-fit:cover` + `VIDEO_BACKDROP_FILTER` + `scale(VIDEO_BACKDROP_SCALE)`，永远 muted + loop；
- 前景层：同源 `<video>`，`object-fit:contain`，保留完整构图与声音；
- 两层都由合成器直出，仍然不经过 canvas；跳过按钮在 DOM 层，带 `env(safe-area-inset-*)`。

**2026-12-12 美化**：背景层原来是 `blur(28px) brightness(.55) saturate(.9)` + `scale(1.06)`，暖色画面下上下两条带读起来是**发灰的橄榄色污带**。现在压到近墨色，两个常量是唯一真值：

| 常量 | 值 |
| --- | --- |
| `VIDEO_BACKDROP_FILTER` | `blur(28px) brightness(.1) saturate(.6)` |
| `VIDEO_BACKDROP_SCALE` | `1.18` |

`pixel-transition.ts` 的过渡层**直接 import 这两个常量**（不许在那边另写一份字面量），所以「视频 → 马赛克」那一拍上下两条带同色。画框感交给调用方在画面边缘补东西——开场动画（`src/scenes/ch01-opening-scene.ts` 的 `buildFrame()`）按前景 `contain` 矩形加三样：

- **1px 鎏金线**：画面外沿一圈（`drawFrameRule()`，线 alpha 0.62 / 四角角标 0.85），把「没铺满」读成「装裱画框」；
- **章节字卡**：「第一章 · 权力之梦」（文案取 `CH01_END_CARD.kicker`），像素字体 36 + 一条 320×2 金线；
  时间线按**视频时间**走（0.3s 起淡入、3.32s 起淡出、3.74s 淡完），不挂 tween——tween 走 Phaser 时钟，
  主线程被截图 / 解码卡一下就会比视频慢半拍；reduced 下只淡入淡出、金线不展开；
- **进度细线**：2px，贴在画面下沿往下 8px（画框带太矮时贴屏幕底），按 `currentTime / duration` 填充。

开场动画（canvas 透明、视频在下面）与手机 CG（视频盖在 canvas 上）共用这个模块，只是 `zIndex` 不同。代价是同源视频解码两份；低端 Android 若掉帧，可对非关键 CG 退回 `layout:'contain'`。

## 7. 2026-11-03 修复：CG 播完「马赛克定格很久」才进寝室

### 现象

开场 CG 播完后画面停住并变成马赛克（像素块），要等一段时间才恢复、才进第一章。

### 根因（三条叠加）

1. 马赛克层是 `position:fixed; z-index:9` 的全屏 DOM，而加载页画在同一张 Phaser canvas 上（`z-index:2`）、
   寝室首帧也在它下面 —— 等待期间玩家只看到一块不会动的像素画。
2. 寝室资源**没有预取**：`ch01Dorm.requires` 冷启动约 14.5 MB（`ch.01` 7.0 + `ch01.char` 3.2 + 手机 CG 4.2），
   而视频播放的 12.8s 里网络完全空闲。
3. 马赛克淡出绑在 `enterModule()` 的 promise 上：`await enterModule().then(() => setTimeout(fade, 140))`，
   加载多久就定格多久。

### 修前 / 修后（本机实测，390×844，CDP 关缓存）

| 时间点 | 修前 | 修后 |
| --- | --- | --- |
| video ended → 马赛克出现 | 0 ms | 1 ms |
| **全屏马赛克定格**（只有马赛克、无任何进度） | **785 ms** | **121~131 ms** |
| video ended → 寝室场景 create | 783 ms | 353~370 ms |
| video ended → 马赛克完全消失 | 1264 ms | 564~568 ms |

360×780 复测：定格 121~131 ms、寝室 create 353~368 ms、马赛克消失 564~573 ms；热缓存同量级（本机 localhost 冷/热差别可以忽略）。

### 做法

1. **播放期间预取**：`ch01-opening` 的 `create()` 里就 `assetService.prefetch(MODULES.ch01Dorm.requires)`
   （`show:'never'`，绝不把加载页弹到 CG 上）。`prefetch()` 会给这批 bundle 打 pin，
   `releaseExcept()` 不回收 —— 否则开场场景自己的那次回收（排在预取之后）会立刻把刚预取的资源删掉，
   白白下载一遍。
2. **收尾只由定时器驱动**：`src/app/cg-handoff.ts`（纯逻辑、可单测）：
   `holdMs=120` 定格 → 预取没完成就先 `revealLoading()` 亮加载页 → `fadeOut()` → `fadeMs=320` 溶解 → 移除。
   `enter()` 慢、卡住、直接 reject 都不影响这条时间线。
3. **先淡出、隔一帧再切场景**（`afterPaint`）：寝室首帧 `create()` 实测要 160~200ms，
   主线程一堵，CSS transition 还没提交就会被一起推迟。先让浏览器提交一帧，溶解交给合成器，
   定格时间从此只由 `holdMs` 决定，与场景构建耗时解耦。
4. **预取命中时静默切场景**：`enterModule(..., { skipGateWhenReady: true })` —— 资源都在 cache 里就不亮加载页、
   不吃 520ms hold，像素画直接溶进寝室首帧。没命中则原样走门禁（加载页 + 进度）。
5. **视频卡死兜底**：每 1.5s 看一次 `currentTime`，连续 3 次不走就判定播不动；被系统/策略暂停先尝试续播，
   两次不行直接进寝室 —— 避免 `ended` 事件丢了以后永远停在最后一帧。

### 被排除的方案

- **把马赛克挪到 canvas 下面**：寝室 camera 背景不透明，第一帧就会把转场整块抹掉，等于删掉画风转场。
- **只缩短加载页 holdMs**：马赛克是 `z-index:9`，加载页再短也在它下面，玩家还是只看得到像素块。
- **把淡出绑在寝室 `CREATE` 事件上**：主线程被首帧构建堵住时，回调一样推迟；实测定格会被拉到 200ms+，
  慢设备更容易超 250ms 预算。

### 怎么验证

- `?stage=scene.ch01.open&hud=0`，CDP 打点：`video ended` / 马赛克 canvas 出现 / `[assets] 释放 bundle` 日志 /
  马赛克移除；`Network.setCacheDisabled(true)` 做冷缓存。
- 断言：全屏定格 < 250ms；video ended → 寝室 create < 1200ms（本机冷/热都是 353~370ms —— 预取在播放期间就完成了）。
- 慢网络/预取没命中时（把预取临时关掉复现）：定格仍只有 126ms，随后是**带进度条的加载页**
  （`33-ch01-transition-loading-fallback.png`，截到 82%），不再有「只有马赛克」的空档。
- 单测：`test/cg-handoff.test.ts`（进入失败 / 一直不返回时过渡层仍按时收掉）、
  `test/loader-gate.test.ts`（预取批次 loading/error/ready 全程不亮页；`revealState` 只对进行中的批次生效）。
- 证据：`docs/images/ingame/30-ch01-opening-transition.gif`（12 帧 → 10 帧过渡）、
  `31-ch01-opening-pixel-frame.png`、`32-ch01-dorm-first.png`。

## 8. 2026-11-03 修复②：开头近 1 秒被加载页吞掉 + 马赛克纵向拉伸

> 独立复验（#t4）报了两个非阻塞瑕疵，这次一并修掉。

### ① 开场 CG 的前 0.84~0.96s 被加载页盖住

**现象**：进 `ch01-opening` 时门禁遮罩（`show:'always'`，holdMs 520 + 120 排队 + 200 淡出）还盖着，
视频在场景 `create` 里就已经 `play()`；遮罩撤掉时 CG 已经播掉近 1 秒，玩家看到的是「中途切入」。

**根因**：`play()` 与「遮罩撤除」是两条互不相干的时间线，谁也没等谁。

**做法**：把「起播」绑到遮罩上（纯逻辑在 `src/app/cg-reveal.ts`）：

```text
create          视频挂上、preload 解码首帧，保持 paused；同时 hold 住门禁
loadeddata      首帧就绪 → release()（门禁立刻撤罩，跳过 holdMs / 淡出）
遮罩隐藏        才 play()，currentTime 从 0 开始走
```

- `mountVideoSurface({ autoPlay: false })`（`src/ui/video-surface.ts`）：只预载，不自己起播。
- `src/resource/gate-overlay.ts`：`LoaderScene` 上报「遮罩亮起 / 完全撤掉」，过场用 `whenHidden()` 等；
  同时提供 `hold()` / `release()` 反向通道——首帧没好时**不让**门禁按 520ms 时间表撤罩（否则撤罩瞬间是黑的），
  首帧一好 `release()` 让门禁**立刻**撤罩（不等 holdMs、不淡出），整条流程不会因为「等遮罩」变长。
- 兜底：首帧 3000ms 不来就先撤罩能播就播；遮罩 2000ms 不撤就强行起播；真加载失败（`media-error`）立刻
  取消 reveal 并放行门禁，玩家看到「开场动画加载失败，可以直接跳过」。
- 降级路径原样保留：自动播放被拦 → 1.6s 后「轻触屏幕开始播放」；跳过按钮 / 空格 / ESC / 返回键都能在
  hold 期间或播放中直接进第一章（取消时**一定** `release()`，否则下一个门禁会被压住）。

**实测**（本机，`?stage=scene.prologue` → 点「跳过剧情」→ 走真实门禁进开场）：

| 390×844 | 修前 | 修后 |
| --- | --- | --- |
| 遮罩可见时长 | 848 ms（`holdMs` 走满） | 102 ms（首帧就绪即撤罩） |
| 遮罩隐藏时 video `currentTime` | 0.848 s | **0.000 s**（hide → play 间隔 0.6ms） |
| 场景 create → 视频时钟起走 | 121 ms（play 在 create 就发出，但要等数据） | 77~182 ms（= 等首帧解码 + play，与旧实现同量级） |
| video ended → 寝室 create | 391 ms | 375 ms |
| video ended → 马赛克完全消失 | 564~580 ms | 570 ms |
| 全屏「只有马赛克无反馈」 | 121~131 ms | 121~131 ms（未改 cg-handoff） |

360×780 复测：遮罩隐藏时 `currentTime = 0`（hide → play 0.4ms）、ended → 寝室 create **398 ms**、
马赛克 45×80 / 48×104、ended → 马赛克出现 11~30ms。
冷缓存（CDP `Network.setCacheDisabled(true)`）390×844：遮罩 280 ms（= 等首帧解码）、hide → play **1.5 ms**
（`currentTime = 0`）、ended → 寝室 create **380 ms**（预算 1200 ms）。

慢网（CDP 限速）验证：视频下载期间遮罩**保持可见**（不再露出没解出首帧的黑屏），首帧一到就撤罩 + 从 0 起播；
在 hold 期间点跳过，`reveal.cancel()` 会放行门禁，加载页亮起来显示真实进度，不会卡在「被压住的门禁」上。

**为什么允许加载页只闪 100ms**：开场门禁这一步只解析视频 URL（Phaser 的 VideoFile 不下载字节），
所以它本来就很快；「至少 520ms」的观感是给普通内容场景的。本机 390×844 冷/热都是 102~112ms。
真机慢网下遮罩会一直留到首帧解码完（这是这次改动附带的收益）。

### ② 马赛克铺满时纵向约 1.22x 拉伸

**现象**：`src/ui/pixel-transition.ts` 把 720×1280（9:16）画进 48×104（9:19.5）再 `object-fit` 铺满，
纵向被拉长约 1.22 倍，像素人物比视频帧「更近」，切到马赛克时构图会跳。

**做法**：马赛克改成与 `video-surface` 同一套视觉契约的两层：

- **前景**：整帧按原比例画进 **45×80（= 9:16）** 小 canvas，CSS `object-fit: contain` ——
  与 `<video>` 前景层是同一个 containing block、同一条 contain 规则，几何完全一致；
- **背景**：同一帧按 `cover` 裁切（保持比例、裁掉溢出）画进 48×104，再套
  `VIDEO_BACKDROP_FILTER / VIDEO_BACKDROP_SCALE`（从 `video-surface` 导出，两边共用一份常量）填掉上下留边。

纯逻辑抽成 `planMosaic()` / `coverCrop()`，单测直接断言「画布宽高比 = 源裁切宽高比」（不拉伸）。

**实测**：马赛克前景 canvas 的 `getBoundingClientRect` 与 `<video>` 完全一致（0,0,390×844 → contain 后同一块 390×693.3）；
把视频末段帧与马赛克定格帧做亮度剖面互相关，**纵向偏差 2px = 屏高 0.24%、横向 3px = 屏宽 0.77%**（预算 2% 屏高），
块级（45×80）偏差 0 格、相关度 0.93。转场观感仍是「写实 → 像素 → 寝室」。

### 证据

- `docs/images/ingame/34-ch01-opening-start-v3.png`：遮罩撤掉那一帧（`currentTime = 0` 的构图）。
- `docs/images/ingame/35-ch01-pixel-frame-v3.png`：新的马赛克定格帧（前景 9:16 + 模糊铺底）。
- `docs/images/ingame/36-ch01-pixel-compare-v3.png`：视频末帧 / 马赛克 / 50% 叠加三栏对比。
- `docs/images/ingame/37-ch01-opening-transition-v3.gif`：写实 → 像素 → 寝室（8 帧 / 240 宽 / 96 色）。
- 单测：`test/cg-reveal.test.ts`（遮罩没撤前不得 play、首帧没好不撤罩、取消要放行门禁、超时兜底）、
  `test/gate-overlay.test.ts`（遮罩信号与 hold/release）、`test/pixel-mosaic.test.ts`（像素层保持宽高比 + cover 裁切）。

## 9. 2026-11-06 修复：点「跳过」时先闪一下马赛克

### 现象

在开场 CG 点「跳过」（屏幕按钮 / SPACE / ESC / 返回键）时，画面**先变成像素块、定住、再溶进寝室**，
像是「想快反而被一段转场绊住」。

### 根因（`src/scenes/ch01-opening-scene.ts:344` 旧 `finish()`）

「自然播完」和「跳过」共用同一个收尾函数，无条件执行：

```ts
this.mosaic = mountPixelTransition(this.surface?.element ?? null);  // 抓当前帧像素化
this.surface?.element.pause();
this.cameras.main.fadeOut(240, 5, 6, 10);
// → runCgHandoff({ holdMs: 120, fadeMs: 320 })
```

马赛克转场是给「播完 → 像素定格 → 溶进寝室」设计的；跳过时抓到的是**随机一帧**，
于是表现成「突然变像素块 → 定住 120ms → 再溶 320ms」（合计 440ms）。

### 做法

1. **意图进纯函数**：`src/app/cg-handoff.ts` 新增 `planCgExit({ reason, frameReady })`
   → `{ mosaic, holdMs, fadeMs }`。不 import Phaser / DOM，单测直接断言四种组合。
   - `ended` + 抓得到末帧 → `120 / 320`（原手感，一点没动）；
   - `skip`（含素材缺失、卡住、被暂停等兜底）→ `mosaic: false`、`holdMs: 0`、`fadeMs: 120`（≤160ms）。
2. **跳过不出现马赛克**：`src/ui/pixel-transition.ts` 的 `mountPixelTransition()` 增加
   `mode: 'mosaic' | 'frame'` + `fadeMs` 参数。`frame` 模式按当前帧**原分辨率**（长边 ≤1280）
   画一块整帧 canvas，不 `image-rendering:pixelated`，几何仍与 `<video>` 的 contain 一致
   （纯逻辑 `planFrameTransition()`，有单测）；抓不到帧时**不返回 null**，退化成纯黑 `#05060a` 层。
3. **不露 `<video>` 最后一帧**：跳过路径在挂上过渡层之后立刻
   `cameras.main.setBackgroundColor('#05060a')` + `surface.hide()`（`visibility:hidden`，`VideoSurfaceHandle` 新增）。
   半透明阶段底下是稳定的墨黑；场景 shutdown 时 `destroy()` 摘掉视频元素也仍有过渡层压着。
4. **收尾纪律不变**：仍由 `runCgHandoff` 的定时器驱动、`fadeOut()` 之后隔一帧再 `enter()`，
   过渡层在 `fadeMs + 120ms` 时 `remove()`；预取没命中照样先亮加载页。

### 待实机验证（合并后统一回归）

| 时刻 | 要抓的 DOM / 现象 | 期望 |
| --- | --- | --- |
| 视频播到一半点「跳过」 | `document.querySelector('[data-avm="pixel-transition"]')` | **null**（跳过不挂马赛克） |
| 同上 | `[data-avm="frame-transition"]` 的 `getBoundingClientRect` | 全屏 390×844，覆盖 `<video>` |
| 同上 | 点下到寝室首帧 `create` | ≤ 200ms 的额外延迟（不含资源下载），全屏过渡层从出现到移除约 240ms |
| 跳过时 `<video>` 状态 | `video.style.visibility` | `hidden`；过渡层移除后视频节点已被 `destroy()` 摘掉 |
| 播放到自然结束 | `[data-avm="pixel-transition"]` + 45×80 / 48×104 两块 canvas | 与本次改动前一致（120ms 定格 + 320ms 溶解） |
| 首帧还没解码就按 SPACE | 过渡层存在但只有纯黑底（无 canvas） | 正常进寝室，不卡住、不留全屏残影 |

剩余风险：个别 WebView 对 `visibility:hidden` 的 `<video>` 会重排一帧；
因为隐藏发生在不透明过渡层挂上之后，这一帧被盖住，理论上不可见，但需实机确认。

## 10. 2026-12-03 修复：「查看手机」CG 播放前闪一下播放器界面

> 用户反馈（邮件 uid=229，Android）：视频播放前总会有个播放器的界面闪一下。
> 截图里能看到 CG 画面 + 右上角「跳过」+ **左上角隐约透出的游戏 HUD**。

### 逐帧复现（模拟器 pmvvm_api36 / API 36，`adb shell screenrecord` + 抽帧 30fps）

复现路径：debug APK + WebView DevTools（`__AVM__.stages.go('scene.ch01.dorm',{params:{phase:'explore'}})` →
`flow.talkedZheng = true` → `handleEvents(flow.interact('phone'))`），放的就是同一段手机 CG。

| 帧 | 画面 |
| --- | --- |
| 1~85 | 寝室（左上角 HUD 清晰：`寝室 / 群英高中`、`叫醒郑卿`） |
| **86~191** | **灰底 + 一个巨大的播放按钮**（Chromium 自带占位图），右上「跳过」已在，左上 HUD 半透明地透出来 |
| 192~ | CG 首帧（前景是 CG，顶栏可能还是占位图 → 混合帧） |

同一时刻的 DOM 打点：挂载 → `loadeddata` **3.29s（背景模糊层）/ 3.52s（前景层）**，这 3 秒多两个
`<video>` 都是 `readyState 0`；`play()` 没有被自动播放策略拦（`paused:false`、`muted:false`），
所以**不是播放键、不是加载圈、也不是黑帧**。

### 根因

1. `<video>` 在拿到首帧之前**不是透明的**：Chromium 会画自己的占位图（灰底 + 播放按钮）——
   用户说的「播放器的界面」就是它。加 `poster` 也不会让它消失（那是「缺 poster」的另一件事）。
2. 这张占位图**不是完全不透明**，而视频层下面没有任何不透明遮挡 —— canvas 里的寝室房间和
   左上角 HUD 就隐约透出来，也就是截图里那层「幽灵 HUD」。
3. 前景（`contain`）与背景（模糊 `cover`）是两条解码流水线，谁先有帧谁先显形；前景先好时
   顶栏仍是占位图，于是出现「CG + 透出的 HUD」的混合帧。

### 做法（只改 `src/ui/video-surface.ts`）

1. **墨黑盾牌**：挂视频前先挂一层 `position:fixed` 的不透明层（`VIDEO_SHIELD_COLOR = '#05060a'`，
   与 `cordova/config.xml` 的 `BackgroundColor` 同一个值；单测会比对这两个值）。DOM 在视频之前 +
   同 `z-index` ⇒ 画在两层视频下面、画在 canvas 上面，把房间和 HUD 全盖住。
2. **首帧前视频层不可见**：两层都从 `opacity: 0` 起步（`transition: opacity 160ms`）。
3. **显形时机**（`revealOnFirstFrame`）：只在 `readyState >= HAVE_CURRENT_DATA`（首帧已解码）之后才走显形，
   顺序是 `requestVideoFrameCallback`（保证真的呈现了一帧）→ 两次 rAF → `REVEAL_FALLBACK_MS = 1500ms` 兜底。
   **兜底计时器必须挂在「首帧已就绪」之后**：早期版本在挂载时就开始排 250ms，低端机首帧解码比它慢时
   会把占位图又放出来（正是这次的闪）。首帧一直不来时不要硬显形，交给调用方的兜底
   （`cutscene-video` 6s 判卡死、`cg-reveal` 3s 放行）收场。
4. **跳过不动**：按钮 z-index 在盾牌与视频之上，黑屏期间也能点（实测黑屏第 2 秒点「跳过」立即进对话）。
5. `destroy()` 先释放两层视频、**最后**摘盾牌；`hide()` 语义不变（藏两层，盾牌的黑底正好给过渡层垫底）。

### 修复前后（同一台模拟器、同一段 CG）

| | 修复前 | 修复后 |
| --- | --- | --- |
| 挂载 → 首帧 | 3.3s | 3.8s（本轮实测；模拟器软件解码，真机应远短） |
| 播放前的画面 | 灰底 + 播放按钮，左上角透出 HUD | 纯 `#05060a` + 「跳过」 |
| 占位图出现的帧 | 86~191（约 3.5s） | **0 帧** |
| 跳过（黑屏期间点） | 可用 | 可用 |
| 播完 | 接对话 | 接对话；视频节点与盾牌都摘掉，canvas 的 `z-index` 复原为 `auto` |

证据在 `.evidence/email/229/`：`before-1-room-hud.png`、`before-2-player-ui-flash.png`、
`before-3-first-cg-frame.png`、`after-1-room-hud.png`、`after-2-black-shield.png`、
`after-3-first-cg-frame.png`、`compare-before-after.png`、`compare-hud-ghost-zoom.png`、
`before-flash.gif/mp4`、`after-flash.gif/mp4`（`.evidence/` 不入库）。

护栏：`test/video-surface-shield.test.ts`（盾牌色 = `config.xml` 底色、盾牌先于视频挂载、
`opacity:0` 起步、兜底只在首帧就绪之后且 ≥1.2s、`destroy()` 最后摘盾、跳过按钮在视频之上）。

### 代价与遗留

- 首帧解码前现在是**纯黑**（这也是一段「等待」，模拟器上 3.3~4.7s，真机通常短得多）。
  想再缩短可以在寝室进场时预热 `<video>`（本轮没做，避免把预取逻辑塞进场景）。
- iOS / 真机未验：本机只有 Android 模拟器；iOS 上 Chromium 的占位图行为不同，
  但「盾牌 + 首帧后再显形」对两边都是安全兜底。

---

## 11. 2026-12-05 修复：开场 CG 点「跳过」之后黑屏很久

### 现象

Android 上开场动画点「跳过」，画面先黑一下，然后**纯黑卡住好几秒**才进寝室（用户实机反馈 + 截图）。

### 根因（两层，缺一不可）

1. **加载页只等到「下载完」就撤**。`AssetService` 的 `ready` 只代表文件进了缓存；
   新场景 `create()` 还要把纹理上传 GPU、建房间视图与迷雾画布。桌面实测这一步要
   **约 0.5s**（`ch01-dorm` 从 `scene.start` 到首帧），手机上更长。加载页在
   `ready + 120ms` 就淡掉，这 0.5s+ 就是纯黑。
2. **CG → 场景走的是静默门禁**（`skipGateWhenReady` 命中缓存时用 `ensure({show:'never'})`），
   本来就一页都不亮。跳过时那条路上"什么都撤了、新场景还没画出来"，黑屏被放大到整段加载。

### 机制（不是补丁）

- `AssetService.beginHandoff(label?)` / `endHandoff()`：**切换场景期间压住加载页**。
  资源批次本来会亮页时只"别提前撤"；静默切换时主动亮一页，文案写「正在进入…」。
- `enterModule()` 在 `scene.start()` 之后**等两帧**（第一帧 `create`+渲染、第二帧才进合成器）
  再 `endHandoff()`；异常路径也必须解压，否则加载页会永远卡住。
- `LoaderScene.endStandby()` 无条件撤页——静默切换没有 `ready → scheduleHide` 这条路，
  只按"压罩期间到过 ready"来撤会永久停在加载页。

### 实测（Chromium 390×844，逐帧 trace）

| 时刻（相对点跳过） | 画面 |
| --- | --- |
| 0~100ms | CG 帧淡出（过渡层，`CG_SKIP_FADE_MS=120`） |
| 116ms | 加载页亮起，文案「正在进入…」 |
| 116~728ms | **主线程被 `ch01-dorm` create 堵住 612ms**，加载页停在这一帧 |
| 728ms | 寝室首帧；765~941ms 加载页淡出，963ms 完全撤掉 |

修复前这张表是：0~100ms 淡出 → 100~728ms **全黑** → 寝室。

### 护栏

`test/loader-handoff-hold.test.ts`（压罩存在、`scheduleHide` 先看压罩、备用态一定撤得掉、
`enterModule` 起手压罩 / 两帧后解压 / 失败也解压、静默切换要补亮）。

实机取证脚本 `.evidence/scripts/verify-opening-skip-noblack-2026-12-05.mjs`（逐帧采样亮度，
断言点跳过之后没有连续全黑区间）与 `.evidence/scripts/_screencast-skip.mjs`（CDP 录帧 + 亮度曲线）。

### 遗留

- `ch01-dorm` 的 `create()` 本身仍是 0.5~0.6s（桌面）。这次用加载页把它盖住了，
  真要缩短得拆迷雾画布/房间视图的构造成本，属于另一件事。

---

## 12. 2026-12-19 修复：手机 CG 点「跳过」后弹出暂停菜单（指针穿透）

### 现象

「查看手机」的 CG 动画点右上角「跳过视频」后，过场结束进入对话的同时右上角菜单（暂停界面）被点开了。

### 根因

1. 手机 CG 是 DOM `<video>` 盖在 Phaser canvas 之上，「跳过视频」是右上角 DOM `<button>`；
   390×844 下跳过按钮实际占 x≈265–376 / y=14–70，右上角 Compose 菜单图标占 x≈333–377 / y=13–57，
   **跳过按钮右半部分正压在菜单图标上**。
2. `src/ui/video-surface.ts` 原来只在按钮的 `click` 里 `preventDefault + stopPropagation`。
   但 Phaser 的 `MouseManager` / `TouchManager` 在 `window`（冒泡阶段）监听
   `mousedown` / `mouseup` / `touchstart` / `touchend`（`input.windowEvents` 默认 true），
   且对「非 canvas 目标」同样调用 `manager.onMouseDown/onMouseUp/onTouchStart/onTouchEnd`。
   一次点击的顺序是 `mousedown → mouseup → click`：`mouseup` 到达 window 时 Phaser 立刻做
   Compose 命中判定并触发按钮 `onActivate`，之后才轮到 DOM 的 `click` 销毁视频层，**只拦 click 已经来不及**。
3. 另外视频两层本身是 `pointer-events: none`，不隔离的话点在 CG 其它位置也会落到 canvas 被 Phaser 当成 HUD 输入。

### 做法（`src/ui/video-surface.ts`）

1. **跳过按钮自己拦按下/抬起**：对 `pointerdown/up/move`、`mousedown/up/move`、
   `touchstart/move/end/cancel`、`wheel`、`contextmenu` 做 `stopPropagation`；
   **不做 `preventDefault`**，保留按钮默认行为与移动端 click 合成；`click` 仍由 `handleSkipClick` 收尾。
2. **视频层输入隔离层**：新增透明全屏 `div[data-avm="video-input-guard"]`，盖在视频之上、跳过按钮之下
   （`z-index = baseZIndex + 1`，跳过按钮仍是 `+2`），对整组指针/触摸/点击/滚轮事件
   `preventDefault + stopPropagation`，事件不会冒泡到 window 交给 Phaser。
   `destroy()` 时一并摘掉监听与 DOM 层。
3. 开场动画由调用方把 canvas 抬到 `z-index: 2`，高于隔离层（`baseZIndex + 1 = 1`），Compose 按钮不受影响。

### 验证

- 浏览器复现脚本 `.evidence/scripts/repro-skip-passthrough-2026-12-19.mjs`（390×844，鼠标 + 触摸）：
  修复前点跳过按钮与菜单图标重叠处，`cutscene=false` 时 `menuOpen=true`；
  修复后两种输入均为 `menuOpen=false`、`dialogueOpen=true`，console 0 error。
- 护栏 `test/video-surface-pointer-isolation.test.ts`：假 DOM 走真实 `mountVideoSurface()`，
  断言跳过按下/抬起不冒泡到 window、隔离层吃掉非跳过手势、跳过 click 仍能结束并清干净 DOM。
