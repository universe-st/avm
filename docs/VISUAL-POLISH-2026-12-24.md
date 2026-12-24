# 美术 · 动态效果 · 音效精修轮（2026-12-24 ~ 12-25）

> 状态：记录（只追加）。基线 `0ebea99`（0.1.115，第四轮代码审查之后）。本轮只做表现层（画面/动效/音效/文案不动），不改玩法数值、剧情台词、地图几何与存档格式。

本轮从 `0ebea99` 出发，按 6 个互不冲突的模块并行派给独立 worktree 子代理（title / field / hud / story / battle / audio），root 逐项复核差异与对比图、在 main 上逐项 `pnpm check` 后提交并推送，并把带对比截图的汇报邮件逐封发到 `kuangthree@qq.com`。

## 1. 提交一览（均在 main）

| # | 模块 | 提交 | 邮件 messageId | 核心改动 |
| --- | --- | --- | --- | --- |
| 1 | 标题 / 加载 / 开幕 / 开场 CG | `929f985`（原 `04f8bee`） | `79bab95d-c256-d8ce-a654-c3781e8d4330@qq.com` | 首进标题补裂隙加色呼吸光晕 + 10 颗冷白星尘 + 徽记金色柔光 + 四组错峰入场；禁用键对比度 2.36:1→5.70:1；版号入页脚三栏；开幕 `WarOverlay`/`TitleCard` 接入 reduced-motion（电子眼一次静态点亮、隐藏脉冲/扫描线、日期卡只淡入） |
| 2 | 御膳房 / 慈宁宫探索场景 | `6c68dd9`（原 `803e969`） | `3b45b717-466b-9d5c-b85d-fc2f70b40f56@qq.com` | 御膳房暗幕之下 9 处地标呼吸暖光 + 跟随提灯暖光 + 14 颗浮尘（地面均值 RGB(57,48,42)→(80,63,51)，hay 机位静置运动像素 999→34,006）；慈宁宫白雾改 384px 无缝冷暖云纹 + 近/远两层反向漂移薄雾（雾带 1.9s 变化像素 0→58,166）；落花改旋转椭圆花瓣、翻面收窄、首尾淡入淡出（0.75s 变化像素 1,827→44,870） |
| 3 | 探索 HUD / 暂停菜单 | `98456b7`（原 `cf2d091`） | `54c52eac-0fb5-ba36-59f8-ced0287b1fa2@qq.com` | 底栏禁用态文字/图标 `textDisabled`(2.36:1)→`textMuted`(5.7:1)、寝室描边/图标 alpha 0.38→0.55（`action-key-style.ts`）；`interactActionVariant()`：慈宁宫「返回御膳房 / 离开」退出类交互由 primary 降为 secondary；暂停菜单/返回标题确认卡遮罩 0.5→0.82；`stage-menu` 打开时收起页眉（修 788×1288 心图压切页眉）；根菜单「任务」整行 |
| 4 | 寝室 / 金殿 / 对话演出层 | `e407ba6`（原 `bfa2791`） | `5b48ca0b-cd10-52a5-c79e-524257fe6b65@qq.com` | 暗场冷光压边两端各留透明 texel（`h.v2/v.v2`），修内沿 1–2px 硬亮线；release 拍先演 dark 拍再撤黑屏，释压音+吐气复活；命名光雾符号环抬到小白头顶上方（`naming-fx-geometry.ts` 纯函数全扫掠不相交）；新手聚光提示卡避让同屏控件（`placeSpotlightLabel`/`collectObstacles`，不再盖任务卷宗） |
| 5 | 战斗表现与反馈 | `d1e88d7` + `fa6dd23` | `37cbb63e-bc29-92c8-8371-90328b0b0e8f@qq.com` | 敌方出招/转身音效：先加候选链兜底（`battle-audio.ts`），root 再把 `battle_turn`/`battle_sweep`/`battle_quake` 从 `battle.ch01` 迁入 `battle.common`（三场战斗+沙盒直接出声，金殿不重复登记）；行动中 HUD 即时刷新（五键置灰、提示「行动中……」、摘要同帧更新，血条仍由命中帧补间驱动）；等落点时落点圈抬层到角色之上 + 玩家立绘 alpha 0.42；战报摘要保留句尾结果括注、动作名缩前缀 |
| 6 | 音效 / BGM 专项 | `badac59`（原 `ba38fcc`） | `b743d20d-a1c7-9b6e-49cf-6e939dbdf065@qq.com` | 寝室 BGM 从源文件 `assets-src/audio/ch01/ch01_campus_source.m4a` 重切 12–92s（原末 12s 为纯静音、首样本 0.437 硬起音）；御膳房环境音 −32.1→−21.5 LUFS 对齐；3 处循环等功率交叉淡化（`dark_pressure` 接缝跳变 0.125→0.006）；27 条 SFX 起音死静音裁到 ≤10ms、9 条 palace 削波压到 ≤−1.5 dBFS、尾静音 ≤45ms；`audioDirector.playConfirm()` 接入技能升级 / 心图点亮 / 存档成功三处无声分支；工具 `tools/polish-audio.py`（--check/--apply/--report），旧成品备份 `assets-src/audio/polish-2026-12-25/` |

## 2. 验证总表

| 节点 | 根 vitest | vendor 四包 | 资源 |
| --- | --- | --- | --- |
| 基线 `0ebea99` | 284 文件 / 2949 用例 | 70 文件 / 1425 用例 | 421 key / 421 url / 427 catalog |
| + 标题 `929f985` | 285 / 2959 | 全过 | 同上 |
| + 场景氛围 `6c68dd9` | 288 / 2978 | 全过 | 同上 |
| + HUD `98456b7` | 289 / 2987 | 全过 | 同上 |
| + 寝室/金殿 `e407ba6` | 290 / 3000 | 全过 | 同上 |
| + 战斗 `d1e88d7`+`fa6dd23` | 291 / 3018 | 全过 | 同上 |
| + 音效专项 `badac59` | **292 / 3023** | 全过（281 / 314 / 426 / 404） | 421 key / 421 url；`polish-audio.py --check` 33 资产 OK；`assets:pass` 可走格 509/1782 |

- 每次合并后 `pnpm check` 均 exit 0；最终 `pnpm build` exit 0（Vite 7 构建 2.97s，主包 chunk 体积提示为既有警告）。
- 各子代理证据（BEFORE/AFTER 截图、GIF、读数 JSON、脚本）在 `.evidence/aesthetic-2026-12-24/<title|field|hud|story|battle|audio>/`（gitignored，不入库）。
- 多视口走查：360 / 390 / 394 / 430 / 788 宽 + 桌面 1200×648 / 1440×900（涉及布局的项），console error 0。

## 3. 成品对比图（docs/images）

| 图 | 内容 |
| --- | --- |
| ![标题首进](images/visual-polish-2026-12-24/01-title-firstrun.png) | 标题页首进 BEFORE→AFTER（呼吸层、禁用键可读性、页脚三栏） |
| ![御膳房暖光](images/visual-polish-2026-12-24/02-kitchen-warm-light.jpg) | 御膳房暗幕之下的暖光与浮尘 |
| ![慈宁宫薄雾](images/visual-polish-2026-12-24/03-cining-mist.jpg) | 慈宁宫白雾：静止蒙版 → 两层流动薄雾 |
| ![探索底栏](images/visual-polish-2026-12-24/04-explore-hud-keys.png) | 探索底栏禁用可读性与「返回御膳房」降噪 |
| ![命名符号环](images/visual-polish-2026-12-24/05-naming-ring.jpg) | 命名段符号环不再压住 42px 小白 |
| ![战斗行动 HUD](images/visual-polish-2026-12-24/06-battle-action-hud.png) | 行动执行中底栏即时同步 |
| ![寝室 BGM](images/visual-polish-2026-12-24/07-dorm-bgm-loop.png) | 寝室 BGM 末 12 秒静音修复前后包络 |

## 4. 遗留与后续可做

- **需真机外放确认的听感项**：音效均经客观测量（LUFS/峰值/起音/接缝）与运行时钩取验证，但静音环境无法人耳盲测；尤其 `ch01_kitchen_door` 经 +12 dB 限幅补偿后的实际听感建议发版前真机外放听一次。
- **区域地图覆盖层**（`SCREEN_LAYERS.stamp + 2`）仍在 Compose 页眉之下，开地图时页眉/摇杆有淡影；抬高需连同首次地图教学聚光（`SPOTLIGHT_DEPTH`）与场景侧隐藏逻辑一起改，本轮未动。
- **标题徽记金环扫光 sheen** 需要新增环形遮罩素材（资源侧），本轮用 ADD 柔光呼吸替代。
- **聚光提示卡**只避 Compose 控件、不避世界层角色（与改前同量级）。
- **真机 / APK**：本轮未改版本号、未打包 APK；README 中「实体手机全流程、两版 APK 同装冒烟」仍是发版前人工项。
 - 音效资源 `assets-src/audio/polish-2026-12-25/` 保存了 33 个旧成品（可幂等重跑 `tools/polish-audio.py`）。

## 5. 0.1.116 发版记录（2026-12-25）

- 版本 bump：package.json / cordova/config.xml / README.md / AGENTS.md / docs/INDEX.md → **0.1.116（versionCode 117）**。
- `pnpm check` exit 0（根 292 文件 / 3023 用例，vendor 四包 281/314/426/404，assets 421 key/421 url，pass-grid 509/1782）；`pnpm android:release:both` exit 0，双版签名指纹校验通过。
- 产物：`dist/android/assassins-vs-miners-0.1.116-goldenfinger.apk`（99,896,069 B，SHA-256 `78037a1f…d473d`）、`dist/android/assassins-vs-miners-0.1.116-releaseedition.apk`（99,876,004 B，SHA-256 `4939a8ca…b4ad0`）。
- 坚果云：`刺客大战矿工-Android-v0.1.116-20261225-0605-美术动效音效精修-发布版.apk` 与 `…-金手指版.apk`（put 返回 OK），旧 0.1.115 两版已清理。详见 [BUILD-EDITIONS.md](BUILD-EDITIONS.md) §11。
