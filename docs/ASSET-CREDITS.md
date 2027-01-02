# 素材版权与生成记录

> 状态：记录（只追加） · 2027-01-01 文档整理核对（文档目录见 [INDEX.md](INDEX.md)）。

> 所有 AI 生成素材在上架前需按所用后端的商用条款复核；商店页建议注明「AI 生成音乐/美术」。

## 1. 标题主视觉

### D01 梦境裂缝（2026-12-15）

- 游戏素材大师 image，火山方舟 `doubao-seedream-5-5-261028`，任务 `imxnvj6qc8865b1`，一次请求一张，成功一张。插件未返回金额，按账号账单为准。后处理本地执行。
- 图一、图二分别取 `public/assets/img/character/palace/` 的 `portrait_miner.png`、`portrait_xiaobai.png`，图三取 `assets-src/character/ch01/sheets/character-zhou-v2.png`。
- 原件 `assets-src/title/title_bg_v2.png`（1440×2560）。运行 `python3 tools/compose-title-art.py` 后运行 `pnpm assets:scan`。保留原有徽记与独立 UI 文字。
- 生成提示词原文如下。

> 原创国风HD-2D像素RPG游戏封面纯背景插画，竖版9:16，无任何文字。单幅完整电影海报，超精细16bit像素簇硬边配体积光，层次深远，强烈低角度仰视，墨蓝冷灰夜色中一道破碎的白光梦境裂缝撕开现代中国中学宿舍的墙壁，裂缝深处露出鎏金飞檐、朱柱和通向古代金銮殿的长阶，光沿地板反射。画面上方中央一台遮天蔽日的巨大机械矿工从宫殿后俯视，忠实图一铁灰铠甲黄矿帽和猩红电子眼，双肩横跨画面，暗影压迫，眼在画高31%。画高45%至58%正中是图三黑发少年周全一人，严格按图三服装背对观众站在寝室地面，仰望矿工，白光描边。少年右肩旁横坐标65%处悬浮图二白色兜帽小精灵，完整小巧可辨，天蓝色辉光点亮少年侧背。两侧可见现代宿舍铁架床、被褥、台灯、课本，漂浮少许发光像素碎片。上下大面积暗色留白极重要！顶部20%纯深蓝夜雾，底部40%近景只有深墨色暗地板和微弱光影延伸，不能有人物，三位角色均集中在画高中段20%-58%，左右各15%可裁。不要分镜，不要拼贴，不要立绘设定图，不要文字数字、标志、水印、UI或边框。

### D02 分层与原图恢复（2026-12-15）

- 无有效第一章进度沿用下方首版，运行文件逐字节取自 `5a45e86:public/assets/img/title/title_bg.webp`。有进度时使用 D01，文件改名 `title_dream.webp`，图像内容不变。
- D01 的 `tools/compose-title-art.py` 已改为只写 `title_dream.webp`。再运行 `python3 tools/compose-title-layers.py` 和 `pnpm assets:scan`。后者的图集取自该运行图，按轮廓裁下小白，取右侧同高度台阶填回近景，保留蓝光。裂口按冷白亮度提取，眼灯光罩本地计算。无新生成请求。

### M0 历史首版（无进度默认图）

- 文件：`public/assets/img/title/title_bg.webp`
- 来源：游戏素材大师 · 图片生成（火山方舟 `doubao-seedream-5-0-flash-260915`）
- 任务：`imvmah1jc0d5863`（AVM 标题主视觉 v1，2026-10-24）
- 生成：请求 2 张，1 张成功（`out/img-01.png`），1 张下载失败
- 提示词要点：国风 HD-2D 像素、纯白梦境裂隙、七星座、锈蚀矿工、学生背影持白光匕首、无文字
- 后期：1584×2816 → 1440×2560 裁切 → 亮度 0.94 + 暗角 → 480×853 降采样 → 56 色量化 → NEAREST 放大 → WebP q90（360 KB）
  - 2026-10-31：为进一步消除手机端 canvas 缩小产生的摩尔纹，重出 720×1280 Lanczos + WebP q90（120 KB）；构图不变。
- 原始件：`assets-src/title/title_bg_v1.png`、`title_bg_pixel_1440x2560.png`

## 2. 标题 BGM《潜入》（v2 · 科幻版）

- 文件：`public/assets/audio/bgm/title.mp3`
- 来源：游戏素材大师 · 音乐生成（Suno `chirp-v6`，纯音乐）
- 任务：`amvmcgwmjbdeb61`（2026-10-24，v2 科幻版）
- 方向：科幻 / 反抗 / 梦境；计算机与信息文明的音律；叙事感；明确排除国风与人声
- 生成：2 首（Dream Sim Rebellion，207.6s / 197.2s）；选用第 2 首
- 后期：截取 24.0–112.0s（88.0s），首尾 0.3/0.5s 淡化，`loudnorm I=-16`，实测 -15.5 LUFS / 峰值 -3.8 dBFS，MP3 128 kbps
- 原始件：`assets-src/audio/title_v2_song1.mp3`、`title_v2_song2.mp3`、`title_v2_loop.mp3`
- 历史：v1 国风版（任务 `amvmak5zoff3e85`）已被 v2 取代，母带仍在 `assets-src/audio/title_song1.mp3`

## 3. 开幕 CG BGM《星夜梦境》

- 文件：`public/assets/audio/bgm/prologue.mp3`（61.6s，987 KB，MP3 128 kbps / 立体声 44.1kHz；实测 -15.8 LUFS、真峰值 -1.9 dBFS）
- 来源：游戏素材大师 · 音乐生成（Suno `chirp-v6`，纯音乐，`mode: prompt`）
- 任务：`amvn0wv1he3a7f7`（2026-10-25），歌曲 `82a6cd72-723c-471c-ab45-c771c2871397`《Drift Under Stars》（219.2s）
- 方向：星空 / 宇宙 / 人类对梦境的迷惘；氛围、漂浮、不要密集鼓点
- 提示词要点：`Instrumental, no vocals. Cinematic ambient, ethereal, weightless, 60 BPM. Sparse felt piano, glassy bell tones, warm analog pads, deep sub drone, faint granular textures. A vast starry night sky and silent cosmos; humanity adrift and wondering what dreams really are. Contemplative, tender, quietly unsettled. Seamless loop, no intro hit, no final cadence.`
- 生成：同批 2 首（219.2s / 210.0s），选第 1 首——动态层次更清楚、结尾会自然收束；第 2 首密度更高，不适合做循环底
- 后期：截取 129.0–190.6s（61.6s，首尾都落在低能量段）→ 淡入 0.3s / 淡出 0.6s → loudnorm 目标 -16 LUFS（实测 -15.8 LUFS / 真峰值 -1.9 dBFS）→ MP3 128 kbps
- 循环：首尾音量都在 -17 dB 附近，接缝是一次轻微的呼吸；游戏内 `loop: true`，BGM 管理器负责跨场景交叉淡化
- 原始件：`~/.dsh/game-material-master/music-jobs/amvn0wv1he3a7f7/`（母带 + 各编辑版本）
- 复核：上架前按谱乐 AI / Suno 条款复核，商店页注明「AI 生成音乐」

## 4. UI 点击音效

- 文件：`public/assets/audio/sfx/ui_click.mp3`
- 来源：游戏素材大师 · 音效生成（火山引擎 Seed-Audio）
- 任务：`fmvmcgl2765b582`；take `kmvmchdy8b5e51d`（2.50s 原始 WAV）
- 提示词：科幻界面按钮点击，短促清脆的数字化「嘀」声，细微电路脉冲与短金属尾音，近场、无混响
- 后期：截取 0.19–0.57s（0.38s），+22 dB，80ms 淡出，单声道 128 kbps
- 实测：峰值 -4.3 dBFS，平均 -19.4 dB
- 原始件：`assets-src/audio/sfx_click_source.wav`

### 4.1 表情气泡冒出「啵」（t61）

- 文件：`public/assets/audio/sfx/ch01_bubble_pop.mp3`
- 来源：游戏素材大师 · 音效生成（火山引擎 Seed-Audio）
- 任务：`fmwhbsxm8ab9fc4`；同批 3 条 take，选用 `kmwhbt8cl496e85`（2.50s 原始 WAV）
- 提示词：卡通角色头顶冒出一个表情气泡的拟音：短促轻快的「啵」声，木质与纸面质感的轻弹，带一点气泡上浮的绒毛感；近场、干声、无混响、无尾音拖沓，约 0.3 秒，可无缝连续重复。不要电子提示音／UI 嘀声，不要人声、字词或旋律。
- 后期（ffmpeg）：`atrim=0.160–0.360`（0.200s）→ `volume=-4.6dB` → `afade=t=out:st=0.130:d=0.070` → 单声道 44.1kHz / 128 kbps mp3
- 实测：峰值 -5.7 dBFS，平均 -23.5 dB（`volumedetect`）
- 设计：气泡出现动画只有 180ms，所以只保留 200ms；播放走 `audioDirector.playSfxAt(..., { volume: BUBBLE_POP_VOLUME, rate })`；只在 `show()` 播、`hide()` 不播；120ms 节流防连点叠音；六个情绪各一个固定 rate（0.96–1.05）做微变
- 原始件：`docs/audio/emotion_bubble_pop_source.wav`
- 备选 take：`docs/audio/emotion_bubble_pop_takeB.mp3`（木质小木块轻磕纸面，0.21s，峰值 -5.5 dBFS）、`docs/audio/emotion_bubble_pop_takeC.mp3`（气泡上浮绒毛感更重，0.23s，峰值 -8.0 dBFS）

#### 响度复核（t67 实测 → t68 调整）

- 口径：运行时 tap（Playwright 包住 `AudioContext.createBufferSource`，逐 buffer 记录时长/峰值与 `muteNode→volumeNode` 链路增益；`settings.sfx=0.8`），有效峰值 = buffer 峰值 × 链路增益；RMS = `ffmpeg volumedetect mean_volume` × 链路增益。取证见 `.evidence/docs/screenshots/emotion-bubble-sfx-volume/`（`README.md`、`measurements.json`、`level-comparison.png`）。
- 改前（`BUBBLE_POP_VOLUME = 0.35`）：pop 峰值 **−16.7 dBFS** / RMS −34.6 dB；旁白 blip **−16.3 dBFS** / −26.6 dB —— 峰值只低 0.4 dB，而 pop 是 200ms 瞬态、blip 是 30–45ms 极短音，主观上 pop 更响，违背「垫在打字音下面」。
- 改后（`BUBBLE_POP_VOLUME = 0.18`）：pop 峰值 **−22.5 dBFS** / RMS −40.3 dB；比旁白低 **6.1 dB**、比周全 blip（−11.0 dBFS）低 **11.5 dB**，比郑卿（−14.3）低 8.2 dB。0.22 试值只低 4.4/9.7 dB，未达阈值，故取 0.18。
- 路线：只降运行时增益，**源 mp3 不重编**——GainNode 只改电平不改音色，200ms 的「啵」仍清晰可辨；重编只会在降电平后多一层有损编码。
- 契约：pop 峰值至少比旁白 blip 低 6 dB、比周全低 10 dB；`test/emotion-bubble-sfx.test.ts` 解析三条 voice blip 的 WAV 峰值 + `TYPE_VOICE_GAIN` 做数值断言，并把 `BUBBLE_POP_VOLUME` 锁在 [0.18, 0.26]。

### 4.2 战后黑场胁迫段（小白压制周全，2026-11-21）

- 用途：`src/ui/dark-pressure.ts` 的六拍演出（见 `docs/CUE-CONTRACT.md` §4.7）。
- 来源：游戏素材大师 · 音效生成（火山引擎 Seed-Audio，`seed-audio-1.0`），auto 审核；后期 ffmpeg。
- 原始 take 与文件（`~/.dsh/game-material-master/sfx-jobs/`）：

| 文件 | job / take | 提示词（摘要） | 原始时长 |
| --- | --- | --- | --- |
| `ch01_dark_pressure.mp3` | `fmwpu36hk3b928e` / `kmwpu3mbidc9410` | 恐怖悬疑持续压迫底噪，极低电子嗡鸣 + 胸腔共振 + 极轻耳鸣，无旋律/鼓点/人声，首尾同一层持续音可无缝循环，约 12s | 12.04s |
| `ch01_dark_grip.mp3` | `fmwpu36hu5c8132` / `kmwpu3p3m07cccd` | 无形巨手猛地攥紧：低沉厚重的闷响（皮革/铁箍/空气同时收紧）+ 低频冲击 + 紧绷震颤，约 1.4s，尾部快速收干 | 1.41s |
| `ch01_dark_release.mp3` | `fmwpu36i178f4fd` / `kmwpu3qz2e6e3d8` | 压力骤然解除：低频空气下坠的释放声 + 衣料松弛 + 耳鸣消退，约 1.6s，尾部自然消散 | 3.11s |
| `ch01_dark_heartbeat.mp3` | 由 `public/assets/audio/sfx/palace_heartbeat.mp3` 裁出（同一来源，见 §11.12） | —— | 1.25s |

- 后期（ffmpeg）：
  - 压底噪：`acrossfade` 首尾各 1.5s 做无缝循环（12.04 → 10.55s），再叠一层 `highpass=180,lowpass=2400,+13dB` 的中频副本与一条 3.15kHz、−34dBFS 的耳鸣正弦（0.22Hz 颤音）；`loudnorm I=-17 TP=-3`。
  - 攥紧：`highpass=220,lowpass=4200,+18dB` 中频副本 + `loudnorm I=-13 TP=-2`。
  - 释压：`highpass=200,lowpass=5000,+12dB` + 截 2.0s、`afade` 尾部 + `loudnorm I=-16`。
  - 心跳：`atrim=0:1.25` + 0.3s 淡出 + `loudnorm I=-18`。
  - 全部 24kHz / 单声道 / 96kbps mp3。
- 为什么必须叠中频：三条原始 take 的能量 95%（压底噪）/ 96%（攥紧）/ 78%（释压）都在 120Hz 以下，
  手机外放听不见（和《清除协议》踩过的坑同源）。叠完后压底噪 120–4000Hz 占 26%，
  攥紧 24%、释压 26%，外放能听见「嗡嗡压下来 / 攥紧 / 松开」。
- 复核：上架前按火山引擎商用条款复核，商店页注明「AI 生成音频」。

### 4.3 命名段（三个条件与定名，2026-11-26）

- 用途：`src/story/ch01-after.ts` 的 `CH01_AFTER_HANDOFF`（见 `docs/CUE-CONTRACT.md` §4.8）。
- 来源：游戏素材大师 · 音效生成（火山引擎 Seed-Audio，`seed-audio-1.0`），auto 审核；
  冷风与光雾两条是 2026-11-26 20:57 那版提交里生成的（同一次回滚后按需恢复，未重复计费），
  确认音是 22:41 补的一条。原始 wav 在 `assets-src/audio/ch01/`。

| 文件 | job / take | 提示词（摘要） | 原始时长 |
| --- | --- | --- | --- |
| `ch01_cold_wind.mp3` | `fmwxfm8kke09418` / `kmwxfmvy38efc7b` | 深夜男生宿舍，阴冷的风从少年脖颈后掠过：贴耳冷风、短促克制，前半秒很近、后半秒收干，带一点低频空洞回响；无人声 | 3.50s |
| `ch01_xiaobai_compute.mp3` | `fmwxfmg3ubb7389` / `kmwxfmzw17d8e7e` | 外星能量生命体高速运算：电子脉冲 + 银白光雾的沙沙声 + 数据流滴答与电流嗡鸣，由疏到密，最后一下戛然而止；无人声/音乐 | 4.50s |
| `ch01_naming_confirm.mp3` | `fmwxnunbo6540b8` / `kmwxnv0vo9f2cd3` | 科幻感柔和确认音：清透的玻璃质「叮」+ 短促银白尾音向上收束，像仪器算完后给确认；干净克制，不欢快 | 2.50s |

- 后期（ffmpeg）：三条都转 44.1kHz / 单声道 / 128kbps mp3（冷风与光雾源 wav 为 24kHz，
  升采样避免手机外放发闷）；音量走场景侧 `audioDirector.playSfxAt`（0.55），不再叠 loudnorm。
- 回滚说明：2026-11-26 20:57 那版连同整屏命名 CG 一起被回滚；CG 不再使用，
  三条音效按本条重新登记（冷风与光雾直接复用原 take，确认音是新生成的一条）。

## 5. 程序生成的位图与图标

| 文件 | 生成方式 | 说明 |
| --- | --- | --- |
| `public/assets/img/title/logo_mark.png` | Seedream 5.5 原生 Alpha（2026-12-12 换正式 logo，见 §26） | 正式徽记：墨黑圆章 + 鎏金细边 + 白色裂隙与匕首 + 猩红光点，512×512 透明底 |
| `public/assets/img/core/white.png` | Pillow 绘制 | 1×1 白纹理，资源框架自检用 |
| `public/assets/img/ch00/bg.png` | Pillow 绘制 | 序章占位背景；M1 换正式场景图 |
| `public/assets/img/ui/icon_auto.png` | Pillow 绘制（`tools/make-ui-icons.py`） | 开幕「自动播放」图标（▶▶，96×96，纯白 + 透明底，运行时 `setTint` 染色） |
| `public/assets/img/ui/icon_skip.png` | Pillow 绘制（`tools/make-ui-icons.py`） | 开幕「跳过剧情」图标（▶|，96×96，同上） |
| `public/assets/img/core/icon_*.png`（15 枚） | Pillow 绘制（`tools/make-avm-icons.py`） | 线性图标集，见 §25 |

## 6. 逐字提示音与角色声线（程序合成）

- 通用 blip：`public/assets/audio/sfx/type_blip_1.wav`、`type_blip_2.wav`、`type_blip_3.wav`（各约 1.3 KB）
- 角色声线（2026-10-29）：`voice_blip_narrator.wav`、`voice_blip_zhou.wav`、`voice_blip_zheng.wav`、`voice_blip_xiaobai.wav`
- 来源：本仓库脚本合成，`python3 tools/make-type-blips.py`（仅标准库，可复现）
- 设计：三角波 + 正弦，30–45ms 内音高下滑（小白反向上扬），指数衰减。
  - 旁白 520Hz→470Hz、近百毫秒级软衰减，最轻（混音 ×0.55）
  - 周全 740Hz→700Hz，干脆（×0.95）
  - 郑卿 392Hz→356Hz，低、闷、慢衰减（×0.85）
  - 小白 1046Hz→1568Hz 上扬 + 二次谐波，玻璃感（×0.72）
  - 其他角色：`type_blip_1/2` 两条普通 blip 轮换（×0.85）
- 格式：22.05kHz / 16bit / 单声道 WAV；刻意不用 MP3（编码前导静音会让每 55ms 一次的提示音拖拍）

## 7. 开幕剧情配图（5 张）

- 文件：`public/assets/img/prologue/01_night_sky.webp`、`02_dream_root.webp`、`03_dreamfall.webp`、`04_hidden_war.webp`、`05_qunying_school.webp`
- 来源：游戏素材大师 · 图片生成（火山方舟 `doubao-seedream-5-0-flash-260915`）
- 任务与原始件：
  | 图 | jobId | 原始件 |
  | --- | --- | --- |
  | 深夜天幕 | `imvmh0kec47db75` | `assets-src/prologue/01_night_sky.png` |
  | 梦的本源 | `imvmh22g1783dbc` | `assets-src/prologue/02_dream_root.png` |
  | 梦坠地球 | `imvmh22ghe4c80f` | `assets-src/prologue/03_dreamfall.png` |
  | 无声的战争 | `imvmh22goaf93e4` | `assets-src/prologue/04_hidden_war.png` |
  | 群英高中 | `imvmh22gubffd56` | `assets-src/prologue/05_qunying_school.png` |
- 生成：每张 `size: 2K`、`count: 1`、`watermark: false`；「深夜天幕」首次下载失败，重跑 1 次成功；其余一次成功
- 提示词要点：竖屏 9:16；国风 HD-2D 像素 + 电影级体积光/景深/移轴；冷蓝/纯白/墨黑为主，朱红只用于危险；中央竖向安全区；无文字/水印/logo/明显人脸。逐张画面：
  1. 深夜县城上空、银河、楼群剪影、无流星（流星由程序叠加）
  2. 白色梦境、半透明人影、胸口光丝与微型星座、水面倒影
  3. 近地轨道、地球弧面被白色裂隙贯穿、流星雨、裂隙渗朱红光
  4. 县城夜晚街道、楼宇/行人剪影的暗红电子眼、校服学生背影
  5. 清晨群英高中校门、红横幅（无字）、晨雾暖光、校服学生
- 后期：1584×2816 → 中心裁 9:16 → 1080×1920 → UnsharpMask(半径 1.1，55%，阈值 2) → 对比度 1.025 → WebP q88；总体积约 1.1 MB
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」

### 7.1 群英高中校门重绘：去掉门口排队的学生（2026-11-17，t72 D+E）

- 文件：`public/assets/img/prologue/05_qunying_school.webp`（1080×1920，WebP q88，396.8 KB；key `img.prologue.school`，bundle `cutscene.prologue`，用在序章 `school-beginning` / `school-card`）
- 起因：剧情是**周末**，走读生没来上学，但原图里有一排学生正排队进校门，和文案冲突。不许靠裁掉下半张图解决（会丢校门与地面透视），只能同构图重绘。
- 来源：游戏素材大师 · 图片生成（火山方舟 `doubao-seedream-5-0-flash-260915`），任务 `imwkjuova1f871e`（`size: 2K`、`count: 1`、`watermark: false`，输出 1584×2816 = 9:16）
- 参考资料：上传原图 `public/assets/img/prologue/05_qunying_school.webp` 作为唯一参考图（`refs/05_qunying_school_ref-f9bd.webp`），提示词要求「以参考图为唯一构图基准重绘」。
- 提示词要点（一次出图即采用，未重跑）：
  - 保留且位置/比例一致：横跨校门上方的红色横幅（无字）、左右米白石砌校门柱（带压顶石）、两侧敞开的深灰铁栅门、门内远处灰白四层教学楼与连廊栏杆、左上方路灯与树影、顶部与右侧梧桐树叶、左上方斜射的晨光光束与地面长条光影、水泥路纵向透视缝与斑驳树影、晨雾。
  - 唯一改动：整条路上没有一个人——不要学生、背包背影、排队人群、人物剪影，只留光影与飘浮微尘。
  - 画风：国风 HD-2D 像素 + 电影级体积光/浅景深/移轴/轻微泛光，暖黄晨光 + 灰蓝阴影，与参考图同一笔触与色温；竖屏 9:16 主体居中。
  - 禁止：任何人物/人群/剪影，任何文字、标语、校名、水印、logo、招牌字样，构图偏移、镜头推拉、画面裁切。
- 后期：1584×2816（已 9:16，无需裁切）→ Lanczos 缩 1080×1920 → UnsharpMask(半径 1.1，55%，阈值 2) → 对比度 1.025 → WebP q88（441.7 KB @q90 超 400 KB 预算，降到 q88 = 396.8 KB）
- 原始件：`assets-src/prologue/05_qunying_school_v2.png`（模型原始输出，6.9 MB）；被替换的旧图备份为 `assets-src/prologue/05_qunying_school_v1.webp`（372 KB）。
- 验收图（不入库）：`.evidence/docs/screenshots/2026-11-17-five-items/school-gate/`（`before-scene-school-390x844.png` / `scene-school-beginning-390x844.png` / `scene-school-card-390x844.png` / `cg-school-390x844.png` / `asset-before-after.png`）。

## 8. 字体

### 8.1 方舟像素字体（2026-12-12 接入，基座）

- 文件：`public/fonts/ark-pixel-12px.woff2`（**132,984 B / 129.8 KB**，WOFF2 子集）+ `public/fonts/OFL.txt`（许可全文）。
  放在 `public/fonts/` 而不是 `public/assets/`：`pnpm assets:scan` 只扫 `public/assets`，放进去会被 `assets:check` 报成未引用资源。
- 来源：GitHub [`TakWolf/ark-pixel-font`](https://github.com/TakWolf/ark-pixel-font) release **`2026.11.10`**（2026-11-09 发布），
  资产 `ark-pixel-font-12px-proportional-ttf.woff2-v2026.11.10.zip` 里的
  `ark-pixel-12px-proportional-zh_hans.ttf.woff2`（25,648 glyphs，内部版本号 `2026.11.10`）。
  原始包只放 `.tmp/fonts/`（已 gitignore），不进仓库。
- 许可：**SIL Open Font License 1.1**（字体本体；Copyright (c) 2021, TakWolf）。子集保留了全部 name 记录
  （`--name-IDs='*'`：版权 / 许可 / 版本号都在字体元数据里），并随包附带 `OFL.txt`。
  上游版权声明没有声明「保留字体名（Reserved Font Name）」，所以子集沿用原字体名不违规；CSS 家族名按项目约定固定为 `"Ark Pixel 12px"`。
- 子集化步骤（fonttools 4.63.0 + brotli，`python3 .tmp/fonts/subset-ark.py`）：
  1. 字符集 = `src/**/*.ts` + `index.html` 里出现的全部字符（1956 个）+ 可打印 ASCII + **GB2312 一级汉字 3755 个**
     + CJK 标点 / 全角 / 通用标点，合计 4153 个码位；
  2. 与源字体 cmap 求交：源字体覆盖 4016 个（缺 137 个，见下），输出 **4054 glyphs / 4016 码位**；
  3. `fontTools.subset`：`flavor=woff2`、`layout_features=['*']`、`name_IDs=['*']`、`notdef_outline=True`、`drop_tables=['DSIG']`。
- 接入：`index.html` 的 `@font-face { font-family: "Ark Pixel 12px"; src: url("./fonts/ark-pixel-12px.woff2") format("woff2"); font-display: block; }`；
  `boot-scene` 进标题 / `launchStage` 前 `document.fonts.load('24px "Ark Pixel 12px"', '刺客大战矿工')` 最多等 1.5s（try/catch）；
  `loader-scene` 建成后等字体到位，把自己的标题/提示文本 `setFontFamily` + `updateText`。取不到 / 超时 → 系统字体栈兜底。
- **已知缺口**：Ark Pixel 12px 仍在积极开发（上游 README 明说「仍然缺少大量字符」），12px 比例版缺 114 个 GB2312 一级汉字，
  其中 40 个出现在当前源码文案里（势即垫奖嵌廊徽恐惑执拖拳掰搬摇擎斜施旋既梁概毁滚热然瞬稽窗筑紧纵缘警蹙陛隙雾餐骰）——
  这些字由浏览器逐字回落到系统字体栈（PingFang SC / Noto Sans CJK / 微软雅黑），不会变成豆腐块，但同一行里会混两种字形。
  2026.10.25 / 2026.09.25 两个旧版本缺的也是同一批字，不是新版回退。上游建议的过渡方案是
  [缝合像素字体](https://github.com/TakWolf/fusion-pixel-font)（本次未采用，按计划只用方舟）。
- 计划（未做）：思源黑体（Source Han Sans，OFL）子集用于正文。

### 8.2 历史

- 接入前：系统字体（PingFang SC / Noto Sans CJK / 微软雅黑），未随包分发。

## 9. 剧情蓝本

- 《刺客与矿工》：用户提供的原创小说（61.5 万字，未完结），仅作为本项目改编蓝本，不在仓库外分发。
- 仓库内 `reference/` 为本地参考，不参与构建、不随 APK 打包。

## 10. 第三方代码

- Phaser 4.2.1 — MIT
- phaser-mvvm 1.0.0 — MIT（源码内置，见 `vendor/phaser-mvvm/LICENSE` 与 `UPSTREAM.md`）
- Cordova / cordova-android — Apache-2.0

## 11. 第一章第一节《寝室》素材（2026-10-25）

> 工作流：先用「游戏素材大师」image 生成人物设定图；再以设定图为参考，生成角色精灵图/八方向图、寝室零部件与 CG。所有 jobId 均可在插件界面复查。

### 11.1 人物设定图（参考母图，v2）

v2 起改成每人一张、纯绿幕底（方便抠像），替换原来的 2×2 深色底合板：

- 文件与任务（均为 `doubao-seedream-5-0-flash-260915`，2048×2048）：
  - `assets-src/character/ch01/sheets/character-zhou-v2.png` — 周全 — `imvnq3am836473b`
  - `assets-src/character/ch01/sheets/character-zheng-v2.png` — 郑卿 — `imvnq3ami158616`
  - `assets-src/character/ch01/sheets/character-xiaobai-v2.png` — 小白 — `imvnq3ampabd971`
- 版式：上部正面 / 侧面 / 背面三视图，下部一排三个表情头像。
- 背景：纯 chroma key 绿 `#00FF00`（整幅均匀、无渐变无阴影），角色边缘做了防溢色。
- 设定调整：周全面相更温和；郑卿「壮而不胖」（宽肩厚背、腹部平坦）；小白更可爱、更女性化。
- 旧版：原 2×2 深色底合板已归档到 `assets-src/character/ch01/sheets/character-sheet-v1.png`
  （任务 `imvn2twfx8d7622`），仅作历史留档，新素材不再引用。
- 用途：后续所有角色/场景素材的参考图；不作为游戏内资源。
- 说明：模型输出 2048×2048；源文件是 JPEG 内容，处理时统一转 PNG 后上传参考。

#### 11.1.1 Q 版形象（2026-10-25）

- 文件：
  - `assets-src/character/ch01/q/zhou-qchibi.png` — 定稿，透明底 655×1896，约 3 头身，整身一次生成
  - `assets-src/character/ch01/q/zhou-qchibi-green.png` — 同图绿幕版，751×1992
  - `assets-src/character/ch01/q/zhou-qchibi-preview.png` — 浅色底预览
  - `assets-src/character/ch01/q/zhou-qchibi-generated.png` — 模型原始输出（2048×2048），留档
- 任务：`imvnrkym706329e`（AVM 周全 Q版 2.5 头身 v3，粗骨架参考）
- 参考：`character-zhou-v2.png`（造型/配色）+ 本地绘制的比例骨架（头约占全身 40%）。
- 流程：`doubao-seedream-5-0-flash-260915` 2K 整身生成 → 本地绿幕抠像 → 裁透明边。没有做任何头/身拼接。
- 说明：
  - 模型对「二头身」文字约束不敏感，多次产出约 3 头身；只有头占画面 40% 的骨架参考能逼出约 2 头身（`imvnr60tzda68e0`）。
  - 2 头身被否（「头太大」）后，曾尝试本地把头部缩到 0.70 做 2.5 头身，但切割线穿过领口，肩线出现平直断口（用户指出「肩膀断了」），该做法废弃。
  - 定稿回到「整身一次生成」：肩颈、衣领连续，比例约 3 头身，头部明显小于 2 头身版。
- 用途：Q 版立绘/表情包/后续 Q 版精灵的造型基准；尚未接入游戏资源。

### 11.2 角色精灵图（参考设定图）

- 文件：`assets-src/character/ch01/character-sprites-keyed.webp`（透明；绿幕源已清理）
- 来源：游戏素材大师 · 图片生成（参考 `character-sheet.png`）
- 任务：`imvn30dkgd7657a`（AVM 第一章 角色精灵图）
- 内容：2×2 绿幕角色：周全、郑卿、小白、矿工；纯绿背景、无文字。
- 后期：`tools/process-ch01-generated-sprites.py` 裁切/缩放：
  - `public/assets/img/character/ch01/xiaobai.png` 96×96
  - `public/assets/img/character/ch01/miner.png` 128×160
  - `public/assets/img/character/ch01/zheng.png` 64×96（预留）

### 11.3 周全八方向与行走帧（sprite 模块）

**2026-12-15 D04** 沿用 `pmvnrpn64691ee5` 的 front、right、downLeft、upLeft 视频和基线 `0ac866a` 已校正镜头推拉的背面走帧。`tools/align-zhou-walk.py` 做双步选段、同对逐帧镜像、并集等比缩放、脚底对齐和边缘去溢色，输出 8 张 3360×400 WebP q92。沿用原 key，无新生成或计费。下列 160 宽行走记录为历史版本。


- 项目：`pmvn34v6h8e2773`（AVM 周全 八方向）
- 源图：`assets-src/character/ch01/zhou-source-clean.png`（从 11.2 的周全正面裁切、合成到纯绿背景）
- 阶段①：sprite 模块 · 转圈视频（MiniMax）→ 32 帧候选 → 八方向截帧（front/back/left/right/downLeft/downRight/upLeft/upRight）。
- 阶段②：`runVideos` 生成 front/back/left/right 四向行走视频 → `runFrames` 各 8 帧。
- 处理：`tools/process-ch01-generated-sprites.py`（静态四向）与 `tools/process-ch01-walk.py`（行走 sheet）：
  - `public/assets/img/character/ch01/zhou_{down,up,left,right}.png` 64×96
  - `public/assets/img/character/ch01/zhou_walk_{down,up,left,right}.png` 512×96（8 帧 × 64）
- 说明：第一次源图误用了含「小背面剪影」的裁切图，导致 front 帧带残影；已换干净源重跑。四个斜向改用 sprite 项目的 `direct` 模式逐张生成（任务 `pmvn34v6h8e2773`，downLeft/downRight/upLeft/upRight），避免转圈视频抽不到准确 45°；四向行走帧用整段并集 bbox 统一缩放，并用静态图上身覆盖行走帧上半身，避免人物「越走越瘦」。

#### 11.3.1 八方向 v2（2026-10-25 晚，替代上方 v1）

- 项目：`pmvnq61kwe5056a`（AVM 周全 八方向 v2（新设定图））
- 源图：取自 11.1 的 `character-zhou-v2.png`，裁正面全身并统一成纯绿 `#00FF00`（`source/zhou-v2-green.png`，768×768）。
- 阶段①：MiniMax 转圈视频 → 32 帧候选；本片转角速度不匀（前 8 帧几乎没转），四向截帧改用 `front=0 / right=12 / back=16 / left=25`，四个斜向再用 `direct` 逐张生成（同项目 downLeft/downRight/upLeft/upRight；downLeft 首次下载失败，重跑一次成功）。
- 产物：8 张已替换 `assets-src/character/ch01/sprite/{front,back,left,right,downLeft,downRight,upLeft,upRight}.png`（四向 768×768，斜向 2048×2048）。
- 未做：行走视频 / 行走帧（阶段②③）与运行时 `public/assets/img/character/ch01/zhou_*.png`、`zhou_walk_*.png` 仍是 v1 的产物，需要时再跑。

#### 11.3.2 Q 版三头身八方向行走（2026-10-25，当前版本）

- 项目：`pmvnrpn64691ee5`（AVM 周全 Q版 3头身 八方向行走）；源图取 11.1.1 的 `zhou-qchibi.png`，缩到 1536×1536 纯绿画布（人物高 1320）。
- 阶段①：MiniMax 转圈视频 5.17 秒 / 32 帧候选。本片为顺时针转，默认 CCW 截帧位置全反，已改为 `front=0 / downRight=7 / right=10 / upRight=14 / back=16 / upLeft=20 / left=24 / downLeft=26`。
- 阶段②：8 个方向各一段原地行走视频（MiniMax，5 秒）。斜向行走视频会被模型漂成侧面（45° 站不住），重跑后仍有 `downLeft`/`upRight` 两个方向不对；最终改为**镜像**：`downLeft = 水平镜像 downRight`、`upRight = 水平镜像 upLeft`，静态图同步镜像，四个斜向严格对称、同一人物。
- 阶段③④：每方向抽 8 帧（768×768）→ 抠像 → 按 8 行并集 bbox（294×706）统一缩放、脚底对齐 → `out/sheet.png` 2048×2048（8 列 × 8 行，格子 256×256，行序按罗盘 N→NE→E→SE→S→SW→W→NW）。
- 产物（源文件，尚未接入 `public/`）：
  - `assets-src/character/ch01/q/walk8/sheet.png` — 8 方向 × 8 帧总表
  - `assets-src/character/ch01/q/walk8/walk-<dir>.png` — 每方向 8 帧横带（2048×256）
  - `assets-src/character/ch01/q/walk8/frames/<dir>/f00..f07.png` — 单帧（768×768，透明）
  - `assets-src/character/ch01/q/walk8/static/<dir>.png` — 八方向静态（256×256，透明，同一比例与基线）
  - `assets-src/character/ch01/q/walk8/manifest.json` — 行序、方向、格尺寸、帧数
- 说明：行走视频 5.17 秒走三步，抽帧为等间隔 8 帧，游戏内播放速度需按实际效果调（manifest 暂记 8fps）。「八方向行走」是这个版本的定稿方向，后续角色/精灵沿用 `zhou-qchibi.png`。
- 游戏内二次加工（2026-10-28）：`tools/make-ch01-q-walk20.py` 直接读项目里的 8 段行走视频 `<dir>.mp4`（1408×1408 / 24fps / 5.2s），**按步态周期重新抽 20 帧**（不再做帧间插值）：每方向找首尾最闭合、且**人物没被画面边缘切到**的周期窗口，均匀取 20 帧，抠像后按静态图的高度/底边/水平中心对齐，输出 `public/assets/img/character/ch01/q/zhou_q_walk_<dir>.webp`（3200×400，WebP q92）。
  - 抠像（绿幕）：按 `greenness = g - max(r,b)` 做软键（`GREEN_LOW=70 / GREEN_HIGH=190`）+ 绿色溢出抑制。**不能用 RGB 距离**：背光那半边带绿幕反光，与 #00FF00 的欧氏距离很小，距离键会把半个身子判成半透明（实机上就是「角色少一半」）。
  - 抠像（白底）：`back.mp4` 后半段绿幕掉了变白底，从角落 flood fill 圈背景（角色内部的白校服与边缘不连通，不会被抠穿）。
  - 取帧约束：`left/right` 视频里人物会走出画面，被切边的帧一律跳过（`is_clipped`），否则行走图会缺半身。

#### 11.3.3 正北（back）方向返工（2026-10-29）

- 起因：实机观察「向正北走（背朝镜头）」的角色朝向偏，其余七向正常。
- 实测：取 `images/back.png`（转圈第 16 帧）与四斜做同口径比对——头部可见皮肤（脸颊/耳侧）的横向重心偏 **+0.13**（`upLeft=-0.25 / upRight=+0.24`，即偏 `upRight` 一侧约 10–15°）；同一段 `back.mp4`（行走视频）全 124 帧平均 **+0.11**，说明偏移烘在视频里，不是某几帧抽坏。
- 返工 ①（静态，免费）：转圈截帧 `back` 由 **16 → 18**。按「脖子以下轮廓镜像 IoU」逐帧扫 f14–f20：f18 = 0.979（f16 = 0.882 / f17 = 0.953），是这段转圈里真正的正背面。新静态 160×400（高 371 / 底边 394 / 中心 80），躯干镜像 IoU 0.85 → 0.97。
- 返工 ②（行走视频，MiniMax 1 次）：给 `back` 单独写了**朝向锁定**提示词（`prompts.videoPerDirection.back`），强调「正背面、左右完全对称、两肩两臂对称、不许露耳朵/脸颊、不许偏成四分之三」。新视频 1440×1440 / 24fps / 5.17s。
- 新视频带来的两个新毛病与处理（已写进 `avm-8dir-sprite` 技能与脚本）：
  - **镜头缓缓拉远**：5.2s 里人物高度 676 → 485px（-28%），一个周期内缩 7%。`make-walk-sheet.py` 新增 `--scale-trend`：按 20 帧高度的**线性趋势**把每帧缩回窗口中心高度（绕各自脚底中心缩放），只削低频漂移，不动步态起伏。
  - **接缝跳**：只用缩略图闭合误差挑窗口，出成品后 f19→f0 的差是相邻帧的 2 倍。新增 `--refine-cycle`：在 ±3 帧 / ±2 帧邻域里按**成品帧**的「接缝 / 相邻差」再挑一次，最终取 `L=28 / s=60`。
- 最终指标（`zhou_q_walk_up.webp`）：接缝 2.6 vs 相邻 3.9；20 帧角色高 366–368、底边 390–393、无贴边帧；头部皮肤重心 **+0.12 → −0.05**。
- 复现命令：
  ```bash
  python3 .dsh/skills/avm-8dir-sprite/scripts/make-static-sprite.py --only up
  python3 .dsh/skills/avm-8dir-sprite/scripts/make-walk-sheet.py --dir-map "back=up"
  ```
- 对比图：[正北返工前后](images/ch01-q-up-orientation-fix.png)（静态 + 行走，f0/f5/f10/f15）、[实机朝上站立](images/ch01-q-up-ingame-390x844.png)。

### 11.4 寝室零部件（模块化，不画整张）

- 文件：`assets-src/map/ch01/room-parts-green.webp`（3×3 零部件）
- 来源：游戏素材大师 · 图片生成（参考 `character-sheet.png`）
- 任务：`imvn3eto3c810f8`（AVM 第一章 寝室零部件拼图）
- 内容：木地板砖、深色墙砖、红地毯（生成但**不使用**）、双层床、书桌、衣柜、储物箱/行李箱、木门、吊扇。
- 郑卿睡床：`assets-src/map/ch01/bed-zheng-green.webp`
  - 任务：`imvn5fa2s10b830`（AVM 第一章 郑卿睡床道具）
  - 内容：双层床、下铺郑卿盖蓝白格子被睡觉；纯绿背景。
- 后期：`tools/compose-ch01-room.py`
  - 地板/墙程序化；左侧睡床、右侧空床（镜像）、左下衣柜、右下书桌（镜像）、底部木门、顶部吊扇；
  - **不铺地毯**（高中寝室不铺地毯，按用户反馈移除）；
  - 输出 `public/assets/img/map/ch01/dorm_room.png` 704×960。
- 说明：先前整张绘制方向（任务 `imvn3apqi71ea70` / `imvn3c1487e6cbd`）已废弃，改用零部件拼图。

#### 11.4.1 书桌椅

- 文件：`assets-src/map/ch01/chair-source.jpg` → `public/assets/img/map/ch01/chair.png`（128×256，运行时显示 64×128）
- 来源：游戏素材大师 · 图片生成，任务 `imvn72wgy6c2e22`
- 内容：旧木色靠背椅，四条腿；纯绿背景；用于书桌下。
- 说明：椅子是单独运行时的 `img.map.ch01.chair`，开局坐姿 CG 包含椅子时隐藏它，站起来后显示。

#### 11.4.2 周全坐姿（直接坐在椅子上）

- 文件：`assets-src/character/ch01/zhou-sit-on-chair-source.png` → `public/assets/img/character/ch01/zhou_sit.png`（96×160）
- 来源：游戏素材大师 · 图片生成，任务 `imvn79yqwefd365`（参考 `chair-source.jpg` + `character-sheet.png`）
- 内容：周全坐在同一把木椅上、背向镜头、双手放在大腿上，椅子完整，**不含书桌**；整张图完整保留，不裁人物。
- 说明：目前作为入梦/起身表演的**坐姿占位**：占位 key `img.char.ch01.zhou_sit_right` 暂时复用本图（url 指向同一个文件），`sittingScale` 由源图高度换算（96×160 → 1.0）、`sittingOffsetY=0`（椅脚对齐脚底）。正式「坐地朝右」素材生成后只改 `bundles.ts` 的 url，代码不用改。
- t29 追加：起身帧序列占位 key `img.char.ch01.zhou_stand_up` 也暂时指向本图；场景用贴图宽度判定可用性（96 < 2×160 → 判定不可用 → 三段 tween 回退），素材到位后只改 url。
- 待生成（t23 报告 §待生成素材）：① 坐地朝右静态图（建议 160×400 或 96×160，底边=地面接触点，人物居中偏右留出小白位置）；② 起身帧序列（6–8 帧，坐→半蹲→站，380–520ms，帧高 400，脚底对齐）。
- 无桌任务前两次下载失败，第三次成功；带桌版本 `imvn78fup9f20e6` 仅作废稿，不随包。
- 状态（2026-11-07，t28）：本图**已下线**。正式「坐地朝右」用 `zhou_sit_right.png`（见 §11.4.3），本图只保留作 `resolveSittingKey()` 的第二级回退。

#### 11.4.3 周全坐地朝右 + 起身序列（2026-11-07，t28）

- 起因：用户看完寝室演出录屏：「从 CG 视频结束的时候就应该看到主角和小白在中间。然后，他是坐在地上不是坐在椅子上。」
- 静帧：图片生成 job `imw5om8rkf00a33`，模型 `doubao-seedream-5-0-flash-260915`，1024×1024，参考图两张——`assets-src/character/ch01/q/zhou-qchibi.png`（Q 版三头身设定）与 `public/assets/img/character/ch01/q/zhou_q_right.png`（游戏内朝右帧，定画风与配色）。一次出 2 张候选，取第 1 张（坐地、屈膝在身前、3/4 面朝右、双手搭膝、无椅子）。
- 静帧提示词原文（节选要点）：日系 Q 版三头身 / 赛璐璐平涂 + 粗描边 / 同一套校服 / **臀部直接坐地、双腿屈膝收在身前、脚掌踩地、双手搭膝** / **禁止椅子、凳子、坐垫、地面、地平线、投影、地面阴影、任何道具、文字**。
- 起身：序列帧 job `smw5oze5w18c42f`（MiniMax-H3 5s / 1080P，首尾帧模式）。首帧 = 静帧抠像后贴纯绿 1080×1920（人物 960 高）；尾帧 = 游戏内朝右站立帧放到 1368 高（= 371×0.6138 再 ×6）。24 帧抽帧后取第 0/6/10/16/17/19/21/23 帧。
- 迭代记录：
  - v1 `smw5oqxwo61f3a9`：尾帧用了 `assets-src/character/ch01/sprite/right.png`（4 头身那版），视频把人物越画越瘦、头越画越小（头宽 256→174，-32%），起身过程像换了个角色 —— 否决。
  - v2 `smw5oze5w18c42f`：尾帧换成游戏内真正在用的 `zhou_q_right.png`，头宽全程 252–260（±1.5%），轮廓高 540→781（1.45×）—— 采用。
- 后期：`tools/make-zhou-sit-standup.py`（绿度软键 + 暗绿投影剔除 + 逐通道白点校正修掉视频抽帧的偏紫 + 保序回归把高度压成严格单调 + 底边 394 / 躯干锚点对位）。
- 产物与实测：
  - `public/assets/img/character/ch01/zhou_sit_right.png` 160×400，人物高 160 / 底边 394 / 中心 80（scale 1.0 时屏显 87px @390 宽）。
  - `public/assets/img/character/ch01/zhou_stand_up.webp` 8 帧 1280×400，逐帧高 160/161/162/163/168/202/227/228（严格递增），头宽 76/74/76/78/74/75/75/75（±3%），底边全 394，中心 80/82/78/84/84/83/79/74（躯干锚点，腿收放会小幅漂移）。
- 验收图：`docs/images/sitting/review-sheet.png`（静帧 + 8 帧并排，带实测数字）、`docs/images/sitting/ingame-390.png`（390 宽实机：坐地 / 站立对照）、`docs/images/sitting/ingame-standup-frames.png`（实机 1:1 像素的 8 帧）。

#### 11.4.4 周全侧面站立 idle（2026-11-07，t39）

- 起因：起身序列末帧是**正侧面**，站立 idle 一直是 `q/zhou_q_right.png`（3/4 朝镜头），直接切会闪一下姿势，场景只能做 110ms 的 alpha 交叉淡入伪装「转身」。补一张**正侧面朝右的站立静帧**，起身演完直接切过去，不用转身。
- 文件：`public/assets/img/character/ch01/zhou_idle_right.png`（160×400，约 51 KB，透明底）。
- 生成：图片生成 job `imw5uxk0386893c`，模型 `doubao-seedream-5-0-flash-260915`，1024×1536 竖版，参考图两张——`public/assets/img/character/ch01/q/zhou_q_right.png`（游戏内真正在跑的朝右帧：定画风、配色、头身比）与 `assets-src/character/ch01/q/zhou-qchibi.png`（Q 版三头身设定）。一次出 2 张候选，取第 1 张。
- 提示词要点：严格正侧面 90° / 面朝画右 / **只有一只眼睛可见，另一只被鼻梁挡住** / 鼻尖是右侧最右轮廓 / 双臂垂下贴裤缝 / 双脚前后错开半只脚、脚尖朝右 / 站直不俯仰 / 纯绿底 / **禁止 3/4 侧脸、回望、地面投影、第二个人影**。
- 为什么不用 `assets-src/character/ch01/sprite/right.png` 当参考：那是 4 头身版本，t28 已经踩过一次坑（视频把人物越画越瘦、头宽 -32%）。
- 后期：`tools/make-zhou-idle-right.py`（复用 `make-zhou-sit-standup.py` 的绿度软键 + 暗绿地面投影剔除 + 缩放后 bbox 重新居中）。
- 实测：人物高 371 / 底边 394 / 水平中心 80 / 头宽 121，与 `zhou_stand_up` 末帧（归一到 371 高）比——头顶差 0、肩高差 0、脚底差 0、头宽差 −3、剪影 IoU 0.882。基线写进 `assets-src/character/ch01/idle-right-manifest.json`，由 `test/ch01-idle-right.test.ts` 守住（含 PNG alpha 包围盒解码）。
- 状态：**只入库，暂未接入场景**（`img.char.ch01.zhou_idle_right`；代码接线是后续任务）。
- 验收图：`docs/images/sitting/idle-right-preview.png`（1:1 + 实机尺寸）、`docs/images/sitting/idle-vs-standup8.png`（与起身末帧并排 + 差值表）。


### 11.5 梦域金殿战斗背景

- 文件：`public/assets/img/battle/ch01/dream_hall.webp`
- 来源：游戏素材大师 · 图片生成（参考 `character-sheet.png`）
- 任务：`imvn39ore9b726f`（AVM 第一章 梦域金殿战斗背景）
- 内容：金红宫墙、红柱、白玉阶、龙椅虚影、金色尘埃；无人物。
- 后期：1584×2816 → cover 裁 9:16 → 1080×1920 → WebP q88（309 KB）。

### 11.6 剧情 CG（参考设定图）

| CG | 文件 | 任务 | 说明 |
| --- | --- | --- | --- |
| 手机白光 | `public/assets/img/cg/ch01/phone.webp` | `imvn5folx3e4307` | 旧手机悬停、白光娃娃脸、只出现手；首次下载失败，重跑 1 次成功 |
| 小白登场 | `public/assets/img/cg/ch01/xiaobai.webp` | `imvn5g41n4c67a2` | 宿舍里小白悬浮、前景少年；当前只作 CG 预览，剧情主线使用手机/醒来两张 |
| 醒来 | `public/assets/img/cg/ch01/wake.webp` | `imvn5gis58f0193` | 周全趴地、小白悬浮、郑卿在床（**镜像后郑卿在右**）；首次下载失败，重跑 1 次成功；**2026-12-03 按用户要求水平镜像**（床与寝室地图一致） |
| 沉睡症新闻（黑白回忆） | `public/assets/img/cg/ch01/news.webp` | `imvtezcbo6fb98e` | 夜晚客厅，老式电视占画面上半部；屏幕里两名新闻主持人（左男右女）播报，屏幕下方字幕条留空；整体黑白胶片、扫描线、暗角 |

- 来源：游戏素材大师 · 图片生成（参考 `character-sheet.png`），1584×2816 → 9:16 → 1080×1920 → WebP q88。
- 源图：`assets-src/cg/ch01/{phone,xiaobai,wake,news}-source.jpg`。
- 醒来 CG 镜像（2026-12-03 用户要求）：`ImageOps.mirror()` 原地左右翻转**成品与源图**，尺寸不变
  （成品仍 1080×1920 / WebP q88，源图 1584×2816 仍是无损 PNG）。
  原因：原图郑卿睡在画面**左侧**的上铺，而寝室地图里他的床在**右侧**（`ch01-dorm.ts` 的 `zheng` 在 col 21–29），
  不镜像的话 CG 一收起、镜头里的房间左右正好反过来。护栏 `test/dorm-wake-cg-hold.test.ts` 锁尺寸与这条登记。
- 新闻 CG 后期：整图转灰度 + 1% 自动对比 + 亮度 1.10 / 对比 1.06，保证手机上暗部不糊；无文字、无水印。

### 11.7 音频

- 寝室日常 BGM《午后小憩》：
  - 文件：`public/assets/audio/bgm/ch01_dorm.mp3`（80.0s，1.28 MB）
  - 来源：游戏素材大师 · 音乐生成（Suno `chirp-v6`，纯音乐），任务 `amvn5h2bh14c4b7`，歌曲 `3cf9a225-365c-40be-b33c-b2dea2b0c4fd`
  - 方向：校园日常 / 午后 / 木吉他 + 软钢琴 + 轻沙锤 + 远处蝉鸣；明确排除恐怖 drone 与工业脉冲
  - 后期：截取 12–92s（80s），首尾 0.6/0.8s 淡化，loudnorm -16 LUFS，MP3 128k
  - 原始件：`assets-src/audio/ch01/ch01_campus_source.m4a`
- 梦域与音效：`ch01_dream.mp3` 已于 2026-12-28 用 Suno 重做为正式曲《清除协议》（见 §47）；`ch01_punch.mp3`、`ch01_metal.mp3`、`ch01_phone.mp3` 仍由 `tools/make-ch01-audio.py` 程序化合成（临时占位，零计费）。
- 金殿过场 BGM《小皇帝的早朝》（2026-11-15）：
  - 文件：`public/assets/audio/bgm/ch01_palace.mp3`（118.8s，1.90 MB，128 kbps / 44.1 kHz 立体声）
  - 来源：游戏素材大师 · 音乐生成（Suno `chirp-v6`，纯音乐 custom），任务 `amwh4v9l6c392d6`，歌曲 `75c4fdd9-9800-47f9-8a3e-e12dfaaa38b6`（同批另一首 `ae48a3fe…` 备选）
  - 方向：宫廷喜剧古风、118 BPM、唢呐 + 琵琶/古筝 + 笛子 + 堂鼓/木鱼 + 编钟，庄严里带滑头；写明「instrumental / 不要人声 / 不要太史诗 / 不要悲伤」
  - 为什么换：原绑的《清除协议》能量 99% 在 120 Hz 以下，手机扬声器上等于没声音，实机反馈是「这个场景没有 BGM，只有隔一秒一记闷响」（闷响是心跳循环）。新曲中频占 73%，手机外放能听清。
  - 后期：整曲 loudnorm 到 -16.4 LUFS / TP -2.5 dB（与第一章其它 BGM 对齐），首 0.35s / 尾 2.2s 淡化（BGM 是 `loop:true` 硬循环，首尾必须收到静音，否则接缝会「咔」），MP3 128k
  - 用法：金殿过场开场即播；太监裂皮那一拍 `play('ch01Dream', { hard: true })` 不淡出硬切回《清除协议》，随后进战斗续播同一实例
- 呼噜声 SFX：
  - 文件：`public/assets/audio/sfx/ch01_snore.mp3`（6.03s，96 KB，可循环）
  - 来源：游戏素材大师 · 音效生成，任务 `fmvn72wj9687b04`，take `kmvn73xdec716e1`
  - 用法：剧情开始（章节卡/开场对白）循环播放，进入探索时停止并切校园 BGM。
- 回忆 BGM《危机来临》（2026-10-29）：
  - 文件：`public/assets/audio/bgm/ch01_crisis.mp3`（84.0s，1.34 MB，128 kbps / 44.1 kHz）
  - 来源：游戏素材大师 · 音乐生成（Suno `chirp-v6`，纯音乐），任务 `amvteznun49fe85`，歌曲 `e0a4aafd-430c-4f2e-95b2-c4d6e58cd491`（Suno 标题《Cold Wire Report》）
  - 方向：74 BPM 小调；低频合成器脉冲 + 弱音钢琴 + 心跳式底鼓 + 细弦泛音 + 极轻的电视噪点；冷、压抑、纪录片感，压在对白下面，不做恐怖尖叫/英雄式高潮
  - 后期：截取 2–86s（84s），首尾 0.8/1.5s 淡化，loudnorm -16 LUFS / TP -1.5，MP3 128k
  - 原始件：`assets-src/audio/ch01/ch01_crisis_source.mp3`
- 状态：寝室 BGM 已替换为校园日常；梦域/音效后续可继续用 music/sfx 模块重做。
- 呼噜音量修复（2026-10-26）：原 `ch01_snore.mp3` 导出电平只有 -65 dB，已用 `loudnorm I=-16:TP=-1.5` 重新导出（mean -17.8 dB / peak -2.0 dB），key 与 6.03s 时长不变；游戏内 `startSnore` 音量降到 `settings.sfx * 0.6`。

### 11.8 废弃方向

- 整张寝室绘制（任务 `imvn3apqi71ea70` / `imvn3c1487e6cbd`）：按用户要求改为零部件拼图，源图不再随包。
- 早期程序化像素图/音频：仅作为 fallback，不参与最终构建。

### 11.9 宿舍地图重做（2026-10-25，Q 版 5 格宽角色）

- 目标：按「角色宽 5 格」重排四床 + 四周墙 + 一桌，全部使用整图素材；基础地图四张空床，郑卿睡觉动画是运行时素材、按剧情替换，不放进地图编辑器。
- 比例：格 32px；外框 50×54 格（1600×1728）；室内 44×48；墙 3 格；门 6 格。角色显示 128×371（4 格宽），按与床上郑卿同尺寸校正（初版 160×463 偏大）。
- 生成（均为 `doubao-seedream-5-0-flash-260915`，2K）：
  - 地板整图 — `imvnsvlra40638e`
  - 空床 — `imvnswmiq8ba46f`
  - 书桌（纯俯视 v2）— `imvnt1htlf8910e`
  - 砖墙材质 — `imvnt3tb8e8e4ff`
  - 郑卿睡床（仅用于运行时动画素材）— `imvnt73c4107a75`
- 地图项目：`mmvnsvgbrfc5e10`（AVM 宿舍 俯视 5格宽角色，50×54，32px）
- 产物：`assets-src/map/ch01/dorm-map/`
  - `map-final.png`（四张空床）/ `map-story-zheng.png`（剧情状态预览）/ `map-pass.png` / `map-scale-check.png`
  - `floor.png`、`wall-{north,south,west,east}.png`、`bed.png`、`table.png`
  - 运行时动画：`bed-zheng-anim.png`（4 帧横排 1152×704）、`bed-zheng-anim.json`、`frames/zheng-{0..3}-fit.png`、`bed-zheng-loop.gif`
  - `pass-grid.json`（50×54 通行矩阵，权威）
- 后期：绿幕/抠像、按格缩放、墙条拼装、郑卿 4 帧胸口位移循环。动画单独作为运行时资源，基础地图不包含郑卿整图。
- 说明：整图素材的逐格「通行」标记在 API 导入时没有被写进地图项目，因此以 `pass-grid.json` 和 `map-pass.png` 为通行真值；地图项目保留空床/墙/桌素材与坐标，郑卿整图已从项目中移除；供后续在编辑器里重标通行。
- 设计文档：`docs/DESIGN-DORM-MAP.md`。
- 游戏接入（2026-10-25）：`img.map.ch01.dorm_q`（1600×1728 房间整图，按 720 宽显示）、`img.map.ch01.bed_zheng`（4 帧睡床）、`img.char.ch01.q.*`（Q 版八向静态/行走 160×400 帧，场景缩放 0.45，斜向四套齐全）；房间改为 50×54、tile 14.4，剧情开场/交互点已按新布局重写。

### 11.9 第一章开场动画（2026-10-28）

- 素材：`public/assets/video/ch01-opening.mp4`（720×1280，12.83s，H.264 + AAC，3.4 MB）
- 来源：短剧工程 `drama/剧集/EP001` →「游戏素材大师」执行
  - 图片：火山方舟 Seedream 5.0（角色板 `imvrwe50vfa5e25` / `imvrwe514442e31`、起始帧 `imvrwmx7xb14605` / `imvrwff7o8ff8f9`）
  - 视频：MiniMax-H3（优云智算），第一镜首帧模式 `smvrwps8h1670fe`（6s），第二镜多模态参考模式 `smvrxixcace7ca2`（8s，起始帧 + 周全板 + 郑卿板）
- 后处理：两张 1440×2520 母版裁成 9:16、缩到 1080×1920，1.2s 交叉溶解拼接成 12.83s 成片；再压成 720×1280 供游戏内播放（`ffmpeg -crf 24 -movflags +faststart`）。
- 用法：开幕剧情结束/跳过后播放，播完或点「跳过」进第一章寝室；视频自带蝉声、鼾声与椅子声，不叠 BGM。

### 11.10 第一章手机 CG：图版与两镜起始帧（EP002，2026-10-30）

- 工程：短剧 `drama/剧集/EP002`（《屏幕里的脸》，两镜 6s + 8s，1.2s 溶解，约 12.8s）
- 图片：火山方舟 Seedream 5.0（`doubao-seedream-5-0-flash-260915`，1440×2560）
  - 小白角色板 v1 `imvupe1jp7ef39e` → 作废（膜翼）；改用 v2 `imvuryuri036652` → `剧集/EP002/制作成果/images/XIAOBAI-SHEET.png`（白袍兜帽、两点黑眼、胸口淡蓝核心、白色羽毛小翅膀；以 v1 为参考做定点修改）
  - 手机道具板 `imvupe1jyff6cf6` → 作废（老式功能机，与设定不符）；改用 `imvure5154680b1` → `PHONE-SHEET.png`（深灰直板触屏手机 + 背面双摄 + USB-C）
  - 书桌与北窗场景板 `imvupe1k77e6c2f` → `DESK-PLATE.png`（北窗在桌后偏右、旧书在左、搪瓷缸在右后）
  - SHOT-EP002-001 起始帧 `imvupgvbgcbd2de` → 作废（老式功能机）；改用 `imvurj3d3532cff` → `SHOT-EP002-001.png`（参考：场景板 + 触屏手机板 + EP001 周全校服板）
  - SHOT-EP002-002 起始帧 `imvupgvbpb0e8f3` → 作废（手机背面朝镜头）；改用 `imvurp5ft919104` → `SHOT-EP002-002.png`（参考：上一帧 + 触屏手机板 + 周全校服板）
- 视频：MiniMax-H3（优云智算）
  - 第一镜 `smvus7btj202d66`（首帧模式，6s，起始帧 = SHOT-EP002-001.png）
  - 第二镜 v1 `smvus7bttc39640` → 作废（白光后手机翻面）；v2 `smvutdyhl1fe0d6` 作废（未做瘫坐）；v3 `smvuufmoca24c1d` 作废（坐倒像身体不适、左侧床被拍成木板）；当前 v4 `smvuv7mkl9dd07b`（多模态参考，8s，参考同上；正文写死「屏幕始终朝镜头」+「受惊动作链」+「左侧必须带床与蓝白被」）
  - 第三镜 `smvuw29yubb468c`（首帧模式，8s；首帧 = v4 第二镜的最后一帧 `images/SHOT-EP002-003.png`）
  - 成片：`剧集/EP002/制作成果/video/EP002-手机CG-v5-扫描-20.2s.mp4`（1080×1920，20.21s，两处 1.2s 交叉溶解）；游戏内版 `public/assets/video/ch01-phone.mp4`（720×1280，4.4 MB，key `video.ch01.phone`，bundle `cutscene.ch01phone`）
- 说明：本集只入画手、前臂、侧脸与半身；小白形制按 `img.char.ch01.xiaobai` 精灵与 `剧集/EP002/视觉设定.md` 统一。旧的 `public/assets/img/cg/ch01/xiaobai.webp`（两个学生在明亮屋里看翅膀小孩）与本集设定冲突，接入时以 EP002 帧替换或弃用。

### 11.11 梦域金殿：殿上过场素材（2026-10-31）

- 地图：火山方舟 Seedream 5.0
  - 金殿整图 v1 `imvv3zxki42c14d` → 作废（出来是正视角，Q 版角色站上去像贴纸）
  - 金殿地砖 `imvv4lfwr6be1f8`（可平铺白玉砖）、北墙窗 `imvv4lfx3d4ec48`（红漆花窗，1536×1024）、红柱 `imvv4zh296dbe7d`、龙椅+龙纹屏风 `imvv4zh2k796bca`
  - 合成：`assets-src/palace/hall-final.png` → `public/assets/img/map/palace/hall.png`（1056×1728，33×54 格，Pillow 拼装）
- 人物（同一个人不同衣服用参考图保持同一张脸）：
  - 楚平生（老师）人设图 `imvv3zxks17d846` → `assets-src/palace/raw/chu-pingsheng-sheet.png`
  - 郑卿（皇袍）Q 版源图 `imvv44yzo344c87`（参考 EP001 `ZHENG-SHEET.png`）
  - 楚公公（太监总管）Q 版源图 `imvv46puw9fd31e`（参考楚平生人设图）
  - 太监 Q 版源图 `imvv48liv90bbbc`（三次重试才拿到，前两次是下载失败）
  - 周全跪姿（正面/背面双姿势）`imvv49uqa8acd20`
- 八方向：sprite 项目 `pmvv4i4n5754bde`（郑卿 · 转圈截帧）、`pmvv4i4npef471f`（楚公公 · 转圈截帧）
  - 产物重打包到 200×420（人物高 371、底边 400、中心 100），落在 `public/assets/img/character/palace/`
  - 已知：楚公公背向帧抠像带一圈绿晕、拂尘超框，等 Clash 直连规则加好再重挑截帧
- 变形素材（2026-10-31 追加，替掉最初「同一张图染金属色」的偷懒做法）：
  - 太监裂皮瞬间 `imvvgt4ik6ead8c`（半人半铁、铁肋发光、猩红 LED 眼、碎片飞散；以太监源图为参考）
  - 矿工铁皮骨架 `imvvgt4iu8f6162`（黑铁皮 + 幽蓝关节 + 螺旋桨手臂）
  - 三段演出：太监 → 裂皮（白闪）→ 矿工（红闪 + 换贴图 + 缩放弹一下）
- 八方向返工：楚公公原来 8 张里背向带转圈视频的彩色光环、up_left/up_right 取到了正侧。改成
  「f00 正面 / f01 前左 / f09 左侧 / f13 后左 / f14 正背」五帧抠像 + 镜像出 right / down_right / up_right，
  产物仍是 200×420（高 371、底边 400、中心 100）。
- 八方向行走（2026-10-31）：两个 sprite 项目各补 8 段行走视频（MiniMax-H3），
  用 `make-walk-sheet.py` 按步态周期抽 16 帧、200×420 对齐，落在 `public/assets/img/character/palace/{zheng,chu}_walk_<dir>.webp`（共 16 张，约 5.6 MB）。
  有 4 个方向闭合误差 > 10（郑卿 down/right/up_left/up_right），本段只用到 down，先不动；要更顺可重跑那几段视频。
- 楚公公跪姿 `imvvhx7zhd125fe`（磕头求饶），接在「陛下饶命」之前：换贴图 + 震屏，不给走位时间。
- 说明：殿上过场不用视频 CG，角色在 `hall.png` 上用走位/朝向/换贴图演出来。

### 11.12 金殿音效与半身立绘（2026-10-31）

- 音效：火山引擎 Seed-Audio（`sfx` 模块，`seed-audio`，24kHz，每次生成一条 take）
  - 14 条：`palace_hall_ambience`（`fmvvk8zxzcf6c72`）、`palace_step_stone`（`fmvvk8zye7865b2`）、`palace_kneel_thud`（`fmvvk9k19b3432c`）、`palace_crack_metal`（`fmvvk9k1h7c7400`）、`palace_servo_whir`（`fmvvka4pxc06e84`）、`palace_stamp_hit`（`fmvvka4q45111cf`）、`palace_led_power`（`fmvvkf75ab054b2`）、`palace_rumble_hall`（`fmvvkf75j49b31a`）、`palace_whoosh_heavy`（`fmvvkfsrq18a6e6`）、`palace_heartbeat`（`fmvvkfsry06233d`）、`palace_knock_head`（`fmvvkgdsv4cb8db`）、`palace_cloth_rustle`（`fmvvkgdt5fb68bd`）、`palace_blade_spin`（`fmvvkgyfse6a6ee`）、`palace_gasp`（`fmvvkgyg01f3633`）
  - 后处理：`tools/normalize-palace-sfx.sh`（截到设定时长 → `loudnorm I=-16:TP=-1.5` → mp3 24kHz 单声道），产物 `public/assets/audio/sfx/palace_*.mp3`，共约 300 KB
  - 注意：**不要用 silenceremove** 处理大殿环境音（整段在 -45dB 以下会被削成空文件，已踩过）
- 半身立绘：火山方舟 Seedream 5.0，以 Q 版源图为参考保持同一张脸
  - 郑卿皇帝 `imvvl3lp901faff` → `portrait_zheng.png`（720×900）
  - 楚公公 `imvvl3lpkafbcd8` → `portrait_chu.png`（720×900）

### 11.13 全面优化：寝室重组、金殿增强、战斗舞台、环境音（2026-10-31）

**本地合成（零生成费用，可复现）**

- `tools/compose-dorm-map.py`：读 `assets-src/map/ch01/dorm-map/map-manifest.json` 重组寝室底图，叠加北窗光楔/地面光池/窗棂投影/浮尘、床桌墙根接触阴影、墙裙与砖缝脏迹、暖冷色温、泛光/暗角/固定 seed 颗粒；复用旧零件 `rug.png`（可行走地毯）与 `boxes.png`（两处行李箱，占格写进 `map-manifest.blockers`）。
  - 产物：`public/assets/img/map/ch01/dorm_q.png`、`assets-src/map/ch01/dorm-map/map-final.png`、`prop-placement.json`
  - 校验：`dorm_q_v2-pass.png`；`pnpm assets:pass` = 509 / 1782 可走格
- `tools/enhance-palace-map.py`：读 `hall.png`，叠加 5 道窗棂斜光柱（含格影）、香炉烟/浮尘、台脚与红柱地面反光、毯边金边、金红色温、泛光/暗角/颗粒。
  - 产物：`public/assets/img/map/palace/hall.png`、`assets-src/palace/hall-final.png`
- `tools/compose-battle-plate.py`：从金殿合图裁 720×1280 战斗专用舞台，前景台阶虚化、聚光锥 + 红毯光池（敌位 360,820）、左下玩家位冷调补光、浮尘、暗角。
  - 产物：`public/assets/img/battle/ch01/miner_hall.webp`（WebP q88，69 KB）
  - 原始 PNG：`.tmp/art-review/battle_plate.png`（不入库，可重跑脚本）

**音效（真实计费）**

| 用途 | 任务 id | 原始时长 | 后处理 | 产物 |
| --- | --- | --- | --- | --- |
| 寝室午后环境音（蝉鸣/操场/吊扇，循环） | `fmvvqbjri7f80b1` | 30.00s | `loudnorm I=-21:TP=-2.5:LRA=7`，mp3 96k | `public/assets/audio/sfx/ch01_ambience_day.mp3`（361 KB） |
| 木地板脚步 | `fmvvqbjrr997b54` | 2.50s | 截 0.5s + 尾部淡出 + `loudnorm I=-13`；B 版 `asetrate×1.06` 变调 | `ch01_step_wood_a.mp3` / `ch01_step_wood_b.mp3`（各 ~9 KB） |

- 生成模型：火山引擎 Seed-Audio `seed-audio-1.0`，44.1kHz，单声道 mp3；自动审核模式。
- 提示词见任务记录；环境音刻意压到 -21 LUFS，作为 BGM 之下的底噪。

### 11.14 章节卡钟声（2026-10-31，程序化）

- `tools/make-ch01-chime.py`：G5 784Hz / C6 1046.5Hz / G6 1568Hz 三个正弦钟音 + 二次/三次泛音，指数衰减，18ms 噪声槌子；2.2s，44.1kHz 单声道，mp3 96k。
- 产物：`public/assets/audio/sfx/ch01_chapter_chime.mp3`（27 KB），章节卡与结束卡各播一次（音量 0.45 / 0.38）。

### 11.15 金殿补两张半身立绘：小白 / 周全慌张（2026-11-17，t53）

用户要求：金殿里「？？？」改称「莫名其妙出现的白色小精灵」并给它一张立绘；周全那句吐槽改成亲口说的「你不是罪该万死吗，饶什么命啊？」，也要一张「被按着跪在地上、脸上慌张」的头部特写——和郑卿/楚公公同一套画风，别拿 200×420 的角色图硬放大。

- 文件（720×900 RGBA、透明底、约 517 KB / 756 KB）：
  - `public/assets/img/character/palace/portrait_xiaobai.png` — 小白（兜帽 + 娃娃脸 + 两点黑眼 + 胸口淡蓝光核 + 展开的羽翼）
  - `public/assets/img/character/palace/portrait_zhou_panic.png` — 周全被按跪、脸被压得上仰的慌张特写（白短袖 POLO + 藏蓝翻领、汗珠、压痕）
- 来源：游戏素材大师 · 图片生成（火山方舟 `doubao-seedream-5-0-flash-260915`，1024×1280，`watermark: false`，2 张/次）
- 任务：
  | 用途 | jobId | 实际出图 | 采用 |
  | --- | --- | --- | --- |
  | 小白半身立绘 | `imwkjsgzwe048da` | 3 轮 × 2 张 = 6 张 | 第 3 轮第 2 张（`out/img-01.png`） |
  | 周全慌张半身立绘 | `imwkjsh01c10d1a` | 1 轮 × 2 张 | 第 2 张（`out/img-01.png`） |
- 参考图（`uploadImageRef`，base64 走本地脚本上传；大图不进工具面）：
  - 小白：`剧集/EP002/…/XIAOBAI-SHEET.png` 的头部特写裁切、`cg/ch01/xiaobai.webp` 的悬浮精灵裁切、`palace/portrait_chu.png`（画风/构图基准）
  - 周全：`character-zhou-v2.png` 底部脸特写裁切、`palace/zhou_kneel_up.png`（跪姿/校服）、`palace/portrait_chu.png`（画风基准）
- 提示词要点：以参考图人物为身份基准 → 纯绿 `#00FF00` 一整片、无阴影/地面/渐变 → 画风照成年角色半身立绘（国风 HD-2D 手绘赛璐璐、粗深色描边、平涂 + 水彩纸纹）→ 从胸口以上入画、头部占画面高度 ~50–55%、正面略偏 → **羽翼必须完全落在画面内、两侧各留 15% 纯绿空白**（前两轮都是翅膀顶到画框被裁，第 3 轮才收住）→ 禁止文字/水印/第二个人/手。
- 后期：
  - 抠像：`keyImageJob`，`keyColor #00FF00 / keyLow 14 / keyHigh 80 / despill 0.65`，**`bgTolerance 0`（关掉背景空间分割）**。小白第一版用默认 `bgTolerance 90` 时，翅膀碰到画框把白色喂进四边采样的背景调色板，整件白袍被当背景抠没了——这是本次踩到的坑，白色主体 + 贴边素材必须关掉空间分割。
  - 裁切：`tools/make-palace-portrait.py`（alpha 包围盒裁边 → 等比缩放到 720×900 → 左右各留 ≥24px 透明边 → 顶部对齐），输出即上面两个文件；脚本只做裁/缩放/居中，不改颜色。
- 代码注册：`src/assets/keys.ts` 的 `PALACE_ASSET_KEYS.characters.portraitXiaobai / portraitZhouPanic`、`src/assets/bundles.ts` 的 `cutscene.ch01palace`（bundle 预算按实测 7.1 MB 调到 8192 KB）。
- 验收：`test/palace-five-items.test.ts` 现场解码 PNG 断言 720×900 / RGBA / 四角透明 / 左右不贴边；实机截图（390×844）在 `.evidence/docs/screenshots/2026-11-17-five-items/palace/`。
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」。

## 47. 音效 / BGM 系统精修（2026-12-25 美术·动效·音效精修轮，零新增外部素材）

- **范围与来源**：本轮没有调用游戏素材大师 / 任何 AI 生成，也没有引入第三方音源；所有改动都是对**仓库既有成品及其既有源文件**的确定性后处理。可复现脚本 **`tools/polish-audio.py`**（`--apply` 重写 / `--check` 体检 / `--report` 导出前后 JSON；依赖 numpy + ffmpeg/libmp3lame，仓库既有）；被覆盖的旧成品首次运行时完整备份到 **`assets-src/audio/polish-2026-12-25/`**（32 条 SFX + `bgm/ch01_dorm.mp3`，共 3.0 MB）。
- **BGM `ch01_dorm.mp3` 重切**：旧成品与 `assets-src/audio/ch01/ch01_campus_source.m4a` 的 12.0s 处互相关 0.9999，确认只截到源曲 80s（应为 92s）；旧文件 68.0–80.0s 是 12.0s 数字静音，且首样本 0.437 无淡入。现在直接从同一源文件重切 **12–92s**（80.0s），0.6s 余弦淡入 / 0.8s 淡出，线性增益到 **−16.5 LUFS / 峰值 −2.26 dBFS**（48kHz 立体声 128kbps，1,281,069 B），首尾样本≈0（`seam_jump=0`）。源文件仍为 §11.7 的 Suno 任务 `amvn5h2bh14c4b7` / 歌曲 `3cf9a225-365c-40be-b33c-b2dea2b0c4fd`，未重新生成。
- **循环无缝化**：`ch01_ambience_day.mp3`（30.04→29.53s，等功率 400ms 交叉淡化，−21.6 LUFS）、`ch01_kitchen_ambience.mp3`（45.0→44.41s，500ms 交叉淡化 + 归一到 −21.5 LUFS，原 −32.1 LUFS 比寝室环境音低 11.1 dB）、`ch01_dark_pressure.mp3`（10.55→10.25s，300ms 交叉淡化，首尾样本差 0.1249→0.0056）、`palace_hall_ambience.mp3`（8.0s 不变，峰值 +0.96→−1.94 dBFS）。原 `ch01_ambience_day` / `ch01_kitchen_ambience` 的来源分别见 §11.13（`fmvvqbjri7f80b1`）与 §11.14 / B6 批次；`ch01_dark_pressure` 见 §4.2，旧成品与备份都在仓库内。
- **SFX 批量精修**：32 条 mp3 裁死静音头/尾、峰值归一（只削不抬；离群持续音按 LUFS 限幅补偿），原采样率 / 声道 / 码率档位全部不变；32 条背景资料见既有 §4.1 / §4.2 / §11.7 / §11.12 / §11.13 / §11.14。实测前后（LUFS 为 ffmpeg ebur128，lead 为 5ms 窗 RMS 超过 −55 dBFS 的首窗位置，峰值为原声道解码峰值）：

| 文件（public/assets/audio/…） | 时长 | 起音前静音 ms | 峰值 dBFS | 整合响度 LUFS |
| --- | --- | --- | --- | --- |
| sfx/ch01_cold_wind | 3.000→2.908s | 100→5 | −2.99→−3.45 | −20.7→−21.1 |
| sfx/ch01_dark_grip | 1.411→1.158s | 95→10 | −2.36→−2.80 | −25.1→−27.0 |
| sfx/ch01_dark_heartbeat | 1.250→1.113s | 145→5 | −3.45→−3.89 | −21.8→−22.5 |
| sfx/ch01_dark_release | 1.909→1.797s | 120→5 | −3.05→−3.44 | −24.9→−26.3 |
| sfx/ch01_kitchen_alert | 1.200→1.048s | 105→5 | −5.41→−5.61 | −17.3→−17.7 |
| sfx/ch01_kitchen_backstab | 0.840→0.633s | 125→10 | −4.93→−5.51 | −14.4→−14.1 |
| sfx/ch01_kitchen_door | 4.500→3.298s | 255→0 | −4.09→−2.11 | −29.7→−22.3 |
| sfx/ch01_kitchen_latch | 2.280→2.083s | 105→10 | −5.37→−2.05 | −26.8→−21.6 |
| sfx/ch01_kitchen_transform | 1.000→0.848s | 105→5 | −5.14→−5.59 | −19.9→−20.8 |
| sfx/ch01_kitchen_warp | 1.224→1.043s | 125→10 | −4.62→−4.91 | −18.5→−18.2 |
| sfx/ch01_naming_confirm | 2.500→1.468s | 100→10 | −4.87→−3.22 | −21.1→−20.0 |
| sfx/ch01_step_wood_a | 0.500→0.383s | 125→5 | −1.90→−2.50 | −24.6→−25.2 |
| sfx/ch01_step_wood_b | 0.500→0.388s | 115→10 | −1.94→−2.50 | −22.2→−25.4 |
| sfx/ch01_xiaobai_compute | 4.100→3.993s | 115→10 | −1.29→−2.01 | −20.6→−21.4 |
| sfx/item_use | 2.000→1.818s | 150→5 | −5.32→−5.78 | −18.8→−19.3 |
| sfx/palace_blade_spin | 1.500→1.358s | 140→5 | −3.51→−4.02 | −16.4→−16.5 |
| sfx/palace_cloth_rustle | 0.700→0.543s | 140→5 | +0.45→−2.08 | −16.5→−17.8 |
| sfx/palace_crack_metal | 1.400→1.223s | 185→10 | +0.46→−1.93 | −17.2→−19.5 |
| sfx/palace_gasp | 0.900→0.618s | 290→10 | +0.97→−1.84 | −21.7→−21.5 |
| sfx/palace_heartbeat | 3.000→2.843s | 145→5 | +0.96→−1.94 | −17.6→−20.4 |
| sfx/palace_kneel_thud | 1.000→0.868s | 140→10 | +1.02→−1.95 | −19.0→−24.8 |
| sfx/palace_knock_head | 1.200→1.048s | 140→5 | +0.99→−1.99 | −25.0→−27.4 |
| sfx/palace_led_power | 0.800→0.658s | 140→5 | −1.17→−1.90 | −17.3→−17.4 |
| sfx/palace_rumble_hall | 2.500→2.373s | 135→5 | −4.39→−4.84 | −16.7→−17.0 |
| sfx/palace_servo_whir | 1.500→1.348s | 140→10 | +0.39→−1.96 | −16.4→−18.3 |
| sfx/palace_stamp_hit | 0.800→0.663s | 145→10 | −1.82→−1.99 | −16.5→−16.8 |
| sfx/palace_whoosh_heavy | 1.600→1.378s | 230→5 | −1.80→−2.27 | −17.4→−17.7 |
| sfx/ch01_kitchen_step_a（不裁，仅补响度） | 0.500s | 5→5 | −5.22→−1.96 | −23.0→−19.6 |
| sfx/palace_hall_ambience（仅削峰） | 8.000s | 10→10 | +0.96→−1.94 | −16.7→−19.6 |
| sfx/ch01_ambience_day（循环） | 30.041→29.530s | 125→0 | −2.68→−3.22 | −21.0→−21.6 |
| sfx/ch01_kitchen_ambience（循环+响度） | 45.000→44.415s | 100→0 | −5.48→−1.78 | −32.1→−21.5 |
| sfx/ch01_dark_pressure（循环） | 10.550→10.250s | 0→0 | −3.43→−3.87 | −17.7→−18.0 |
| bgm/ch01_dorm（源 12–92s 重切） | 80.000s | 首 600ms 淡入 | −2.10→−2.26 | −16.1→−16.5 |

- 说明：`palace_kneel_thud` / `palace_knock_head` 的 LUFS 下降来自「削掉 +1 dBFS 削波峰 + 裁前置静音」后短瞬态门限测量的变化，实际峰值已与其他 palace 音效对齐（≈−2 dBFS）；`ch01_dark_grip` / `dark_release` 相互一致（−25.1 / −24.9 原值），不另抬响度。
- **成功确认音接线**：`UI_CONFIRM_KEY = 'audio.sfx.ch01_naming_confirm'`（core 常驻，沿用 §11.7 的既有 AI 生成音，无新资源）；`AudioDirector.playConfirm()`（volume 0.62、rate 1.25）接入 `src/ui/game-menu.ts` 三处成功分支：技能升级、心图点亮、`commitSave` 存档成功，替代原先「`action('custom')` 吃掉点击音后完全无声」。护栏 `test/audio-polish-2026-12-25.test.ts`；实机证据（运行时钩取 key/volume/rate）与对比板在 `.evidence/aesthetic-2026-12-24/audio/`（不入库）。

### 11.16 金殿补一张「侍卫」半身立绘（2026-11-18，t54）

用户要求：金殿剧本重排后多了一句「侍卫：是！」，目前没有对话贴图，「生成一下对话贴图」。风格与现有角色贴图一致。

- 文件：`public/assets/img/character/palace/portrait_shiwei.png`（720×900 RGBA、透明底、820 KB），内容包围盒 696×812（左右各留 12px 透明边，头顶贴画布上沿）。
- 来源：游戏素材大师 · 图片生成（火山方舟 `doubao-seedream-5-0-flash-260915`，1024×1280，`watermark: false`，2 张/次）
  - 任务：`imwlyniwed46f14`（`palace-侍卫-殿前应答-半身立绘-t54`），2 张均出图，**采用第 1 张**（`out/img-00.png` → `keyed/img-00.png`）
- 参考图（`uploadImageRef` 等价：本地脚本 `node .evidence/scripts/add-image-refs.mjs <jobDir> <png…>` 拷进 `refs/` 并登记 job.json，大图不进工具面）：
  - `palace/eunuch_down.png`（身份基准：就是画面上那两个光头、方脸、深蓝圆领袍的殿前壮汉）
  - `palace/portrait_chu.png`、`palace/portrait_zheng.png`（画风/构图基准）
- 提示词要点：以 eunuch 精灵图为身份基准 → 纯绿 `#00FF00` 一整片、无阴影/地面/渐变 → 国风 HD-2D 手绘赛璐璐、粗深色描边 → 从胸口以上入画、头占画面 ~50%、正面略偏 3/4 → 浓眉压低、瞪眼、张嘴应声（对应「是！」）→ 深蓝圆领袍素面、领口一线白中衣 → 只画一个人、不画手与佩刀、禁止文字/水印/第二个人。
- 后期：
  - 抠像：`keyImageJob`，`keyColor #00FF00 / keyLow 14 / keyHigh 80 / despill 0.65 / edgeShrink 0`，**`bgTolerance 0`**。
    ⚠️ 第一次用默认 `bgTolerance 90`（背景空间分割）时，深蓝袍子被当成「背景色系」吃掉了大半，抠完只剩一层蓝色噪点；关掉（0）后蓝袍完整。**深色大面积服饰的角色必须关掉空间分割**——这和 11.15 小白白袍被吃掉是同一个参数、相反的表现。
  - 裁切：`tools/make-palace-portrait.py --margin-x 12`（alpha 包围盒 → 等比缩放到 720×900 → 居中 → 顶部对齐），只做裁/缩放/居中，不改颜色。
- 代码注册：`src/assets/keys.ts` 的 `PALACE_ASSET_KEYS.characters.portraitShiwei`、`src/assets/bundles.ts` 的 `cutscene.ch01palace`（budgetKB 由 8192 调到 9216）；剧本在 `src/story/ch01-palace.ts` 的「侍卫：是！」前面 `portrait`、后面 `portraitHide`。
- 验收：`test/palace-five-items.test.ts` 的「金殿半身立绘：通用规格」现场解码每张立绘（720×900 / RGBA / 四角透明 / 左右不贴边 / 纵向 ≥700），`test/palace-script-order.test.ts` 锁「侍卫立绘在开口前弹出、说完收起、左侧入画」。
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」。

## 11.17 矿工半身立绘（2026-11-18，t55）

用户要求：矿工台词「入侵单元确认！执行矿场清除协议！」按立绘对位表一直留空，补一张对话贴图。

- 文件：`public/assets/img/character/palace/portrait_miner.png`（720×900 RGBA、透明底、936 KB），内容包围盒 696×826（左右各留 12px 透明边，头顶贴画布上沿）。
- 来源：游戏素材大师 · 图片生成（火山方舟 `doubao-seedream-5-0-flash-260915`，1024×1280，`watermark: false`，1 张/次）
  - 任务：`imwm6ih20c57547`（`palace-矿工-铁皮骨架-半身立绘-t55`），1 张出图，采用 `out/img-00.png` → `keyed/img-00.png`
- 参考图（`node .evidence/scripts/add-image-refs.mjs` 拷进 `refs/`）：
  - `palace/miner.png`（身份基准：圆盔头、猩红怒目、带锈深灰铁皮、蓝色关节环与核心）
  - `palace/portrait_chu.png`、`palace/portrait_zheng.png`（画风/构图基准）
- 提示词要点：以 miner 精灵图为唯一身份基准 → 纯绿 `#00FF00` 一整片、无阴影/渐变 → 国风 HD-2D 手绘赛璐璐、粗深色描边 → 胸口以上入画、头占 ~45-50%、正面略偏 3/4 微低头（压迫感）→ 猩红双眼点亮、无嘴、液压肩杆耸起 → 只画一个机器人、禁止文字/水印/第二个人。
- 后期：`keyImageJob`（`keyColor #00FF00 / keyLow 14 / keyHigh 80 / despill 0.65 / edgeShrink 0 / bgTolerance 0`）→ `tools/make-palace-portrait.py --margin-x 12`。铁皮是深灰但大面积不是纯深蓝，`bgTolerance 0` 照旧安全。
- 代码注册：`src/assets/keys.ts` 的 `PALACE_ASSET_KEYS.characters.portraitMiner`、`src/assets/bundles.ts` 的 `cutscene.ch01palace`（budgetKB 由 9216 调到 10240）；`src/story/ch01-palace.ts` 对位表 `矿工: { key: PALACE_TEXTURES.portraitMiner, side: 'left' }`。
- 验收：`test/palace-five-items.test.ts`（`ALL_PORTRAITS` 加 `portrait_miner.png`，尺寸/透明底/登记自动覆盖）、`test/palace-portrait-speaker.test.ts`（矿工两句开口必须挂 `portraitMiner`）；实机脚本 `.evidence/scripts/verify-palace-portraits.mjs` 全段对位复核。
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」。

## 11.18 全场景对话立绘补齐：周全 / 老麦 / 老肯（2026-11-24，t56）

用户要求：「战斗中对话应该和剧情对话样式一致，并且有贴图。给所有对话都加上人物贴图。如果缺图就用游戏素材大师生成。」

盘点后缺三张：**周全常态**（金殿那张 `portrait_zhou_panic` 是被按跪的慌张脸，不能拿到寝室/御膳房/战斗里用）、
**老麦**（小丑）、**老肯**（老花镜老者）。新闻里的男/女主持人不补——他们只出现在 `cg.news`（黑白电视画面）里，
那几句台词由 CG 承载画面，`SPEAKER_PORTRAITS` 里明确给 `null` 收脸，不叠立绘。

- 来源：游戏素材大师 · 图片生成（火山方舟 `doubao-seedream-5-0-flash-260915`，1024×1280，`watermark: false`，2 张/次）
- 文件（720×900 RGBA、透明底）：

| 用途 | 任务 id | 采用 | 产物 | 内容包围盒 | 大小 |
| --- | --- | --- | --- | --- | --- |
| 周全常态 | `imwuo21p9dfa0a0` | 第 2 张（`out/img-01.png` → `keyed/img-01.png`） | `public/assets/img/character/ch01/portrait_zhou.png` | 696×878 | 758 KB |
| 老麦·小丑 | `imwuo21pl194465` | 第 2 张 | `public/assets/img/character/ch01/kitchen/portrait_laomai.png` | 522×900 | 773 KB |
| 老肯·老花镜 | `imwuo21pwae5695` | 第 2 张 | `public/assets/img/character/ch01/kitchen/portrait_laoken.png` | 670×900 | 849 KB |

- 参考图（`node .evidence/scripts/add-image-refs.mjs` 拷进 `refs/`）：
  - 周全：`assets-src/character/ch01/zhou-reference.png` 裁出的单人全身（`.evidence/tmp/portraits/zhou-identity.png`）、
    `palace/portrait_zhou_panic.png`（同一张脸的特写，保证脸一致）、`palace/portrait_chu.png`（画风/构图基准）
  - 老麦：`assets-src/character/ch01/kitchen/design/old-mai-jester-q.png`（身份基准）、`palace/portrait_chu.png`
  - 老肯：`assets-src/character/ch01/kitchen/design/old-ken-q.png`、`palace/portrait_chu.png`
- 提示词要点：以参考图角色为唯一身份基准 → 纯绿 `#00FF00` 一整片、无阴影/地面/渐变/光效 → 国风 HD-2D 手绘赛璐璐、
  粗深色描边、平涂加水彩纸纹，与 `portrait_chu/zheng/xiaobai` 同一套口径 → 胸口以上入画、头占画面 45–50%、正面略偏 3/4 →
  表情对应剧本第一句（周全「喂喂喂！这到底什么情况？」、老麦「这锅有人动过吧？」、老肯「没见人来过……耗子？」）→
  只画一个人、不画手、禁止文字/水印/边框。
- 后期：`keyImageJob`（`keyColor #00FF00 / keyLow 14 / keyHigh 80 / despill 0.65 / edgeShrink 0 / bgTolerance 0`）→
  `tools/make-palace-portrait.py --margin-x 12`（只裁/缩放/居中，不改颜色）。
- 代码注册：`src/assets/keys.ts` 的 `PORTRAIT_ASSET_KEYS`；bundle 见 `docs/RESOURCE-SPEC.md` 2026-11-24 条
  （新增共享 `ch01.portraits`，老麦/老肯进 `ch01.kitchen`）；对位表 `src/story/portraits.ts`。
- 验收：`test/palace-five-items.test.ts`（全部 9 张立绘按 `文件 → key → bundle` 校验 720×900 / RGBA / 四角透明 / 左右留边 / 纵向 ≥700）、
  `test/dialogue-portrait-registry.test.ts`（说话人表态 + bundle 闭包 + 归约语义 + 战斗面板同款）；
  实机脚本 `.evidence/scripts/capture-portraits-2026-11-24.mjs`（390×844：寝室周全、御膳房小白/老麦/老肯、金殿郑卿、战斗周全/侍卫机器人）。
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」。

## 11.19 情绪差分立绘：周全 / 郑卿（2026-11-25，t58）

用户要求：「为周全、郑卿（皇帝版）增加情绪差分立绘，周全现有立绘情绪为“皱眉”，另需要“平常”、“震惊”、“快乐”、“尴尬”等。郑卿也需要。按对话内容切换。」

- 规格与既有立绘一致：720×900 RGBA、透明底，`keyImageJob`（`bgTolerance 0`）+ `tools/make-palace-portrait.py --margin-x 12`。
- 来源：游戏素材大师 · 图片生成（`doubao-seedream-5-0-flash-260915`，1024×1280，`watermark: false`，2 张/次）

| 角色 | 情绪 | 任务 id | 采用 | 产物 |
| --- | --- | --- | --- | --- |
| 周全 | 平常 | `imwuw9y1m633361` | 第 1 张 | `ch01/portrait_zhou_neutral.png`（791 KB，内容 662×900） |
| 周全 | 皱眉（原图降级） | —（2026-11-24 那张） | — | `ch01/portrait_zhou_frown.png`（原 `portrait_zhou.png` 改名） |
| 周全 | 震惊 | `imwuw9y1s7dad93` | 第 2 张 | `ch01/portrait_zhou_shocked.png`（787 KB） |
| 周全 | 快乐 | `imwuw9y1y81cddf` | 第 2 张 | `ch01/portrait_zhou_happy.png`（782 KB） |
| 周全 | 尴尬 | `imwuw9y24571993` | 第 1 张 | `ch01/portrait_zhou_awkward.png`（794 KB） |
| 郑卿 | 震惊 | `imwuw9y2b7ba15c` | 第 1 张 | `palace/portrait_zheng_shocked.png`（962 KB） |
| 郑卿 | 得意（快乐） | `imwuw9y2ge7be9d` | 第 2 张 | `palace/portrait_zheng_happy.png`（926 KB） |
| 郑卿 | 尴尬 | `imwuw9y2k24c0df` | 第 1 张 | `palace/portrait_zheng_awkward.png`（919 KB） |

- 参考图：周全用 `portrait_zhou.png`（旧皱眉图）+ `portrait_zhou_panic.png` + `portrait_chu.png`；
  郑卿用 `portrait_zheng.png` + `portrait_chu.png`。提示词统一要求「同一张脸/同一件衣服/同一构图，只改表情」。
- 代码注册：`src/assets/keys.ts` 的 `PORTRAIT_ASSET_KEYS.zhou* / zheng*`；bundle 见 `docs/RESOURCE-SPEC.md`
  2026-11-25 条；对位表 `src/story/portraits.ts` 的 `SPEAKER_PORTRAIT_EMOTIONS`；台词 cue `portraitEmotion`。
- 验收：`test/palace-five-items.test.ts`（17 张立绘按 文件→key→bundle 校验）、
  `test/dialogue-portrait-registry.test.ts`（差分登记 / 缺省回落 / soft 换图 / 起身不挂脸 / 金殿郑卿差分）；
  实机脚本 `.evidence/scripts/capture-emotions-2026-11-25.mjs`。
- 2026-11-25 返工（用户实机指出「头发里都有点绿」）：`keyImageJob` 的 `despill 0.65` 对深色头发不够，
  抠像边缘残留绿幕。新增 `tools/despill-portrait.py`（green-limit：`g = min(g, max(r,b))`，半透明边缘再收一档，
  alpha 完全不动），对全部 16 张立绘（含 11-24 之前的 6 张）统一去绿边；不是重新生成、不重新抠像。
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」。

## 11.20 立绘全量重出：改用原生透明 Alpha（2026-11-25，t59）

用户要求：「现在游戏素材大师换了支持透明通道的生图模型，以后生透明图用这个，不用生成绿幕再抠了。（生视频还用绿幕）把这一批图重新生成一套，我看头发里还是带绿的。」

- 后端切换：`imageProvider=ark`、`arkModel=doubao-seedream-5-5-261028`、`keyBackdrop=transparent`
  （见 `game_material guide config`：原生 Alpha PNG，不需要抠像；只对 Seedream 5.5 生效）。
- 做法：16 张立绘全部重出，参考图＝旧立绘（身份/画风/构图），提示词明确「背景必须完全透明（PNG alpha 通道），
  不要绿幕/纯色底/地面/投影/渐变」；每张 2 选 1，再用 `tools/make-palace-portrait.py --margin-x 12` 裁到 720×900，
  最后跑一次 `tools/despill-portrait.py` 作兜底（原生 Alpha 图里绿色主导像素已≈0）。
- 任务（模型 `doubao-seedream-5-5-261028`，1024×1280，`watermark:false`，2 张/次）：

| 角色 | 任务 id | 采用 | 产物 |
| --- | --- | --- | --- |
| 周全·平常 | `imwvhnl9i185e86` | 第 1 张 | `ch01/portrait_zhou_neutral.png` |
| 周全·皱眉 | `imwvhnl9qedea6b` | 第 2 张 | `ch01/portrait_zhou_frown.png` |
| 周全·震惊 | `imwvhnl9x52e20a` | 第 2 张 | `ch01/portrait_zhou_shocked.png` |
| 周全·快乐 | `imwvhnla2824e27` | 第 2 张 | `ch01/portrait_zhou_happy.png` |
| 周全·尴尬 | `imwvhnla76487c2` | 第 2 张 | `ch01/portrait_zhou_awkward.png` |
| 郑卿·平常 | `imwvhnlac37f1da` | 第 1 张 | `palace/portrait_zheng.png` |
| 郑卿·震惊 | `imwvhnlah828127` | 第 2 张 | `palace/portrait_zheng_shocked.png` |
| 郑卿·得意 | `imwvhnlaldfed39` | 第 1 张 | `palace/portrait_zheng_happy.png` |
| 郑卿·尴尬 | `imwvhnlaq4d231e` | 第 2 张 | `palace/portrait_zheng_awkward.png` |
| 小白 | `imwvhnlau5173ea` | 第 1 张 | `palace/portrait_xiaobai.png` |
| 矿工 | `imwvhnlaz7fc7ed` | 第 1 张 | `palace/portrait_miner.png` |
| 侍卫 | `imwvi94iue6dda8`（首轮 `imwvhnlb43d7d92` 出成现代 T 恤，弃用） | 第 1 张 | `palace/portrait_shiwei.png` |
| 楚公公 | `imwvhnlb9e7d878` | 第 1 张 | `palace/portrait_chu.png` |
| 老麦 | `imwvhnlbd29006a` | 第 1 张 | `ch01/kitchen/portrait_laomai.png` |
| 老肯 | `imwvhnlbide10ea` | 第 1 张 | `ch01/kitchen/portrait_laoken.png` |
| 周全·慌张 | `imwvhnlbnd10b8f` | 第 2 张 | `palace/portrait_zhou_panic.png` |

- 验收：PNG 仍是 720×900 RGBA、四角透明、左右留边（`test/palace-five-items.test.ts` 17 张表）；
  绿色主导像素统计≈0；实机脚本 `capture-portraits-2026-11-24.mjs`（寝室/御膳房/金殿/战斗）与
  `capture-emotions-2026-11-25.mjs`（情绪差分/旁白收脸）全通过。
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」。

## 11.21 小白「思索/运算中」差分立绘（2026-11-27，t60）

- 用途：命名段「小白……」→「相似度低于7%……」→「但……处于可容忍阈值内。」三句
  （`src/story/ch01-after.ts` 的 `portraitEmotion: 'thinking'`）。眉心轻蹙、眼神偏上、
  脸侧与兜帽边缘各一道极淡冷白数据光纹；其余构图像素级沿用常态立绘。
- 来源：游戏素材大师 · Seedream 5.5 原生 Alpha（`imageProvider=ark`、`doubao-seedream-5-5-261028`、
  `keyBackdrop=transparent`），参考图＝`palace/portrait_xiaobai.png`，1024×1280、2 张、auto 审核。
  job `imwy2uf9s024961`，采用第 1 张（第 2 张兜帽上那道折线更像裂纹，弃用）。
- 后期：`tools/make-palace-portrait.py --margin-x 12` → 720×900；
  `tools/despill-portrait.py` 兜底（0.03% 绿主导像素 → 0）。
- 产物：`public/assets/img/character/palace/portrait_xiaobai_thinking.png`（约 660 KB），
  key `img.char.portrait.xiaobai_thinking`，进 `ch01.portraits`。
- 登记：`SPEAKER_PORTRAIT_EMOTIONS.xiaobai = { neutral, thinking }`；`PortraitEmotion` 新增 `thinking`。
- 验收：`test/dialogue-portrait-registry.test.ts`（差分登记 / 按 role 识别 / 其它情绪回落默认脸）、
  `.evidence/scripts/verify-prep-save-2026-11-27.mjs`（实机断言 `portrait.currentKey` 在运算句切换、
  定名句回到默认脸）。

## 11.22 郑卿「睡着」差分立绘（2026-12-03，t61）

- 用途：准备阶段走到小白身边选「郑卿现在怎么样了？」时，郑卿那句梦话
  「……呼噜噜……朕……好香……呼噜噜……」用「睡着的郑卿」半身立绘（`portraitEmotion: 'sleeping'`）。
  邮件 uid=233「avm-剧情添加」要求：「此处用游戏素材大师生成睡着的立绘」。
- 来源：游戏素材大师 · Seedream 5.5 原生 Alpha（`imageProvider=ark`、`arkModel=doubao-seedream-5-5-261028`、
  `keyBackdrop=transparent`），1024×1280、2 张、`watermark:false`、auto 审核（**真实计费，2 张一次**）。
  job `imx7iomae266bd4`，**采用第 1 张**（`out/img-00.png`）：闭眼、头略歪、嘴微张、嘴角一点满足的笑，
  白短袖 POLO + 藏蓝翻领、被子盖到胸口；第 2 张带手臂与蓝色校服裤、像坐在床上，弃用。
- 参考图（`game_material({action:"upload", module:"image", kind:"ref", id, path})` 直传本机文件）：
  - `public/assets/img/character/palace/portrait_zheng.png`（同一张脸/画风/构图基准）；
  - `public/assets/img/character/ch01/zheng.png`（寝室校服造型：白短袖、藏蓝翻领、蓝色校服裤、黑短发）。
- 提示词要点：沿用参考图的身份与「国风 HD-2D 手绘赛璐璐、粗深色描边、平涂 + 水彩纸纹」；
  **睡着**（双眼自然闭合、头略歪、嘴微张、嘴角满足的浅笑）；素色浅灰蓝被子盖到胸口；
  明确排除皇冠/龙袍/古装/枕头/床/背景/文字/Zzz；背景完全透明（不要绿幕/纯色底/地面/投影/渐变）；
  构图从胸口以上入画、头占画面 45–50%、正面略偏 3/4、两侧留空。
- 后期：`tools/make-palace-portrait.py --margin-x 12` → 720×900（内容 696×872、左右各 12px 透明边）；
  `tools/despill-portrait.py` 兜底（修正 5,159 个绿偏像素；之后全图绿色主导像素 0）。
- 产物：`public/assets/img/character/ch01/portrait_zheng_sleeping.png`（720×900 RGBA、透明底、约 668 KB），
  key `img.char.portrait.zheng_sleeping`，进 **`ch01.portraits`**（寝室要加载它；不要塞进 6 MB 的
  `cutscene.ch01palace`）。参考原图另存一份到 `.evidence/email/233/portrait_zheng_sleeping.png`（回信附件用，不入库）。
- 登记：`SPEAKER_PORTRAIT_EMOTIONS.郑卿.sleeping`；`PortraitEmotion` 新增 `sleeping`。
- 验收：`test/ch01-prep-hub.test.ts`（key/差分/文件规格/只进 `ch01.portraits`）、
  `test/dialogue-portrait-registry.test.ts`（按行 cue 查 bundle 闭包）、
  `.evidence/scripts/verify-prep-hub-2026-12-03.mjs`（实机断言 `portrait.currentKey === zheng_sleeping`）。
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」。

## 12. 御膳房 P2 B1 地图风格样张（2026-10-31）

- 生成：游戏素材大师 · 图片生成，`doubao-seedream-5-0-flash-260915`，自动审核；仅作 B2 拼合风格基准，未直接进游戏。
- 任务与产物（原始件在 `assets-src/map/ch01/kitchen-map/raw/`）：

| 用途 | 任务 id | 尺寸 | 原始文件 | 处理 |
| --- | --- | --- | --- | --- |
| 石砖地面 | `imvw9rbc433ada1` | 1024×2048 | `floor-stone.png` | 重跑一次去掉烤入的火光；无 keying |
| 宫墙顶面 | `imvw9rbcc19bd52` | 1024×1024 | `wall-cap-white.png` | Pillow 去白底 → `wall-cap.png`；2×1 墙块 |
| 灶台 | `imvw9rbcl063012` | 1024×1024 | `stove-green.png` | 宿主 keying → `stove.png`；4×2 |
| 折叠屏风 | `imvw9rbcr3431c8` | 1024×1024 | `screen-green.png` | 宿主 keying → `screen.png`；旋转 90° → `screen-1x2.png`（1×2） |

- 提示词见任务记录：正交俯视、32px/格、国风 HD-2D 像素、无人物/文字/阴影；地面/墙不绿幕，道具绿幕。
- 备注：图像后端偶发 `下载生成结果失败：fetch failed`，重跑同一张即可；屏风/墙块模型倾向出正面立面，需在本机旋转/去白底后再拼。

### 12.1 B2a 地图道具（2026-10-31）

| 用途 | 任务 id | 原始尺寸 | 产物 | 备注 |
| --- | --- | --- | --- | --- |
| 长案岛 4×2 | `imvw9xu5qdb87d9` | 1024×1024 | `long-island.png` | 顶视砧板/菜刀/蔬菜，keyed |
| 长案 4×1 | `imvw9xu5z92a16b` | 1024×1024 | `long-counter.png` | 模型出正面案几；作靠墙 2.5D 道具 |
| 货架 2×2 | `imvw9xu6685a876` | 1024×1024 | `shelf.png` | 正面货架；作靠墙 2.5D |
| 坛子 1×1 | `imvw9xu6gd2aa90` | 1024×1024 | `jar.png` | 顶视坛口/布封，keyed |
| 挂肉架 2×2 | `imvw9xu6n86118d` | 1024×1024 | `meat-rack.png` | 正面横梁/腊肉；作靠墙 2.5D |
| 干草堆 3×3 | `imvw9xu6va933e9` | 1024×1024 | `haystack.png` | 顶视草堆，keyed |

- 同一模型，顶视平面道具（地面/灶台/坛子/长案岛）稳定；竖直道具（长案/货架/挂肉架/屏风）倾向出正面立面，地图按 2.5D 靠墙摆放，不强行改成俯视。
- 失败重跑：长案首次 `fetch failed`，重跑 1 次成功。

### 12.2 B2b 地图道具与拼图（2026-10-31）

| 用途 | 任务 id | 原始尺寸 | 产物 | 备注 |
| --- | --- | --- | --- | --- |
| 橱柜 2×3 | `imvwa5g6h364eeb` | 1024×1024 | `cabinet.png` | 正面柜体/铜环；2.5D 靠墙 |
| 传膳门 4×4 | `imvwa5g6saa8a07` | 1024×1024 | `gate.png` | 双扇门；门缝蓝光已调成冷月白 |
| 后门 1×2 | `imvwa5g6z87dc7b` | 1024×1024 | `backdoor.png` | 单扇木门/石框；南墙门洞 |
| 木箱 1×1 | `imvwa5g7739a246` | 1024×1024 | `crate.png` | 顶视；柴房/库房 |
| 水缸 1×1 | `imvwa5g7d72ef9f` | 1024×1024 | `water-vat.png` | 顶视水面；灶房 |
| 竹筐 1×1 | `imvwa5g7l19c206` | 1024×1024 | `basket.png` | 顶视青菜；备膳间/柴房 |

- 拼图：`tools/compose-kitchen-map.py` → `assets-src/map/ch01/kitchen-map/map-final.png`（1024×2048，32px/格）、`map-manifest.json`、`map-pass.png`。
- 墙：B1 `wall-cap.png` 取石顶纹理平铺，墙/地交界加 1px 暗金线；中央两个 4×10 石岛用 4×2 `long-island` 叠 5 段；竖道具按 2.5D 底边贴墙。
- 入游戏：`public/assets/img/map/ch01/kitchen.png`；key `img.map.ch01.kitchen`；bundle `ch01.kitchen`；舞台/模块 requires 已加 `ch01.kitchen`；`Ch01KitchenRoomView` 有图用图、无图回退灰盒。
- 验收：`pnpm check` 绿（192 tests / 24 files；assets 127 files）；390×844 实机截图见 `docs/images/ch01-kitchen-art-390.png`、`ch01-kitchen-art-kitchen-390.png`。

### 12.3 B3/B4 角色与 B5/B6 图标音效（2026-10-31）

**B3 幻影（sprite 项目 `pmvwapwlq497958`）**
- 源图：`assets-src/character/ch01/kitchen/phantom-source-green.png`（由 `assets-src/palace/raw/eunuch-green.png` 缩到 768，游戏素材大师 upload source）。
- 转圈视频 ready（5.17s/32 候选帧），八向静态 8/8；四个斜向改 `direct` 重出，`upRight` 由 `upLeft` 水平镜像；行走视频生成中（1/8 ready）。
- 阶段：静态八向、行走视频、抽帧、compose；完成后走 `make-static-sprite.py` / `make-walk-sheet.py`。

**B4 老麦/老肯/矿工**
- 老麦设定图：任务 `imvwc2i4bfa3d51`，1024 绿幕（中年矿工、矿灯帽、橙红围巾、铁锤），`assets-src/character/ch01/kitchen/old_mai-design.png`；老肯用同一底模绿色 tint；矿工门卫复用 `assets-src/palace/raw/miner-green.png`。
- 后续：老麦/老肯、矿工各建 sprite 项目；B4 先出静态八向，行走视预算再决定。

**B5 图标（6 张，已 128×128）**
| 图标 | 任务 id | 产物 |
| --- | --- | --- |
| 眼 | `imvwau1hv0d969a` | `public/assets/img/ui/ch01/kitchen/eye.png` |
| 匕首 | `imvwau1i6f63a63` | `dagger.png` |
| 脚印 | `imvwau1ie2ea662` | `footprints.png` |
| 屏风 | `imvwau1il432a22` | `screen.png` |
| 警戒 | `imvwau1ipebd1bc` | `alert.png`（重跑，去印章） |
| 应答 | `imvwau1iv631020` | `reply.png`（重跑，语音泡） |

**B6 厨房音效（9 条，Seed-Audio）**
| 用途 | 任务 id | 实得 |
| --- | --- | --- |
| 环境 | `fmvwbz1zg7c8fe2` | 45.00s |
| 石砖脚步 A | `fmvwbz1zr2132cb` | 2.50s |
| 石砖脚步 B | `fmvwbz1zye37cd5` | 1.68s |
| 警戒 | `fmvwbz20567be04` | 1.20s |
| 背刺 | `fmvwbz20c81526a` | 3.50s |
| 门轴 | `fmvwbz20j08aa86` | 4.50s |
| 善变 | `fmvwbz20qa42d83` | 1.00s |
| 心跳 | `fmvwbz20v7dde9b` | 2.00s |
| 门闩 | `fmvwbz211f8fefe` | 2.28s |

- 首次 9 条并发触发火山上限 429；保留 5 条，环境/脚步 A/B/门轴按顺序重跑成功；失败不自动连发。
- 产物在插件 `sfx-jobs/*/takes/*.wav`；下一步 export 到 `public/assets/audio/sfx/` 并接 bundle/场景。

### 12.4 P2 接入与视野（2026-10-31）

- B3 幻影：`pmvwapwlq497958` 八向静态 + 20 帧行走（`public/assets/img/character/ch01/kitchen/phantom/`），`KitchenEnemy` 按脚底位移切帧；四斜 direct，`upRight` 镜像 `upLeft`。
- B4 老麦：`pmvwcqji2bd869c` 八向静态（`old_mai/`），老肯用 `0x9be7c8` tint；矿工：`pmvwcqjid41f8e8` 八向静态（`miner/`）；`PairActor`/`KitchenEnemy` 已换 sprite。
- B5 图标：6 张 128×128，HUD 的潜行/偷袭/交互带图标；其余 eye/alert/reply 留在包里备用。
- B6 音效：9 条 WAV 由插件 export，ffmpeg 转 mp3 96k 到 `public/assets/audio/sfx/ch01_kitchen_*.mp3`；场景接 ambience/step A/B/alert/backstab/door/transform/heartbeat；`latch` 备用。
- 视野/淡入：`drawFog` 只给未探索格刷黑，探索过保持正常色；`KitchenEnemy`/`PairActor` 容器 alpha 180ms 向视线目标淡入淡出。
- 验证：`pnpm check` 绿（192 tests / 24 files；assets 174 files）；390×844 实机截图 `docs/images/ch01-kitchen-phantom-ingame-390.png`、`docs/images/ch01-kitchen-fog-explored-390.png`。

### 12.5 B7 共享角色包拆分（2026-10-31）

- 新 bundle `ch01.char`：周全 Q 版八向静态（8）+ 20 帧行走（8）+ 小白（1），共 17 项；`ch.01` 与 `ch01.kitchen` 都 `dependsOn: ['ui','ch01.char']`。
- 厨房模块/舞台 requires 由 `ch.01` 改为 `ch01.char`，寝室仍走 `ch.01`（依赖闭包会自动带上 `ch01.char`）。
- `test/resource-scope.test.ts` 同步依赖释放：返回标题时释放 `['ch01.char','ch.01']`。
- 验收：`pnpm check` 192 tests / 24 files、assets 174；B4 门口截图 `docs/images/ch01-kitchen-b4-gate-390.png`（老麦/老肯/门卫在视野边缘，仅名牌可见，属正常淡入/出）。

### 12.6 B4 角色归属纠正（2026-10-31，用户实测反馈）

用户原话：「old_mai_down 是厨师的相貌。你这个『矿工』的形象不好。『矿工』在游戏里指的并不是现实里的矿工，这个记住了。」

据此纠正 **12.3 / 12.4 的角色分配**（原记录把 `old_mai` 当成老麦、把老麦当成矿工，都是错的）：

| 资产目录 | 身份 | 用在哪 |
| --- | --- | --- |
| `kitchen/old_mai/` | **厨师**（矿灯帽、围裙、铁锤、围巾的胖厨子） | `cook.tutorial`（御厨教学目标） |
| `kitchen/miner/` | **游戏里的「矿工」**：因泰里的红眼机器人，双手矿镐。不是现实矿工 | 只给 `guard.miner`（传膳门门卫），scale 0.8 |
| `kitchen/phantom/` | 人形幻影（光头蓝袍，阴鸷） | 3 条巡逻 + 老麦（`0xffb060`）+ 老肯（`0x9be7c8`） |

- 「矿工」是游戏内专有实体，别再用现实矿工的设定图替代；`assets-src/palace/raw/miner-green.png` 就是它的底模。
- 资源文件名 `old_mai` 是历史遗留，代码里注释已标明它其实是厨师；改名会牵动 keys/bundles，暂不动。
- 白底/拉伸修复：`miner_up.png`、`miner_up_right.png` 之前残留 68.0% / 64.7% 不透明白底（转圈视频背景从绿掉成白），
  `make-static-sprite.py` 加了「白边占比 >0.9 时做边界连通白泛洪」；同时 `width > FRAME_W` 时改成按宽缩放保比例、不再横向压扁。
  复检：全部 24 张厨房角色 PNG 近白像素 ≤4.52%（`miner_up_right` 的是两把矿镐的刃，不是残留）。

### 12.7 御膳房地图重出：48px/格 + 墙面（2026-10-31）

- 触发：用户「地图应该整体放大，这种墙不如人高」。
- `tools/compose-kitchen-map.py`：`TILE 32 → 48`，输出 **1536×3072**；**不重新生成任何素材**，全部由 `assets-src/map/ch01/kitchen-map/raw/` 里现有的 B1/B2 1024×1024 stamp 重新拼。
- 墙体由「逐格平铺墙顶」改为**顶面 / 立面**两套：南邻可走的墙格画立面（`wall-cap.png` 抽一段石面，压暗 46%，两道砖缝 + 墙脚接缝阴影），其余画顶面。前提是 ASCII 墙带 ≥2 格厚（行 15/25/48 已向内加厚）。
- 产物：`public/assets/img/map/ch01/kitchen.webp`（WebP q88，**692 KB**；同图 PNG 4.7 MB）；复查图 `assets-src/map/ch01/kitchen-map/map-final.png`（1536×3072）与 `map-pass.png`、`map-manifest.json`。
- 旧文件 `public/assets/img/map/ch01/kitchen.png`（1024×2048）已删除，bundle url 改指 `.webp`。

### 12.8 御膳房阵容重出：老麦/老肯/御厨/太监/门卫（2026-11-01）

用户要求：「机器人形态的怪都去掉。打架的时候才变机器人。」「老麦是小丑形象……脸是小丑（扑克牌大王上面那种）。老肯是戴眼镜国字脸的老爷爷形象……并且画风要和主角一样，目前这些脑袋比主角都太小。」后续确认「各出一套」「需要行走动画」。

| 角色 | 形象 | 设定图 job | sprite 项目 |
| --- | --- | --- | --- |
| 老麦 | 三尖铃铛小丑帽 + 扑克大王式小丑脸（白粉底/红笑嘴/红鼻头/泪滴纹）+ 暗红金线锦袍 | `imvx1p3hy1a21b3` | `pmvx27yj9c39786` |
| 老肯 | 圆黑框老花镜 + 国字脸 + 白山羊胡 + 黛青长袍深灰外褂 | `imvx1ta7w921859` | `pmvx29apcbf8766` |
| 御厨 | 白厨帽 + 蓝围裙 + 八字胡胖厨子 | `imvx25yuybc833a` | `pmvx29apnec8bef` |
| 太监 | 瓜皮官帽 + 白面无须 + 深蓝团领袍补子 | `imvx25yv872d32a` | `pmvx29apx5002be` |
| 门卫 | 红缨铁盔 + 暗红棉甲护心镜（人形，铁皮只在战斗里） | `imvx25yvh7eeadd` | `pmvx29aq4de8122`（v1；v2 大头版见 §31） |

- 每套：8 静态（160×400 PNG）+ 8 行走 sheet（20 帧 × 160×400，WebP q78）。产物在 `public/assets/img/character/ch01/kitchen/<slug>/`。
- 提示词要点（第一版失败教训）：只说「Q 版」会得到半写实厚涂 + 成人头身比。必须写死「头高 ≈ 全身 1/3、脖子短、四肢短粗、单层硬阴影赛璐璐平涂、禁止渐变/照片纹理/厚涂/精细织锦」，并把主角设定图 `assets-src/character/ch01/q/zhou-qchibi-green.png` 作为 ref 上传（`game_material action:"upload" kind:"ref"`）。
- 生成过程：`runTurnVideo`（每角色一次）→ 8 静态；`runVideos`（8 段）→ `runFrames` → `make-static-sprite.py` / `make-walk-sheet.py`。
- 旧的 `phantom/`、`old_mai/`、`miner/` 三套厨房角色资源已删除（机器人图只在 `ch.01` 的 battle 资源里）。
- 遗留：门卫的头身比略小于其他四人（约 1/4.5），其余四人都是 1/3。

## 13. App 图标（2026-11-14）

- 文件：`cordova/res/icon/android/` 下 18 张 PNG（传统 mipmap 6 密度 + 自适应前景 6 + 自适应背景 6）；源文件在 `assets-src/app-icon/`
- 来源：游戏素材大师 · 图片生成（火山方舟 `doubao-seedream-5-0-flash-260915`，1024×1024，count 2，watermark off）
- 任务（两轮，共 4 张，各取第 2 张）：
  | 轮次 | jobId | 用途 |
  | --- | --- | --- |
  | 满幅方形 | `imwgczzjt917f7d` | 传统 mipmap 母版 `assets-src/app-icon/icon-1024.png` |
  | 圆形安全区 | `imwgd2rwq6d4d93` | 自适应前景母版 `assets-src/app-icon/raw/icon-safe-v1-b.png` |
- 参考图（均取自项目既有素材）：`logo_mark.png`（鎏金配色/徽记语言）、`zhou_q_right.png`（三头身 Q 版比例 + 粗描边平涂）、`miner.png`（铁灰机甲 + 猩红电子眼）、`old_mai_down.png`（赛璐璐平涂 + 金色云纹画法）
- 提示词要点：左兜帽刺客（兜帽阴影 + 金白发光眼 + 白金色短匕）/ 右矿工（琥珀安全帽 + 帽灯 + 猩红电子眼横缝 + 铁灰装甲 + 肩后矿镐），中间金色闪电裂隙；墨黑 `#05060a` 底 + 鎏金 `#d8b76a`；Q 版三头身、单层硬阴影、粗黑描边；**禁止任何文字/字母/数字/水印/Logo/UI 元素**
- 后期：`tools/make-app-icon.py`（Lanczos 降采样；≤72px 提对比 1.08 / 亮度 1.05 + UnsharpMask 保住小尺寸可读性；96px mild 锐化；自适应前景按 72dp 安全区缩放 0.6486 + 径向羽化）
- 验收：`python3 tools/verify-app-icon.py dist/android/<apk>`，逐像素比对源图与 Cordova 默认图（不同），详见 `docs/APP-ICON.md`
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」

## 14. 黑场收尾 · 周全趴地姿势（2026-11-21）

- 文件：`public/assets/img/character/ch01/zhou_prone.png`（250×400 RGBA，人物横躺 225×100、底边 392、水平中心 125）
- 用途：战后黑场胁迫收尾——被压趴下 → 趴着喘气 → 撑起站立（`CH01_GETUP_PERFORMANCE`）。
- 来源：游戏素材大师 · 图片生成（火山方舟 `doubao-seedream-5-0-flash-260915`，1536×1024，count 2，watermark off）
- 任务：`imwpx1zuvb80bfe`（v2：**带参考图**；2 张，选 img-00 —— 抬头更高、手臂撑在身前，接得上「撑起来」）。
  首版 `imwpvyjerb878c9` 是纯文生（无参考图），出图比游戏精灵更细、头身比偏成人，玩家反馈「没衔接好」，已替换。
- 提示词要点：纯绿底 `#00FF00`、单人全身；Q 版三头身/赛璐璐平涂/粗描边；人物固定设定（黑短发、白 polo 蓝领、深藏青运动裤白侧条、白鞋）；
  **姿势**：整个人趴在地上、头在画面右侧、头和肩微抬、前臂撑地、腰背弓起、双腿后伸膝盖触地、表情痛苦咬牙冒汗；禁止站立/坐起/跪直、第二人、地面线、投影、文字
- 参考图：`zhou_idle_right.png`（正侧面站立，画风/配色/头身比基准）+ `zhou_sit_right.png`（同一角色的坐地姿势，非站立构图参考），
  用 `game_material({action:"upload", module:"image", kind:"ref", id, path})` 直传本机文件（**不要把 base64 贴进对话**，见记忆里的教训）。
- prompt 首段写死「严格照参考图的画风、人物设计、头身比和上色方式」+「赛璐璐平涂、粗描边、禁止细碎发丝/厚涂」，否则模型会画出半写实比例。
- 抠像：`keyImageJob`（keyColor `#00FF00` / keyLow 14 / keyHigh 80 / despill 0.65 / **bgTolerance 0**）
- 后期（一次性脚本，未入库），两版踩过的坑：
  1. 第一版按 `g - max(r,b) > 8` 直接 alpha 0 —— **把被绿幕染绿的头发也抠没了**（用户反馈「头发抠成透明的」）。
  2. 现在分两步：①只抠「亮且绿」的背景/地面绿影（`g - max(r,b) > 30 && g > 80`）；②对暗部（luma<110）的绿偏保留 alpha、改成中性深色（`v=clamp(luma*0.55,6,46)`，r=0.85v / g=v / b=1.05v），最后统一 despill `g=min(g,max(r,b)+3)`。
  3. 尺寸：站立高 228 设计 px，趴下的人**长度**应≈228；第一版缩到宽 150 导致「趴着比站着小一圈」，现在缩到 225、画布改 250×400。
  4. 裁 alpha bbox → 等比缩到长 225 → 合成到 250×400 画布（底边 392、水平居中）→ PNG
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」

## 15. 战斗系统 v2（六站位跑条制，2026-11-21）

> 规则与验收见 [`DESIGN-BATTLE.md`](DESIGN-BATTLE.md)；资源登记见 [`RESOURCE-SPEC.md`](RESOURCE-SPEC.md)。
> 本节只记「素材从哪来、怎么后期、有什么已知缺陷」。

### 15.1 战斗 BGM《刺王杀驾》

- 文件：`public/assets/audio/bgm/ch01_battle.mp3`（**180.01s 完整版**，128 kbps / 44.1 kHz 立体声，-15.8 LUFS，峰值 -1.7 dBFS）
- 来源：游戏素材大师 · 音乐生成（Suno `chirp-v6`，纯音乐）；任务 **`amwqibc97a8b76d`**
- 方向：中国古风战斗、节奏轻快激动、约 112 BPM（实测 115.6 BPM）；战鼓/梆子 + 琵琶/古筝/二胡/唢呐/铜锣；刺客夜闯宫城、以下犯上；可循环
- 后期：选 **82fc296a 全曲 180.01s → 不裁剪**；仅 `loudnorm I=-16 TP=-1.5` → MP3 128 kbps。2026-11-23 用户明确「游戏里用完整版，没让你剪辑」，撤销此前 74.74–163.96s 的 89.22s 剪辑。
- 试听/编辑入口：[音乐任务 amwqibc97a8b76d](http://localhost/?dsh-gmm=1&module=music&job=amwqibc97a8b76d&stage=generate)
- 复核：上架前按谱乐 AI / Suno 条款复核，商店页注明「AI 生成音乐」

### 15.2 战斗音效（10 条，Seed-Audio，auto 审核）

输出 `public/assets/audio/sfx/battle_*.mp3`，统一 24 kHz 单声道 96 kbps。全部 **峰值 ≤ -2.3 dBFS，无削波**；短音（<400ms）EBU R128 门限窗口测不出 I，改用峰值归一 -3.0 dBFS。

| 文件 | jobId | 最终时长 | 峰值 | 备注 |
| --- | --- | --- | --- | --- |
| `battle_slash.mp3` | `fmwqibrau92afdb` | 0.45s | -2.3 dBFS | 突刺破风 |
| `battle_hit.mp3` | `fmwqibrb0a71a39` | 0.36s | -3.4 dBFS | 普通命中 |
| `battle_backstab.mp3` | `fmwqibrb4067d3d` | 0.60s | -2.5 dBFS | 背袭暴击 |
| `battle_guard.mp3` | `fmwqibrba6d469f` | 0.38s | -3.5 dBFS | 格挡 |
| `battle_blink.mp3` | `fmwqic0m51192ec` | 0.34s | -3.4 dBFS | 闪现（已掐 60ms 静音） |
| `battle_turn.mp3` | `fmwqic0mb6cb4b5` | 0.68s | -2.5 dBFS | 机械转向；-23 LUFS（TP 受限） |
| `battle_sweep.mp3` | `fmwqic0mh3b9c5a` | 0.80s | -2.4 dBFS | 铁臂横扫；-21.3 LUFS |
| `battle_quake.mp3` | `fmwqic0mn673422` | 0.92s | -2.5 dBFS | 核心脉冲；叠中频副本后 120–4k 占 70.6% |
| `battle_protocol.mp3` | `fmwqic0msf2bacc` | 1.27s | -4.3 dBFS | 0.7s 警报 + 0.6s 合拢；拼段后中频已占 79.9%，不叠中频 |
| `battle_victory.mp3` | `fmwqic0mxb76584` | 1.32s | -3.2 dBFS | 锣 + 金属双击；**没有琵琶上行，可用但待补** |

- 原始 take 留档 `assets-src/audio/battle-v2/battle_*_source.wav`；后期脚本 `.evidence/audio/build-sfx.sh`；记录 `.evidence/audio/battle-v2-audio.md`。
- 低频重的攥紧/震地类按 §4.2 的经验叠 200–4 kHz 中频副本，否则手机外放听不见。
- 待补：`battle_victory` 与提示词不符（缺琵琶拨弦上行）；若后续重生成，只换这一条，运行时代码不用改。

### 15.3 周全战斗姿态与解离突刺

- 文件：
  - `public/assets/img/character/battle/zhou_idle_right.png`（160×400，人物高 371 / 底边 394 / 中心 79 / 宽 139）
  - `public/assets/img/character/battle/zhou_guard_right.png`（160×400，同基准，宽 134）
  - `public/assets/img/character/battle/zhou_attack_right.webp`（**3840×400 = 12 帧 × 320×400**，frameMs 55，displayScale 0.458，hitFrame 7）
  - `assets-src/character/battle/battle-attack-manifest.json`（逐帧 bbox / 生成记录 / 降级说明）
- 来源：游戏素材大师
  - 起手式：image job **`imwqigacx6120c5`**（取 img-00），参考 `zhou_q_right.png` / `zhou_idle_right.png`
  - 格挡：image job **`imwqim3yy61b04f`**（取 img-01）；第一版 `imwqih3aze39ec3` 大步跨姿在 160 宽下只能压到 288–298 高，弃用
  - 突刺：sequence job **`smwqix8dbf55680`**（v2，唯一一次按规则重试）；v1 `smwqinpjw8402e7` 被模型改成 3:4 构图（脚/刃出画），弃用
- 后期：`tools/make-battle-player-art.py`（复用 `make-zhou-sit-standup.py` 的自适应绿度键 + 投影剔除）；绿幕源图 `assets-src/character/battle/zhou_*_green.png`；联络表 `assets-src/character/battle/zhou-attack-contact.png`
- **为什么 320 宽不是 160**：突刺并集 bbox 680×658，按 371 高归一需要 383px 宽；160 宽只能把人物压到 154px（实测 144–191），所以改 320；12×320=3840 < 4096 手机纹理上限。
- **已知缺陷（光刃被裁）**：源视频第 63–96 帧把光刃推出了自己的画幅，成品第 3–10 帧刃尖在 320 帧右缘被截断（第 7–10 帧只剩约 24px）。运行时的补救是场景里的 `bladeTrail()`：命中帧从手部向目标补一条冷白光刃（320ms 淡出），把「断刃」接成「光」。这是**表现层补丁**，不是素材修好。
  - 若要根治：第 3 次生成用 16:9 首帧 + 原地刺、不向前跨步 + 小臂长短刃；需要另一次计费，当前未做。
  - 不要靠加宽帧数解决：12×400=4800 > 4096，真机会黑块。
- 复核：上架前按火山方舟/游戏素材大师条款复核，商店页注明「AI 生成美术」

### 15.4 矿工战斗八向

- 文件：`public/assets/img/character/battle/miner/miner_<dir>.png`（8 张，共 988 KB；各 **272×400**，人物高 371 / 底边 394 / 水平中心 136）
- 来源：
  - 身份源图：image job **`imwqibha9d1ad44`**（2048×2048 ×2，取 img-00；参考 `miner.png` + `portrait_miner.png`）
  - sprite 项目 **`pmwqina2vb1c38d`**（“矿工·清除单元 战斗八向”，imageMode=turn，auto 审核）
  - 转圈视频 task **`01a1fe90-90fd-7c17-9545-2a70ac0db03c`**（MiniMax，succeeded，direction=ccw；只跑一次）
- 截帧下标（32 帧一套，按头宽曲线 + 红眼重心校准，不按等分）：`down=0`、`down_left=5`、`left=10`、`up_left=12`、`up=15`、`up_right=19`、`right=22`、`down_right=25`
  - 判据：背面红眼像素为 0；四斜头宽 = 正面的 0.70–0.77；正侧 0.60
- 出帧：`.dsh/skills/avm-8dir-sprite/scripts/make-static-sprite.py --frame-size 272x400 --pattern miner_{dir}.png`
- **为什么 272 宽**：钻井臂外伸，240 宽会把 front/back/down_left 压到 343/336/368 高（八向高度差 8–10%，转身会一缩一胀）；272 宽八向全部 371。
- 联络表：`assets-src/character/battle/miner-directions.png`；入库成品图 `docs/images/ch01-miner-directions-8.png`
- 源图绿不是纯 #00FF00（≈RGB 25,248,20），上传前把背景连通区（绿度>150）归一为纯绿，人物像素未动；四角已验纯绿、单人、脚底余量 107px。
- 复核：上架前按火山方舟/游戏素材大师条款复核，商店页注明「AI 生成美术」

### 15.5 御膳房战斗舞台

- 文件：`public/assets/img/battle/ch01/kitchen_hall.webp`（720×1280，约 64.7 KB ≤ 400 KB）
- 来源：**本地合成，无 AI 任务**。2026-11-24 改为**纯地面无墙**：从 `public/assets/img/map/ch01/kitchen.webp` 裁 540–1280 的地面区域 → 取最上方无墙/无灶台/无砧板的地面块 → 镜像纵向铺满 720×1280 → 聚光/暗角；纯 Pillow、确定性、不改原图。
- 构图：不再有门洞/墙砖/架上墙/砧板；角色与怪只站在地面上。原门洞版已移除，避免「角色站在墙上」。
- 为什么不用 AI 生成：源图就是本作的俯视 tilemap，裁切/打光能保证与探索层同一套地砖与色调；重画一张会变成「另一个御膳房」。

### 15.6 怪物技能攻击帧（2026-11-22）

- 目的：怪物不再用程序化 nudge/斩击弧冒充攻击；**每个技能一条左向 strip**，右侧三方位在运行时用 `flipX` 镜像。帧元数据在 `src/assets/keys.ts` 的 `BATTLE_MINER_ATTACKS` / `BATTLE_COOK_ATTACKS`。
- 共同要求：单人、全身、纯绿背景、镜头固定；按并集 bbox 等比缩放到人物高 371、底边 394；**身体中心不在帧中心，必须用 `originX`**（帧内身体中心 / 帧宽），镜像时 `BattleActor` 用 `1-originX`，否则身体会横跳。
- **矿工·清除单元**（3 条，12 帧，`frameMs 55`，源图 `miner_left.png` 272×400）：
  | 技能 | 文件 | jobId | 帧尺寸 | hitFrame | originX | 说明 |
  | --- | --- | --- | --- | --- | --- | --- |
  | 铁臂横扫 | `miner_attack_sweep.webp` | `smwr0iluef50f9c` | 272×400 | 2 | 0.6165 | 降级：读作前伸→回拉→落下，不是干净横扫黑弧；最大前伸帧作命中 |
  | 钻头突进 | `miner_attack_thrust.webp` | `smwqzzwlh3a18e3` | 336×400 | 7 | 0.6373 | 336 宽保 355 高（96%）；峰值 314 是蹲姿不是整体缩小；12×336=4032<4096 |
  | 核心脉冲 | `miner_attack_quake.webp` | `smwr0ilul796142` | 272×400 | 5 | 0.6735 | 降级：半蹲砸地成立，最低 301（81%）是蹲姿；举拳不过头顶/远手被挡 |
  - 联络表 `assets-src/character/battle/miner-attack-contact.png`；脚本 `tools/make-miner-attack-sheets.py`；三条做了绿幕偏色增益对齐（manifest `colorMatch`）。
- **御厨·幻影**（3 条，10 帧，`frameMs 55`，源图 `cook_left.png` 224×400）：动作幅度大（菜刀/热油），12×320 会丢部件/压到 79%，改用 **10×400×400 = 4000×400**（<4096）：
  | 技能 | 文件 | 帧尺寸 | hitFrame | originX | 说明 |
  | --- | --- | --- | --- | --- | --- |
  | 菜刀横扫 | `cook_attack_sweep.webp` | 400×400 | 5 | 0.5377 | 10 帧；身体高 359.9（97.3%）；刀弧从最左抡到最右，动作编排偏弱但无裁切 |
  | 热油泼洒 | `cook_attack_oil.webp` | 400×400 | 5 | 0.6895 | 10 帧；身体高 362.7（97.7%）；油花比头高 30px，不能再高 |
  | 灶台震地 | `cook_attack_quake.webp` | 400×400 | 5 | 0.2869 | 10 帧；身体高 371；提膝→深蹲，踩地那一下读不出来（编排降级） |
  - 联络表 `assets-src/character/battle/cook-attack-contact.png`；manifest `cook-attack-manifest.json`；脚本 `tools/make-cook-attack.py`。
  - jobId：横扫 `smwqzz4kz4fff06`、泼油 `smwqzz4l9f3653c`、震地 `smwqzzb39535c3e`（同一批视频重建的 10 帧；旧 12×320 版本已弃用）。
  - 切边检查：10 帧最外圈 1px 全部 alpha=0，刀/勺/手/脚轮廓完整；`originX` 按身体锚点逐条写，不能统一 0.28。
  - 降级：sweep/oil 的身体高度只有 97% 左右（刀弧/油花太宽，400 帧已到上限）；扫/震地的动作编排偏弱，若要重做需重跑视频。
- **兜底**：`battle-ch01-scene` 在 strip 缺失/加载失败时退回程序化 `nudge + slashArc`，不阻断回合；`test/battle-assets.test.ts` 守住 sheet 宽度 <4096、帧数/帧宽/`originX`。
- 复核：上架前按火山方舟/游戏素材大师条款复核。

#### 15.6.1 太监·幻影 / 金吾卫四技能攻击帧（2026-12-20 邮件 260-B）

- 需求：用户邮件 uid=260（2026-12-20，「avm-慈宁宫修改」）第 1 条「慈宁宫的怪在战斗中的攻击动画也没生成」；本轮补齐太监与金吾卫（御膳房同 art 复用）的四个战斗技能帧条，不改战斗数值/技能表/行动规则。只生成这 4 条；两次按 lead 授权的同条重跑见下表。
- 目的：敌人按 `art + skillId` 播自己的左向帧条，不再用程序化 nudge/斩击弧冒充；`eunuch` / `guard` / `cook+helper` / `miner` 都走公共纯查表 `enemyAttackStripFor()`（`src/assets/keys.ts`），未知技能或素材缺失仍回落。
- 来源与首帧：复用左向透明静态图 `public/assets/img/character/ch01/kitchen/eunuch/eunuch_left.png`（bbox (59,23)-(165,394)）与 `guard/guard_left.png`（bbox (53,23)-(170,394)），各经 `tools/make-eunuch-guard-attack.py first-frame` 放到 **1080×1440 纯绿 `#00FF00`** 3:4 首帧（太监图占 x489–712 / y380–1160、金吾卫 x477–723 / y380–1160，人物高 780、脚底 y=1160）。首帧 PNG 只在 `.evidence/email/260-b/first-frames/`，不进仓库。
- 生成方式：`game_material` sequence，先用 `guide({topic:"sequence"})` 确认流程：`createSequenceJob` → `uploadSequenceRef(firstFrame)` → `saveSequenceJob`（prompt + settings）→ `runSequenceVideo`（真实计费）→ `runSequenceFrames(count=10)` 本地抽帧 → 本地 Pillow 绿度软键/连通块清噪/去污染/并集归一/WebP q92/联络表/manifest。settings：MiniMax-H3 优云智算、duration 4、1080P、frameCount 10、cell 400×400、longEdge 1080；抽出的源帧为 816×1080（不是 810×1080）。
- prompt 要点：每条写死「角色与首帧同脸同服饰同比例、单人全身、固定机位不推拉、侧视朝左、纯绿幕 #00FF00、无地面/影子/尘土/文字水印/第二人；动作从起势→发力→收势回到站姿」。v2 重跑把 `promptOptimizer` 关掉：拂尘横扫要求「小巧短尘尾（不超过身高一半）、肘部贴身、只到身前左侧一臂、不许甩过头顶或变成长白带」；袖里阴风在最前与最后反复强调「纯绿幕特效素材，严禁宫殿/室内/墙/地板/影子，只留人物+袖子+一小缕淡青气流」。
- **作废记录（不删，供审计）**：
  - `smxv6hcs7712929`（太监·拂尘横扫 v1）**discarded**：白拂尘被模型甩得过大，并集 782×641，400×400 宽受限整体压到人物站定高约 298（约 80%），不能保 371；按 lead 授权仅重跑一次。
  - `smxv6hlv399c92e`（太监·袖里阴风 v1）**discarded**：模型把纯绿幕变成宫殿墙+地面投影，无法作为绿幕素材抠像；按 lead 授权仅重跑一次。
- **最终入库 4 条**（全部 `battle.kitchen`，`battle.cining` 经 dependsOn 复用；`battle.common` / `battle.ch01` 不加载。均为 10 帧、10×400×400=4000×400、<4096、frameMs 55、WebP quality=92 RGBA）：

  | 技能 | 文件 | jobId | hitFrame | originX | 站定高 / 全帧高范围 | 底边范围 | 成品并集宽（帧内宽范围） | 体积 B |
  | --- | --- | --- | ---: | ---: | --- | --- | --- | ---: |
  | `eunuch.sweep` 拂尘横扫 | `eunuch_attack_sweep.webp` | `smxv6lweg78d28c`（v2） | 4 | 0.61053 | 371 / 370–371 | 394 | 580（108–303） | 148422 |
  | `eunuch.oil` 袖里阴风 | `eunuch_attack_oil.webp` | `smxv6lweo1445cc`（v2） | 4 | 0.66998 | 371 / 336–371 | 394 | 594（105–369） | 163548 |
  | `guard.sweep` 铁臂横扫 | `guard_attack_sweep.webp` | `smxv6hlvc00d706` | 4 | 0.51398 | 372 / 355–372 | 390–394 | 496（118–301） | 181336 |
  | `guard.oil` 禁军冲撞 | `guard_attack_oil.webp` | `smxv6hlvlcf5bc5` | 6 | 0.4527 | 371 / 339–371 | 393–394 | 454（119–289） | 166006 |

  - 共同基准：首帧站定 bbox 高按统一系数缩到 371（四条 `scaleLimit=figure`；guard.sweep 落盘后 WebP 有损 alpha 阈值使首帧高 372，在 ±2 容差内）；**全片只用一个缩放系数、按并集 bbox 一次性等比摆放**，底边 394，绝不逐帧缩放/横纵压扁/裁切；动作中的蹲、前倾、抬袖是姿态降低，不是整体缩小。四条并集宽均 <400（无需因宽压矮）。
  - `hitFrame` 取最大前伸/接触帧：eunuch.sweep f04、eunuch.oil f04、guard.sweep f04 的并集内容最左达 x=1；guard.oil f06 身体压得最低且最前伸（h=339、x0=1）。`originX` 是首帧脚底重心在成品帧内的实际 x / 400（太监 244.2、268.0；金吾卫 205.6、181.1），不是拍脑袋 0.5；右向镜像时 `BattleActor` 用 `1-originX`（实机采样 eunuch sweep 0.38947、oil 0.33002、guard sweep 0.48602、oil 0.5473，符合）。
  - 实测检查（`python3 tools/make-eunuch-guard-attack.py verify` → `.evidence/email/260-b/attack-verify.json`）：四张均 `WEBP/RGBA`、尺寸 4000×400；每帧最外圈 1px alpha 最大 0，内容最小留白 1px，无肢体/拂尘/袖风顶边；半透明轮廓（alpha 1–128）剩余绿度 p95 = 6 / 16 / 6 / 5，最大值 23 / 34 / 24 / 34，绿度 >32 的像素占比分别 0 / 0.004% / 0 / 0.006%，无明显绿边。manifest 的逐帧 bbox 范围与落盘 WebP 解码一致。
  - 动作观感：eunuch.oil 明确是抬宽袖向左推出淡青袖风；guard.oil 为沉身左前冲一步再回位；eunuch.sweep v2 读作抽尘蓄力→胸前向左短扫→回收（白尘尾紧凑、不再甩出长带）；guard.sweep 为装甲臂向左横抡。四条均为同一角色本体逐帧，无第二人/残影/背景。小限制：eunuch.sweep 是短促左右清理动作，不是长距离大刀光；eunuch.oil 的袖风只有一小缕，命中感靠战斗场景原有受击白闪/伤害数字补充。
- 产出与复验工具：`python3 tools/make-eunuch-guard-attack.py first-frame|sheet|manifest|verify`；联络表 `assets-src/character/battle/eunuch-guard-attack-contact.png`（4×10 行，标 `★` 命中帧、底边绿线、originX 蓝线）；manifest `assets-src/character/battle/eunuch-guard-attack-manifest.json`（含 jobId、逐帧 bbox/帧源/摘要）；护栏 `test/battle-cining-attacks.test.ts`（文件头/WebP 尺寸/元数据与 manifest 对齐/全部慈宁宫技能有条/纯查表未知回落/资源闭包/像素 alpha·despill·留白·高度）。
- 实机取证（390×844、DPR2、hud=0、真 Chromium CDP）：`battle.ch01.cining&phase=mid&hud=0&enemies=4&kinds=eunuch,guard&seed=1`，用真实待机动作推进回合（临时 QA profile 关 `dormHints` 防教学聚光遮挡；预览不写进度），四个技能各截一条实机逐帧条/GIF：`.evidence/email/260-b/attacks/attack-overview.jpg`、`attacks/strips/*-strip.jpg`、`attacks/gifs/*-{zoom,full}.gif`、`attack-report.json`（各技能实机 10 帧计时、key、flip/originX、console 0 error/0 exception）。御膳房资源闭包实机另证：`battle.ch01.kitchen` 内四 key 均已加载且以 `BattleLaunchData(kinds:eunuch,guard)` 构造时两 actor 的 `attacks` 表正确（`.evidence/email/260-b/kitchen-shared-report.json`）。
- 复核：上架前按火山方舟/游戏素材大师条款复核，商店页注明「AI 生成美术」。

### 15.7 周全·拿到「解」之后的匕首战斗素材（2026-12-07 邮件 247）

- 需求原话：「在御膳房获得“解”之后，周全的待机姿态就应该改成手握匕首的。（确保在皇宫第一场战斗里没有带匕首的动画）」「“普通攻击”和“解离突刺”的攻击动画应该做区分，后者应该更帅一些」「防御姿态也应该手持匕首」。
- 文件（全部打包在 `battle.kitchen`，**不**进 `battle.common` / `battle.ch01`）：
  - `public/assets/img/character/battle/zhou_dagger_idle_right.png`（160×400，人物高 371 / 底边 394 / 中心 79.5 / 宽 155）
  - `public/assets/img/character/battle/zhou_dagger_guard_right.png`（**320×400**，人物高 371 / 底边 394 / 中心 159.5 / 宽 171）
  - `public/assets/img/character/battle/zhou_attack_basic_right.webp`（**8 帧 × 320×400 = 2560×400**，frameMs 42，hitFrame 4，originX 0.2453）
  - `public/assets/img/character/battle/zhou_attack_jielitusi_right.webp`（**12 帧 × 320×400 = 3840×400**，frameMs 46，hitFrame 6，originX 0.2953）
- 来源：游戏素材大师（**全部带参考图**，用户明确要求）
  - 匕首待机：image job **`imxdhaz4j818120`**（doubao-seedream-5-5-261028，`keyBackdrop` 走原生 Alpha、`keying.enabled=false`，1024×1280 ×2），参考 `battle/zhou_idle_right.png`；取 img-00。
  - 匕首格挡：第一版 **`imxdhaz4s1b23a2`** 与第二版 **`imxdhef73a103bb`** 的横刃架式轮廓都太宽（371 高时 288–295px，160 画布只能压到 197 高），弃用；最终用 **`imxdhef73a103bb` 的 img-00**（竖刃收在胸前的紧凑架式），参考 `battle/zhou_guard_right.png`。
  - 普通攻击：sequence job **`smxdhmc4x1fd8dc`**（MiniMax-H3，首帧 = 匕首待机绿幕版），12 帧里取 **f00–f07** 这 8 帧（起手→蓄力→刺出→定住→收手）。
  - 解离突刺：sequence job **`smxdhmc57fed2ca`**（同一首帧），12 帧全用（起手→下蹲蓄力→刃身起青白光→大幅冲步撩刺→定住）。
- 后期：`tools/make-battle-player-art.py`（本轮新增两个开关）
  - `--green-frame`：把**已经抠好**的静帧合成到 1080×1440 纯绿画布当序列帧首帧（视频只吃绿幕；静帧走原生 Alpha 后需要这一次反向合成）。
  - `--allow-overflow` 现在**靠右对齐**：右向条带里伸出画布的是手与匕首，左边超出的只是挥砍残光。之前靠左会让 f05–f11 的整把刀被右缘切掉。
  - `union_placement` 的 `frame_w` 必须显式传：默认参数在定义时求值，永远是 160，会把 320 条带的落点算错（本轮实测踩过）。
- 基准与已知取舍：
  - 匕首待机/格挡与空手那套**同一套人物基准**（高 371 / 底边 394 / 身体中心在画布中心），换形态不会忽大忽小；
    格挡是竖刃宽架式，160 宽会把身高压到 197，所以单独用 320 画布保 371（`origin 0.5` 仍落在身体中心）。
  - 解离突刺这条按**身高归一**（不按宽度压），因此并集里的挥砍残光弧会在画布左缘被裁——裁的是光效，不是身体/匕首。
    逐帧身体高 333–370（冲刺帧是压低弓步，读作蹲姿不是缩小）。
  - 匕首待机右缘只剩 3px 透明留白（刀尖前伸），160 画布下已到边；再宽就要像格挡那样换 320 画布。
- **为什么两场共用一套代码却不会串**：金殿第一场玩家技能表为空 → `playerBattleForm()` 返回 `bare`，用的是 `battle.common` 里原来那三张；
  匕首四张只登记在 `battle.kitchen`，金殿模块的闭包里根本没有（`test/battle-assets.test.ts` 断言）。
- 复核：上架前按火山方舟/游戏素材大师条款复核，商店页注明「AI 生成美术」。

## 16. 御膳房探索改造（2026-11-29）

### 16.1 BGM《梁上君子》

- 来源：游戏素材大师 · 音乐生成（Suno `chirp-v6`，纯音乐、无人声），jobId `amx1ccgzi2e67d6`。
  采用 **v2（活泼版，songId `a892107f-9843-4350-87da-3bd3e447bce2`）**：
  107 BPM / G–A–B–D–E 五声、琵琶轮指断奏 + 笛子短句 + 木鱼/梆子/小堂鼓，2:28.8，
  −16.0 LUFS / TP −3.1 dBFS。v1（75 BPM 中慢板）被用户否掉（「有些悲伤平淡了」），
  备选曲与 v1 留在 job 里可回退（备选 songId `65df735a-2f84-423f-80f8-21e7f8f04efa`）。
- 用途：御膳房潜入段循环 bed（`audio.bgm.ch01_kitchen`，bundle `ch01.stealth`）。
- prompt 要点：中国古风、「梁上君子」＝夜里溜进御膳房偷吃的贼；**要活泼俏皮、不要悲伤肃杀**；
  琵琶/古筝跳跃断奏 + 笛子短句 + 木鱼/梆子/小堂鼓打点；2–3 分钟可循环。
- 后期：loudnorm −16 LUFS / TP ≤ −2.5 dB，首 0.35s 淡入、尾 2.2s 淡出，MP3 128k；
  完整时长保留（不为了凑循环截断）。
- 复核：上架前按谱乐 AI / Suno 条款复核，商店页注明「AI 生成音乐」。

### 16.2 潜行下蹲 / 偷袭突刺（Q 版周全）

- 来源：游戏素材大师 · image（参考图 jobId `imx1ccpwm992e36`，Seedream 5.5、绿幕单人）
  + sprite 项目「周全·潜行」`pmx1cj4s4758b94`（转圈截 8 向静态 + 8 段潜行步视频）
  + sequence（偷袭突刺视频）。
- 画布与站立 Q 版同一套（160×400、脚底 394、中心 80）；下蹲实测高 238–245（站立 371）、
  底边全部 394；潜行步 8 帧 × 160 = 1280×400。下蹲比站立宽，等比装进 160 宽后头宽约为站立的 80%，
  这是姿势导致的比例差（不是缩小整只角色）。
- 偷袭突刺：参考首帧 jobId `imx1cf6mq9d4d37`，sequence jobId `smx1cfscc534a60`（auto）。
  **帧宽 480**（8 × 480 = 3840 < 4096）：人 + 光刃伸到约 460px，320 格子里人物只有站立高度的 68%
  （演出像「缩小刺过去」），480 才能保住同高（命中帧 373 ≈ 站立 371）。
  8 帧 #0 起手 / #1 压低 / #2 冲刺 / **#3 命中峰值** / #4 同图定格（hitstop）/ #5–#7 反向复用收势；
  成品 3840×400、每格内容中心 x=240、底边 394。模型 `doubao-seedream-5-5-261028` + `MiniMax-H3`。
- 后期：整段并集 bbox 统一缩放 + 逐帧等比校正 + 脚底对齐（`tools/normalize-walk-sheet.py` 同一套）。
- 降级：素材缺失时 `PlayerActor.setCrouch()` 静默退回站立贴图（只保留降速），
  偷袭演出退回「白光一闪 + 目标淡出」；两者都不阻断玩法。

## 17. 御膳房体验修正（2026-11-29 二轮）

### 17.1 BGM《梁上君子》v3 + 追击曲

- **v3 潜入曲**（覆盖 `ch01_kitchen.mp3`）：jobId `amx1ccgzi2e67d6`、songId `152fd331-5e79-4418-af1e-6e85f583563c`、
  **106.1 BPM**、149.13s、−16.0 LUFS / TP −3.8 dBFS。v2 的问题是「欢快但没偷感」，v3 把低频让给
  pizzicato 固定走句（<160Hz 占比 0.202）、句尾留白 5.2 次/分、频谱重心 1444 → 917 Hz。
- **追击曲**（新增 `ch01_kitchen_chase.mp3`）：jobId `amx1meoe8ab446f`、songId `597c9b84-f8b9-4117-b463-e3870fbe4f8c`、
  **119.7 BPM**、54.81s、−16.0 LUFS / TP −2.8 dBFS；无旋律、弦乐 tremolo + 急梆子 + 低频心跳。
- 后期经验（踩坑）：**MP3 编码本身会掉 0.4–0.5 dB**，响度必须在**最终 MP3 上**复测，不能只信 `loudnorm` 的 preA 值。

### 17.2 下蹲潜行（第二版：画布 240）

- 沿用 image `imx1ccpwm992e36` / sprite `pmx1cj4s4758b94` 的**源帧**本地重算，**没有重新生成视频**（不额外计费）。
- 静态 240×400（8 向）、潜行步 8 帧 × 240 = 1920×400；脚底 394、中心 120、蹲姿高 298–334（站立 371 的 80–90%）、
  头宽 125–127（站立 124）。第一版压在 160 宽时只有站立 64–66%、头宽 80%，才会「缩小变形」。
- 抽帧法：在候选帧里搜「宽度波动最小」的 (lag,start)，逐帧**只做等比缩放**；`down` / `up_right` 源素材找不到
  ≤9.5% 的 8 帧窗口，取 7 帧最优解后在最大相位间隔处复制一帧补足（复制不改宽度）。

### 17.3 偷袭突刺（480 宽）

- sequence `smx1cfscc534a60` + 参考首帧 `imx1cf6mq9d4d37`；重新排版成 **8 帧 × 480 = 3840×400**（< 4096）。
- 320 宽时人物只有站立 68%（演出像「缩小刺过去」），480 宽后命中帧 373 ≈ 站立 371；
  帧序 #0 起手 / #2 冲刺 / **#3 命中峰值** / #4 同图定格（hitstop）/ #5–#7 反向复用收势（源视频无真实回刀）。

### 17.4 其它

- 行动条头像 `head_eunuch` / `head_guard`：`tools/make-battle-heads.py` 从 `kitchen/eunuch|guard/*_down.png` 本地派生（免费）。
- 梦域扭曲转场音效 `ch01_kitchen_warp.mp3`：game_material sfx jobId **`fmx1mpv8s81be97`**（0.88s，低频下坠 + 反向 whoosh，seed-audio）。

## 18. 御膳房音效可闻性修复（2026-11-29 三轮）

**现象**：用户「偷袭时依旧没有音效；进入战斗的转场也要有音效（过场刮风那种）」。
**根因**（量出来的，不是猜）：厨房这套 SFX 从来没做过响度归一——
背刺 `ch01_kitchen_backstab.mp3` 峰值只有 **−17.9 dBFS**（0.6 音量下约 −22 dB，手机外放等于没声），
脚步 A/B 更是 **−43 / −43 dBFS**（等于纯静音），latch −22 dB。只有门/环境/心跳是正常的。

### 18.1 新生成（game_material · sfx，auto）

| 用途 | jobId | 时长 | 后期后峰值 | prompt 要点 |
| --- | --- | --- | --- | --- |
| 偷袭刺击（替换 `ch01_kitchen_backstab.mp3`） | `fmx1p4bd52214e2` | 0.80s | **−4.9 dBFS** | 0.25s 贴耳破风 → 刺入钝击 + 金属泛音 → 干净收干；不要低频隆隆 |
| 梦域转场「过场刮风」（替换 `ch01_kitchen_warp.mp3`） | `fmx1p4bdec1cc0a` | 1.20s | **−4.6 dBFS** | 由弱到强的风声 + 反向 whoosh + 失重下坠，中高频有颗粒 |
| 石砖脚步 A（替换 `ch01_kitchen_step_a.mp3`） | `fmx1p7epp3a33e1` | 0.50s（裁自 2.5s） | **−5.2 dBFS** | 布靴踩青砖、单次短促、中频敲击清晰 |
| 石砖脚步 B（替换 `ch01_kitchen_step_b.mp3`） | `fmx1p7epz230603` | 0.50s（裁自 2.5s） | **−5.2 dBFS** | 同 A 但更轻、摩擦更多 |

- 后期：`highpass` 55–80 Hz 去次低频 → 按**最终文件**峰值补增益到 −4..−6 dBFS → `alimiter` 防削波 → MP3 128k/48k。
- 同一批把 alert / latch / transform 拉到 −5.4 / −5.4 / −5.1，`ch01_naming_confirm` 从 −34.9 拉到 −4.9。

### 18.2 播放侧（代码）

- 刺击音在**冲刺起点**起播（破风 0.25s + 命中 ~0.3s，正好压住命中帧），命中回调不再重复播；音量 0.9。
- 转场刮风在扭曲开始时 0.9 音量起播（one-shot 在 game 级 SoundManager 上，跨场景切不会被掐）。
- 脚步 0.18 → 0.5；潜行起步 0.12 → 0.35；警戒 0.7 → 0.55（素材已 +9 dB）；善变 0.5 → 0.35。
- DEV 验收：`__avmSfx` 记录最近一条音效 `{last, volume, at, count}`（断言「这一拍真的响了」）。


## 19. 角色 / 物品菜单图标（2026-12-01）

**用途**：角色页头像、物品页左列表/右详情图标。UI 缩到 140/34/140 设计 px；源图 1024×1024、Seedream 5.5 原生 Alpha，
`keyBackdrop=transparent`、`keying.enabled=false`，最后 Pillow 缩到 256×256 RGBA（Lanczos）。

| 产物 | key | 任务 | 说明 |
| --- | --- | --- | --- |
| `public/assets/img/ui/avatar/zhou_quan.png` | `img.char.avatar.zhou_quan` | `imx3v03428a4962` | 以 `portrait_zhou_neutral.png` 裁 512 方图作参考；胸像、蓝白校服 |
| `public/assets/img/ui/items/phone.png` | `img.item.phone` | `imx3v034a89b225` | 旧智能手机、裂屏 |
| `public/assets/img/ui/items/spicy.png` | `img.item.spicy` | `imx3v034hcd8620` | 红金辣条包装 |
| `public/assets/img/ui/items/bun.png` | `img.item.bun` | `imx3v034p293bd0` | 米白小馒头纸袋 |
| `public/assets/img/ui/items/flour.png` | `img.item.flour` | `imx3vh523be58fa` | **绿色小调味粉包**；用户 2026-12-01 给参考图纠正「不是大面粉袋」；v2（`imx3vdvhw61b3a1`）带品牌字样废弃，v3 改无品牌/抽象字块 |
| `public/assets/img/ui/items/bag.png` | `img.item.bag` | `imx3v0351a70b4e` | 深棕布质行囊，菜单空态/备用 |

- 头像参考图是 `portrait_zhou_neutral.png` 的 512 方裁剪，不是重新设计角色；正式版仍以立绘为身份基准。
- 物品图标是**游戏道具图标**，不是像素 sprite；UI 里 LINEAR 缩小。`bag` 预留给背包空态，当前未上屏。
- 生成成本 6+1 次（flour 重跑一次）；都在 `~/.dsh/game-material-master/image-jobs/` 有 job 记录，未通过审核也能从 job 目录取原图。


## 20. 通用「使用道具」音效（2026-12-01）

**用途**：在角色/物品菜单里成功使用探索道具、以及战斗物品按钮使用小馒头时播放一记通用音。

- 任务：game_material sfx `fmx46mgtsb25fe0`，take `kmx46n048778d51`，auto 审核。
- 原始：mp3 / 24000Hz / 3.552s，峰值 −12.4 dBFS；有效声音约 0–1.8s，尾部 1.7s 静音。
- 后期：`highpass 60Hz` → `atrim 0:2.0` → 1.75s 起 0.25s 淡出 → `volume +4.2dB` → `alimiter 0.95`；输出
  `public/assets/audio/sfx/item_use.mp3`（2.000s / 25,101 B / 96kbps 单声道 24kHz），实测峰值 **−5.3 dBFS**。
- 提示词：轻快纸袋/铝箔摩擦 + 温暖上行小铃音，干净收尾，约 0.55s；不要恐怖/低频轰鸣/人声。
- 接入：`audio.sfx.item_use`（core，`required:false`）；菜单 `onUseItem` 成功且非手机时、战斗 `onSelect` 使用物品时各播一次（0.7 音量）。


- 2026-12-01 列表道具槽：`assets/img/ui/items/tiles/*.png` 由上方 4 张 256 图标本地合成（Pillow：深色圆角槽 + 金色细边 + 内容缩到 180px），不新增生成计费；列表按 38×38 显示，保证四个图标框一致。


## 21. 战斗胜利 BGM《小赢一把》（2026-12-05，邮件 uid=239）

- 文件：`public/assets/audio/bgm/ch01_victory.mp3`（28.0s，439 KB，MP3 128 kbps / 44.1 kHz 立体声；实测 -16.3 LUFS / TP -5.0 dBFS）
- 来源：**游戏素材大师 · 音乐生成（Suno `chirp-v6`，纯音乐 `mode: prompt`）**
- 任务：`amxal1mjzb70188`（《小赢一把》，2026-12-05，auto 审核）；同批 2 首，采用第 1 首 `b133ef37-f15b-491b-8f60-2a883b9a0de9`（75.6s，Suno 标题《Pocket Victory》），另一首 `4af5251f-2981-4849-836f-3913a321c5db`（89.2s）留作备选。
- 提示词要点：`Instrumental, no vocals. Modern electronic victory fanfare, upbeat, bouncy and bright. 126 BPM, punchy four-on-the-floor kick, crisp claps, plucky synth arpeggio, warm supersaw chords, rising glissando, short bright synth-brass stab. Playful small-win celebration, energetic but not epic. Clean modern production. Short, concise, seamless loop, no long intro, no final cadence.`（实测约 **129 BPM**）
- 后期：截取 6.5–34.5s（28.0s）→ 淡入 0.25s / 淡出 0.4s → `loudnorm I=-16:TP=-1.5:LRA=11` → MP3 128 kbps；**实测在最终 MP3 上复测**（编码掉约 0.3 dB，仍是 -16.3 LUFS）。
- 原始件：`assets-src/audio/ch01_victory_source.mp3`；任务目录 `~/.dsh/game-material-master/music-jobs/amxal1mjzb70188/`。
- 用途：所有战斗胜利（御膳房遭遇战、多怪沙盒）进入结算时停战斗曲、播本曲；回御膳房后由场景绑定换回《梁上君子》。
- 复核：上架前按谱乐 AI / Suno 条款复核，商店页注明「AI 生成音乐」。

## 22. 老麦行走 sheet 的边缘去污与统一缩放（2026-12-07，邮件 uid=246）

用户原话：「老麦的图上次脸上的白色被抠了，修复了之后，又变成边上没抠干净。实在不行换个底色重新生成。
并且老麦又出现了向东北方向走的时候变瘦的问题。」

- 对象：`public/assets/img/character/ch01/kitchen/old_mai/old_mai_walk_<dir>.webp`（8 方向 × 20 帧 × 192×400）。
- **没有重新生成**：`assets-src` 里没有老麦行走的原始视频/帧，素材是历史产物，所以这次是纯加工
  （抠像去污 + 整张统一缩放），把邮件 245 写坏的 alpha 从 git 里 245 之前那一版（`2a89c0a`）取回来重做。
- 根因两条：① 245 的补脸泛洪「只穿 `alpha==0`」，被背景里 `alpha≈1..10` 的抠像噪声挡住，
  整片半透明背景被误判成「脸」补成白块（白边/白块 = 边没抠干净）；② 行走 sheet 之前是**逐帧等高**归一化，
  姿势差被当尺寸差补偿，播起来忽胖忽瘦 / 朝东北走看着变瘦。
- 做法（`tools/repair-kitchen-walk-assets.py`）：清 `alpha≤10` 噪声 → 补脸谱（只在头部带、先腐蚀细缝、
  灰白补成 `(250,248,250)`、五官保留）→ **edge despill**（半透明边缘 RGB 取最近实心像素颜色）→
  **整张 sheet 一个比例**按并集 bbox 缩放、脚底 394 → WebP `quality=92`。
  `src/assets/keys.ts` 的 `oldMai.walkHeightByDir` 同步成实测值（left 347 / upRight 354，其余 371）。
- 自检：`python3 tools/repair-kitchen-walk-assets.py --check`；护栏 `test/kitchen-walk-assets.test.ts`。
  修前 8 方向白边 12.4–64.3%、绿边最高 23.6%、头部空洞最高 1234 px；修后白边 1.0–3.1%、绿边 0%、
  空洞 0–103 px、帧间体宽波动 2.1–3.5%。
- 规则与阈值表：[`ASSET-PIPELINE.md`](ASSET-PIPELINE.md)「行走 sheet」。
- 遗留：御厨（`cook_walk_*`）的行走帧也有同类白边（10.6–17.3%，未在本次处理），`--check --all` 会报 warn。

## 23. 老麦行走 sheet 帧宽 192 → 200（2026-12-08，邮件 uid=251）

用户原话（uid=251，回上一轮修复）：「第二个附件截图里老麦往右上角方向走时依然变瘦了。」

- 对象：`public/assets/img/character/ch01/kitchen/old_mai/old_mai_walk_<dir>.webp`
  从 **20 帧 × 192×400** 改成 **20 帧 × 200×400**（整张 4000 宽 < 4096）。
- 根因：东北向（`up_right`）行走帧的并集 bbox 是 **184 宽 × 354 高**，等比缩放到静态图的
  371 高需要 **193px**，192 装不下 → 只能停在 354（静态的 95.4%）。`walkHeightByDir` 把它记成 354，
  运行时 `castScale` 再把这张 sheet**放大 4.8%**（0.66901 vs 站定 0.63835）。
- 做法：`tools/repair-kitchen-walk-assets.py` 支持**按角色声明帧宽**（`SHEET_FRAME_W` / `SHEET_MARGIN`），
  老麦取 200 / 留白 1px，八个方向全部按静态图身高（371）缩放；`src/assets/keys.ts` 加
  `KitchenCastKeys.walkFrameWidth`（老麦 200，其余 192），`PairActor` / `KitchenEnemy` 切帧读它；
  `oldMai.walkHeightByDir` 八个方向统一回 371。
- 自检新增 **`heightDev`**：行走帧身高 vs 静态图身高 ≤2%（旧几何下 up_right 是 4.58%），
  `--self-test` 会把当前帧按旧几何（192 宽）重排来证明这条护栏会红。
  `test/kitchen-sheet-size.test.ts` 改成「每张 sheet 宽 = 该角色帧宽 × 20」。
- 实测（390×844 真 Chromium）：修前走 / 站缩放 0.66901 / 0.63835（差 4.8%）、屏幕人体高
  126.84–128.29 / 128.29 px；修后两边都是 **0.63835**、高 **128.29 / 128.29**，
  且贴图帧宽运行时读到 200（不再是 192）。
- **没解决的部分（诚实记录）**：帧间人体宽波动修前 33.8% → 修后 33.4%，**没有变**。
  那是源美术的摆臂/偏航（单位缩放改不了宽高比），不是缩放问题。本轮为验证它试过三条路，
  都不足以交付：
  ①从 git 基线 `2a89c0a` 重新加工 → 并集高变成 319，八向掉到 343–367，**更差**（已回退）；
  ②从原视频 `~/.dsh/game-material-master/projects/pmvx27yj9c39786/videos/upRight.mp4` 重抽 20 帧
  → 包络 33.8% → 32.7%，且身高只有 291–295（视频里人物贴边被切），**不可用**；
  ③按「手臂贴住身体／不许偏航」重跑该方向行走视频（`runVideos({keys:['upRight'],regenerate:true})`，
  一次 MiniMax 计费）→ 视频层面包络 50% → 33.3%、torso 24.7% → 18.1%，但单周期抽样后 sheet 包络仍 ~33%，
  风格与另 7 向一致但**没有可见改善**，故**未替换**已上线素材。
  旧 `upRight.mp4` 备份在 `/tmp/mai251-video-backup/upRight-orig.mp4`（临时目录，重启即失效）；
  项目里现在是重跑后的版本（更稳、无贴边），但 `frames`/`compose` 阶段仍是旧产物。
- 规则与阈值表：[`ASSET-PIPELINE.md`](ASSET-PIPELINE.md)「行走 sheet」§1 铁律④、§3 事故记录。
- 取证：`.evidence/scripts/verify-mail-251-ne-thin-2026-12-08.mjs`（实机量化 + 连拍）、
  `.evidence/scripts/build-mail-251-evidence-2026-12-08.py`（帧条/GIF/对比图），
  产物在 `.evidence/email/251/`。

## 11.23 老麦八方向朝向校准：换槽位 + 逐帧镜像（2026-12-08，邮件 252）

**用户原话**：「你这里明显人物的姿态是往左上走而不是右上走的。」
（指上一封回信里那张东北向行走帧——`old_mai_walk_up_right`。）

- **根因**：不是缩放、也不是白边。这批八方向素材是「转圈视频按 8 个等分点抽帧」出来的，
  抽帧相位歪了 → 整套错位：`right` 文件里装的是**朝左**的侧面、`up_left` 装的是**朝右**的正面 3/4、
  `up_right` 装的是**朝左**的背 3/4；四个斜向没有一张是真的斜向，`down_left` 与 `down` 几乎逐像素相同。
  量化判据（老麦的白脸谱 + 红鼻）：校准前 `up_right` 白脸量 153px（全场最背）却偏置 `-0.219`（朝左）——
  「最背 + 朝左」矛盾，画面就是「往左上走的背」。
- **修法**：`tools/calibrate-kitchen-dirs.py --apply`，只做**换槽位 + 水平镜像**，
  **没有重跑 AI、没有重编码丢画质**：
  - `left` ← 原 `right`（朝左侧面）；`right` ← 原 `right` 的镜像（朝右侧面）
  - `up` ← 原 `up_right`（最接近正背）；`up_left`/`up_right` ← 原 `up` 及其镜像
  - `down_left`/`down_right` ← 原 `up_left` 及其镜像（朝右的正面 3/4）
  - PNG 无损写回；行走 sheet **逐帧**镜像后按 `quality=92` 重存（整张翻转会把 20 帧顺序也翻过来）。
- **未动**：`walkFrameWidth=200`、`walkHeightByDir`（全 371）、despill/白边结论都保持不变
  （镜像不改变包围盒）。只是「最宽的那一向」从 `up_right` 换成了 `up`，
  `repair-kitchen-walk-assets.py` 改成用 `widest_direction()` 现场量，不写死方向名。
- **护栏**：`test/kitchen-dir-facing.test.ts`（白脸量单调 + 偏置符号 + 镜像关系 + `--self-test` 反向）；
  把 16 个原始文件塞回去时 7 个用例里 6 个变红（实测），恢复校准后全绿。
  规则见 [`ASSET-PIPELINE.md`](ASSET-PIPELINE.md)「方向校准」，约定见 `AGENTS.md` 规则 46。
- **顺带审计（只量不改）**：其它四位角色的镜像/近重复统计在 `docs/ASSET-PIPELINE.md`「方向校准」§4。
  最该重出的是太监（`left` 是背面、`up_left`≈`up_right`，均值差 5.39 / 仅 14.3% 像素不同）。
- **取证**：`.evidence/scripts/verify-mail-252-dir-facing-2026-12-08.mjs`（真实路径东北向连拍 + 8 方向走/站）、
  `.evidence/scripts/build-mail-252-evidence-2026-12-08.py`（8 宫格 / GIF / 前后对比），
  产物在 `.evidence/email/252/`（`dir-grid-walk-390x844.png`、`dir-grid-stand-390x844.png`、
  `ne-walk.gif`、`before-after-up-right.png`）。

## 11.24 御膳房全角色八方向校准 + 太监重出 `left`（2026-12-08，邮件 253）

**用户原话**：「一起校准」——把上一轮只对老麦做的朝向校准推到御膳房其余四个角色。

- **结论：五个角色错在不同地方，不存在一张能套五遍的错位表**（完整对照表见
  [`ASSET-PIPELINE.md`](ASSET-PIPELINE.md)「方向校准」§4）。老肯/御厨/禁军的八张**朝向本来是对的**，
  坏在「一对里两张的偏航角差得远」（老肯 `up_left` 3069px 脸 vs `up_right` 1447px、御厨 2070 vs 1182）
  和「前斜向几乎没转过去」（老肯/御厨的 `down_left` 只比 `down` 少 4–5% 脸面积）；
  禁军是 `down_left` ≈ `down`（均值差 12.4）。**太监是唯一真的缺素材的**：转圈视频只转了右半圈，
  `left` 抽到的是背面、`up_left`/`up_right` 是同一张（均值差 5.39 / 仅 14.3% 像素不同），镜像变不出侧脸。
- **不花钱的部分**（`python3 tools/calibrate-kitchen-dirs.py --apply --slug <角色>`）：
  每对选一张当基准、另一张取它的**逐帧镜像**，写完三对都是逐像素镜像（相关性 1.0 = 1.0，
  错位素材实测 0.65–0.97）。没有重跑 AI、没有重编码丢画质；`walkFrameWidth`（192）/ `walkHeightByDir`
  一个字没动（镜像不改变包围盒）。老麦那一套 `--apply` 直接拒绝执行（已自洽），是幂等保护的活证据。
- **花钱的部分：太监 `left` 重出**（静图 1 张 + 行走 1 段），复用原 sprite 项目：
  - 项目 `pmvx29apx5002be`（太监-八方向-清宫宦官q版，source `eunuch-q.png`，与其它七向同源）；
    `setImageMode('direct')` 后只跑 `runImage({key:'left'})`，模型 `doubao-seedream-5-5-261028`
    （原生 alpha，1776×2368 透明底），prompt = 项目内置 `left` 模板（「两只肩膀一前一后、鼻尖指左、
    只能看到左半边侧脸」）。
  - 行走 `runVideos({keys:['left'], regenerate:true})` → MiniMax H3，**taskId `01a25349-44a8-797e-b1c0-1dba480207ea`**
    （5.17s / 24fps / 124 帧 / 1440×1920 绿幕）。
  - 落地脚本 `.evidence/scripts/import-eunuch-left-2026-12-08.py`：静图裁 alpha bbox → 等比到 371 高 →
    224×400 画布 / 脚底 394 / 水平居中；行走逐帧去绿 + despill → **并集 bbox 一个缩放** → 20 帧 × 192 × 400 →
    WebP q92。步态周期用「相邻帧平均差最小的滞后」量（这段是 16 帧/周期），
    20 帧 = 一个周期（与其它方向同节奏），多出的 4 帧重复在**动作最慢**的时刻。
  - 验收：`repair-kitchen-walk-assets.py --check` 对这张 sheet 白边 4.1% / 绿边 0% / 空洞 0 /
    帧间体宽波动 3.7% / **行走身高 vs 静图 0.3%** / 留白 16px；`test/kitchen-sheet-size.test.ts`（20×192=3840）绿。
  - `right` 不再单独留着：改成新 `left` 的镜像（成对才对称）。后斜向仍用 `up_right` 当基准、镜像出 `up_left`
    （背面看不到脸，镜像足够）。
- **护栏**：`test/kitchen-dir-facing.test.ts` 扩到五个角色（静图脸面积档位单调 + `face_dx` 符号 +
  三对逐像素镜像 + 近重复 + `--self-test` 四类故障）。把四个角色 `git checkout` 回校准前那一版，
  17 个用例里 12 个变红；恢复后全绿。
  规则见 [`ASSET-PIPELINE.md`](ASSET-PIPELINE.md)「方向校准」，约定见 `AGENTS.md` 规则 46。
- **取证**：`.evidence/scripts/verify-mail-253-all-dirs-2026-12-08.mjs`（真 Chromium 390×844，
  五个角色的 8 方向走/站拼图 + 战斗舞台敌人朝向），产物在 `.evidence/email/253/`。

## 11.25 老麦八方向比例修正：换回正面 3/4 + 整向加宽 + 受限宽度归一化（2026-12-09，邮件 254）

**本轮零生成、零额度**：全部靠 git 历史里的旧素材 + 水平镜像 + 受限横向归一化。没有调用游戏素材大师。

- **动过的文件**（都在 `public/assets/img/character/ch01/kitchen/old_mai/`）：
  - `old_mai_down_left.png` / `old_mai_walk_down_left.webp` ← git `6d26aa1` 的 `down_right`
    （142×371 正面 3/4，face_dx −0.036 偏左）**原样**；
  - `old_mai_down_right.png` / `old_mai_walk_down_right.webp` ← 同一张的**逐帧镜像**；
  - `old_mai_up_left.png` / `old_mai_up_right.png`（+ 对应 walk sheet）：整向横向 ×1.146
    （123→141 宽，0.332→0.380），`up_left` 由 `up_right` 的逐帧镜像生成，保证逐像素对称；
  - `old_mai_walk_up / up_left / up_right / down_left / down_right.webp`：受限宽度归一化
    （脚底 394 锚定、肩线以上不动、系数 clamp 0.85–1.20）。
  - **其它四个角色一个字没动**（老肯/御厨/太监/禁军这一轮不在范围内）。
- **为什么不是「重出一套」**：254 的病根是 252 把前斜向换成了侧面图（0.294，比纯侧面还窄），
  而真正的正面 3/4 还躺在 git 里（`6d26aa1`）。换回来 + 镜像即可，画风/配色/脸谱与其它方向天然一致。
- **验收**：`tools/fix-oldmai-proportions.py --check` 全绿（8 方向静态比例、帧宽摆动 ≤10%、
  头带摆动 ≤6%、三对镜像、脚底 394、身高 371、留白 ≥1px）；
  `calibrate-kitchen-dirs.py --check`（朝向仍自洽）与 `repair-kitchen-walk-assets.py --check`
  （白边/绿边/脸谱/身高）都仍然绿。
- **遗留**：前斜向的偏航角只有 ~20°（旧素材能给的最大值），要更斜只能重出 `down_left/down_right`
  各一段行走视频（要花额度，本轮按约束没做）；`left/right` 的 21.7% 帧宽摆动本轮没动。
- 细节与实测表见 [`ASSET-PIPELINE.md`](ASSET-PIPELINE.md)「老麦比例」，约定见 `AGENTS.md` 规则 46。
- **取证**：`.evidence/scripts/verify-mail-254-thin-sprites.mjs`（`TAG=before|after`，真 Chromium 390×844，
  8 方向 × 站 1 张 + 走 10 帧），产物在 `.evidence/email/254/`。

## 11.26 老麦八方向「转圈截帧」重切 + 行走视频重跑（2026-12-09，邮件 255）

**用户原话**：「你用转圈截帧法」—— 不再用「换槽位 / 镜像 / 宽度归一化」凑角度，
改用**转圈视频按实测角度重新截 8 张**。

- **sprite 项目**：`pmvx27yj9c39786`（老麦-八方向-小丑q版，`imageMode: turn`）
- **转圈视频**：沿用**原视频**，**没有重跑**（`01a19464-f265-7d88-a15f-0c6d6baf1d60`，
  5.17s / 124 帧 / 1440×1920 / MiniMax，2026-10-31 生成）。本轮**零转圈额度**。
- **候选帧 32 → 64 张**（本机 ffmpeg，免费）。原因见 `docs/ASSET-PIPELINE.md`
  「转圈截帧：等分点为什么一定是错的」——这圈转身**不是匀速**，32 张等分里没有一张是真 45°。
- **截帧下标（本轮最终）**：

  | 方向 | 候选帧下标 | 命中视频帧 | 实测偏航 |
  | --- | --- | --- | --- |
  | `front`（down） | 0 | f001 | 0° |
  | `downLeft` | 10 | f020 | 45° |
  | `left` | 16 | f033 | 90°（左侧面） |
  | `upLeft` | 22 | f044 | 135° |
  | `back`（up） | 27 | f054 | 180° |
  | `upRight` | 31 | f062 | 225° |
  | `right` | 38 | f075 | 270°（右侧面） |
  | `downRight` | 44 | f087 | 315° |

  判据是**腰带（黑色横带）投影宽**：正面 88、侧面 17、真 45° = √((88²+17²)/2) = 63.4，
  实测四个斜向 61–62（`down_left` 62 / `down_right` 62 / `up_left` 61 / `up_right` 61）。
- **行走视频重跑 5 段**（其余 3 向由基准**逐帧镜像**得到，仓库约定见 AGENTS.md 规则 46 ③）：

  | 方向 | 任务 id | 计费 |
  | --- | --- | --- |
  | `front`（down） | `01a25838-60dd-7bc0-8ad5-c0d3c14a15b8` | 1 |
  | `left` | `01a25838-61a8-7d34-840c-4163e77f7cdf` | 1 |
  | `downLeft` | `01a25838-6229-75b2-9449-d8e24270d842` | 1 |
  | `back`（up） | `01a25849-4ec3-78c3-b667-d7a413a6bf10` | 1（前置 2 次提交被 MiniMax 拒：`RetCode 240`，未建任务、不计费） |
  | `upLeft` | `01a2584d-6b83-7839-86bb-a12900e1eb26` | 1（同上，前置 1 次被拒） |

  `right` / `downRight` / `upRight` **没有单独生成**：仓库的三对方向必须是逐像素镜像
  （`tools/fix-oldmai-proportions.py --check` 逐像素比对），所以取基准的**逐帧镜像**，
  这也省掉 3 次视频计费。合计 **5 次视频计费**（批准上限 8）。
- **落盘**（`public/assets/img/character/ch01/kitchen/old_mai/`）：
  - 8 张静态 `old_mai_<dir>.png`（224×400，内容高 371，底边 394，中心 112）
    ← `tools/import-oldmai-turn-stills.py --apply`（抠像 + 等比缩放 + 三对镜像）；
  - 8 张行走 `old_mai_walk_<dir>.webp`（20 帧 × 200×400，脚底 394，q92）
    ← `tools/make-kitchen-walk20.py --apply`（步态周期抽 20 帧 + 整张一个缩放 + 整向一个横向系数）
    + `tools/fix-oldmai-proportions.py --normalize --dirs up,down_left,up_left`
    （受限宽度归一化：肩线以上不碰、脚底锚定、系数 clamp 0.85–1.20）。
- **实物尺寸（屏幕上）**：`down 0.456 / down_left 0.340 / down_right 0.340 / left 0.307 /
  right 0.307 / up_left 0.364 / up_right 0.364 / up 0.445`（宽/高）。修前是
  `down_left/down_right 0.383`（那是**只转了 ~30°** 的正面 3/4）。
- **计费小结**：转圈视频 0 次（复用），行走视频 5 次，静图 0 次（截帧免费）。
- 规则与实测表见 [`ASSET-PIPELINE.md`](ASSET-PIPELINE.md)「转圈截帧重切」，约定见 `AGENTS.md` 规则 46。
- **取证**：`.evidence/scripts/verify-mail-255-turn-recut.mjs`（`TAG=before|after`，真 Chromium 390×844，
  8 方向 × 站 1 + 走 10 帧 + 前斜向特写），拼图 `.evidence/scripts/compose-mail-255.py`，
  产物 `.evidence/email/255/`。

## 24. 战斗失败 BGM《驱逐》（2026-12-12，邮件 uid=257）

- 用户原话：「战斗中被怪物击败，触发失败结算，弹出失败结算窗口，只有10%的经验。失败结算也生成一个失败音乐，
  名为《驱逐》，电子乐风格，绝境中带着希望。」
- 文件：`public/assets/audio/bgm/ch01_defeat.mp3`（**52.0s / 833,036 B**，MP3 128 kbps / 44.1 kHz 立体声；
  实测 **−16.1 LUFS / TP −5.1 dBTP**）。可循环，不写场景绑定（见 `docs/AUDIO-BGM.md` §3.0.3）。
- 出处：**游戏素材大师 · 音乐生成（Suno `chirp-v6`，纯音乐 `mode: prompt`）**
  - 任务 `amxjqivsi660151`；采用歌曲 `06a54100-3c45-44d7-aa0d-ca3ca53ba703`
    （Suno 标题《Rising Through Ash》，原始 **163.2s**）；
  - 编辑版本 `vmxjqkadjbd897`：**截取 44–96s（52.0s）→ 淡入 0.4s / 淡出 0.6s → `loudnorm I=-16`** → MP3 128 kbps；
  - 备选曲 `992dba8c-b0e9-4180-9e1b-6307c49f53b8`（168.0s，未采用）。
- 原始件：`assets-src/audio/ch01_defeat_source.mp3`（163.2s 母曲，3.9 MB，留档、不进包）。
  2026-12-12 曾因单次 push 载荷超过代理能承受的大小（GitHub 回 408）而临时移出 git，
  网络恢复后已重新入库；成品是 `public/assets/audio/bgm/ch01_defeat.mp3`（52.0s）。
- 生成提示词（完整）：

  ```text
  Instrumental, no vocals. Dark cinematic electronic, despair with a glimmer of hope.
  100 BPM, pulsing analog synth bass, airy evolving pad, sparse bell-like piano motif,
  soft heartbeat kick, distant percussion. Minor-key harmony with a slowly rising hopeful
  melody, tense but resilient, not tragic. Modern clean production. Short, loopable,
  no long intro, no final cadence.
  ```

- 用途：战斗**判定战败那一刻**停战斗曲、播本曲，随后弹失败结算卡；回御膳房 / 重开战斗 / 回标题时
  由下一个场景的 `enterScene` 交叉淡出收掉。资源在 `battle.common`（`audio.bgm.ch01_defeat`，`required:false`）。
- 复核：上架前按谱乐 AI / Suno 条款复核，商店页注明「AI 生成音乐」。

## 25. 线性图标集（2026-12-12，程序绘制）

- 文件：`public/assets/img/core/icon_{save,load,settings,volume,credits,back,interact,backstab,sneak,map,attack,move,guard,item,wait}.png`（15 枚，合计约 45 KB）
- key：`img.ui.icon.<name>`（唯一真值 `UI_ICON_KEYS`，`src/assets/keys.ts`）；bundle `core`（常驻）；全部 `required: false`
- 来源：本仓库脚本 `python3 tools/make-avm-icons.py`（Pillow，4× 超采样后 Lanczos 缩回 96×96），**不走 AI**，可复现
- 规格：96×96 RGBA、纯白 #F2EFE6 线条/图形、透明底、四周留 8px、线宽 6px、**圆头端点与转角**；
  透明像素的 RGB 预填成线条色（Lanczos 不预乘 alpha，RGB 恒定才不会在边缘留暗边）
- 审阅拼图：`.evidence/beautify/base/icons-sheet.png`（深色底 #05060A，每格 96px 原尺寸 + 32px 缩小对照）
- 设计取舍（看图后改过一轮）：
  - `settings`：第一版「中心环 + 八根放射短线」缩到 32px 像太阳 → 改成一条连续的梯形齿描边 + 中心孔；
  - `credits`：第一版「上下两根轴 + 矩形」像「目」字框 → 改成 24 网格经典卷轴图标按 3.8 倍放大（右上 / 右下 / 左下三处卷边）；
  - `sneak`：描边脚印缩到 32px 像数字 8 → 改成实心脚掌 + 实心脚跟，留一道足弓空隙。
- 用法：运行时 `setTint` 染色、LINEAR 采样、按 26–40 设计 px 显示（与 `tools/make-ui-icons.py` 的播放图标同一套）。

### D05a 手机线性图标补齐（2026-12-15）

沿用 §25 的本仓库脚本与颜色、透明底和 96×96 输出。`public/assets/img/core/icon_{thrust,life,speed,dodge,crit,will,buff}.png` 分别为穿透菱形、心形、闪电、双折线、放射星、意志晶体与向上双箭头。`icon_backstab.png` 和 `icon_attack.png` 改为大轮廓短刃和实心交叉双剑。小图在超采样画布扩张 1 设计像素的 alpha，线宽约 8px。盾形沿用 `icon_guard.png`，物品继续用原物品图，锁定标由场景 Graphics 画四角与圆心。均为项目内程序几何图形，无外部素材、生成任务或新增许可。22 枚合计 75,403 字节。

## 26. 正式 logo 徽记（2026-12-12，AI 生成）

- 文件：`public/assets/img/title/logo_mark.png`（512×512 RGBA 透明底，**258,557 B**）；key `img.title.logo`（`title` bundle）。
  路径 / 文件名 / key 都没变，替换掉原来的 Pillow 几何占位。
- 来源：游戏素材大师 · 图片生成（火山方舟 `doubao-seedream-5-5-261028`，`keyBackdrop=transparent` 原生 Alpha，
  `keying.enabled=false`、`watermark:false`、1024×1024、auto 审核）
- 任务：`imxjxvdt2f955b4`（avm-logo-mark-512），**2 个候选，采用第 1 张**（`out/img-00.png`）。
  第 2 张裂纹铺满整个圆章、缩到 64px 会糊成一团，弃用。原始件：`~/.dsh/game-material-master/image-jobs/imxjxvdt2f955b4/`。
- 提示词（完整）：

  ```text
  游戏徽记 logo，纯图形、无文字。墨黑（#05060A）圆形印章为底，外圈一道细鎏金（#D8B76A）描边；圆章正中是一道自上而下的纯白裂隙，裂隙里插着一把纯白短匕首（刃尖朝下、造型极简）；圆章底部边缘有一颗猩红（#C0392B）发光小圆点。国风 HD-2D 像素艺术，16-bit 像素 + 电影光效，硬边像素、造型极简、对称、干净克制，缩小到 64 像素仍清晰可辨。主体是完整的圆章，居中占画面 85%，背景必须完全透明（PNG alpha 通道），不要绿幕、不要纯色底、不要投影、不要渐变背景。不要文字、不要水印、不要圆章以外的边框。
  ```

- 后期（Pillow，命令行内联脚本，未抠像、未改色）：
  1. 按 `alpha > 200` 求实心圆盘包围盒（直径 801px、圆心 (515, 522.5)）；
  2. 以圆心为中心裁正方形 → 预乘 alpha（`RGBa`）Lanczos 缩到 512×512，圆盘直径 468px（与旧占位一致，四周留约 20px）；
  3. PNG `optimize=True`。
- 验收：`.evidence/beautify/base/logo-check.png`（墨黑底 / 品红底查白边 / 64px 放大 4 倍）——
  品红底上只有深色边缘、**没有白边**；64px 下圆章、金边、裂隙匕首、红点都认得出。
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」。

## 27. 卡片插画：被发现了 / 养心殿待续（2026-12-12，AI 生成）

- 文件：`public/assets/img/core/card_kitchen_fail.webp`（**39,088 B**）、`public/assets/img/core/card_kitchen_end.webp`（**61,820 B**）；
  720×360（2:1）WebP 带 alpha，主体压在中央 60%、四周透明、无文字
- key：`img.ui.card.kitchenFail` / `img.ui.card.kitchenEnd`（唯一真值 `UI_CARD_KEYS`）；bundle `core`（常驻）；`required: false`
- 来源：与 §26 同一后端（火山方舟 `doubao-seedream-5-5-261028`，`keyBackdrop=transparent` 原生 Alpha，
  `keying.enabled=false`、`watermark:false`、1536×768、2 张/次、auto 审核）
- 任务（**每个任务 2 个候选，均采用第 1 张**）：
  - `imxjxvdtd0fe082`（avm-card-kitchen-fail-720x360）→ `card_kitchen_fail.webp`；第 2 张机位更近但火把抢在前景、眼睛太隐，弃用
  - `imxjxvdtl520084`（avm-card-kitchen-end-720x360）→ `card_kitchen_end.webp`；第 2 张云雾太多、画面更乱，弃用
  - 原始件：`~/.dsh/game-material-master/image-jobs/<jobId>/out/img-0{0,1}.png`
- 提示词（完整）：

  ```text
  国风 HD-2D 像素艺术，16-bit 像素 + 电影光效，横向 2:1 宽幅插画，透明背景（PNG alpha 通道），主体集中在画面中央 60%，四周完全透明留白，无文字、无水印。画面：深夜漆黑的宫墙走廊，墨黑（#05060A）与暗红（#C0392B）两色为主；一支火把的暖光从左侧扫过斑驳的宫墙与廊柱，照出一个僵在原地不动的背影（深色短打刺客装束、背对观众、肩膀绷紧），背影右侧的黑暗里有一双警觉发亮的眼睛（只露出眼睛，冷白高光）。光影强烈，边缘用暗红色光晕收边，画面外轮廓自然消隐到透明。不要文字、不要水印、不要边框。
  ```

  ```text
  国风 HD-2D 像素艺术，16-bit 像素 + 电影光效，横向 2:1 宽幅插画，透明背景（PNG alpha 通道），主体集中在画面中央 60%，四周完全透明留白，无文字、无水印。画面：清晨，远处是宫殿与宫门的剪影（层层屋檐、宫门半掩），鎏金（#D8B76A）晨光从宫门方向透出、洒在墨黑（#05060A）的宫道上；一个提着食盒的背影（深色短打、低头、步子很小）正沿着长长的宫道走向宫门，脚下拖出细长的影子。暖金与墨黑两色为主，边缘用金色晨雾收边，画面外轮廓自然消隐到透明。不要文字、不要水印、不要边框。
  ```

- 后期（Pillow，命令行内联脚本，两个文件同一套；未改色）：
  1. 椭圆羽化遮罩：`d` = 归一化椭圆距离（半轴 = 画布半宽 / 半高），`m = smoothstep(clip((1 − d) / 0.38, 0, 1))`，`alpha *= m`
     —— 不透明核心约 468×234（画布中央 65%），到画布边缘归零；
  2. 预乘 alpha（`RGBa`）Lanczos 缩到 720×360 → `alpha < 6` 归零（不让 WebP 存脏边）；
  3. WebP `quality=90, method=6`。
- 验收：`.evidence/beautify/base/card_kitchen_fail-check.png`、`card_kitchen_end-check.png`（墨黑底 + 品红底）——
  四周透明、羽化边缘**没有白边**；墨黑底上边缘自然消隐。
- 计费：本次共 3 个任务 × 2 张 = **6 次生图**，无重跑、无失败（插件未暴露具体金额）。
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」。

### C05 存档缩略图（2026-12-15）

`public/assets/img/core/save_dorm.webp`、`save_kitchen.webp` 分别裁自仓内寝室 `dorm_q.png`、御膳房 `kitchen.webp`。沿用两张地图的素材来源和授权，未新增生成任务。裁切坐标和编码见 [资源规范](RESOURCE-SPEC.md#c05-存档地图缩略图)。

### D05b 周全角色档案（2026-12-15）

游戏素材大师 image 任务 `imxnybvpn99b67d`，`doubao-seedream-5-5-261028`，参考仓内 `public/assets/img/character/ch01/portrait_zhou_neutral.png`。仅一次 `runImageJob(count=1)`，取 `out/img-00.png`，1280×1600 原生 RGBA，自动审核模式下已验收。沿用同一人物、蓝白校服和赛璐璐画风，改为双臂交叠的档案构图。Pillow 裁框 `(152,-20,1192,1280)`（头顶补透明留白），等比 LANCZOS 到 448×560、WebP q94，存为 `public/assets/img/ui/avatar/zhou_profile.webp`。原头像和剧情立绘继续独立使用。

菜单书签、卷宗轴头方印、小白电子眼与扫描框、梦域微光及战斗折角均由项目程序绘制，无新增外部素材。

### D08 御膳房失败分镜（2026-12-15）

- 交付物是仓内原画的离线合成。游戏素材大师 image 任务 `imxo057t5c88f93` 以本项目人物和旧卡为参考，按两列六行请求一张分镜。首次和仅重试该失败图均返回火山方舟 HTTP 429，产出 0 张，交付物没有使用该任务的生成内容。
- 人物取 `public/assets/img/character/ch01/` 中的 `portrait_zhou_shocked.png`（`imwvhnl9x52e20a`）、`kitchen/portrait_laoken.png`（`imwvhnlbide10ea`）、`kitchen/portrait_laomai.png`（`imwvhnlbd29006a`）与周全、老肯、御厨、太监、禁军已有方向图。帮厨随地图共用御厨造型，改用斜角和菜篮。应答泡 `reply.png` 来自 `imvwau1iv631020`，旧失败图 `imxjxvdtd0fe082` 继续用于预览和缺图回退。
- 场景取 D03 `map/ch01/kitchen.webp` 与 `assets-src/map/ch01/kitchen-map/raw/` 的 `gate`、`haystack`、`cabinet`、`basket`、`stove`。`python3 tools/compose-kitchen-failures.py` 用 Pillow 等比取景、镜面分割、绘制发光裂纹与折射碎片、羽化透明边缘，输出 12 张 720×360 WebP q84。无新增外部素材、文案、字体或游戏运行时绘图。

## 28. UI · 心图素材（2026-12-16，AI 生成）

- 文件（`public/assets/img/core/`，11 个，合计 **599,216 B**；全部 `required: false`）：
  - `heart_sky.webp` 1232×1120（11:10，对应 616×560 设计 px），49,688 B
  - `heart_core.png` 256×256 RGBA，84,769 B
  - `heart_virtue_{kind,brave,loyal,humble,reason,diligent,temper}.png` 各 256×256 RGBA（64,541 / 47,608 / 59,897 / 42,041 / 76,113 / 35,501 / 50,176 B）
  - `fragment_gem.png` 256×256 RGBA，49,952 B；`icon_pofu.png` 256×256 RGBA，38,930 B
- key：`GROWTH_UI_ASSET_KEYS`（`src/assets/keys.ts`：`img.ui.heart.sky` / `img.ui.heart.core` / `img.ui.heart.virtue.<key>` / `img.ui.fragment.gem` / `img.ui.icon.pofu`）；
  bundle `core`（常驻）。规格与显示尺寸见 [资源规范](RESOURCE-SPEC.md#22-养成系统心图-ui-素材2026-12-16ai-生成)。
- 来源：游戏素材大师 · 图片生成（火山方舟 `doubao-seedream-5-5-261028`，`keyBackdrop=transparent` 原生 Alpha，
  `keying.enabled=false`、`watermark:false`、auto 审核、每个任务 `count:1`）。插件未返回金额，按账号账单为准。
- 设置：图标 **1024×1024**、星盘背景 **2048×2048**，`sizeMode: custom`、`watermark: false`。
- 任务（**共 15 个任务 = 15 次生图，0 次失败**；每个任务只出 1 张，重跑见下）：
  - `imxpv82kl47d4eb` AVM G01 心图星盘背景 → `heart_sky.webp`
  - `imxpv8pond37614` AVM G02 心图核心徽记 → `heart_core.png`
  - `imxpv8y715e14c6` AVM G03 心图品格-仁义 → `heart_virtue_kind.png`
  - `imxpva33sf4ae26` AVM G04 心图品格-勇敢 → `heart_virtue_brave.png`
  - `imxpva341c4afa8` AVM G05 心图品格-忠诚 → `heart_virtue_loyal.png`
  - `imxpva34ee36c95` AVM G07 心图品格-理性 → `heart_virtue_reason.png`
  - `imxpva6aw298614` AVM G09 心图品格-节制 → `heart_virtue_temper.png`
  - `imxpva6b309a6d6` AVM G10 碎片宝石 → `fragment_gem.png`
  - `imxpvd0hj1a555d` AVM G12 心图品格-勤奋（重跑）→ `heart_virtue_diligent.png`
  - `imxpvd0hrd3b7f9` AVM G13 技能图标-破釜突刺（重跑）→ `icon_pofu.png`
  - `imxpverjl267271` AVM G15 心图品格-谦逊（重跑 2）→ `heart_virtue_humble.png`
  - 弃用（原始件仍在 `~/.dsh/game-material-master/image-jobs/<jobId>/out/`）：
    `imxpva3471a6159`（G06 谦逊首版：麦穗直立，没画出「向下低垂」）、
    `imxpva6aoaba549`（G08 勤奋首版：锤头变成一大块白色实心圆角矩形，缩到 48px 读成白团）、
    `imxpva6b974297a`（G11 破釜首版：20.8% 半透明灰色柔光雾，深色底上是一团灰烟）、
    `imxpvd0hx383d32`（G14 谦逊 v2：金色麦穗后面多出一层偏移的白色轮廓，缩到 48px 像重影）。
- 原始件（保真，随仓库保存）：`assets-src/ui/heart/raw/{heart_sky,heart_core,virtue_<key>,fragment_gem,icon_pofu}.png`。
- 提示词（完整，逐个）：

  ```text
  极暗的深空星盘背景图，墨蓝黑色夜空，中央一片非常淡的靛蓝与暗金星云微光，稀疏细小的金色星尘，极淡的弧形轨迹暗纹，中心区域留空且最暗，四周暗角，没有任何人物、图标、文字、数字、边框或 UI 元素，扁平 2D 游戏界面背景，柔和细腻不抢前景，1:1
  ```

  ```text
  游戏 UI 徽记：一枚发光的『本心』星盘核心，中心是明亮菱形的星核，外面环绕细金圆环和七段对称的莲瓣与星弧，黄金与冷白双色，细线加柔和光晕，2D 扁平线性风格，透明背景 alpha，无文字无数字无边框无水印，居中占画面 78%
  ```

  ```text
  游戏 UI 线性徽记图标：双手托起一颗心，象征仁义，纯白与暖金单色，线条均匀圆头，对称简洁，2D 扁平矢量风格，透明背景 alpha，无文字无数字无字母无边框无水印，图标居中占画面约 72%，适合深色界面。
  ```

  ```text
  游戏 UI 线性徽记图标：一柄向上直立的短剑，剑身缠绕向上火焰，象征勇敢，纯白与暖金单色，线条均匀圆头，对称简洁，2D 扁平矢量风格，透明背景 alpha，无文字无数字无字母无边框无水印，图标居中占画面约 72%，适合深色界面。
  ```

  ```text
  游戏 UI 线性徽记图标：一面厚重盾牌中央嵌一颗四芒星，象征忠诚，纯白与暖金单色，线条均匀圆头，对称简洁，2D 扁平矢量风格，透明背景 alpha，无文字无数字无字母无边框无水印，图标居中占画面约 72%，适合深色界面。
  ```

  ```text
  游戏 UI 线性徽记图标：一枚圆环中悬浮多面菱形晶石与星盘指针，象征理性，纯白与暖金单色，线条均匀圆头，对称简洁，2D 扁平矢量风格，透明背景 alpha，无文字无数字无字母无边框无水印，图标居中占画面约 72%，适合深色界面。
  ```

  ```text
  游戏 UI 线性徽记图标：一架对称的天平，象征节制，纯白与暖金单色，线条均匀圆头，对称简洁，2D 扁平矢量风格，透明背景 alpha，无文字无数字无字母无边框无水印，图标居中占画面约 72%，适合深色界面。
  ```

  ```text
  游戏 UI 线性徽记图标：一枚多面切割的菱形晶石宝石，内部有细碎切面线条，象征梦域碎片，纯白与暖金单色，线条均匀圆头，对称简洁，2D 扁平矢量风格，透明背景 alpha，无文字无数字无字母无边框无水印，图标居中占画面约 72%，适合深色界面。
  ```

  ```text
  游戏 UI 线性徽记图标：一把铁锤与半枚齿轮交叠，象征勤奋；锤子是简洁的长柄加梯形锤头，齿轮只露出上半圈齿，构图居中对称；只用金色描边、内部留空透明，不要白色填充块；线条均匀、圆头端点，纯白与暖金单色，2D 扁平矢量风格，透明背景 alpha，无投影无灰色雾，无文字无数字无字母无边框无水印，图标居中占画面约 72%，适合深色界面。
  ```

  ```text
  游戏 UI 线性图标：一柄刀刃朝右上突刺的匕首，匕首后方是破风放射线，刃尖前方有一颗四芒闪光星，象征破釜突刺；纯白与暖金单色线稿，线条均匀圆头，简洁有力，2D 扁平矢量风格，透明背景 alpha；不要灰色柔光雾、不要投影、不要浅色背景块；无文字无数字无字母无边框无水印，图标居中占画面约 72%，适合深色界面。
  ```

  ```text
  游戏 UI 线性徽记图标：一枝弯垂的麦穗，穗头自然向下低垂，穗子垂向右下方，茎秆弯成柔和弧线，象征谦逊；整幅只用暖金单色线条，线条均匀圆头，不填色；不要白色线条、不要白色描边、不要双重轮廓、不要灰色草稿线、不要投影、不要背景块；2D 扁平矢量风格，透明背景 alpha，无文字无数字无字母无边框无水印，图标居中占画面约 72%，适合深色界面。
  ```

- 后期（`python3 tools/make-heart-art.py`，Pillow，本地免费，可复跑）：
  1. 图标：取 alpha 非零包围盒（阈值 8/255）→ 居中补成正方形（内容占 84%，四周各留 8%）→
     透明像素 RGB 预填暖白 #FFFAEE（Lanczos 不预乘 alpha，RGB 恒定才不会留暗边）→ Lanczos 到 256×256 → PNG `optimize=True`；
  2. 星盘背景：原生 alpha 的透明边先合成到墨黑 #05060A → 居中裁 11:10（源 2048×2048 取
     `(0, 93, 2048, 1862)`）→ Lanczos 到 1232×1120 → 中心区（中间 50% 方框）平均亮度 28.9 高于 26/255，
     整体乘 0.90 压到 **25.9** → WebP `quality=88, method=6`；
  3. 拼图 `.evidence/growth/art/contact-sheet.png`：深色底按游戏内显示尺寸排版（品格 48 / 核心 104 / 宝石 36 / 技能 44
     + 星盘背景 616×560 缩略），用于肉眼核对七个品格在 48px 下彼此可区分、深色底上无白边。
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」。

## 29. 御膳房道具：麦乐鸡 / 可乐 / 木质鎏金开闭箱（2026-12-19，AI 生成）

- 来源：游戏素材大师 · 图片生成（火山方舟 `doubao-seedream-5-5-261028`，`keyBackdrop=transparent` 原生 Alpha，
  `keying.enabled=false`、`watermark:false`、`sizeMode:custom`、`size:2048x2048`、`count:1`）。
- 任务：`imxtty6991f4519`（**1 个任务 / 1 次生图 / 1 次计费**，无重跑）。四件道具**同图一次出**，
  2×2 四宫格：左上闭箱、右上同一只箱子的开盖态、左下麦乐鸡、右下冰可乐；四格互不接触、背景全透明。
- 提示词（完整）：

  ```text
  游戏道具图标集，严格 2×2 四宫格，每格只放一件物品，四格等大、行列对齐，背景完全透明（原生 alpha），没有网格线、没有分割线、没有文字、没有数字、没有品牌 logo、没有边框、没有桌面、没有地面和投影底座。统一风格：国风幻想 + 写实质感厚涂游戏图标，深棕墨色木料配鎏金铜饰，暖金色边缘光，光源来自左上方，物件为正面微俯的 3/4 视角，每格内容居中、约占该格 78%，四周留白且四件物品互不接触、绝不跨格重叠。左上格：一只中式木质鎏金开闭箱（食盒），方形深棕木箱，箱盖闭合，四角包鎏金铜片，正面中央有鎏金锁扣与回纹装饰，箱底带矮脚。右上格：与左上格完全同一只箱子、同一尺寸同一角度，箱盖向上翻开立起，箱内铺暗红锦缎衬里，箱内为空，箱盖内侧可见鎏金纹饰，锁扣打开。左下格：一份金黄酥脆的炸鸡块（麦乐鸡），五六块不规则金色鸡块堆在折开的红金配色纸盒里，盒边露出一角甜酸酱小盒。右下格：一杯冰可乐，红金配色纸质饮料杯，带杯盖和吸管，杯壁凝结水珠，杯身只有抽象金色纹样。不要任何文字、不要麦当劳 M 标志、不要真实品牌包装。
  ```

- 产物（道具，已登记）：
  - `public/assets/img/ui/items/nuggets.png` / `cola.png`：256×256 RGBA，75,391 / 44,282 B → key
    `img.item.nuggets` / `img.item.cola`（`RPG_UI_ASSET_KEYS.item`，此前已登记，本次补文件）；
  - `public/assets/img/ui/items/tiles/nuggets.png` / `cola.png`：256×256 RGBA，52,286 / 30,544 B → key
    `img.item.tile.nuggets` / `img.item.tile.cola`（本次新增，`RPG_UI_ASSET_KEYS.itemTile`）；
  - 四个 key 都进 `core` bundle（`required:false`），`core` 实测 1743 KB / 预算 2048 KB；
    `pnpm assets:scan` + `pnpm assets:check` 通过（371 key / 371 url）。
- 产物（木质鎏金开闭箱）：
  - `public/assets/img/ui/ch01/kitchen/chest_closed.png` / `chest_open.png`：**96×100 RGBA**，13,348 / 15,422 B；
    可见主体宽 88（bbox x 4–92）、底边对齐留 2（bbox 底 98），游戏内按 1:1 使用，不再缩放。
    闭箱内容高 72（y 26–98）、开盖内容高 91（y 7–98），两张同一只箱子、同一光源。
- 后期（本地 Pillow，免费）：
  1. 四宫格按 1024 四等切成四张，按 alpha 包围盒裁掉透明边；
  2. 道具图标：等比把最长边缩到 220 → 居中贴进 256×256（Lanczos，`optimize=True`）；
  3. 道具槽：沿用 2026-12-01 的槽样式重绘（256×256、槽体 236×236 圆角 14、填充 #0D111A alpha 235、
     3px 金线 #6B5A36），内容等比缩到 180 后居中；
  4. 箱子：从四宫格取闭箱 / 开盖两格，等比缩到主体宽 88，画布 96×100、水平居中、底边压在 y=98。
- 证据/原始件：原始四宫格 `2048×2048` 原生 Alpha 存 `.evidence/props-4grid-2026-12-19/source-4grid.webp`；
  完整原图仍在 `~/.dsh/game-material-master/image-jobs/imxtty6991f4519/out/img-00.png`。

## 30. 慈宁宫宫苑美术·首版（历史，2026-12-19，程序绘制，无 AI 生成、无付费生成）

> 历史首版记录；现行来源、烘焙/独立口径见 §33。

- 来源方式：**本地 Pillow 程序化像素画 + 合成，未调用游戏素材大师、未调用任何付费/AI 生成、未删除既有素材**。固定 seed（20261219 等，见脚本），同源可完全复现。
- 脚本：
  - `tools/cining_art.py` 绘制地砖、旧砖、花径、台基、廊下、草土、门槛、池水、波纹、荷叶、落瓣、池岸、断桥残桩、朱墙金琉璃檐、海棠（盛花和枯枝共用树形）、牡丹丛、假山、半截檐、石灯、残碑、芦苇、盆栽和红绸结。
  - `tools/compose-cining-map.py`：读 C1 `src/map/rooms/ch01-cining.ts`（`CINING_ROOM_ASCII`、`CINING_TERRAIN`、`CINING_TREES`、`CINING_GATES`、`CINING_POINTS`、`CINING_ZONES`、`CINING_PROPS`、`CINING_WATERWORKS`），生成 8 块 1152×864 底图、南池倒影 912×528、北池倒影两态 432×288、红绸 4 帧 36×34、`core` 存档缩略图 96×96，并写 `src/world/cining-map.gen.ts`。所有 webp 为临时文件 + `os.replace` 原子写。**（历史：北池两态倒影于 2026-12-20 邮件 260-B 已删，见 §39；南池倒影保留。）**
  - `tools/compose-cining-battle.py`：720×1280 庭院战斗舞台（中央 x∈[80,640] y∈[380,940] 硬净空；无人物/点位圈/文字）。
- 输出与 key 见 [RESOURCE-SPEC C06](RESOURCE-SPEC.md) 当前「慈宁宫宫苑美术」条目。
- 版权/授权：以上全部为本仓库内程序生成的原创位图，不含第三方图片、字体或模型输出；使用 Pillow（HPND 许可证，已为项目现有工具依赖）。
- 证据（`.evidence/cining/C6/`）：`map-full-preview.png`、`map-pond-reflection.png`、`north-reflection-half-vs-whole.png`、`battle-court-plate.png`、真实场景 `shot-01-south-entrance.png` … `shot-08-north-exit.png`、`shot-07b-north-pool-half.png`、`garden-run-report.json`、`capture-garden.mjs`。
- 验证：`test/cining-garden.test.ts`（16）+ `test/cining-garden-north.test.ts`（7）通过；`pnpm assets:check` 通过（390 key / 390 url）。

## 31. 金吾卫走帧比例修复（2026-12-19，零生成重抽）

慈宁宫截图里变瘦的金吾卫是背刺善变后的玩家替身（`CiningDisguiseBody`），与巡逻/金吾卫敌人、战斗静态共用 `KITCHEN_CAST.guard`。旧 `normalize-walk-sheet.py` 把含跨步腿/甩臂/红缨的行走 bbox 宽中位数拉成静态 bbox 宽，头肩带反被压瘦：`left/right` 67 vs 静态 86（×0.779），`down_left/down_right` 73 vs 93（×0.785）。本次**未调用游戏素材大师生成、无新 job**，只用既有本地 v2 项目 `pmvx6m43lfd5e4a`（`videos/right.mp4`、`videos/downRight.mp4`；2026-11-01 门卫大头版重出项目，见 `docs/PLAYTEST-CH01-KITCHEN.md` §15.7–15.8）与 `tools/rebuild-guard-walk.py --apply` 重抽：保留 3:4 比例解码（`scale=768:-2`）→ 绿度软键/despill → 按步态周期取 20 帧（`right` f37+33 closure 3.298、`down_right` f23+31 closure 2.749）→ 整向统一缩到静态身高 371、脚底 394，并用刚性头肩带 `body_width`（内容上 5%–30% 行宽中位数，alpha>128）对齐横向。`right` raw 87 → 静态 86，整向系数 ×0.9885；`down_right` raw 91 → 静态 93，理想 ×1.022 受 192 帧宽留白约束整向钳到 ×1.0053（不逐帧）。`left`/`down_left` 分别是新 `right`/`down_right` 的 20 帧逐帧镜像。
- 成品仍为 `guard_walk_{right,left,down_right,down_left}.webp`（20×192×400 = 3840×400，WebP q92）；另四向 sheet 与 8 张静态 PNG 未动。当前 `rebuild-guard-walk.py --check` 实测：`right/left` 走帧头肩带 86 = 静态 86（widthRatio 1.000），身高 371（367–377），留白 3px；`down_right/down_left` 92 vs 93（0.9892），身高 371（365–376），留白 2px；四向脚底全 394，三对镜像翻转后 alpha 平均差 0.0，零违规（仅余 `down/up/up_left/up_right` 的旧身高预警，由 `walkHeightByDir` 等比补偿）。
- 护栏/工具：`tools/rebuild-guard-walk.py`（`--check` 只读已入库素材、`--self-test` 负例、`--apply` 仅维护者本机需 raw+ffmpeg）、`tools/walk_sheet_common.py`（量法/阈值唯一源）、`tools/repair-kitchen-walk-assets.py --check`（五角色全量：widthRatio 0.88–1.25、torsoRatio 0.76–1.45、逐帧体宽 0.86–1.25、脚底 394±2 均为 violation）；测试 `test/kitchen-guard-proportions.test.ts`、`test/kitchen-walk-assets.test.ts`。证据：`.evidence/cining-polish/guard/rebuild-apply.json`、`rebuild-check.json`、`guard-selftest.json`；流程细节见 `docs/ASSET-PIPELINE.md`「金吾卫走帧侧向压扁」。

## 32. 两关共用像素宝箱四态与开盖单图集（2026-12-19，AI 生成 + 本地后处理）

- 来源：游戏素材大师 · 图片生成（Seedream 5.5 `doubao-seedream-5-5-261028`，原生透明 Alpha，2048×2048，`count:1`，`keying.enabled=false`、`watermark:false`）；**1 个任务 / 1 张图 / 1 次计费**，任务 `imxub4pz70d70b7`（「AVM 慈宁宫国风像素宝箱四态」）：严格 2×2 四格、同一只宫廷木箱同机位/同光源，左上闭箱、右上约 30°、左下约 70°、右下约 100° 全开露暗红锦缎内胆，国风 HD-2D 像素，无文字/地面/阴影/奖品（完整提示词见该 job 的 `job.json`）。
- 入库源图与离线后处理：源图为 **`assets-src/ui/ch01/chest/chest_4grid.webp`**（实际 WebP 编码，2048×2048 RGBA，2,096,650 B，SHA-256 `18c58a19…826870b88`；由获批 job 原图无损转码、逐像素一致，唯一真值，不再从 `.evidence` 或主目录取源图）。`tools/compose-chest-assets.py` 只依赖本地 Pillow（HPND）、NumPy（BSD-3-Clause）与 **opencv-python-headless（Apache-2.0，新增依赖）**，不访问网络、不调用生成、不读取主目录或 `.evidence` 源图；流程为四等分、左上/左下镜像及最大 alpha 连通域清理 → SIFT/RANSAC 对齐右下全开帧并脚底平移 → Farneback 单侧光流跨四关键帧生成 11 逻辑帧（箱身 `y≥590` 锁定）→ 56×56 美术像素、硬 alpha、k-means 44 色、2× 最近邻为 112×112。
- 产物与证据：**开盖中间帧只存单图集，不是 11 张独立文件**——`public/assets/img/ui/ch01/chest/chest_open_sheet.png`（1008×112＝9×112 格 `f01..f09`，33,642 B），第 0/10 帧复用 `public/assets/img/ui/ch01/kitchen/chest_closed.png` / `chest_open.png`（各 112×112，3,196 / 4,120 B）；同目录另有 `chest_liner_glow.png`（112×112）、`chest_glow.png`（128×128）、`chest_badge.png`（96×96）三张表现件。6 个 key 归 `CH01_KITCHEN_ASSET_KEYS.chest`（`ch01.kitchen`），慈宁宫依赖复用。本地验收输出目录 `.evidence/cining-polish/chest/` 仅存验收产物（非源图）：`manifest.json` 的源图路径/字节/哈希与入库文件一致，另有四态与 11 帧接触表及两关实机截图/GIF；定向宝箱表现、奖励与世界层测试全部通过。本项替代 §29 的 96×100 两态旧箱皮（§29 保留为首版道具来源），运行时规范见 `docs/RESOURCE-SPEC.md`。

## 33. 慈宁宫地景与立物（2026-12-19，Seedream 5.5 2K 三图 + Pillow 合成；不含石狮）

- 来源：Seedream 5.5 2048×2048 各 1 图：B 主景 `imxublcu3c851eb`（海棠盛/枯、牡丹主景、叠石）、C 水岸小景 `imxudhdbg980c57`（4×4 透明小品）、A 材质 `imxudh4o2ad6b81`（仅底排 5 块材质）。`tools/slice-cining-materials.py` 从本地 job 原图切出 `assets-src/cining-polish/slices/` 16 张（14 张运行时立物 + lotus/petals 2 张仅供烘焙）；A 的 5 张 `mat-*.png` 只作参考存 `.evidence/cining-polish/garden/assets-src/mat-swatches/`，生成器不读、不入库，人物分镜不用。
- 烘焙/独立：`tools/compose-cining-map.py` 只读上述切片。独立立物 `CINING_MAP_STANDEES` 实摆 70 处/14 种（B 4：海棠盛/枯、牡丹主景、叠石；C 10：宫灯、残碑、半檐、绿篱横段、玉簪、白石栏板、望柱、芦苇、粉/白牡丹），另 4 项未用切片已移除；8 块底图仍由 `cining_art.py` 程序画，lotus/petals 烘入底图，B 海棠另烘南池倒影（**历史：北池倒影两态 2026-12-20 邮件 260-B 已删，见 §39**）。**2026-12-19 晚视觉复审后为 57 处/13 种（半截檐 eave 已删除，见 §35）；2026-12-20 邮件 258 再删残碑、牡丹切片缩到 0.55 并加密，见 §37；同日邮件 259 再删东院白石栏/望柱，实摆 84 处/10 种，见 §38。**
- 更新/复验：改材依次跑 `python3 tools/slice-cining-materials.py` → `python3 tools/compose-cining-map.py` → `pnpm assets:scan && pnpm assets:check`。
- **2026-12-20 邮件 272 重新切片（零 AI 计费）**：B 主景海棠两株（盛花 `tree-bloom`、枯枝 `tree-bare`）原图本来完整（alpha>16 bbox：左上格 x 56..967 / y 99..950，右上格局部 x 60..959 / y 110..945），旧切片窗口宽 940 右界 936/894 把右侧花枝裁掉。`tools/slice-cining-materials.py` 按真实根脚中心（460 / 452）+ 完整 bbox 宽窗 1080 重切，纵向沿用基线 y 82..938 / 92..938；输出切片 384×304 / 388×304，运行时 webp（q92）56,204 B / 54,306 B，最右 alpha>16 余量 11 / 12 px、完全透明列 9 / 9。`--check` / `--selftest` 只读核对源图 alpha 逐像素一致、右缘透明余量与旧窗口判红。`compose-cining-map.py` 重跑后仅两株树立物 w/h（768×608 / 776×608）与探针更新，底图树影/落瓣/红绸/地形字节不变；详见 `docs/CINING-VISUAL-REVIEW.md` §15 与 `docs/CINING-IMPLEMENTATION.md` §272、证据 `.evidence/email/272/`。前后实测用 `.evidence/cining-polish/garden/capture-evidence.mjs`（390×844、`?stage=scene.ch01.cining&hud=0`，旧 5195/新 5194 同 11 坐标；另测树冠下、陌生叶缘、善变树前/后，NPC 用 `capture-npc.mjs`），产物 `before/after/`、`evidence-report.json`、`npc-occlusion.json`。

## 34. 慈宁宫石狮转向图集（2026-12-19，Seedream 5.5 2K 源图 + 转圈切图）

- 来源：游戏素材大师图片 job `imxubzgpifd6206`（1 张 2048×2048，`doubao-seedream-5-5-261028`，原生 Alpha）；转圈使用项目 `pmxudlj65873e1d`（一段 `videos/turn.mp4`，64 张候选）。`tools/make-cining-lion-turn.py` 取北/东/南/西=23/36/52/8，每步 12 帧、48 帧北起顺时针；切图脚本不调用生成服务，`--check` 只读正式图集。
- 产物：`public/assets/img/map/ch01/cining/lion-turn.webp`（key `img.map.ch01.cining.lionTurn`，归 `ch01.cining`，独立贴图不烘入底图）：**1408×1056、8×6 格、单帧 176×176、48 帧、脚底 y=166**，534,302 B；运行时惰性切 48 个子帧并设 NEAREST，不旋转/缩放整张图；深度 `ciningPropDepth(base.y+12)` 与角色/敌人/宝箱同表，基座/指针/水槽归 C4。
- 实装：`CiningLionTurn` 12 帧/步、420ms/步；四向与连转共用单一时钟，连按只延长目标、不瞬移/反转/跳步，抵达正确方向才通水。显形按 `ciningRevealForCell` 三态（未知隐藏、已探索 `1-ciningFogAlpha`、可见全亮）；当格不可见但玩家 ≤1.85 格、狮位已知且视线无遮挡时按可见（alpha 1）。减弱动效/读档/重入直接落到目标相位、清余程不补播，水纹只留静态指向线。

## 35. 慈宁宫视觉复审与程序美术重绘（2026-12-19 晚，零付费生成）

- 本轮**未调用游戏素材大师或任何付费生成**。全部是本地程序美术与生成脚本调整：`tools/cining_art.py` 删去台基逐砖“回纹”刻花（实机像 `T / 门 / 弓` 符号）并缩小、减淡地面青灰水渍；重跑 `tools/compose-cining-map.py` 重生成 8 张底图与存档缩略图。
- 机关程序美术 `src/world/cining-puzzles-art.ts`：石材改暖汉白玉/青石；`bakeLionBase()`、`CiningGateVisual.drawFrame()`、`CiningWaterways.drawChannels()` 重绘方墩石柱/石门槛、莲瓣八角须弥座、分节暖石槽与八瓣石钵；仍用原有程序纹理 key，不新增第三方素材。
- 立物摆位：8 丛芦苇只保留水内根格（避开桥/门槛）；删除可走草格上的 5 处高花、4 株无花坛支撑的大花与 4 座半截檐立物，共由 70 处变为 57 处（14→13 类）。半截檐先在首轮移到宫墙下沿，用户贴实机图指出仍不自然，随后整体删除 `standees/eave.webp`、`assets-src/cining-polish/slices/eave.png`、`CINING_ASSET_KEYS.map.standees.eave`、bundle 项与切片配置/生成器段落。新增护栏 `test/cining-visual-coherence.test.ts`（含禁止 `eave` 回归的断言）；对照板与实测见 `docs/CINING-VISUAL-REVIEW.md`、`.evidence/cining-visual-review/`。

## 36. BGM《梁上君子 · 变调》（2026-12-19，Suno chirp-v6，定稿候选 B）

- 来源：游戏素材大师 · 音乐生成（Suno `chirp-v6`，纯音乐 custom，`instrumental: true`，`reviewMode: manual`；用户先试听后于 2026-12-19 选定候选 B）。任务 job `amxul0hk93b9677`（「梁上君子 · 变调（宫苑室外探索）」），generation `gmxul0itx0acbb3`；一次提交返回两首：候选 A `2d85b51a-c9f9-4f5a-a8b5-bdb6a6c90441`（174.79s）、**候选 B `73610b96-5ec3-4ca0-803a-d9b32144738b`（174.02s，采用）**。
- 风格：御膳房《梁上君子》的姊妹曲，用作慈宁宫与权力之梦后续室外地图探索 bed。保留拨弦八分走句（脚步）、琵琶短促断奏、木鱼/梆子；五声骨架 G–A–B–D–E（G 宫）整体上翻纯五度到 D–E–F♯–A–B（D 宫），加古筝刮奏、云锣/磬长尾、隔院笛声，庭院开阔混响代替厨房干近声场。变奏曲式 A→A′→B→A″，2:54 完整一曲，首尾能量相近。风格方案与绑定约定见 `docs/AUDIO-BGM.md` §3.0.4。
- prompt（Suno tags）：`instrumental, no vocals, chinese guofeng palace-garden stealth exploration, playful and sly with airy elegance, 106 bpm, D gong pentatonic, pizzicato low-string ostinato walking in steady eighth notes like tiptoe footsteps, staccato pipa short phrases that stop dead, guzheng glissando sweeps, soft yunluo and stone chime accents with long tails, dizi answering from across the courtyard, woodblock and bangzi footsteps, open courtyard reverb, wide airy mix, mid-forward around 1000 hz, sparse rests, gentle variation form, loopable game background score`。参数：duration 175、style_weight 0.8、weirdness_constraint 0.25、is_max_mode true，negative_tags `sustained pad, epic orchestra, heavy drums, synth bass`；完整 `source.prompt` / `source.note` 在 job `job.json`。
- 后期（ffmpeg）：源 `assets-src/audio/ch01_outdoor_source.mp3`（4,273,686 B，SHA-256 `67f2b68b622a00520d21e137ccdf17a068094df936bca4f68a1a93fc842b8ce6`，即候选 B 原文件原样归档）→ aresample 48k / 立体声 → 0.35s 淡入 + 2.2s 淡出（174.024−2.2=171.824 起）→ 静态 `volume=-2.00dB` → MP3 128k CBR / 48k / 立体声（无 ID3）。**最终 `public/assets/audio/bgm/ch01_outdoor.mp3`：174.013s、2,785,152 B、−16.0 LUFS / TP −2.7 dBFS / LRA 4.7 LU**，SHA-256 `06a7e2956993a0c34fa8316ea54fe0bffce7a3ae48ce642127621b2753349638`；已实测最终 MP3（编码掉约 0.5 LU 后用 −2.00dB 增益校准）。
- 实测对照（同法）：候选 A / B 均约 107.7 BPM；频谱重心 A 385 / B 437 Hz，原曲 308 Hz；<160 Hz 能量占比 A 0.299 / B 0.315 / 原曲 0.541。
- 接入：key `CH01_ASSET_KEYS.audio.outdoorBgm = audio.bgm.ch01_outdoor`，bundle `ch01.outdoor`（唯一 owner，预算 3072 KB，实测 2.66 MiB）；`BGM_TRACKS.ch01Outdoor`，`SCENE_BGM[ch01Cining] = sceneTrack('ch01Outdoor')`；`MODULES.ch01Cining` 与 `STAGE_CATALOG scene.ch01.cining` 的 requires 已补 `ch01.outdoor`。御膳房仍绑原《梁上君子》，慈宁宫追击仍用 `ch01KitchenChase`；权力之梦后续室外地图沿用 `ch01Outdoor`。
- 复核：上架前按谱乐 AI / Suno 条款复核，商店页注明「AI 生成音乐」。

## 37. 慈宁宫石碑删除与牡丹缩尺（2026-12-20，零付费生成）

- 用户邮件 258（kuangthree@qq.com，「avm-慈宁宫修改」）：「这个石碑的素材不要放了，这个场景里很突兀」；「花丛里的花大的过头了，都有人脑袋大了」。本轮**无新增 AI 生成、无计费**。
- 石碑：删除 `CINING_PROPS` 全部 4 处 `kind: 'stele'`（[9,4]/[38,4]/[15,11]/[33,12]）、`tools/compose-cining-map.py` 的 `STANDEE_KEY.stele` 与 `5f` 生成段、`CINING_ASSET_KEYS.map.standees.stele`、`ch01.cining` bundle 项与 `standees/stele.webp`；`tools/slice-cining-materials.py` 不再切/发布 stele。`assets-src/cining-polish/slices/stele.png` 仅留作历史源文件。区域标题由「西碑廊/东碑廊」改为「西廊/东廊」（id 不变）。
- 牡丹：三张切片按 0.55 整体等比缩小（peony-main 140×120→77×66、peony-pink 113×96→62×53、peony-white 111×98→61×54），最大单朵花头 39/56/48→21/29/26 源 px，2× 显示为 42/58/52 设计 px，均小于主角头宽（125 源 px × 0.6138 ≈ 77 设计 px）；整丛显示高 132/106/108 设计 px，低于主角肩线（约 143）。`compose-cining-map.py` 的 5c（树池分支）与 5d（其余 planter 分支）摆花密度由 62/58 统一加密到 36 源 px，花坛仍饱满；`o` 碰撞与石沿未动。
- 复验：`python3 tools/slice-cining-materials.py` → `python3 tools/compose-cining-map.py` 只改 terrain-0/1 与 `cining-map.gen.ts`（8 块底图中其余 6 块、倒影、红绸不变）。护栏 `test/cining-visual-coherence.test.ts` 新增「不得再出现 stele 立物/运行期贴图」与「单朵花头 ≤ 主角头宽、整丛高 ≤ 肩线」两条。

## 38. 慈宁宫东院白石栏/望柱删除（2026-12-20 邮件 259，零付费生成）

- 用户邮件 259（kuangthree@qq.com，「avm-慈宁宫修改2」）：「这种透视明显有问题，和周围场景格格不入的物件（那个莫名其妙的白扶手），还是去掉吧。」截图 `.evidence/email/259/img0.jpg` 为东石院叠石下方、宝箱旁的白石栏板 + 望柱（530×1188）；本轮**无新增 AI 生成、无计费**，不保留替代物件。
- 删除：`CINING_PROPS` 东院 8 条 `kind: 'lowwall'`（`[36,55]`–`[39,55]`、`[36,56]`–`[39,56]`），西院 `[7,48]`/`[7,49]` 两条与 `hedge-h`/`hosta` 保留；ASCII 同 8 个 `o` 改 `.`（`o` 192→184、`.` 1530→1538，不留下隐形障碍）。`tools/compose-cining-map.py` 删 `STANDEE_KEY.rail/post` 与 `5e` 东院分支；`tools/slice-cining-materials.py` 的 `RUNTIME_SPRITES` 12→10、`C_ITEM_BOXES`/`target_h`/`target_w` 移除 rail/post；`assets-src/cining-polish/slices/{rail,post}.png` 仅留历史，不再切/发布。`CINING_ASSET_KEYS.map.standees.rail/post`、`ch01.cining` bundle 对应项、`public/.../standees/{rail,post}.webp` 与 catalog 条目删除。
- 复验：切片脚本 `sprites=12`（10 运行时 + lotus/petals 仅烘焙），既有切片无变化；`compose-cining-map.py` 立物 86→84 处（12→10 类），只改 `public/assets/img/map/ch01/cining/terrain-7.webp`（271172→271302 B，像素差集中于 cols ≈36–40/rows ≈56–57 的原栏板投影区）与 `src/world/cining-map.gen.ts`，其余 7 块底图、3 张倒影（**当时数量；北池两张于同日邮件 260-B 已删，见 §39**）、4 帧红绸 sha256 不变。`pnpm check` 244 文件 / 2578 用例 / 406 资源键全绿；`test/cining-visual-coherence.test.ts` 新增 3 条防止 rail/post 回归的断言（保留 stele/花头/`o` 格必须有道具）。390×844 DPR2 `hud=0` 实机 6 张、0 console error；真实键盘从 `(35,55)` 走到 `(37,55)` 再到 `(37,56)`，证明原栏格可走。证据 `.evidence/email/259/`（`after/`、`board-before-after.jpg`、`board-east-west.jpg`、`report-after.json`），说明见 `docs/CINING-VISUAL-REVIEW.md` §8。

## 39. 慈宁宫北池树倒影删除（2026-12-20 邮件 260-B，零付费生成）

- 需求：用户邮件 uid=260 第 2 条「这里就没有这个树，水上显示倒影干什么？」截图 `.evidence/email/260/img0.jpg` 显示四狮水庭水面有一棵大棠树倒影，池边无实体树；用户随后要求「确保别的地方没这个问题，该交给公共的逻辑交给公共」。
- 结论：北庭本来就没有实体海棠，北池两态树倒影为多余旧表现，**整套删除，不保留替代贴图**；本轮无新增 AI 生成/计费，只删除旧资源并重生成地图元数据。南池（断桥池）两岸有实体海棠（西 `tree.west(bloom)` / 东 `tree.east(bare)`），`reflection.webp` 必须保留。
- 生成链：`CINING_TREES` / `CINING_MAP_TREES` 只保留西/东两棵；`CINING_MAP_SILK_ANCHORS` 只留两处实体树红绸；`tools/compose-cining-map.py` 的 `draw_reflection(water, seed)` 只画南池，不再生成 `half_parts`/`whole_parts`、`north_pond`、`north_silk`、`CINING_MAP_NORTH_REFLECTION` 或 `reflection-north-{half,whole}.webp`。重跑 compose：未改写任何既有地图/缩略图输出——重生成后、删除前，地图目录 26 个文件（8 地形、3 张旧倒影、4 红绸、10 立物、石狮图集）与 `core/save_cining.webp` 的 sha256 全部与改前一致，只有 `src/world/cining-map.gen.ts` 去掉北池导出/两株外树/倒影锚点；随后手动删除两张 north，现存 24 个地图资产字节不变。
- 运行时与资源（**2026-12-20 已删**）：删除 `CINING_ASSET_KEYS.map.reflectionNorthHalf/Whole`；`ch01.cining` bundle 两条发布资源（当前发布文件 31,188 B / 45,218 B）与 `public/assets/img/map/ch01/cining/reflection-north-{half,whole}.webp` 一并删除，`assets:scan` 后 catalog 不再登记；资源键 408 条（406→408 来自同时新增 4 条攻击帧，北池倒影占用的 2 key 已去掉）。`CiningGarden` 删除 `northHalf/northWhole/northWholeShown/northBlend/northBaseY`、`buildNorthReflection/applyNorthReflection`、update 的两态/轻摆分支、debug 的 `northReflection*`、`lionsAligned` 与 `CINING_LION_TARGET` 依赖；只留南池倒影轻摆、两处红绸 4 帧与其余环境动效。
- 狮谜反馈核实：`CiningPuzzles.onLion()` 的 `rotation.solved` 仍发 `CINING_PUZZLE_NOTICES.lionsSolved` 通知；`archOpenedNow` 仍 `archGate.setOpen(true, reduced)`，排 `latch`/`door` 音效并通知 `lionsSolved`/`northArchOpened`；对齐/错位各有 `water`/`stoneWrong` 音效，`ctx.changed()` 照常。删掉的只是额外倒影，不是解谜判定、存档或唯一反馈。护栏 `test/cining-garden-north.test.ts` 断言纯逻辑 `rotateCiningLion` 返回 `solved/archOpenedNow`，并锁源码里的通知/开门/音效；`test/cining-garden.test.ts` / `test/cining-map.test.ts` 锁两株/两锚点/无残留。
- 实机与说明：390×844 DPR2 `hud=0` 真 Chromium，`scene.ch01.cining&spot=22,26/24,26/26,26` 朝北看北池，池水可见且无倒影/红绸残留（`pondLit=28/28` 两个机位；`northImages=0`、`reflectionImageCount=1`、`silkCount=2`，console 0 error）。图见 `docs/CINING-VISUAL-REVIEW.md` §9 与 `.evidence/email/260-b/board-north-{before-after,after}.jpg`。

## 40. 慈宁宫花坛土面程序纹理（2026-12-20 邮件 261，零付费生成）

- 需求：用户邮件 uid=261「花坛的泥土太单调了，想办法用生成素材或者别的方法让它更真实一点。」本轮**未调用游戏素材大师 / 任何 AI 生成，无新 job、无费用**；土纹由 `tools/cining_soil.py`（Pillow + numpy，固定种子 `20261220`，256×256 频域周期噪声 + 程序卵石 / 土块 / 碎叶 / 细枝 / 苔点）现场绘制并烘进既有 8 张 `terrain-*.webp`，不新增 / 删改资源 key 或图片文件，无外部素材来源需要授权。生成链：`python3 tools/compose-cining-map.py` → `pnpm assets:scan` → `pnpm assets:check`。
- 改动：`tools/compose-cining-map.py` 5c / 5d 平涂 `P["soil"]` 与两块不透明深绿椭圆改为 `SO.paint_soil_bed(...)`；5g 树池椭圆 `fill=rgba(P["soil"])` 改为 `SO.paint_soil_ellipse(...)`；土面矩形 / 石沿 / 立物 / 碰撞不变。
- 实测：14 块花坛内圈亮度 std 11.8–21.8（改前 2.78–6.92）、相邻像素梯度 4.24–6.18（改前 0.08–0.37）；`ch01.cining` 24 张 3,131,992→3,185,634 B；只 8 张 terrain 与 `core/save_cining.webp` 字节变化。护栏 `test/cining-soil-texture.test.ts`；说明与对照图 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md) §10、`.evidence/email/261/`。

## 41. 「可偷袭」提示音（2026-12-20，程序合成，零付费生成）

- 文件：`public/assets/audio/sfx/ui_opportunity.mp3`（0.55s，单声道 44.1kHz 128kbps，10,075 B，
  sha256 `99e5bef42af3e128b4b037d2189f753571947c1d94c6c40127d996733d7da50a`）
- 来源：本地脚本合成（`tools/make-opportunity-sfx.py`，numpy + ffmpeg/libmp3lame），非 AI 生成、不占生成额度、无第三方素材。
- 音色：E6（1318.51Hz）→ B6（1975.53Hz）五度上行两声钟铃（快起音 + 指数衰减，叠少量二次/三次泛音），
  另叠 E7（2637.02Hz）高音闪烁与 E5（659.26Hz）弱托底；峰值归一 −3.5 dBFS，编码后 `volumedetect`
  max −4.0 dB / mean −16.8 dB；首 4ms 淡入、尾 60ms 淡出防爆音。
- 用途：`audioDirector.playOpportunity()` 在攻击键变为可偷袭时播放一次（`UI_OPPORTUNITY_KEY = 'audio.sfx.opportunity'`，
  `core` bundle，`volume 0.82 × settings.sfx`）；触发口径见 `docs/CH01-ACCEPTANCE.md` §64。

## 42. 慈宁宫两座半桥与桥座机关美化（2026-12-20，Seedream 5.5 原生 Alpha，3 任务 3 张）

- 需求：用户原话「把慈宁宫两座桥还有按铃的机关美化一下，可以生成素材。」本轮用游戏素材大师 · 图片生成（`imageProvider=ark`、`doubao-seedream-5-5-261028`、`sizeMode=custom` `2048x2048`、`count:1`、`watermark:false`、原生透明 Alpha、`keying.enabled=false`）生成 3 张：**3 个任务 / 3 张 / 各 1 次计费，未重跑、未删除**。插件未返回金额，以账号账单为准。需求与实现说明见 [CINING-VISUAL-REVIEW.md](CINING-VISUAL-REVIEW.md) §11。
- 任务与提示词要点：
  - `imxvj6d2if3fc0c`「AVM 慈宁宫汉白玉石桥（俯视）」：横向长方形汉白玉桥段，严格正交俯视（无透视灭点），横向占画宽约 88%；3 排错缝石板（中排略宽稍亮、极淡云纹浮雕），上下两条石栏带镂空云纹/回纹雕花与方形望柱（莲瓣云头），栏杆窄影落在桥面上；左右端平齐开放不封口，无台阶、无桥墩、无水面/地面/人物/文字。产物 2048² RGBA，alpha 有效区 1901×711（bbox 73..1973 × 638..1348）。
  - `imxvj6d2o70233c`「AVM 慈宁宫铜铃桥座（须弥座钟架）」：正面略俯视 3/4、竖向占高约 82%；低矮六角汉白玉须弥座（莲瓣浮雕、石阶收边）+ 深朱红漆木钟架（方木立柱、云头横梁、描金）+ 横梁正中悬青铜古钟（鎏金边框、云雷纹与莲花纹、青绿铜锈、花瓣弧形下缘、铜钟舌、双龙钟纽、铜钩短链、侧垂朱红穗子）。产物 1438×1842 有效区（bbox 302..1739 × 116..1957）。
  - `imxvj6d2u7c5978`「AVM 慈宁宫石花桥座（须弥座石莲）」：同款六角汉白玉须弥座（与东侧铜铃桥座成对）+ 八瓣石雕莲花轮盘（花瓣高低层次/浮雕叶脉、中央可按压凸起石芯带一圈浅金线嵌饰、轻微风化与苔痕），正面略俯视、竖向约 75%。产物 1666×1480 有效区（bbox 191..1856 × 285..1764）。西桥座原为「石花」（按下），本轮给它与铜钟同一套立物规格，避免只美东边。
- 后处理：`tools/build-cining-puzzle-assets.py`（只读各 job 的 `out/img-00.png`）：清掉 Seedream 原生 Alpha 在右/下边缘 alpha≈8–14 的 1px 编码残噪 → 按 alpha 裁边 → LANCZOS 等比缩放 → 透明画布居中 → WebP q92 / method=6；确定性、不联网、不重绘内容。`--check` 校验尺寸/角落透明/不透明占比/sha256。
- 入库产物（`public/assets/img/map/ch01/cining/puzzle/`）：

| key | 文件 | 源 job | 裁边后 | 入库尺寸 | 字节 | sha256 |
| --- | --- | --- | --- | --- | ---: | --- |
| `img.map.ch01.cining.puzzle.bridge` | `bridge.webp` | `imxvj6d2if3fc0c` | 1901×711 | 1344×576（7×3 格设计 672×288 的 2×；裁边图铺满整格 + 端头逐行拉直成垂直边，已调色；最终版） | 168,744 | `6ac1391fce373f685092bf1df9003a8547900f70d2b78d004f25c171a8437d09` |
| `img.map.ch01.cining.puzzle.bellSeat` | `bell-seat.webp` | `imxvj6d2o70233c` | 1438×1842 | 400×512（已调色） | 70,044 | `da71418330a48d9b28d4a4e1b24aa4730f4a77cd6cf9444e602b8419120609f9` |
| `img.map.ch01.cining.puzzle.stoneSeat` | `stone-seat.webp` | `imxvj6d2u7c5978` | 1666×1480 | 504×448（已调色） | 71,946 | `abbd3ce90f8185d4eebdbae566a4ae4f26a87ab93bff0b6b23d7c8cc634cd436` |

- 登记：`CINING_ASSET_KEYS.map.puzzle.{bridge,bellSeat,stoneSeat}`（key `img.map.ch01.cining.puzzle.*`）→ `ch01.cining` 三条（tags `map/cining/puzzle`）→ `pnpm assets:scan` 更新 `catalog.gen.json`（当时 418→421 文件）；资源键 409→412、`ch01.cining` 24→27 张 3,519,104 B（调色后字节）。**随后同日又做了桥端拉直（下条）与「南池倒影 → 锦鲤游动 strip」（§43），最终为 30 张 4,043,920 B / 资源键 415 / catalog 424 文件。**本地验收清单 `.evidence/cining-bridge-bell/manifest.json`（gitignore，不提交）含源/产物 sha256 与裁边框。
- 运行期：`src/world/cining-puzzles-art.ts` 的 `CiningBridgeVisual` 改为显示 `map.puzzle.bridge` 单张贴图（最终：`setDisplaySize(length, deckH)` = 672×288，端头拉直后无搭接；两座半桥共用同一光源），上浮 760ms/下沉 34px/alpha 0.22/水光/泡沫/减弱动效全部仍由 `ciningBridgeVisualState` 原逻辑驱动；`CiningBridgeSeatVisual` 的参数表 `CINING_BRIDGE_SEAT_ART` 给出：石莲高 1.06 格×宽高比 1.125（≈102×115 设计 px，底座下沿 at.y+0.30 格），铜钟高 1.72 格×0.78125（≈165×129 设计 px，底座下沿 at.y+0.36 格）。新增接地软影、待交互呼吸光；触发时铜钟横摆 2.5px + 820ms 暖金声纹（画在 `LAYERS.effects`，站在铃前不会被角色挡住）、石莲按下沉 5px 再 Back.Out 弹回；`reduced` 只留静态亮光。旧「60px 小图标 + 椭圆石台」、`bakeStoneFlower` 与 `stoneFlower` 纹理删除；`CiningLockVisual` 门锁上的小铜铃沿用 `bakeBell`，未动。
- 护栏：`test/cining-puzzle-art-assets.test.ts`（10 条：bundle/URL/webp 尺寸/透明通道/体积/桥 1344×576 与端头拉直/调色脚本 GRADE/立物显示尺寸区间/源码接线/旧纹理删除/脚本 job 与 q92）+ `test/cining-puzzle-bridge-visual.test.ts`（15 条原行为不变）；`test/cining-puzzle-layout.test.ts` 的程序美术清单同步（不再要求 `bakeStoneFlower`，改断言入库贴图接线）。
- 未改：48×72 路线、桥/门/铃/狮判定、交互半径（西 `[15,43]`/东 `[33,43]` 格点 160px）、音效、存档、白雾、碰撞与角色素材。
- 追加修复（2026-12-20，用户反馈「这个桥边缘和池塘边上有缝隙」）：初版桥图按 7:3 等比塞进 1344×576，上下各留 18 设计 px 透明边、左右端各有约 18px 斜切圆角，实机在桥两端与岸沿/中轴石沿之间、以及桥格南北侧各露出一条水缝。修正为：`tools/build-cining-puzzle-assets.py` 把裁边后的桥图直接铺满 1432×576（相对等比略横向收窄约 7%），运行期居中显示 716×288 且每端多铺 0.23 格，实体桥面抵到格线、斜切端叠在岸沿/中轴石沿上；`CINING_BRIDGE_OVERLAP_RATIO` 与桥尺寸由 `test/cining-puzzle-art-assets.test.ts` 护栏。其余两张（bell/stone）未变。
- 调色（2026-12-20 用户反馈「你调一下色调，感觉在场景里有点突兀」）：初版生成图比宫苑场景更亮更暖——实机桥面受光区约 RGB(219,202,182) / sat 0.24 / lum 0.80（东桥 deck 245,220,191 / 0.22 / 0.88），而周边青灰宫砖约 108,122,122 / 0.12 / 0.47、岸沿石约 176,156,143 / 0.19 / 0.63。`tools/build-cining-puzzle-assets.py` 新增确定性 `grade_image()`（只动 RGB、alpha 不动；sRGB 空间「保亮度去饱和 → 冷白平衡乘子 → gamma/gain 压高光」）与 `GRADE` 表：
  - bridge：`desat 0.58, cool (0.985, 1.0, 1.03), gamma 1.2, gain 0.86`；调色后实机桥面 ≈ RGB(180,173,167) / sat 0.16 / lum 0.68，东桥 deck ≈ (199,188,177) / 0.12 / 0.74。
  - bell：`desat 0.8, cool (0.99,1.0,1.025), gamma 1.05, gain 0.96`（保留朱漆钟架/铜绿古钟辨识度，只压一点艳度）；stone：`desat 0.82, cool (0.99,1.0,1.025), gamma 1.03, gain 0.97`。
  - 产物更新（同尺寸、同 job）：bridge 191,480 B、bell-seat 70,044 B、stone-seat 71,946 B；`ch01.cining` 27 张共 3,519,104 B（约 3.36 MiB）。`--check` 校验 sha256；护栏 `test/cining-puzzle-art-assets.test.ts` 追加「脚本登记 GRADE/grade_image」一条。调色前后实机对照见 `.evidence/cining-bridge-bell/after-pregrade/`（调色前）与 `after/`（调色后）。
- 端头拉直（2026-12-20 用户反馈「可以用一下变形拉伸工具，把桥的左右两边拉竖直，让桥边和池塘边完美贴合起来」）：`tools/build-cining-puzzle-assets.py` 新增 `straighten_ends()` —— 对每一行取 alpha>16 的横向范围 [l,r]，若该行横向覆盖 ≥72% 画宽（桥面/栏杆的主体行，跳过望柱尖/底部装饰行），把该行内容沿 x 线性重采样铺满 [0,W-1] 并把两端 alpha 置 255；共 554 行被拉直。桥图改为 1344×576（=7×3 格 672×288 的 2×，不再搭接、不再有上下透明边），运行期 `CiningBridgeVisual` 用 `setDisplaySize(length, deckH)`，删除 `CINING_BRIDGE_OVERLAP_RATIO`。产物：`puzzle/bridge.webp` 1344×576，168,744 B，sha256 `6ac1391fce373f685092bf1df9003a8547900f70d2b78d004f25c171a8437d09`；`--check` 对桥改验左右列不透明（左/右各 554 行）。护栏 `test/cining-puzzle-art-assets.test.ts` 同步（脚本含 `def straighten_ends` / `"warp_ends": True`，运行期 `setDisplaySize(length, deckH)` 且无 OVERLAP）。实机 390×844：桥端与岸沿/中轴石沿无可见水缝（`.evidence/cining-koi/final-join-*.png`）。

## 43. 慈宁宫断桥池锦鲤：静图 + 4 段 MiniMax-H3 俯视游动序列（2026-12-20，Seedream 5.5 1 张 + 视频 4 段）

- 需求：用户原话「这个池子里有树的倒影却没有树，很突兀。把倒影删了换点别的东西。」→ 先删掉南池（断桥池）`reflection.webp` 整层（生成脚本/运行期/资源键/bundle/manifest 全部移除；北池两态倒影早于邮件 260 已删，现无任何树倒影），改放池中锦鲤；用户看到静态平移的鱼后追加「你这鱼要是不会动可以生成序列帧，我不缺视频生成额度，不用给我省。」→ 改为 24 帧序列帧动画（保留水带轨迹/朝向，鱼身自己摆动）。
- 静图（金鱼花色源）：游戏素材大师 · 图片生成，1 个任务 / 1 张 / 1 次计费：`imxvkhayp55e7b6`「AVM 慈宁宫断桥池锦鲤（俯视四色）」，`doubao-seedream-5-5-261028`、`2048x2048`、`count:1`、`watermark:false`、原生透明 Alpha、`keying.enabled=false`。提示：严格 2×2 四宫格、透明背景、正交俯视、鱼头朝上、身体呈轻微 C 形、四色（左上红白雪底朱红斑、右上橙金亮金鳞光、左下三色白底墨黑+橙红、右下墨黑深蓝底橙金零星小斑），无文字/水印/水面/荷叶/格线/投影/边框，整体色彩不过艳。产物 2048² RGBA；`tools/build-cining-koi-assets.py` 按象限裁边（有效区约 594×866 / 602×879 / 597×873 / 566×873）→ 等比缩到高 200（宽 137/137/137/130）→ 轻微调色（desat 0.86 / cool(0.995,1.0,1.015) / gamma 1.04 / gain 0.95）→ `assets-src/cining-polish/koi/koi-{0..3}.png`（仅作序列首帧源与存档，不再作为运行期贴图）。
- 游动序列（游戏素材大师 · 序列帧生成，MiniMax-H3 优云智算，4 个 sequence job / 各 1 段视频；`duration:5`、`resolution:1080P`、`promptOptimizer:true`、`longEdge:1080`、`cropInset:0`、`frameCount` 提交 24、`keying.keyColor:#00FF00 / keyLow 14 / keyHigh 80 / despill 0.65 / bgTolerance 90 / edgeShrink 0`）：
  - 首帧 = 对应锦鲤静图居中（高 560px）贴到 1080×1080 纯绿 `#00FF00` 画布（`.evidence/cining-koi/sequence/first-{0..3}.png`）。
  - 四个 job：`smxvkqehy7e68a6` 红白 / `smxvkqei56646fc` 橙金 / `smxvkqeicffdb3f` 三色 / `smxvkqeii490073` 墨鲤；提示词统一要求「俯视正投影单条锦鲤原地游动、保持首帧姿态/大小/构图/配色、镜头完全固定、纯绿幕无阴影无水无荷叶无第二/三条鱼/无文字、鱼完整居中不出画；动作：尾柄左右轻摆带动尾鳍波浪式扇动（约每秒一个完整摆动周期）、胸鳍划水开合、鱼身轻微 S 形扭动与小幅前后浮动，持续匀速、首尾相近可循环」，只替换各花色描述。四段视频均 `succeeded`（remote taskId `video-01a29288-…`），视频 5.17s。
  - `runSequenceFrames({jobId,count:24})` → 本地抽 24 帧（1080×1080）→ 自动绿幕抠像（`keyed/f00..f23.png`，各 24 帧）。
- 拼条：`tools/build-cining-koi-anim.py`（确定性、不联网）：绿边清理（只处理半透明边缘）→ 每帧 alpha 包围盒 → 整条统一缩放 `s=min((128-8)/maxW,(176-8)/maxH)`（红白 0.2538 / 橙金 0.2370 / 三色 0.2515 / 墨鲤 0.2500；maxExtent 434×662 / 424×709 / 424×668 / 380×672）→ 统一缩放后按包围盒中心对齐（去掉视频里约 50–100px 的平移漂移，只保留摆尾扭身）→ 同款调色 → 24 帧拼成 128×176/帧、3072×176 横条 → WebP q92 RGBA。产物：
  - `public/assets/img/map/ch01/cining/koi/koi-swim-0.webp` 3072×176，162,680 B，sha256 `fe9987a830755a09508806cc5027893123158803f6453fa48094a92ef675b1e9`
  - `koi-swim-1.webp` 152,512 B，`fa7fc2ee2da841748973354811b686ade1d99962840a30f6db06d4b316d1ebc3`
  - `koi-swim-2.webp` 167,796 B，`b996df2427323484acc3cc5949f453b14a4ea95ba5f584880d0d6187db72bb4d`
  - `koi-swim-3.webp` 138,266 B，`603a4a2856ada16027a85602fe8ebaa180b791859f6d97078c085191d8b73f98`
  - 合计 621,254 B；`--check` 校验尺寸/哈希；本地清单 `.evidence/cining-koi/anim-manifest.json`。
- 资源：`CINING_ASSET_KEYS.map.koi[0..3]`（key 不变 `img.map.ch01.cining.koi0..3`；URL 改为 `assets/img/map/ch01/cining/koi/koi-swim-{0..3}.webp`）→ `ch01.cining` 4 条（标签「断桥池锦鲤 · 红白/橙金/三色/墨鲤（24 帧游动）」）；删除 `CINING_ASSET_KEYS.map.reflection`、bundle 的 reflection 条、`public/.../reflection.webp` 与 `CINING_MAP_REFLECTION`。`tools/compose-cining-map.py` 删除 `make_reflection`/`draw_reflection`/`reflection.webp` 生成/导出/打印（`CINING_GATES.reflection` 只是桥格集合，保留）。最终 `ch01.cining` 30 张 4,043,920 B（约 3.86 MiB / 预算 12 MiB），资源键 415，catalog 424 文件。
- 运行期：`src/world/cining-koi.ts`（纯逻辑：4 条永久水带 `CINING_KOI_BANDS` 不含桥面 rows42–44；8 条利萨如轨迹 `CINING_KOI_PLAN`；`ciningKoiPose(spec,tMs)` 位置/朝向+摆尾；`CINING_KOI_ANIM = {frameW:128, frameH:176, frames:24, frameMs:90}`）。`CiningGarden.buildKoi()` / `prepareKoiFrames()`：为 4 张 strip 登记 24 个帧切片（`texture.add`，只登记一次），按 plan 摆 8 条鱼（每条水带 2 条，四条带 + 4 花色交错，display 高 74–92 设计 px 按 `CINING_KOI_ASPECTS=128/176` 定宽），深度 `LAYERS.props+2`；`update()` 非 reduced 时按 `ciningKoiPose(this.time)` 更新位置/朝向，并以 `this.time / 90 + 各鱼错开相位` 循环 `setFrame`；世界暂停时不推进；`reduced` 停 t=0 + 第 0 帧。`CiningGarden` 的 `reflection` 字段/`buildReflection`/倒影轻摆/`CINING_MAP_REFLECTION` import 全部删除，debug 改为 `koi: 8`。
- 护栏：`test/cining-koi.test.ts`（8 条：水带与 C1 一致/不含桥面、8 条鱼 4 花色 2×4 带、包络全程留在水带内 ≥8px、纯函数确定性、`CINING_KOI_ANIM` 规格、strip 尺寸/bundle/透明/体积、源码接线 `prepareKoiFrames`/`setFrame`/无 reflection、动画脚本登记 4 个 job/24 帧/128×176/q92 等）；`test/cining-garden.test.ts`、`test/cining-garden-north.test.ts`、`test/cining-garden-layers.test.ts` 同步（图像清单 = 8 底图 + 8 锦鲤 + 2 红绸 + 立物；reduced 帧号恒 0；常态帧号/位置/朝向变化；3 张旧倒影 + 南池 reflection 均删除、public/keys/bundle/catalog/gen/脚本/运行期无残留）。

## 44. 慈宁宫荷叶拆层：水面装饰独立层 water-deco-*.webp（2026-12-20 邮件 268，零付费生成）

- 需求：用户邮件 uid=268 原话「游鱼在水中时应该被半透明的水遮挡。并且和荷叶、水草等装饰物重叠时，应该被装饰物遮挡，而不是游到荷叶上面。」截图 `.evidence/email/268/img0.jpg`（南池西半北带红白锦鲤叠在荷叶上）。
- **无新增 AI 生成、无新增 job/计费**：荷叶源切片仍是 §33 的 `assets-src/cining-polish/slices/lotus.png`（Seedream 5.5 2×2 透明小品 `imxudhdbg980c57` 的 C row2 首件，2006−1574=432 × 1448−1116=332 源像素，由 `tools/slice-cining-materials.py` 切出；不发布为独立立物贴图）与既有的程序化水面/水纹（`tools/cining_art.py`，未改绘制风格）。
- 本次只改本地合成脚本 `tools/compose-cining-map.py`：新增 `deco_img`（与全图同尺寸 RGBA 透明层）；6 簇荷叶由 `bake_sprite("lotus", lx, ly, width=lw)`（烘进底图 `img`）改为 `bake_sprite("lotus", lx, ly, width=lw, target=deco_img)`（烘进独立装饰层），位置/宽度仍为南池 (18.0,41.7)=126 / (21.2,46.2)=112 / (28.0,41.7)=126 / (31.1,46.2)=112 源 px、北池 (23.4,24.5)=104 / (26.5,22.9)=96 源 px；全局 `draw_light_wash(alpha=16)` 同步以 `preserve_alpha=True` 只给装饰层已有像素叠同一色调（`tools/cining_art.py` 新增参数；透明区域保持 alpha 0，不给整层染色）。
- **产物**（`public/assets/img/map/ch01/cining/`，RGBA 透明底，1152×864，与底图同分块/同坐标/同 2× NEAREST 显示；仅导出非空分块）：`water-deco-2.webp` 7,956 B（北池西侧荷叶，跨块边缘部分）、`water-deco-3.webp` 10,130 B（北池东侧）、`water-deco-4.webp` 19,392 B（南池西半两簇）、`water-deco-5.webp` 19,392 B（南池东半两簇），合计 **56,870 B**。底图 `terrain-2..5.webp` 去掉荷叶后由 244,808 / 250,320 / 325,752 / 275,778 B 变为 242,892 / 241,202 / 319,008 / 278,628 B（其余 4 块、红绸/立物/koi/puzzle 字节不变）；`core/save_cining.webp` 96×96 3974→3982 B。
- **资源/生成元数据**：`CINING_ASSET_KEYS.map.waterDecor[0..3]`（key `img.map.ch01.cining.waterDeco2..5`，URL `assets/img/map/ch01/cining/water-deco-{2..5}.webp`）→ `ch01.cining` 4 条；`src/world/cining-map.gen.ts` 新增 `CINING_MAP_WATER_DECORS`（4 块）与 `CINING_MAP_WATER_LOTUS`（6 簇世界包围盒，供遮挡验收对拍）；`catalog.gen.json` 427 文件、bundle 419 key / 419 URL。来源与切片历史仍归 §33，本项只做同源再合成（未引入新素材来源）。
- 护栏：`test/cining-water-occlusion.test.ts` 断言 4 个 waterDeco key/文件/尺寸/alpha、合成脚本 `target=deco_img`/`preserve_alpha=True`/不得回归旧烘焙写法、6 簇荷叶全在水格、分层顺序与像素级验收；`test/cining-garden.test.ts`/`-north`/`cining-koi.test.ts` 同步。

## 45. 战斗「闪避」专属音效（2026-12-21 邮件 uid=274，程序合成，零付费生成）

- 需求：用户邮件 uid=274 原话「当触发闪避时，应该有明显的闪避字样跳出，并且有闪避音效（可用游戏素材大师生成），另外加一个炫酷的特效。」
- **未调用游戏素材大师 / 任何 AI 生成，无新 job、无费用、无第三方素材来源**：采用仓库内纯 Python 程序合成，参数固定可复现（`numpy` + `ffmpeg`/`libmp3lame`），与 `tools/make-opportunity-sfx.py` 同一思路。
- 文件：`public/assets/audio/sfx/battle_dodge.mp3`（0.38s，单声道 44.1kHz，128kbps MP3，7,149 B，sha256 `f5dcf0b51ea5343876fea0688ffa223b470e8cfc849488e6d6abb57d6e3fa497`）；ffmpeg `volumedetect` 实测 max −4.2 dB / mean −20.5 dB（峰值落在 SFX −4..−6 dBFS 规范内）。
- 合成脚本：`tools/make-dodge-sfx.py`（`python3 tools/make-dodge-sfx.py`）：固定随机种子 `SEED=20261221` 白噪声 → 三段 RBJ 二阶带通（420Hz Q1.1 峰 0.038s / 1350Hz Q1.25 峰 0.085s / 3900Hz Q1.0 峰 0.125s，高斯包络依次错峰 0.55/0.92/0.36）形成由近到远的空气「嗖/呼」掠动；叠一条 520→170Hz 轻气声滑音（幅度 0.16）给闪身重量；首 6ms 淡入、尾 90ms 淡出；峰值归一 −4.8 dBFS 后经 `highpass=f=70,alimiter=limit=0.9` 转 MP3。**无金属泛音、无短促敲击瞬态**，与命中/背刺/格挡音明显区分。
- 用途：`BATTLE_ASSET_KEYS.sfx.dodge = 'audio.sfx.battle_dodge'`（`battle.common` bundle，`required:false`），`battle-ch01-scene.ts` 的 `animateDodge()` 在玩家/敌人闪避时 `this.playSfx(BATTLE_ASSET_KEYS.sfx.dodge, 0.86)`；原 `audio.sfx.battle_blink` 保留给移动/闪现。音效文件证据副本 `.evidence/email/274/battle_dodge.mp3`，说明与验收见 `docs/DESIGN-BATTLE.md` §8.3、护栏 `test/battle-dodge-fx.test.ts`。

## 46. 慈宁宫太监专属半身立绘：按用户要求重新生成（2026-12-21，Seedream 5.5 原生 Alpha）

- 需求与变更经过：邮件 uid=275 的慈宁宫开幕初版曾临时复用 §11.16 的金殿侍卫图 `public/assets/img/character/palace/portrait_shiwei.png`（蓝袍壮汉、光头怒目，与游戏内瘦削青白脸太监不符）。随后用户明确要求原话：**「太监立绘请重新生成。」** 本轮据此新生成一张属于慈宁宫这位太监的专属立绘，key 名保持不变，不再复用金殿侍卫图；`portrait_shiwei.png` **未被覆盖或修改**（金殿侍卫继续用原图，sha256 仍为 `c721270be2500e3c973f3752325d27f3c0dabe3718f67f15235df6abef350936`）。
- 来源：游戏素材大师 · 图片生成（`imageProvider=ark`、`arkModel=doubao-seedream-5-5-261028`、`keyBackdrop=transparent` 原生 Alpha、`sizeMode=custom` `1024x1280`、`count:2`、`watermark:false`、`keying.enabled=false`、auto 审核）。job **`imxxc738v0f749d`**（「AVM 慈宁宫太监专属半身立绘（原生Alpha）」，suffix `cining-eunuch-portrait-v1`）一次生成 **2 张**，0 失败、未重跑、未删除；真实计费 2 张（插件未返回金额，以账号账单为准）。
- 采用：**第 2 张 `out/img-01.png`**（`candidate-01.png`，sha256 `1d45eb656d9a918adc2ef54f22a93b657e94af7d60f89006c1486909be24f597`）→ `public/assets/img/character/ch01/portrait_eunuch.png`。选择理由：3/4 略偏左、微微低头驼背、垂眼斜睨带一丝似笑非笑的锐利神情，更贴合剧本「钦？麦御厨…」「冷笑嘲讽」「哎…哟…喂…」的阴阳怪气；帽顶银珠、帽檐与两侧垂带、青白瘦脸、深蓝圆领袍白领边与暗蓝云纹补子均与游戏内 `eunuch_down.png` / `eunuch_left.png` 一致；底部袖口交叠、不露手指，无文字/水印/边框/畸形。第 1 张 `out/img-00.png`（正面、对称构图，肩部贴近源图左右画边）弃用，仅留证据不删 job。
- 参考图（`game_material({action:"upload", module:"image", kind:"ref", id, path})` 直传本机文件，共 4 张）：`public/assets/img/character/ch01/kitchen/eunuch/eunuch_down.png`（身份基准：正视瘦太监）、`.../eunuch/eunuch_left.png`（侧视帽型/垂带/袍型）、`public/assets/img/character/ch01/kitchen/portrait_laoken.png` 与 `.../portrait_laomai.png`（既有半身立绘画风/构图基准）。另人工查看对照了 `public/assets/img/character/ch01/portrait_zhou_neutral.png` 与 `public/assets/img/character/palace/portrait_chu.png`（描边/平涂/纸纹基准；未作为参考图上传，避免楚公公的横翅官帽与金色龙袍串味）。
- 提示词要点：国风 HD-2D 手绘赛璐璐单人胸像，粗深色干净描边、平涂 + 水彩纸纹；以 `eunuch_down.png` / `eunuch_left.png` 为唯一身份造型——中年偏瘦、微驼拘谨、惨白微青、两颊略凹、细长/三角眼微垂、薄唇微抿带谄媚阴柔似笑非笑（不张大嘴不露齿狂笑）；黑色圆顶明代内侍软帽 + 暗银顶珠 + 帽箍 + 耳侧两条黑色软垂带（明确排除横伸长帽翅/皇冠/斗笠）；深蓝圆领内侍袍 + 窄白中衣领边 + 低对比暗蓝云纹补子，明确排除龙袍/金色龙纹/盔甲；胸口以上入画、头占约 48%–52%、正面略偏左、人物完整居中、头顶与左右各留 10%–15% 透明空白、双手自然垂放袖中不伸指不多手；背景完整透明（真实 RGBA native alpha），不要绿幕/白底/纯色底/渐变/地面/投影/边框/文字/水印/第二人。
- 后处理：新增 `tools/make-eunuch-portrait.py`（Pillow + NumPy，纯本地确定性，只裁边/等比缩放/居中，不改色不重绘）：输入 `out/img-01.png`，按 alpha≥8 求包围盒裁剪 → LANCZOS 等比缩放（左右最小边距 24px、内容高度上限 888px）→ 透明画布 `720×900` 居中顶部对齐；同时输出质检 JSON。命令 `python3 tools/make-eunuch-portrait.py --input .evidence/eunuch-portrait/candidate-01.png --output public/assets/img/character/ch01/portrait_eunuch.png`。
- 入库规格：`public/assets/img/character/ch01/portrait_eunuch.png`，**720×900、8bit RGBA、616,363 B**；alpha≥8 包围盒 `(52,1,667,888)`，内容 **615×887**，左右透明边 **52 / 53px**、顶 1px、底 12px；四角 alpha `[0,0,0,0]`；半透明边缘无绿幕残留（alpha≤64 且绿色主导像素 0），深色/棋盘底放大检查无白边/绿边。原生 Alpha 直接缩放保留，未再做抠像或 despill。
- 代码与资源登记：`src/assets/keys.ts` 的 `PORTRAIT_ASSET_KEYS.eunuch = 'img.char.portrait.eunuch'`（注释更新为专属新图）；`src/assets/bundles.ts` 的 `ch01.portraits` 中该 key 的 `url` 改为 `assets/img/character/ch01/portrait_eunuch.png`、`label` 改为 `太监 · 半身立绘（慈宁宫开幕专属）`（`ch01.portraits` 内其余共用立绘不动；金殿自己的立绘资源不动）；`src/story/portraits.ts` 的 `EUNUCH_PORTRAIT`（右侧）与 `role: 'cining-eunuch'` / `周全（太监形态）` 映射不变，仅更新注释；全局 `太监` 仍为 `null`，御膳房口径不变。`pnpm assets:scan` → catalog 428→429 文件（新增 `assets/img/character/ch01/portrait_eunuch.png` 条目 616,363 B），`pnpm assets:check` → 421 key / 421 URL 通过。
- 护栏：`test/ch01-cining-opening.test.ts` 改为断言新 URL 且不含 `portrait_shiwei`，并现场解码 PNG 断言 720×900 / 8bit RGBA / 四角 alpha=0 / 内容高 800–890 / 左右透明边 ≥24px / 顶部 ≤2px / 边缘绿色残留 0；`test/dialogue-portrait-registry.test.ts`、`test/name-open.test.ts` 保持通过。
- 实机与证据：`.evidence/eunuch-portrait/`（候选原图 `candidate-00.png` / `candidate-01.png`、深色/棋盘底预览与边缘放大、最终 720×900 单图、与 `eunuch_down.png` 及旧侍卫立绘的对照板、390×844 DPR2 触屏实机截图、`report.json`、生成/后处理/扫描/测试日志；`.evidence/` 不入库）。说明同步更新于 `docs/CINING-IMPLEMENTATION.md`「275 慈宁宫开幕剧本」与 `docs/RESOURCE-SPEC.md`。
- 复核：上架前按火山方舟商用条款复核，商店页注明「AI 生成美术」。

## 47. 梦域金殿《清除协议》重做（2026-12-28，Suno chirp-v6，用户选定候选 A）

- 用户原话：2026-12-28「现在《清除协议》根本不是曲子，请重新生成一下。先发我下思路和提示词。」→ 风格方案与提示词发出后回「好，没问题」→ 两首候选试听后回「选A，并且用作第一场和矿工战斗的bgm。」
- 旧版问题：原 `ch01_dream.mp3` 是 `tools/make-ch01-audio.py` 的 `dream_loop()` 程序化占位——40.0s 单声道 48kHz，55 / 82.5 / 110 Hz 三条正弦长音 + 每 4 s 一记轻脉冲；实测 **98.4% 能量在 120 Hz 以下**、120–4000 Hz 仅 1.6%，2 s 窗 RMS 仅 −15.4～−12.6 dB，没有旋律、和声、节奏声部与段落。不是重混可救，整首重做。
- 来源：游戏素材大师 · 音乐生成（**Suno `chirp-v6`，纯音乐 `instrumental: true`，`reviewMode: manual`，custom 模式**）。
  - 任务 job **`amy6llacw214ca4`**（「清除协议（梦域金殿过场 BGM 重做）」）；generation `gmy6llt9163d1c2`（46.6s 完成）；一次提交返回 2 首（均 124.8s，Suno 标题《清除协议》）：**候选 A `124354c9-bea4-4b34-8865-404ee322e4f1`（采用）**、候选 B `98b83e29-9a57-4d79-9a1a-a3250185adb8`（未采用）。
  - 方案：D 弗里吉亚（D–E♭–F–G–A–B♭–C）、128 BPM、4/4；0:00 满能量无前奏；机械 16 分倒计时 tick、失真合成贝斯固定音型 D–D–E♭–D、大鼓 / 堂鼓重拍、液压金属重击、行进军鼓滚奏；低铜管 / 合成圆号四音判决动机（D–E♭–F–E♭ 答 F–E♭–D–C）；高弦颤弓 + 二胡颤弓；编钟单响 / 大锣段落口；双音警报 D–E♭；曲式 A→B→C（抽半拍→全奏回归）→A′→短回环尾；约 2 分钟、手机外放中频靠前。
  - 提示词：英文原稿 1217 字符（`source.prompt` 完整存档在 `job.json`），超过插件 prompt 模式 500 字符上限（报错 `prompt 太长：1217 字符，上限 500`），按同一方案改写为 custom 模式 tags（818 字符，实际提交原文）：

    ```text
    instrumental, no vocals, cold mechanical verdict, dark industrial sci-fi hybrid with ancient Chinese court ritual percussion, 128 bpm, 4/4, D phrygian, cinematic game score, starts at full force on beat one, no intro, tight 16th-note ticking countdown pulse, distorted analog synth bass ostinato grinding D-D-Eb-D, heavy tanggu war drum, hydraulic metal slams on downbeats, clipped marching snare rolls, four-note verdict motif D-Eb-F-Eb answered F-Eb-D-C on low brass and synth horn, high string tremolo, erhu tremolo, single bianzhong bell tolls, big gong on section turns, sparse cold two-tone alarm D-Eb, relentless, menacing, inevitable, mid-forward mix, strong energy between 200 hz and 4 khz, kick and bass with midrange harmonics, loopable, heavy escalation into full ensemble, short loop tag at opening energy
    ```

    参数：`duration 125`、`bpm 128`、`negative_tags: vocals, choir, spoken word, ambient drone, slow intro, fade-in, comedic, sad, romantic, sub-bass only, epic orchestra`、`style_weight 0.8`、`weirdness_constraint 0.25`、`is_max_mode true`。
- 候选实测（ffmpeg 解码，22050 Hz 单声道；2 s 窗 RMS + FFT）：候选 A −13.1 LUFS / TP −1.1 dBFS，<120 Hz 51.3%、120–4000 Hz 46.8%、>4 kHz 1.9%，频谱重心 684 Hz，BPM≈130.7；候选 B −14.2 LUFS / TP −2.2 dBFS，42.5% / 55.2% / 2.3%，735 Hz，BPM≈127.9。两首均首 0.2 s 内起音、全曲无静音段、尾部 2–3 s 淡出；用户试听后选 A。
- 母带：源 `assets-src/audio/ch01_dream_source.mp3`（候选 A 原文件原样，2,978,646 B，SHA-256 `7c371f49f24d0d3fc66d88db38db89f8be361ad6188b888459903a0ad518ea20`）→ ffmpeg：裁头 0.200 s（去前导静音）、截到 123.400 s（去尾静音）、首 10 ms 淡入、尾 1.5 s 淡出、−2.40 dB 线性增益校准 → MP3 128 kbps CBR / 48 kHz 立体声（无 ID3）。最终 `public/assets/audio/bgm/ch01_dream.mp3`：**123.24 s、1,971,840 B、−16.0 LUFS / TP −3.7 dBFS / LRA 4.9 LU**，SHA-256 `9b8568b0d9b835960858eaaae42d2120170d920c7fd94d2c40831ad648fbc26b`；频段 <120 Hz 51.1% / 120–4 kHz 46.8% / >4 kHz 2.1%、重心 696 Hz（旧版 98.4% <120 Hz / 1.6% 中频）。
- 接入：key `audio.bgm.ch01_dream` 与 `BGM_TRACKS.ch01Dream` 不变，仍在 `ch01.bgm` bundle。金殿过场太监裂皮那一拍 `play('ch01Dream', { hard: true })` 不变（裂皮 → 硬切《清除协议》→ 过场收束 → 战斗开场卡期间同一实例继续 → 卡关闭后从 0 重新起《清除协议》）。新增 `src/battle/bgm.ts` 的 `battleEntryBgmId(setup)`：`battle.ch01.first`（梦域 · 金殿，矿工·清除单元）→ `ch01Dream`；`chase: true` → `ch01KitchenChase`；其余 → `undefined`（走 `SCENE_BGM[battleCh01] = ch01Battle`《刺王杀驾》）。`battle-ch01-scene.ts` 的 `startBattleBgm()` 只把入口 cue 传给 `enterScene`，不写 `SCENE_BGM`、不 `bindScene`。`tools/make-ch01-audio.py` 删除 `dream_loop()` 与 `ch01_dream` 输出（不再覆盖正式曲），旧 40s 占位源留档 `assets-src/audio/ch01/ch01_dream_source.wav`。
- 护栏：`test/battle-entry-bgm.test.ts`（新建：纯函数 / 场景绑定不动 / 闭包 / 源码接线）、`test/battle-defeat-wiring.test.ts`（入口 cue 断言改为 `battleEntryBgmId`）、`test/bgm.test.ts`、`test/ch01-palace-audio.test.ts`、`test/battle-assets.test.ts` 等通过；全量 `pnpm check` 通过：**299 文件 / 3136 用例** + vendor 281/314/426/404 + `assets:check` 421 key + `assets:pass` 全绿。
- 实机验收（390×844 DPR2 headless Chrome，静音探测 `__avmBgm.snapshot()`，证据 `.evidence/audio/qingchu-xieyi-2026-12-28/`）：
  - `battle.ch01.first&phase=opening`：开场卡显示时 `currentId=null`；点「迎战」后 `currentId=ch01Dream`、`durationMs=123240`、`positionMs` 1419→2128、`binding.id=ch01Battle`（场景绑定未变）；
  - 完整流程 `scene.ch01.palace` 逐句推进：`ch01Palace`（118.8s）→ 第 50 拍裂皮 `ch01Dream`（instance 2，123.24s 新曲）→ 开场卡期间同一实例续播（4773→7056→7856 ms）→ 卡关闭 `instance 3` 从 0 起重播（1520→2325 ms）；console 0 error；
  - `battle.ch01.first&phase=mid` → `ch01Dream`；`phase=defeat` → `ch01Defeat`；`battle.ch01.kitchen&phase=mid` / `cining-mid` / `sandbox-mid` → `ch01Battle`（180.0s）；`battle.ch01.kitchen&phase=mid&chase=1` → `ch01KitchenChase`（54.8s）。全部 console 0 error。
- 复核：上架前按谱乐 AI / Suno 条款复核，商店页注明「AI 生成音乐」。

## 48. 矿工·巡逻单元 / 矿工·守卫单元战斗素材（2026-12-28，Seedream 5.5 + 游戏素材大师 sprite/sequence + 本地兜底）

- 用户原话：「矿工·巡逻单元……矿工·守卫单元……和『矿工·清除单元』并列，为三种普通矿工单位。……所需素材你可以用游戏素材大师生成。」（2026-12-28 邮件/会话拍板；与遭遇战 10% 蚀变同批）。
- 身份设定（`assets-src/character/battle/miner-patrol-guard-manifest.json` 记录完整提示词与 picks）：沿用矿工系列锈蚀深青灰铁皮 / 铆钉 / 蓝色关节环 / 猩红眼；**巡逻单元** = 更瘦更高、窄肩细腰长腿、单枚大圆独眼、头顶细长天线 + 小雷达盘、三指机械手、无钻头（与清除单元圆盔横眼缝 + 螺旋钻头一眼可辨）；**守卫单元** = 更宽更壮、叠层弧形护肩、双肩间小圆盔 + 横向猩红眼缝、画面左侧方形铆钉铁盾、右侧夸张巨大液压铁拳、粗短腿宽脚掌。
- 生成链路（与 8 向规范一致）：①身份源图 `game-material-master/image`（Seedream 5.5 `doubao-seedream-5-5-261028`，2048×2048，纯 #00FF00 背景）2 张——巡逻 job `imy71935i58b4ba`、守卫 `imy71936111f11c`；②`game-material-master/sprite` 的 turn 模式（MiniMax，32 帧 360° 转身，固定机位）——巡逻 project `pmy71bw79a24394`、守卫 `pmy71bw7le37fab`，按朝向抽帧成 8 向静态图（巡逻 272×400×8；守卫最宽 428px 归一为 448×400×8；全 8 向人物高 371 / 底边 394 / 水平中心 136 或 224）；③头像 `head_miner_patrol` / `head_miner_guard`（128×128 RGBA 圆形透明，`tools/make-battle-heads.py --only miner_patrol,miner_guard` 从正面静态图派生）；④技能帧条 `game-material-master/sequence`（MiniMax-H3 优云智算，4s 1080P，无提示词优化，取 12 帧）：
  - `miner_patrol_attack_scout.webp`（**侦查攻击**，job `smy71nakt370b34`，12 帧 × 340×400，4080×400，hitFrame 5，originX 0.83416）：全程左侧视、独眼黄色扫描锥残光 + 红白短光痕；v2 `smy71qvmt7808c7` 黄锥更大已弃。
  - `miner_guard_attack_fist.webp`（**铁拳进攻**，`procedural:miner_guard_left+12f-lunge-burst-v1`，12 帧 × 340×400，4080×400，hitFrame 5，originX 0.59706）：**程序化兜底条**（静态 `miner_guard_left.png` + 后坐蓄力→前冲→f05 金白星芒 + 速度线→收势），非 MiniMax 骨骼出拳——三次生成均弃用：`smy71nal18a3be0`（中段转正面 + 出画）、`smy71qvnb26e8ef`（放大 1.6× + 贴脸贴边）、`smy71vcj627dd7b`（首帧重画成正面近景、裁脚)。如需骨骼挥拳可后续覆盖同名文件。
  - `miner_patrol_attack_info.webp`（**信息优势**可选帧条，`procedural:miner_patrol_left+12f-radar-scan-v1`，12 帧 × 272×400，3264×400，hitFrame 4，originX 0.44485）：程序化雷达扫描弧 + 数据粒子 + 独眼脉动（零生成额度，非 AI 动作；已接线为施法表演，不参与命中）。
- 后处理工具：`tools/make-miner-patrol-guard.py`（source-plate / plate / sheet / combine / fallback-fist / fallback-info / despill-static / verify）、`tools/build-miner-patrol-guard-manifest.py`；源绿幕 plate `assets-src/character/battle/miner_{patrol,guard}_turn_source_green.png`；逐文件 bbox / 尺寸 / 中心 / 帧条 stats 在 `assets-src/character/battle/miner-patrol-guard-manifest.json`（54,495 B，sha256 `ca91344c…`）。verify 结果 `.evidence/character/battle/verify.json`（ok=true，3/3；边框 alpha=0、留白≥2px、人物高 361–374、底边 394、despilled 绿度在阈值内）；联络板 `.evidence/character/battle/miner_patrol_guard_attack_contact.png`。
- 资源登记：`src/assets/keys.ts`（`BATTLE_MINER_PATROL_ART` / `BATTLE_MINER_GUARD_ART` / `BATTLE_MINER_PATROL_ATTACKS` / `BATTLE_MINER_GUARD_ATTACKS` / `BATTLE_HEAD_KEYS.minerPatrol|minerGuard` / `BATTLE_HEAD_FOR_ART['miner-patrol'|'miner-guard']`）；`src/assets/bundles.ts`：`battle.kitchen` 20 个新 key，矿工·清除单元旧 12 key 移入 `battle.common`；`src/assets/catalog.gen.json` 已 `pnpm assets:scan`；规格见 `docs/RESOURCE-SPEC.md` 2026-12-28 条。
- 护栏：`test/ch01-miner-infiltration-wiring.test.ts`（art/帧条/资源包登记）、`test/battle-assets.test.ts`（头像 128×128 与闭包）、`test/battle-miner-units.test.ts`；PNG/WebP 的逐像素校验由 `tools/make-miner-patrol-guard.py verify` 执行（`.evidence/character/battle/verify.json`）。
- 复核：Seedream / MiniMax 生成素材按火山方舟与优云智算商用条款复核，商店页注明「AI 生成美术」。

## 49. 普通矿工三单位重新生成：Q 版三头身（2026-12-28，Seedream 5.5 + MiniMax turn + 本地程序化帧条）

- **起因（用户原话）**：「你还是重新生成素材吧。这头身比例不太符合一贯画风。」——0.1.122 只把旧写实 5–6 头身矿工用 `displayScale 0.458` 缩到与周全同高，用户指出头身比例本身不符合一贯 Q 版画风，要求重新生成素材。**本节成果取代 §48 与更早的写实矿工素材记录（文件同名覆盖，历史在 git 中）**。
- **统一美术口径**：三头身 Q 版机器人（大头约占全高 38–42%、短肢大脚、圆润卡通厚涂，沿用锈蚀深青灰铁皮 / 蓝关节环 / 猩红眼）；清除＝圆盔横眼缝 + 短螺旋钻头；巡逻＝单枚大圆独眼 + 短天线 + 雷达盘 + 三指手；守卫＝红眼缝 + 红纹铁盾 + 巨型短臂液压拳。比例参考 `zhou_q_proportion_style.png`（从 `public/assets/img/character/ch01/q/zhou_q_down.png` 取），身份参考各单位旧立绘；参考图与候选板在 `.evidence/character/battle/qrefs/`。
- **生成链路**：
  1. 身份源图 `game-material-master/image`（Seedream 5.5 `doubao-seedream-5-5-261028`，2048×2048，2 张/单位，选 img-00）：清除 job `imy745c079c89f5`、巡逻 `imy745c0g684f7d`、守卫 `imy745c0o8f5f4c`。源图经 `tools/make-miner-patrol-guard.py source-plate` 归一为纯绿安全边，存 `assets-src/character/battle/miner_{clear,patrol,guard}_q_turn_source_green.webp`（q92，省库体积；原 PNG 未入库）。
  2. 转圈：`game-material-master/sprite` 的 turn 模式（MiniMax，32 帧，固定机位）：清除 project `pmy74ao95832034`、巡逻 `pmy74ao9k8a7ae5`、守卫 `pmy74ao9t694adc`。人工选帧 `setTurnPick` + `cutTurnFrames`：
     - 清除：front=0 / downRight=12 / right=16 / upRight=18 / back=26；downLeft/left/upLeft 由对应右三向水平镜像（§48 旧素材亦有 `downLeft` 镜像先例）。
     - 巡逻：front=0 / downRight=13 / right=16 / upRight=18 / back=23 / upLeft=26 / left=28 / downLeft=30。
     - 守卫：front=0 / downLeft=8 / left=10 / upLeft=14 / back=17 / upRight=20 / right=23 / downRight=28。
  3. 守卫白底修补：turn 视频把绿幕掉成浅灰白底（角点≈[237,243,243]）；`make-static-sprite.py` 只删边界连通纯白（>235）不够，封闭在四肢间的白底洞残留。本地在抽静态前把**边界连通浅中性色（min>150、max−min<35）**与**面积≥400px 的浅色连通块**统一替换回纯 `#00FF00`（备份 `.evidence/character/battle/q_work/guard-turn-originals/`），再抽帧；无 AI 重绘。
  4. 静态 8 向：`.dsh/skills/avm-8dir-sprite/scripts/make-static-sprite.py` → `public/assets/img/character/battle/{miner,miner-patrol,miner-guard}/`。清除 **320×400×8**（Q 版大头盔正面 bbox 276×371，原 272 宽会把首帧压矮到 365，故宽到 320；全向 371/底 394/中心 160）；巡逻 **272×400×8**（371/394/中心 136）；守卫 **448×400×8**（371/394/中心 224）。显示 `BATTLE_MINER_ART/PATROL/GUARD.displayScale = 0.458`（与周全同档约 170 设计 px），不靠缩旧素材。
  5. 头像：`tools/make-battle-heads.py --only miner,miner_patrol,miner_guard`（Q 版大头恢复默认 40% 裁切 / 22% 头带；128×128 RGBA 预裁圆）。
  6. 技能帧条（全部 12 帧 / 55ms / 首帧站立 371、底边 ≤394、无贴边；**从新静态图程序化生成，无 AI 重绘，头身比全程一致**）：
     - `tools/make-q-miner-attacks.py`（新）：清除 `miner_attack_sweep.webp`（340×400，4080×400，hit 5，originX 0.52647，钻臂横扫三层弧光）、`miner_attack_thrust.webp`（340×400，4080×400，hit 5，originX 0.57941，钻头突进+青白星芒）、`miner_attack_quake.webp`（340×400，4080×400，hit 6，originX 0.4978，蓄力跃起砸地+地面冲击环/裂纹/尘土；因空中+落地并集首帧高 351）、`miner_patrol_attack_scout.webp`（340×400，4080×400，hit 5，originX 0.60588，独眼黄色扫描锥+红白斩痕+冲刺）。
     - `tools/make-miner-patrol-guard.py fallback-fist / fallback-info`（对新静态重跑）：`miner_guard_attack_fist.webp`（340×400，4080×400，hit 5，originX 0.6）、`miner_patrol_attack_info.webp`（272×400，3264×400，hit 4，originX 0.47243）。
- **清单/工具/护栏**：`assets-src/character/battle/miner-chibi-manifest.json`（`tools/build-miner-chibi-manifest.py` 可重生成，含各向 bbox、6 条 stats、picks/镜像/白底修补记录）；底板 `static8-board.png`、头像 `heads.png`、帧条 `attack-contact.png` 在 `.evidence/character/battle/q_work/`；`test/battle-assets.test.ts`（320/272/448×400 与 0.458）、`test/ch01-miner-infiltration-wiring.test.ts`（清单↔keys 逐项对拍）。
- **复核**：Seedream / MiniMax 生成素材按火山方舟与优云智算商用条款复核；商店页注明「AI 生成美术」。

## 50. 矿工六招全面美化 + 幻影蚀变特效与专属音效（2026-12-28 晚）

- **用户追加**：「全面美化三个矿工的攻击动作和特效，可生成素材。」→ 随后又追加：「幻影变成矿工时候也要有特效和音效」。
- **本节取代 §49 的第 6 条（六条程序化技能帧条）**；§49 的三单位 Q 版静态 8 向、头像与比例口径仍然有效。§48 的旧写实素材只作历史记录。**不改任何战斗数值、技能判定、选招与冷却**。

### 50.1 六条 AI 动作帧条（MiniMax-H3 优云智算，4s / 1080P / promptOptimizer=false）

- 首帧：`tools/make-miner-patrol-guard.py plate` 把 Q 版左向静态（清除 `miner_left.png` 320×400 / 巡逻 `miner_patrol_left.png` 272×400 / 守卫 `miner_guard_left.png` 448×400）放进 1080×1440 纯绿画布（人物高 780 / 脚底 y=1160 / 中心 x=600），存 `.evidence/character/battle/q_attack2/plates/miner{,_patrol,_guard}_left_green.png`（取证，不入库；可复现）。
- `game-material-master/sequence`（首帧图生视频，12 帧；`tools/make-miner-patrol-guard.py sheet` 单缩放、首帧高基准、满量 despill → WebP q92）。全部 12×340×400=4080×400<4096（手机纹理上限），`touchEdges=[]`。
- 最终采用 job（v1/v2 中转向正面或推镜过猛的弃用，sweep/fist 改严格侧身重跑）：

| 技能 | 帧条文件 | 最终 job | hitFrame | originX | 首帧高→scale | 备注 |
| --- | --- | --- | --- | --- | --- | --- |
| 清除·铁臂横扫 | `miner_attack_sweep.webp` | `smy77s6cec9af1a`（v3） | 5 | 0.69565 | 360 → 1.0306 | 严格左侧身，金橙弧光横扫；v1/v2 因出招中转向正面弃用 |
| 清除·钻头突进 | `miner_attack_thrust.webp` | `smy77nakw2b689d` | 5 | 0.69339 | 342 → 1.0848 | 钻头前刺 + 冷白/金橙冲刺光 |
| 清除·核心脉冲 | `miner_attack_quake.webp` | `smy77nal372a6ac` | 5 | 0.66828 | 299 → 1.2408 | 跃起砸地，橙红爆发与地环由序列自带 |
| 巡逻·侦查攻击 | `miner_patrol_attack_scout.webp` | `smy77nalb4e71d0` | 5 | 0.62609 | 364 → 1.0192 | 黄绿独眼扫描锥 + 突进斩痕 |
| 巡逻·信息优势 | `miner_patrol_attack_info.webp` | `smy77nali196ff4` | 4 | 0.6064 | 310 → 1.1968 | 雷达盘/头环扫描，新增帧宽 340（旧 272）；v1 出招中略转向镜头，保留观感较好版 |
| 守卫·铁拳进攻 | `miner_guard_attack_fist.webp` | `smy77s6c422f6e4`（v3） | 4 | 0.56618 | 282 → 1.3156 | 严格左侧身、单臂直拳，铁盾护体；早期几次转正面/收盾弃用 |

- 六条均记录在 `assets-src/character/battle/miner-chibi-manifest.json` 的 `generationStack.attackStrips`（`tools/build-miner-chibi-manifest.py` 重生成）；raw keyed 帧与 stats 在 `.evidence/character/battle/stats/` 及 `~/.dsh/game-material-master/sequence-assets/<job>/`；候选/帧条板 `.evidence/character/battle/q_attack2/`。
- **帧条缩放契约**：AI 动作/特效并集让首帧站立高度只有 282–364（<371），于是 `BattleAttackSheetMeta` / `BattleStrikeStrip` 新增可选 `scale`，`BattleActor.playStrike` 仅出招期间 `setScale(baseScale * (strip.scale ?? 1))`，收势 `finishAttack()` 恢复 `baseScale`；效果是每招**首帧站立图高 371×0.458≈170 设计px** 与站姿一致（实测六招命中帧 scaleX=0.4720/0.4968/0.5683/0.4668/0.5481/0.6025，分别等于 0.458×上表倍率）。站姿、朝向、阴影宽度、目标选区、闪避判定均不变。

### 50.2 命中/施法叠加特效（`src/ui/miner-strike-fx.ts`）

- 接线：`src/scenes/battle-ch01-scene.ts` 的 `animateEnemySkill` 在**命中回调且未闪避**时调用 `playMinerSkillImpactFx`（闪避时不叠）；`miner.patrol.info` 在施法帧条播放前调用 `playMinerInfoCastFx`（施法中雷达环 + 施法者→目标信标连线）。`seed = this.seed + this.state.seq` 确定性；随 `actionSpeed` 缩放时长。
- 各技能叠加（不替代序列自带动作光效，只强化命中阅读）：
  - `miner.sweep`：金橙方向冲击弧 + 火星/金属碎片 + 轻震；
  - `miner.thrust`：冷白/青色突刺光刃 + 钻头火花 + 金橙碎星 + 轻震；
  - `miner.quake`：三层扩散地环（220/320/425 半径）+ 地面裂纹 + 火光/尘屑 + 重震；
  - `miner.patrol.scout`：黄绿扫描锥残影 + 红白短斩 + 数据粒子 + 轻震；
  - `miner.patrol.info`：雷达环 + 信标连线 + 数据粒子（施法，不需命中）；
  - `miner.guard.fist`：金红铁拳冲击锥 + 双环 + 金属碎片 + 重震。
- **刻意不用 `cameras.main.flash`**：实机命中瞬间会整屏泛黄/遮角色；改为局部光弧/环/粒子（镜头震动保留，`reduced` 关闭）。`test/miner-strike-fx.test.ts` 护栏：6 个命中分支、信息优势独立入口、无 flash/无 `Math.random`、`reduced` 透传、`scale` 仅 `playStrike` 使用并在 `finishAttack` 复原。

### 50.3 幻影→矿工蚀变：专属音效 + 两段式特效

- **音效（真实计费，Seed-Audio `seed-audio-1.0`）**：job **`fmy78iyjcb6d244`**，take **`kmy78jelv842f30`**（1.79s / 44.1kHz stereo mp3 / 30,137 B；raw 留底 `.evidence/miner-attack-fx/sfx-raw/`）。提示词：数字故障「滋啦」+玻璃脆响 → 金属齿轮/液压逐级上紧 → 低沉带失真「咚」重击+灼热金属尾音 → 两声金属锁定「咔、叮」；悬疑压迫、无音乐/人声/滑稽音。
- 后期（单声道 24kHz / 112k）：`ffmpeg -i raw.mp3 -af "atrim=start=0.105:end=1.70,asetpts=PTS-STARTPTS,volume=3.2dB,afade=t=in:st=0:d=0.012,afade=t=out:st=1.50:d=0.085,alimiter=limit=0.85" -ac 1 -ar 24000 -c:a libmp3lame -b:a 112k` → `public/assets/audio/sfx/battle_infiltration.mp3`：**1.595s / 23,565 B / 24kHz mono / mean −19.0 dB / max −4.2 dB**（删掉原始 0.123s 前导静音与尾静音，与战斗 SFX 基线同档）。
- 接入：`BATTLE_ASSET_KEYS.sfx.infiltration = 'audio.sfx.battle_infiltration'`，登记 `battle.common`（三场战斗 + 沙盒共用）。`animateInfiltration` 不再用 `sfx.blink`：每只台上幻影换装前播专属音效（第一只音量 0.64、后续 0.5，`rate 1.15`，多只强制全变时避免叠响过载），`reduced` 下仍播放；`test/miner-infiltration-fx.test.ts` 护栏。
- **特效（`src/ui/miner-infil-fx.ts`）**：
  - 蓄力（换贴图前 360ms，`reduced` 100ms）：旧幻影 `flash(0xd0425a)` + 浮动「矿工侵蚀……」+ 暗红地环 + 胸口橙红环 + 红/青故障扫描条（`glitchBars`）+ 红火星 + 轻震（140ms / 0.006）。
  - 显形（`replaceEnemyActor` 后）：白/金/暗红三色环（白 148 / 红 205 / 金 112、78，半径设计px，45ms 延迟红环）+ 竖向红晕白芯光柱（`revealBeam`）+ 故障条 + 金/白/红火星 + 钢灰金属碎片 + 震动（230ms / 0.009）；新矿工 `flash(0xffffff)` 并从 1.16×站姿倍率 alpha 0.28→1 用 280ms `Cubic.easeOut` 交叉显形，`onComplete` 才进入下一只。全程不用全屏闪白；`reduced` 只留静态图形并立即交回回合循环。
- **实机验证**：`.evidence/miner-attack-fx/`（`report.json`、`verify.log`、`shots/hit-*.png`、`shots/infil-*.png`、`board-infiltration.jpg`）；强制 8 只蚀变时台上 4 只逐只触发专属音效（`probe.sfx` 记录 ≥4 次、音量/倍率正确）、4 次 `replaceEnemyActor`、`cache.audio.exists('audio.sfx.battle_infiltration')` 时长 1.595s；六招命中帧抓拍 + 缩放核对 + 6 视口布局 + reduced + 蚀变全部通过，console error 0。

- **自动检查**：`pnpm check` exit 0（`.evidence/miner-attack-fx/check.log`）：主 vitest **303 文件 / 3177 用例**（新增 `miner-strike-fx` 4 条、`miner-infiltration-fx` 4 条），vendor 281/314/426/404，assets **443 key / 443 url**。真 Chromium 20/20、console error 0，证据 `.evidence/miner-attack-fx/`。
- **复核**：Seedream / MiniMax-H3 / Seed-Audio 生成素材按火山方舟、优云智算与火山引擎商用条款复核；商店页注明「AI 生成美术 / 音效」。

## 51. 坤宁宫素材：蒋妃立绘/八向/行走/战斗帧条/BGM/SFX（2026-12-29）

> 需求：坤宁宫蒋妃 Boss 全套美术/音频素材（立绘、Q 版三头身 8 向静态 + 8 向行走、两条战斗帧条、战斗头像、战斗舞台、手谕线索特写、BGM《小皇帝的心事》、4 条 SFX）。仅产出素材与清单/文档，不改 `src/`、资源 key/bundle、舞台目录。清单与全部 sha256/尺寸/提示词/原始 job 快照：`assets-src/kunning/jiangfei-manifest.json`、`.evidence/kunning-assets/`（含 `jobs/` 13 份原始 job JSON、`walk-report.json`、`attack-report.json`、`audio-stats.json`、各 QA JSON）。
>
> **契约文件名**：第二技能帧条为 **`cast_yizhi.webp`**（不产出 `attack_yizhi.webp`）；第一技能为 `attack_fengxiu.webp`。8 个 `walk_{down,up,left,right,down_left,down_right,up_left,up_right}.webp` 与 8 个 `jiangfei_{...}.png` 均已就位。

### 51.1 产出总表（最终文件）

| 类别 | 文件（相对仓库根） | 规格 | 字节 | sha256（前 16 位） |
| --- | --- | --- | ---: | --- |
| 立绘 | `public/assets/img/character/ch01/portrait_jiangfei.png` | 720×900 8bit RGBA 原生透明；bbox (58,1,661,887)，内容 603×886，左右边距 58/59px；四角 α=0、绿主导 0、低 α 近白 0 | 748,522 | `d19e7e2991d1886e` |
| 8 向静态 | `public/assets/img/character/kunning/jiangfei/jiangfei_{down,up,left,right,down_left,down_right,up_left,up_right}.png` | 320×400 RGBA，人物高 371、底边 394、水平中心 ≈160、四周 ≥56px 透明边（up_right 为 up_left 镜像） | 82,988–126,711 | 见 manifest §static |
| 8 向行走 | `public/assets/img/character/kunning/jiangfei/walk_{down,up,left,right,down_left,down_right,up_left,up_right}.webp` | 18 帧 × 224×400 = 4032×400，WebP q92；各帧人物高 357–371、底边 389–394、安全边距 ≥2px、绿主导 0；`right` 镜像 `left`、`up_right` 镜像 `up_left`，其余 6 向真实 AI 视频 | 389,454–585,866 | 见 manifest §walk |
| 战斗帧条·凤袖斥退 | `public/assets/img/character/kunning/jiangfei/attack_fengxiu.webp` | 12 帧 × 340×400 = 4080×400，WebP q92，frameMs=55，hitFrame=3，originX=0.71（起手中心 x=241.4/340），首帧 353h/底 394 | 253,444 | `8ce2416412e0ca53` |
| 战斗帧条·爱妃懿旨 | `public/assets/img/character/kunning/jiangfei/cast_yizhi.webp` | 12 帧 × 340×400 = 4080×400，WebP q92，frameMs=55，hitFrame=4，originX=0.5，首帧 371h/底 394（锚定单缩放 + 椭圆羽化光环窗） | 375,900 | `735a7a37313ff440` |
| 战斗头像 | `public/assets/img/character/battle/heads/head_jiangfei.png` | 128×128 RGBA 预裁透明圆，四周 6px 透明边，圆外 α=0 | 25,140 | `8b8430c77d8c396c` |
| 战斗舞台 | `public/assets/img/battle/ch01/kunning_court.webp` | 720×1280 WebP q92，安全区 x80..640,y600..1160（560×560，无人物/文字/高对比物件） | 182,512 | `bd2bdb0d507f3f35` |
| 手谕特写 | `public/assets/img/kunning/edict_clue.png` | 640×800 RGB PNG；上半部伪书法区 r=11 高斯+feather42 柔化；朱砂爱心/水蓝水花弧线零改动 | 646,257 | `8cac401ea157f70c` |
| BGM | `public/assets/audio/bgm/ch01_kunning_boss.mp3` | 113.952s，128kbps CBR 48kHz 立体声 MP3，−16.4 LUFS，TP −2.5 dBFS，LRA 3.9 LU（v1 圆舞曲版；2026-12-31 战斗重制见 §60） | 1,823,481 | `31d688d5b863ead8` |
| SFX·泉水叮咚 | `public/assets/audio/sfx/kunning_water_chime.mp3` | 1.368s，mono 24kHz 112.3kbps CBR，峰值 −3.0 dBFS，I −25.0 LUFS | 19,197 | `b71634283776e03b` |
| SFX·水心成形 | `public/assets/audio/sfx/kunning_heart_form.mp3` | 1.92s，mono 24kHz 112.2kbps，峰值 −3.3 dBFS，I −17.8 LUFS | 26,925 | `135a52c898071fc4` |
| SFX·心防碎散 | `public/assets/audio/sfx/kunning_barrier_shatter.mp3` | 1.272s，mono 24kHz 112.3kbps，峰值 −4.4 dBFS，I −21.2 LUFS | 17,853 | `7a124ce0803dfc6b` |
| SFX·宫门缓开 | `public/assets/audio/sfx/kunning_gate_open.mp3` | 1.92s，mono 24kHz 112.2kbps，峰值 −3.0 dBFS，I −21.0 LUFS | 26,925 | `3a82161dbe476b86` |

源文件留档：`assets-src/audio/ch01_kunning_boss_source.mp3`（现行 v2 战斗版选中候选 B 的 320kbps MP3 归档，4,579,449 B）、`assets-src/audio/ch01_kunning_boss_source_raw.m4a`（现行 v2 Suno 原样下载，1,970,495 B）；v1 圆舞曲源保留为 `assets-src/audio/ch01_kunning_boss_source_v1_waltz.mp3`（4,594,809 B）与 `ch01_kunning_boss_source_v1_waltz_raw.m4a`（2,101,822 B）、`assets-src/kunning/jiangfei/raw/`（Seedream 原图候选、turn 32 帧、8 条行走 mp4、两条技能序列原始 12 帧与视频、v2 弃稿）。`.evidence/kunning-assets/` 保留全部候选板/联络板：`preview-portrait.png`（深/浅/棋盘）、`preview-jiangfei-sprites.png`、`preview-fx-sfx.png`、`preview-bgm.png`、`preview-stage-edict.png`、`walk-contact.png`、`attack-contact.png`、`static-board.png`、`turn-contact.png`、`turn-selected-final.png`、`turn-diagonals.png`、`head-preview.png`、`edict-board.png`、`stage-safe-zone.png`。

### 51.2 生成 job 摘要

- **图片（Seedream 5.5，`doubao-seedream-5-5-261028`，native alpha；`imageProvider=ark`、`keyBackdrop=transparent`；count 2 选优）**
  - 立绘 `imy8q8q22f92d37`：参考 `portrait_zhou_neutral.png`、`portrait_eunuch.png`；custom 1024×1280、count 2、keying.enabled=false、watermark=false → 选 `out/img-00.png`（居中、完整、3/4 略偏左、双侧 58/59px 留边）。
  - 战斗舞台 `imy8q8q29856e31`：无参考图；custom 1440×2560、count 2、keying off（实际输出 RGBA 全 α=255 不透明）→ 选 `img-00.png`（六狮泉池夹道、中央宫砖走廊干净、暖金粉晚霞、无人物/文字）。
  - 手谕特写 `imy8q8q2f23b155`：无参考图；custom 1024×1280、count 2 → 选 `img-01.png`（右下角朱砂重描爱心 + 水蓝溅水弧线最清楚；上半部 AI 伪书法字后处理柔化）。
  - Q 版三头身全身源图 `imy8qdd6xd4eb80`：参考 `portrait_jiangfei.png`（面容/发饰）、`eunuch_down.png`/`miner_down.png`（三头身比例）；2048×2048、count 2 → 选 `img-01.png`（朱红金线云肩、袖口海棠、高髻金钗步摇、长裙披帛，三分头身）；本地 `prep_turn_source.py` 取稳健 α>60 bbox（571,180,1480,1898）等比缩到高 1638（画幅 79.98%）居中合成到纯 `#00FF00` 2048²。
- **Sprite 项目 `pmy8qfxxe036485`（蒋妃 Q版三头身 战斗八向+行走；auto 审核）**
  - 转圈视频 `video-01a2c1f4-f496-73d5-90cb-6bcdb5507178`（MiniMax-H3，32 帧 768²）；人工挑帧 `front=0, downRight=7, right=9, upRight=12(弃用改镜像), back=16, upLeft=20, left=25, downLeft=27` → `cutTurnFrames` → `make-static-sprite.py` 320×400 → `despill-static`（8 向边缘绿 p95 全部 0）。
  - 8 条行走视频（MiniMax-H3，5.175s 1440² 24fps→768² 解码；任务 id 见 manifest §walk.videoTaskIds）：`front`、`back`（第 3 次重抽成功）、`downLeft`、`downRight`、`left`、`right`、`upLeft`、`upRight`。`back` 前两次生成背景崩坏已弃；`right`、`upRight` 成品分别改为 `left`/`upLeft` 逐帧水平镜像（原因见 §51.9）。
- **Sequence（MiniMax-H3，4s 1080P，promptOptimizer=false，首尾帧均为左侧站立 plate 1080×1440 纯绿：人物高 780、脚底 y=1160、中心 x=600、figureBox (473,380,727,1160)）**
  - `attack_fengxiu`：job `smy8qqvk35266d5`，video task `video-01a2c1fc-f53b-71f6-a619-d57ca27d4fe2`，12 帧 816×1080；纯绿幕完整可用。
  - `cast_yizhi`：job `smy8qqvkadac8e6`，video task `video-01a2c1fc-efd9-749c-b7a6-fd6524fd1509`，12 帧 816×1080；纯绿幕、动作/光弧完整（v1 采用，后处理见 §51.5）。
  - `cast_yizhi` v2 重抽（弃用）：job `smy8r36obcd1383`，video task `video-01a2c206-dce3-7e18-8e69-ebc9ca1ffd12`；收紧光效 prompt 后模型把 f00–f10 背景画成宫殿（仅 f11 纯绿），无法绿键，原始帧留档 `raw/attack_yizhi_v2_rejected/`。
- **Music（Suno `chirp-v6`，custom，instrumental）**：job `amy8q9b4w07cc6c`，generation `gmy8q9p4722fb63`；返回 2 首同名《小皇帝的心事》——A `song-e2573f8f-1036-49f2-a60b-acfe3d85902a`（114.0s）与 B `song-087b6ef0-161d-4715-8da2-a46f4ae1e32d`（114.8s）；选 B。
- **SFX（Seed-Audio 1.0，真实生成每任务 1 take，auto 审核通过后 export）**：`kunning_water_chime` job `fmy8q9yfof4dffa` take `kmy8qabne732a9d`（原 2.50s）；`kunning_heart_form` job `fmy8q9yfz6de3b3` take `kmy8qabj63129e9`（2.00s）；`kunning_barrier_shatter` job `fmy8q9yg85f6d6c` take `kmy8qab97ec2176`（1.38s）；`kunning_gate_open` job `fmy8q9ygef78460` take `kmy8qabnp35c17b`（2.00s）。4 条全部使用 AI take，无程序化兜底。

### 51.3 蒋妃半身立绘（A）

- **提示词要点**：《刺客大战矿工》国风 HD-2D 手绘赛璐璐单人胸像；年轻清丽明制贵妃（约十七八岁，同年级重点班蒋玉的灵动气质 + 华贵妃装）：鹅蛋脸、深棕大眼、秀眉、温婉微甜；朱红明制大袖袍，金线滚边/云肩、袖口绣粉白海棠，高髻配金钗、珠翠簪、垂坠步摇与海棠绢花；半身从胸口以上入画、头占约 46–52%、居中 3/4 略偏、头顶与左右各留 10–15% 透明空白，下身自然裁切；粗深色干净描边、平涂 + 水彩纸纹；严格参考 `portrait_zhou_neutral.png`/`portrait_eunuch.png` 画风；原生透明 alpha、无绿幕/白底/投影/文字/水印/第二人/场景。完整 prompt 见 `image-imy8q8q22f92d37.json`。
- **后处理（`tools/make-jiangfei-portrait.py`）**：读原生 RGBA → 按 α≥8 求 bbox → 透明区 RGB 清零 → LANCZOS 等比缩到内容高 888（宽 603）→ 清 α≤64 的近白过冲噪点（白边像素 319→0）→ 720×900 透明画布顶部对齐居中。**质检 `portrait-qa.json`**：720×900 RGBA 8bit；四角 α=[0,0,0,0]；bbox=(58,1,661,887)；内容 603×886；左右边距 58/59、上 1、下 13；opaque 313,020 / semi 12,234 / transparent 322,746；绿主导 0（含边缘 0）；低 α 近白 0；min non-zero α=8；pass=true。
- **复核**：已肉眼查看深/浅/棋盘三底（`preview-portrait.png`）；头顶发髻/步摇完整、双眼与面部清晰、无白/绿边；源图候选 2 张均留档于 `.evidence/kunning-assets/portrait-candidate-0{0,1}.png`。注意：候选 01 头略大但两侧被源画布裁到边，故未选。

### 51.4 Q 版三头身八向静态（B1）

- **提示词要点**：严格参考 `eunuch_down.png`/`miner_down.png` 的 Q 版三头身（约 3 头高，含高髻头占全高 36–40%），短四肢圆身绣花鞋；以 `portrait_jiangfei.png` 为面容基准；朱红金线交领大袖宫装 + 金线云肩 + 袖口海棠 + 金线腰带 + 朱红长裙 + 淡金粉披帛；单人全身直立正面、居中，人物高约 80%、四周留透明空白；平涂赛璐璐粗深描边；原生透明底、无阴影/地面/道具/文字/水印/第二人/场景。
- **转圈与选帧**：Sprite 项目 `pmy8qfxxe036485`，源 `assets-src/kunning/jiangfei/turn_source_green.png`；`runTurnVideo` 生成 32 帧（`turn/turn.mp4` 留档 `raw/turn/turn.mp4`），默认截帧 `front=0, downRight=5, right=9, upRight=13, back=16, upLeft=21, left=25, downLeft=29` 中 downRight/upLeft 角度偏正偏背，人工 `setTurnPicks` 重挑为 **front=0, downRight=7, right=9, upRight=12, back=16, upLeft=20, left=25, downLeft=27**（f07=右前 3/4、f27=左前 3/4、f12=约 3/4 背右、f20=3/4 背左、f16 纯背无五官）。
- **静态口径与降级**：`make-static-sprite.py` 8 向 320×400，统一人物高 371、底边 394、水平中心 ≈160；`despill-static` 后 8 向边缘绿 p95 0.0、绿主导像素 0、四边 α=0。**`up_right` 不用 f12**：f12 视感更接近右正侧且与 up_left 不对称，最终改为 `jiangfei_up_left.png` 水平镜像（与 `walk_up_right` 同源，保证站立→行走一致）；其余 7 向为 turn 真实截帧。**质检 `jiangfei-static-qa.json`**：8 向 h=371、bottom=394、bbox 宽 121–207、左右边距 ≥56px、pass=true。

### 51.5 八向行走 sheet（B2）

- **提示词要点（`savePrompts`，8 方向逐向锁定）**：固定机位、镜头高度胸口、不推拉摇移；纯 `#00FF00` 绿幕从第一帧保持到最后（无阴影/地面/渐变）；只有这一位 Q 版三头身贵妃；保持朝向/大小/三头身比例全程不变，不转身不拉长腿；原地小步走 3–4 步（裙摆下交替迈步露绣花鞋尖、袖口/披帛轻晃）；每向追加朝向锁定（front 正脸正对、back 全背无五官、left/right 正侧面、downLeft/Right 约 45° 3/4 正面、upLeft/Right 约 45° 3/4 背面）。back 因前两次失败，第 3 次改用更简洁的纯绿摄影棚 prompt（不提宫室词）。
- **后处理（`tools/kunning-assets/build_walk_sheets.py`）**：768² 解码 → 严格纯亮绿帧筛选（边框环 `greenness>180` 占比 ≥0.90、中位 greenness ≥180、中位 RGB R<60/B<90；过滤变暗绿/米色背景帧）→ 绿度软键 `(190−g)/120` + `eg.prepare()` 连通块清噪 + 边缘去污 → 步态周期搜索（lag 20–40 帧，最小化首尾缩略图差）+ 成品接缝重挑（±2 lag/±3 start）→ 并集 bbox 单缩放目标 371 / 底边 394 / 中心 160，±12% 缩放趋势校正防逐帧缩放漂移 → 满量 despill（g=min(g,max(r,b))）→ 18 帧等间隔采样（round 取整）→ WebP q92。**质检 `walk-report.json`**：8 向均 18 帧×224×400、总宽 4032≤4096；最小透明边距 2px；边缘绿 p95 全 0.0、绿主导 0；各向周期/帧号/接缝读数见 manifest。
- **真实 vs 镜像（如实记录）**：
  - 真实 AI 行走 6 向：`down`（front.mp4 仅前 ~1.9s 纯亮绿，周期取帧 5..27，lag 23）、`down_left`（downLeft.mp4，start 91/lag 25）、`down_right`（downRight.mp4，start 89/lag 31）、`left`（left.mp4，start 35/lag 31）、`up_left`（upLeft.mp4，start 8/lag 36）、`up`（back.mp4 第 3 次重抽，start 52/lag 23，接缝差 2.12 极顺）。
  - 镜像 2 向：`right` = `left` 真实行走逐帧水平镜像（原 right.mp4 仅约前 17–18 帧为纯亮绿，0.75s 后背景由 (0,230,0) 渐变到暗绿 (0,217,60)，软键会留半透明底；静态 right 宽 158 与镜像 left ~160 一致）；`up_right` = `up_left` 真实行走逐帧水平镜像（原 upRight.mp4 从右侧脸一路转到正背，朝向错误）。
  - 已知偏差：`up` 为并集宽度受限（union 374×624 → 220×367，边距 2），首帧 360h/底 390，全周期 357–365h、390–394bottom；其余向首帧 364–371h、底 391–394。`down`/`down_left`/`down_right` 首尾缩略差 17.9–22.8（相邻帧差 6.4–7.8），循环接缝略大于相邻帧差，建议实机若见轻微跳变可优先做相位微调（不改帧数/尺寸）。

### 51.6 战斗帧条：凤袖斥退 / 爱妃懿旨（C）

- **首帧 plate**：从 `jiangfei_left.png` 用 `tools/make-miner-patrol-guard.py plate` 生成 1080×1440 纯 `#00FF00`：人物高 780、脚底 y=1160、中心 x=600、figureBox (473,380,727,1160)，作为两条序列的首帧与尾帧（`.evidence/kunning-assets/plates/{fengxiu,yizhi}_left_green.png`）。
- **Sequence 公共设置**：MiniMax-H3 优云智算，首尾帧模式，duration 4s，resolution 1080P，promptOptimizer=false，frameCount 12；紫绿幕最高优先级 + 锁定左侧视不转身 + 机位不缩放 + 首尾同姿回站。完整 prompt 见 `sequence-smy8qqvk35266d5.json` / `sequence-smy8qqvkadac8e6.json`。
- **`attack_fengxiu.webp`（凤袖斥退）**：prompt 要点「左侧身微微蓄势、左袖收向胸前 → 向画面左前方轻巧拂袖甩出（袖口海棠与淡金披帛拖出短弧）→ 仅一小道粉金弧形流光与 2–3 片海棠花瓣，范围≤一臂、不得过头/变长白带 → 收袖回正回到首帧」。12 帧观察：f00 站立、f01 蓄势、f02 起弧、f03 弧光最盛、f04–f06 余势/花瓣、f07–f11 收势回站。**hitFrame=3**，frameMs=55。后处理复用 `make-miner-patrol-guard.place_sheet()`（`eg.prepare` 连通块清噪 + 并集缩放 + 满量 despill），安全边距设为 2px：union 560×589 宽受限 → 统一缩放 0.60000 → 336×353，drawX=2、drawY=41；首帧 353h/底 394，全条 351–353h、底 394、宽 111–335、minMargin 2、无贴边、绿主导 0、边框 α 0、边缘绿 p95 4.0。**originX=0.71**（首帧身体中心 x=241.4/340），originXMirrored=0.29。
- **`cast_yizhi.webp`（爱妃懿旨）**：v1 prompt 要点「左侧身双袖叠于身前俯首 → 双袖缓慢抬至胸/面前、掌心朝上，身体前方与头顶上方浮现暖金+淡粉柔和光弧（水流花瓣汇聚感）与金粉光点飘升 → 光弧化金粉消散、回站」。12 帧（v1）观察：f00 站立、f01 起势、f02 抬袖起弧、f03–f06 光弧全盛、f07 渐散、f08–f10 金光淡化收势、f11 回站。**hitFrame=4**，frameMs=55。**后处理不是并集 fit**：v1 光环并集 790×853，直接并集缩放首帧仅 252px 高/底 362，违反「首帧站立基准」；重抽 v2（`smy8r36obcd1383`，收紧掌前小弧光）得到宫殿背景（f00–f10 非绿幕）弃用。最终采用锚定单仿射缩放：由 v1 首帧量得角色 box 高 587、脚底 872、中心 448（816×1080 帧），统一缩放 s=0.63203（站立 371、脚底 394、中心 170、originX=0.5），全部 12 帧同一变换（非逐帧 fit）；再以椭圆羽化窗（中心 (170,208.5)，rx=170、ry=215，内 0.88 不受影响→外 0.965 透明，最外 2px 清空）把过大的外层光环柔化成角色周身光晕并确保无贴边；满量 despill。成品首帧 371h/底 394；全条 367–395h、底 394–398（398 为光晕底边）、宽 119–325、minMargin 2、无贴边、绿主导 0、边框 α 0、边缘绿 p95 5.0。原始 v1/v2 帧与视频、报告、弃用说明均在 `raw/attack_yizhi_v1`、`raw/attack_yizhi_v2_rejected`。
- **复核**：已肉眼查看 12 帧联络板 `attack-contact.png` 与 `preview-fx-sfx.png`：纯绿/透明底、无宫殿/第二人/道具/文字/贴边，每帧人物完整；cast_yizhi 光晕为柔化收束后的圆晕（非原生完整大环），如战斗需要更大光环可由场景层再叠加特效/光晕。

### 51.7 战斗头像 / 舞台 / 手谕（D/E/F）

- **`head_jiangfei.png`**（`tools/kunning-assets/build_head.py`，复用 `tools/make-battle-heads.py` 的 `crop_head/square_with_padding/circular_alpha`）：从 `jiangfei_down.png` 正面静态裁头部（cropRatio 0.40、headBand 0.22：figure_top=23、head_center_x=158、crop_side=148、crop_left=84、crop_top=23）→ 等比缩到 116×116 → 128×128 画布四周留 6px → 圆形 alpha 预裁。**QA `head-qa.json`**：128×128 RGBA；四角 α=0；外圈 6px α 最大 0；opaque 6,579 / transparent 8,166；pass=true。预览 `head-preview.png`（深/浅/棋盘/放大）。
- **`kunning_court.webp`**（`tools/kunning-assets/build_stage.py`）：Seedream 5.5 1440×2560 原画（`img-00`）→ LANCZOS 720×1280 → 饱和度 0.90、轻微暖调（R×1.025/B×0.975）、整体压暗 ×0.80、径向暗角最多 −24%、走廊带（y 430–1275）在 560×560 安全区（x80..640,y600..1160）外侧柔化再压暗 17%、上下边缘 10% 压边 → WebP q92 182,512 B。**QA `stage-qa.json`**：安全区亮度均值 0.321/std 0.134、高频平均梯度 0.0154（低对比干净），整图亮度均值 0.345；安全区内无人物/文字/石狮/灯笼/图案，仅宫砖地面与两侧极少量水面/石栏过渡（预览 `stage-safe-zone.png` 黄框）。原画完整保留顶部宫墙金瓦、六狮泉池、宫灯、暖金粉霞光。
- **`edict_clue.png`**（`tools/kunning-assets/build_edict.py`）：Seedream 5.5 1024×1280 原画（`img-01`）→ 上半部伪书法区（x20..1004,y110..590）GaussianBlur r=11 + 42px 羽化蒙版，把 AI 乱码字形晕成不可辨识的「模糊半句情话」墨痕；中段浓墨团/涂改线保留；右下角朱砂重描爱心与水蓝溅水弧线、淡墨滴痕完全不动 → LANCZOS 640×800 PNG。**QA `edict-qa.json`**：爱心区 diff=0.0、水花区 diff=0.0、文字区 diff=36.15（确实被柔化）；朱砂红像素 19,700、水蓝像素 381；已肉眼复核心形明显、水花弧线明显、上半部无可读汉字/无乱码、无「六狮/喷泉/爱心阵」等解法文字。

### 51.8 BGM《小皇帝的心事》（G，v1 圆舞曲版；2026-12-31 邮件 uid=294 战斗重制见 §60）

- **参考曲**：`~/.dsh/game-material-master/music-jobs/amwh4v9l6c392d6/job.json`《小皇帝的早朝》（金殿过场 BGM）——Suno `chirp-v6`，Suno 返回 118.8s，`settings/tags` 关键：`instrumental, Chinese palace court comedy, guofeng, playful ceremonial march, 116 BPM, 4/4, bright suona, plucked pipa, guzheng, dizi flute, low tanggu drum, woodblock, bianzhong bells...`，style_weight 0.7、duration 120、is_max_mode true。
- **变调版设计**：同题材诙谐宫廷古风 + 五声调式骨架；由庄严滑稽转向少年皇帝暗恋的轻快俏皮「心跳圆舞感」；100–112 BPM（设 104 BPM / 3/4 圆舞律动）、轻快俏皮木鱼 + 轻鼓点 + 似心跳小鼓、琵琶轮指/古筝/笛子主奏、暖金粉霞感、可循环、instrumental、约 100–125s；负向：vocals, choir, spoken word, epic orchestra, heavy rock, sad, dark, slow, ambient drone, rap。完整 prompt/note/tags/params 见 manifest §bgm 与 `jobs/music-amy8q9b4w07cc6c.json`。**无音频 cover/参考音频输入**（Suno custom 文本生成），不保证与原曲同旋律动机，只保证同风格/同调式设定下重新生成；Suno 标题为生成参数自带，非人工命名。
- **候选读数**（`raw-audio-analysis.json`；Suno 返回实为 48kHz opus-in-m4a，ffprobe 114.76/114.80s）：A `song-e2573f8f…` RMS −14.87 dB、峰值 +2.56 dB、频谱质心 562Hz、LRA 2.3 LU、自相关节拍 104.8 BPM、500–2k 占 45.3%；B `song-087b6ef0…` RMS −14.45 dB、质心 618Hz、LRA 4.0 LU、节拍 103.4 BPM（自相关峰 0.58s/1.718s 三拍）、120–500Hz 30.5% / 500–2k 58.9% / >4k 2.7%。选 **B**：更贴近 104 BPM 目标、中频更明亮更适合手机外放呈现琵琶/古筝/笛子/木鱼；无人工试听（auto 审核，仅客观指标）。
- **母带（`tools/kunning-assets/process_audio.py bgm`）**：对选中的 B（原始 m4a 2,101,822 B）先归档 320k MP3 源 + 原样 m4a；atrim 保留 0.232–114.140s（节目 113.908s，去掉首 0.232s 与尾约 0.66s 静音/尾音）、10ms 淡入、1.5s 淡出 → loudnorm 两遍（I=−16、TP=−1.0、LRA=7，linear）→ libmp3lame 128kbps CBR、48kHz、立体声、`-write_xing 0`。**成品读数**：113.952s，128.0kbps CBR（流 128.0kbps），48kHz 2ch，1,823,481 B；**−16.4 LUFS**、LRA 3.9 LU、**TP −2.5 dBFS**、max_volume −2.6 dB、mean −18.8 dB；波形/首尾淡入淡出见 `preview-bgm.png`。

### 51.9 四条 SFX（H）

四条均为 Seed-Audio 1.0（火山引擎，settings：mp3/44100Hz/speechRate 0/loudnessRate 0/pitchRate 0/watermark false，reviewMode auto，各 1 take 通过后 export；导出原始 take 原样复制到 `.evidence/kunning-assets/sfx-raw/`）。prompt 为导演脚本式（声源+环境+强度/节奏+时长+禁项），完整见 manifest §sfx：

1. **`kunning_water_chime`**：清亮泉水「叮咚」：水滴落泉面，先清脆高音「叮」、约 0.25s 后略低「咚」，带清透涟漪尾音自然衰减，约 1.0s，纯净空灵近景干声，无风/无音乐/无人声/无嘈杂。原 take 2.50s/41,422 B → 保留 0.14–1.45s、淡出 0.25s、增益 −5.58 dB（原 take 峰值过 0 dBFS 已削顶，裁后归一化至峰值 −4）→ **1.368s** / 19,197 B / 112.3kbps / 峰值 −3.0 dBFS / mean −28.4 dB / I −25.0 LUFS。**备注**：目标「约 1.0s」，实际保留双声+尾音为 1.368s（略长于目标，不截断第二声）。
2. **`kunning_heart_form`**：水流汇聚成形 + 暖金升华和弦 shimmer：前 ~0.6s 多股细流水汇拢，中段水晶风铃/玻璃泛音向上扬起，尾段金光扩散长尾，约 2.0s，温暖治愈心动，无旋律/人声/爆炸。原 take 2.00s/33,480 B → 0.10–1.96s、淡出 0.16s、增益 +11.30 dB → **1.92s** / 26,925 B / 112.2kbps / 峰值 −3.3 dBFS / mean −19.4 dB / I −17.8 LUFS。
3. **`kunning_barrier_shatter`**：玻璃/冰晶护膜碎裂成金粉：一记中心向外清脆玻璃冰晶碎裂 + 细密碎晶叮铃 + 金粉闪烁余音迅速衰减，约 1.4s，明亮清透干净，无旋律/人声/爆炸轰鸣/低频噪音。原 take 1.38s/23,449 B → 0.09–1.30s、淡出 0.10s、增益 +10.06 dB → **1.272s** / 17,853 B / 112.3kbps / 峰值 −4.4 dBFS / mean −23.0 dB / I −21.2 LUFS。
4. **`kunning_gate_open`**：厚重朱漆木门缓开：门闩松动轻响 → 沉重大木门推开、低频木摩擦 + 略迟钝门轴「吱呀——」→ 暖光余韵（轻微钟磬泛音+暖风）收尾，约 2.0s，古朴庄重温暖，无旋律/人声/现代机械声。原 take 2.00s/33,480 B → 0.08–1.95s、淡出 0.10s、增益 +11.86 dB → **1.92s** / 26,925 B / 112.2kbps / 峰值 −3.0 dBFS / mean −19.9 dB / I −21.0 LUFS。

统一后期（`tools/kunning-assets/process_audio.py sfx`）：atrim 去头尾静音 → 淡入 6–12ms/淡出 0.10–0.25s → 按裁后峰值归一到 −4 dBFS → alimiter 0.85 → 单声道 24kHz、libmp3lame 112kbps CBR、`-write_xing 0`。**复核**：仅用波形包络/峰值/响度/频谱客观读数核对（`preview-fx-sfx.png`、`audio-stats.json`），未做人工试听；若实机听感（如水流/木门拟真度）不理想可再定局部替换。

### 51.10 脚本、证据与复现

- **脚本**：`tools/make-jiangfei-portrait.py`；`tools/kunning-assets/{prep_turn_source,build_static_qa,build_head,build_walk_sheets,build_attack_sheets,build_stage,build_edict,process_audio,build_previews,build_manifest}.py`。后处理全部纯本地确定性（Pillow/numpy/ffmpeg 8.1.1）；除 AI 生成外无任何第三方美术/音频素材。
- **证据目录** `.evidence/kunning-assets/`：`portrait-qa.json`、`jiangfei-static-qa.json`、`walk-report.json`、`attack-report.json`、`cast_yizhi-report.json`、`attack_fengxiu-report.json`、`head-qa.json`、`stage-qa.json`、`edict-qa.json`、`audio-stats.json`、`raw-audio-analysis.json`、`bgm-master.log`、`sfx-process.log`、`walk-build.log`、`walk-up-build.log`、`walk-right-build.log`、`attack-build.log`、`jobs/*.json`（13 份源 job 快照）、`music/songA.m4a`、`music/songB.m4a`、`sfx-raw/*.mp3`、各类候选原图 `*-candidate-*.png`、`turn-contact.png`、`turn-diagonals.png`、`turn-selected-final.png`、`walk-contact.png`、`attack-contact.png`、`preview-*.png`。
- **复核提醒**：
  1. **人工试听**：BGM 与 4 条 SFX 均由 AI 生成、仅客观指标自动审核；上线前请至少人工听一遍（重点：BGM 是否够「爱情喜剧/圆舞感」、`water_chime` 双声是否过慢/过长、`gate_open` 是否偏低沉闷、`heart_form` 是否够「升华 shimmer」）。
  2. **cast_yizhi 视觉确认**：首版大光环被椭圆窗柔化收束为周身光晕；如希望完整大圆环，需在战斗层叠特效或重抽（第 3 次重抽有背景崩坏风险）。
  3. **walk 循环接缝**：`down`/`down_left`/`down_right` 的 seam/adjacent 比约 2.3–2.9，实机若见循环微跳可做相位微调或加 1 帧交叉淡化；`up` 首帧 360h/底 390（并集宽受限）。
  4. **镜像记录**：`right` 镜像 `left` 行走、`up_right` 镜像 `up_left` 行走、静态 `up_right` 镜像 `up_left`；其余为真实 AI 生成方向。`up` 为第 3 次重抽成功的真实背面行走。
  5. **文件名**：`cast_yizhi.webp` 为契约名；静态 `jiangfei_*.png`、行走 `walk_*.webp` 命名与键约定一致，由接入方写入 `src/assets/keys.ts`/`bundles.ts`/stage catalog（本任务未改 `src/`）。
  6. **合规**：Seedream 5.5（火山方舟）、MiniMax-H3（优云智算）、Suno（chirp-v6）、Seed-Audio 1.0（火山引擎）生成素材按各自商用条款复核；商店页注明「AI 生成美术 / 音效」。

## 52. 坤宁宫立物（2026-12-29 用户反馈返工；游戏素材大师 Seedream 5.5 原生透明，共 11 次生成）

- **缘由**：邮件 `02-standees.jpg` 里 10 张立物是 `tools/kunning_art.py` 用 Pillow 直接画的，用户指出「有些素材是直接画的？有些不好看，改成游戏素材大师生成吧」，并要求移除摊棚、宝箱类改用旧地图素材。旧 10 张程序绘图（含 `stall`、`draft-box`）全部废弃：`stall` 直接删除；`draft-box` 不再单独生成，运行时与 preview 都复用御膳房 / 慈宁宫同款 `img.ui.ch01.kitchen.chest.closed`（`public/assets/img/ui/ch01/kitchen/chest_closed.png`，旧地图同一张图、`ChestView` 同一套开合）；其余 8 种改用游戏素材大师 image 模块（`createImageJob` → `saveImageJob` → `runImageJob(count:1)` → `getImageJob` 选型；Seedream 5.5、2K、`keyBackdrop=transparent` 原生 RGBA、auto 审核）。每张 prompt 都要求「背景完全透明（真实 RGBA 透明通道）、只画本体、不要地面/天空/文字水印/拼图」，画风为「明制宫廷御花园 2.5D 俯视偏斜（约 45°）、半写实国风像素混合独立立物、与慈宁宫立物同档、温润低饱和、左上柔光」。
- **选型与后续**：8 种首轮各 1 张；`hedge`（首轮 `imy8tmlhj69d5b6` 过短）、`lantern`（首轮 `imy8tmlhp73fc7c` 过细）、`tree-bare`（首轮 `imy8tmli600e14b` 过瘦）各单张重跑 1 次；共 **11 次生成 / 11 次计费**。2K 原图仅做 alpha<16 底噪清零 → bbox 裁切 → premultiplied-alpha LANCZOS contain 进精确源画布（底边锚 bottom-2px、四周透明边 ≥2px）→ 输出 RGBA webp q92 method=6；**无 Pillow 重绘**。
- **最终清单（jobId / 源尺寸 / 字节）**：

| kind | jobId | 源 px（游戏 2× 显示） | 最终 webp | 文件 |
| --- | --- | --- | --- | --- |
| rockery（太湖叠石） | `imy8tm6l45da072` | 144×140 | 8,080 B | `public/assets/img/map/ch01/kunning/standees/rockery.webp` |
| flowerbed（白石围边绣球花坛） | `imy8tmlh17d8621` | 144×92 | 8,056 B | `.../standees/flowerbed.webp` |
| stele（御花园残碑） | `imy8tmlhce8ebfa` | 96×140 | 5,416 B | `.../standees/stele.webp` |
| hedge（横向低绿篱） | `imy8tpusm24445d` | 144×46 | 2,536 B | `.../standees/hedge.webp` |
| lantern（红金六角宫灯） | `imy8tpuswef4242` | 44×92 | 3,464 B | `.../standees/lantern.webp` |
| edict-pile（红绳明黄卷轴废谕堆） | `imy8tmlhv8c4d00` | 144×94 | 7,674 B | `.../standees/edict-pile.webp` |
| tree-bloom（盛放海棠） | `imy8tmli125fd5c` | 144×188 | 15,114 B | `.../standees/tree-bloom.webp` |
| tree-bare（枯枝带残瓣海棠） | `imy8tput50d9762` | 144×188 | 15,516 B | `.../standees/tree-bare.webp` |

- **已删除**：`public/assets/img/map/ch01/kunning/standees/stall.webp`（5 处摊棚物件一并从 `KUNNING_PROPS`/ASCII/keys/bundles 移除）、`.../standees/draft-box.webp`（改用 `chest_closed.png`）；归档旧图在 `.evidence/kunning-props/before/`（含 `standees-sheet-old.png`）。
- **存档与证据**：源 PNG + 选中 2K 原图在 `assets-src/kunning/standees/`（`README.md` 说明脚本与选型）；`.evidence/kunning-props/report.json`（每 kind 的 jobId、原始输出绝对路径、prompt 全文/摘要、重跑记录、alpha 统计）、`board-before-after.jpg`（旧 10 件 vs 新 8 件）、`preview-2x-nearest.png`（游戏 2× NEAREST 观感）；文档图 `docs/images/kunning/standees-ai-before-after.jpg`、`standees-ai-2x.jpg`。合成脚本 `tools/compose-kunning-map.py` 已改为只读这些 webp（`standee_image` / `STANDEE_SOURCE_SIZES`）+ `CHEST_CLOSED_PNG`，不再生成/覆写立物；`tools/kunning_art.py` 仅剩 `K` 配色表。

## 53. 坤宁宫全面优化：闪回食堂 CG、青花瓷/铜器立物、正俯视莲簇与四狮引泉手谕（2026-12-30）

> 需求背景：用户要求坤宁宫全面优化，并明确点名「闪回插图整个重新生成就行，现在这个太离谱了」，同时授权调用游戏素材大师真实生成。本批替换旧的程序拼贴闪回插图与爱心手谕，新增四狮莲池配套立物与正俯视莲簇，重画废谕纸堆。
> 全部 AI 图均通过 `game_material` → `image` 模块生成（`imageProvider=ark`，火山方舟 **Seedream 5.5 `doubao-seedream-5-5-261028`**，`watermark=false`）。**未修改全局 `keyBackdrop`/`arkModel`/`arkSize` 配置**（不影响并行任务）；所有任务 `keying.enabled=false`，**全程未调用 `keyImageJob` 本地抠像**。透明立物用 Seedream 5.5 原生 RGBA Alpha；不透明 CG 与手谕底图在 prompt 中明确满幅不透明（成品 raw `alphaMin=255`）。立物全部由 AI 生成，**没有使用 Pillow/Graphics 画立物**。完整 prompt、settings、refs、job log 快照与 sha256 见各目录 `manifest.json` 与 `jobs/image-*.json`。

### 53.1 计费与重跑明细

- **合计真实生成并计费 10 张图片**（每次调用均 `count=1`，失败张数 0；所有重跑均只重跑不达标项）：
  - 闪回 CG-A：`2` 张（v1 job `imy9crqkxb5a59c` 因人物视线/手肘动作/头顶位置偏差未选；v2 job `imy9d02g904dfec` 入选，达任务设定的 A≤2 上限）。
  - 闪回 CG-B：`1` 张（入选 job `imy9d8mlse9309e`，首轮一次入选，在 B≤2 上限内）。
  - AI 立物与莲簇：`6` 张出 `5` 件成品——flowerpot、flowerpot 以外的 censer、edict-pile、lotus-cluster 各首轮 1 张入选；`crane` 首轮 `imy9crqlj656e2d` 侧面过瘦（contain 后宽仅占画布 52.7%）重跑 1 次，`imy9d02gh1293fb` 入选。
  - 手谕底图：`1` 张（job `imy9crqlw9c3e9e` 首轮一次入选，任务上限 2 次未用满）。

### 53.2 最终产物规格与来源

| 素材 | 资源 key | 文件路径（`public/` 下） | 规格 | 字节 | sha256（前 16 位） | 入选 jobId |
| --- | --- | --- | --- | ---: | --- | --- |
| 食堂闪回 CG-A（郑卿看呆出神、周全肘拐坏笑） | `img.cg.ch01.kunning.flashbackA` | `assets/img/cg/ch01/kunning_flashback_a.webp` | 1080×1920 RGB WebP q90 | 210,132 | `7e421a409a8af8d8` | `imy9d02g904dfec` |
| 食堂闪回 CG-B（郑卿回神涨红结巴、周全后仰坏笑） | `img.cg.ch01.kunning.flashbackB` | `assets/img/cg/ch01/kunning_flashback_b.webp` | 1080×1920 RGB WebP q90 | 221,904 | `e9362eb4f6af9a08` | `imy9d8mlse9309e` |
| 青花瓷海棠花盆立物 | `img.map.ch01.kunning.standee.flowerpot` | `assets/img/map/ch01/kunning/standees/flowerpot.webp` | 136×124 RGBA 原生透明 WebP q92 | 12,230 | `f900fb5019cff8ff` | `imy9crql7d3b25a` |
| 青铜三足双耳香炉立物 | `img.map.ch01.kunning.standee.censer` | `assets/img/map/ch01/kunning/standees/censer.webp` | 144×150 RGBA 原生透明 WebP q92 | 10,796 | `ec8834927cfa0448` | `imy9crqld4ac0de` |
| 青铜瑞鹤立像立物 | `img.map.ch01.kunning.standee.crane` | `assets/img/map/ch01/kunning/standees/crane.webp` | 112×152 RGBA 原生透明 WebP q92 | 7,514 | `8f655bf4544fa42c` | `imy9d02gh1293fb` |
| 废谕纸堆立物（覆盖重画） | `img.map.ch01.kunning.standee.edictPile` | `assets/img/map/ch01/kunning/standees/edict-pile.webp` | 144×94 RGBA 原生透明 WebP q92 | 7,208 | `19a4030b10792801` | `imy9crqlp01fd17` |
| 正俯视荷叶莲花簇 | `img.map.ch01.kunning.lotusCluster` | `assets/img/map/ch01/kunning/lotus-cluster.webp` | 160×160 RGBA 原生透明 WebP q92 | 11,528 | `981f66f02c6ef099` | `imy9crqls5e3f05` |
| 四狮引泉手谕线索图（覆盖旧爱心手谕） | `img.kunning.edict_clue` | `assets/img/kunning/edict_clue.png` | 640×800 RGB PNG | 669,075 | `535aa636dd1fe140` | 底图 `imy9crqlw9c3e9e` + PIL 确定性合成 |

### 53.3 参考图、构图安全区与后处理口径

- **闪回 CG-A/B 参考图与风格**：图一参考 `public/assets/img/cg/ch01/wake.webp`（日系手绘赛璐璐 + 柔和水彩纸纹 + 暖金午后光影 + 中国高中蓝白 polo 校服真值），周全参考 `public/assets/img/character/ch01/portrait_zhou_neutral.png`，郑卿参考 `portrait_zheng_sleeping.png` 裁掉被子后的头肩（`(0,0,720,590)`，避免模型画被子和闭眼）。CG-B 图一为选定 A 的 raw 原图，保证同机位同构图差分。
- **场景红线核对**：食堂午餐暖金阳光、不锈钢餐盘（红烧肉/青菜/米饭）、远景右上方蓝白校服高马尾女生低头看书零交流；A 为郑卿筷子悬空失神望向远处 + 周全肘拐坏笑，B 为郑卿满脸耳根涨红结巴指红烧肉 + 周全收肘后仰坏笑。**两图均无爱心、无可读汉字/乱码标语、无宇航员/太空/星球、无古装宫殿、无被子翅膀**。两人头部完整落在 y=28%–50% 安全框内（QA 线含 `0.09H / 0.28H / 0.50H / 0.74H` 及辅助虚线）。
- **CG 后处理**：原图 raw（1440×2560，alphaMin=255）→ RGB → LANCZOS 缩至 1080×1920 → WebP `quality=88–90, method=6`。>4MB raw 大 PNG 存 `.evidence/kunning-opt/cg-raw/`，`assets-src/kunning/cg/` 存 ≤3MB 无损精选源 WebP + job JSON + `manifest.json`。
- **立物后处理**（`.evidence/kunning-opt/process_standees.py`）：原生 RGBA → 低 alpha 坡道去底影（`alpha'=clip((alpha-46)*255/209,0,255)`，清除原生透明图底层 alpha≈10–35 的极淡方影）→ alpha bbox 裁切 → premultiplied `RGBa` LANCZOS 等比 contain 进 `(W-4)×(H-4)` → 水平居中、底边留 2px 贴底合成（四周全透明边均 ≥2px）→ WebP `quality=92, method=6, exact=True`。均已读回校验 RGBA、精确尺寸、四角 α=0、无白/绿/黑边。
- **手谕后处理**（`tools/kunning-assets/build_edict.py`）：Seedream 明黄皱宣纸底图（上半浓墨涂废、下半留白、右下角小暗红朱砂方印角）→ 上半墨迹区 `MinFilter` 涂抹交融 + 高斯模糊羽化（彻底无字形乱码）→ 正则从 `src/map/core/kunning-puzzle.ts` 读取 `KUNNING_LION_TARGET`（当前 `[0,1,2,3]`）与 `KUNNING_LION_ORDER` → 在 2× 超采样画布以朱红 `(188,38,34)` 画中央方池与两道中轴桥平行细朱线、四小朱圈（NW 左上、NE 右上、SE 右下、SW 左下）与圈外方向短线（NW 上方指北、NE 右方指东、SE 下方指南、SW 左方指西）+ 3 颗圆朱砂点，带宣纸吃墨纹理后 LANCZOS 缩小输出 640×800 RGB PNG。**全图零爱心、无乱码汉字**。

### 53.4 溯源与审阅证据路径

- 源与清单：
  - `assets-src/kunning/cg/manifest.json`（A/B 完整 prompt、job 记录、refs、sha256、无损精选源 WebP）
  - `assets-src/kunning/standees-opt/manifest.json`（5 立物完整 prompt、处理参数、job 记录、源 PNG、raw 备份）
  - `assets-src/kunning/edict-opt/manifest.json`（手谕底图与后处理 QA 参数）
- 审阅图（`.evidence/kunning-opt/`）：
  - `cg-qa-lines-a.png`、`cg-qa-lines-b.png`（闪回 A/B 安全框 QA 图）
  - `standees-new-board.jpg`（5 立物深灰底原图 + 处理后放大 + 2× NEAREST + 浅底对照审阅板）
  - `edict-board.png`（手谕底图 → 模糊后 → 最终朱笔图样三栏对照板）

## 54. 蒋妃正常头身比战斗/行走/技能素材重生成（2026-12-30，坤宁宫全面优化）

- **缘由与问题根因**：2026-12-29 首版蒋妃战斗八向源立绘提示词写了 Q-chibi（三头身），Boss 战里变成 2.5–3.1 头身大头娃娃站在正常四头身档位周全/太监/金吾卫之间像小手办，地图「蒋妃形态」探索也同病。实测旧静态头高（下巴底 y−头顶 bbox y）**119px / 371 = 3.12 头身**、头宽 ~125px。用户要求「修改一切视觉上不正常的点」并授权「你可以调游戏素材大师生成素材」。同时查实旧 `build_walk_sheets.py` `FIGURE_CX=160`（帧宽 224 中心应为 112）导致旧 walk 人物 bbox 中心偏右（left 均值 142.5、right 140.5、最大 150.5）。游戏素材大师开源八方向 skill `avm-8dir-sprite`（`.dsh/skills/avm-8dir-sprite/`）负责全流程规范。
- **源立绘（Seedream 5.5 原生 Alpha，image 模块，`imageProvider='ark'`、`arkModel='doubao-seedream-5-5-261028'`、`keyBackdrop='transparent'`、2048×2048、`count:1`、`keying.enabled=false`）**：选用 v1 job `imy9cro4s61334f`（参考 `portrait_jiangfei.png` 的朱红明制宫装配色、金线海棠纹与高髻珠钗；正常 4.5–5 头身修长少女、明制收袖手交叠腹前、不甩宽袖、全身直立完整入画）；v2 `imy9cwr63fdcc70`（重抽头更小）弃用。源图与绿幕板 `assets-src/kunning/jiangfei-normal/`（`jiangfei-normal-source.png` 1.91MB、`turn_source_green.png` 2048² 纯 `#00FF00` 人高 79.0%）。
- **新 sprite 项目与 turn/walk（项目 `pmy9d4wej209bf4`，未复用旧 Q 项目 `pmy8qfxxe036485`）**：turn 视频 MiniMax `taskId=video-01a2c43c-af72-7180-a336-5266d7479d4e` 按角度校准 picks（非等分：`front:5, downRight:8, right:11, upRight:15, back:17, upLeft:19, left:23, downLeft:26`）；8 向静态 `jiangfei_{dir}.png` 均 320×400、图高 371、底 394、中心 cx 160–160.5、宽 113–132、零绿点、不逐帧拉瘦。walk 视频 6 段（`back` 与 `downLeft` 首抽掉绿幕各补抽 1 次后全纯绿，共 8 次 walk 计费），`down_right`/`up_right` 本地逐帧水平镜像；18 帧 × 224×400 WebP q92，中心锚修正为 112（实测 `cxMean` 101.1–113.75、最小边距 ≥6px），高 370–372、底 394、`seam/adjacent` 0.26–0.46、刚性头肩带 `body_width` 与静态比 0.973–1.039（不变瘦）。`tools/kunning-assets/build_walk_sheets.py` 同步改为按画布中心参数化。
- **两技能帧条（sequence 模块 MiniMax-H3，4s 1080P，`promptOptimizer:false` 锁纯绿幕）**：`attack_fengxiu.webp` 采用 job `smy9dqv5gc151cb`（v2 `smy9e3mhnc8ab01` 大旋涡弃用，计费 2 次）；`cast_yizhi.webp` 采用 `smy9dqv5o83c2d0`（v2 `smy9e3mi203b6b8` 星云背景弃用，计费 2 次）。12 帧 × 340×400 WebP q92，首帧站高 371、底 394、`scale=1.0`；本地后处理剥离 AI 大光效环并在人物后方叠小巧粉金袖风弧/暖金小双环与金粉。运行元数据 `BATTLE_JIANGFEI_ATTACKS`：`jiangfei.fengxiu` `hitFrame:3, originX:0.65882, scale:1.0`；`jiangfei.yizhi` `hitFrame:4, originX:0.57647, scale:1.0`（`key` 沿用 `BATTLE_ASSET_KEYS.monsterAttacks.*` 表达式，`BattleActor` 镜像取 `1-originX`）。无 `attack_yizhi.webp`。
- **头像与替换**：`head_jiangfei.png` 128×128 RGBA 预裁圆按新头高改 `CROP_RATIO=0.24` / `HEAD_BAND=0.22`。`public/assets/img/character/kunning/jiangfei/` 恰好 18 个文件原地同名覆盖（key/url/`KUNNING_WALK_FRAME` 不变；本节新写实美术与 displayScale 当日已被整套回退，见本节末条），manifest `.static/.walk/.attack/.head` 更新于 `assets-src/kunning/jiangfei-manifest.json`（其余段未动），mp4 留本地 `~/.dsh/game-material-master/` 不入库。新静态头高 73px / 371 = **5.08 头身**（比目标 74px 下沿差 1px，预算 2 张源图内取优未超预算）；真 Chrome Boss 战静态与两技能左右镜像实测脚位不跳、0 console error，计费共 **15 次**（image 2、turn 1、walk 8、sequence 4）。
- **显示档试调（已回退）**：2026-12-30 下午用户真机截图反馈「蒋妃和旁边怪比正常么」后，一度将 `BATTLE_JIANGFEI_ART.displayScale` 从 0.458 改为 `castScale(KITCHEN_CAST.eunuch, 'down') × BATTLE_COOK_ART.scaleFactor` ≈ 0.549（与金吾卫/太监同显高）；随后用户进一步指出写实 5.08 头身与 Q 版旁怪本身违和、原 Q 版「挺好的改它干什么」。最终已整套回退原 Q 版，见本节末条。
- **【最终定稿 · 已整套回退原 Q 版】（2026-12-30 晚，用户二次真机反馈）**：用户原话「你这修复的还是不对啊，这头身比和边上的其他怪在一起就是很违和啊，之前这个挺好的改它干什么」。据此将本轮新写实 5.08 头身全部撤回：`public/assets/img/character/kunning/jiangfei/` 18 文件（8 向静态 + 8 向行走 + `attack_fengxiu.webp`/`cast_yizhi.webp`）、`public/assets/img/character/battle/heads/head_jiangfei.png`、`assets-src/kunning/jiangfei-manifest.json` 从 `.evidence/kunning-opt/backup-jiangfei/`（备份索引 `backup-index.json` 逐文件 SHA-256 校验一致）整套恢复至 0.1.127 原 Q 版；`BATTLE_JIANGFEI_ART` 恢复 `displayScale: 0.458` / `figureHeight: 371`，`BATTLE_JIANGFEI_ATTACKS` 恢复 `originX: 0.71 / 0.5`、`hitFrame: 3 / 4`（去掉新版的 `scale: 1.0`），旧头像 `CROP_RATIO=0.4`。真机 390×844 DPR2 实测：蒋妃缩放 0.458 与周全同档、两条技能慢放脚底仍 `(532,758)`、console error 0，同框 Q 版画风协调。**§54 的新写实美术及其 `kunning/jiangfei-normal/` 源图只作为历史尝试存档，当前仓库与发行版不采用；`test/battle-kunning-boss.test.ts` 护栏锁住 0.458 / 0.71 / 0.5，不得再改回写实 5.08 头身或 0.549 档。** 本轮生成已计费 15 次（不回滚额度），当前正式美术沿用原 Q 版素材、无新增生成。

## 55. 坤宁宫二次审图返修（2026-12-30，无新增生成）

- 用户反馈：「地图其他地方违和的还是太多了。石碑容易让人联想到死人，不要设了。而且大宝箱是个什么鬼。再多查查。」本轮只做撤除/复用/程序重绘，**无新增 AI 生成、无新增计费**。
- **石碑退场**：`stele` 从 `KUNNING_PROPS`（原 `[23,82]` 192×280）与 `KUNNING_ASSET_KEYS.map.standees`、`ch01.kunning` bundle 删除；运行时 `public/assets/img/map/ch01/kunning/standees/stele.webp` 删除（`git rm`）；`assets-src/kunning/standees/` 的生成源 PNG/raw 仅作历史留档，不参与打包/预览。
- **放大宝箱改纸堆**：5 处 `draft-box` 不再放大（188×184）复用 `img.ui.ch01.kitchen.chest.closed`（112×112 宝箱贴图），统一改为 `edict-pile` 纸堆（同一张 `img.map.ch01.kunning.standee.edict-pile`，源图 144×94 / 运行时设计尺寸 144×94；288×188 的 AI 源图按原比例，无新图）。`KUNNING_ASSET_KEYS.map.standees.draftBox` 删除；22 个真宝箱继续共用御膳房 `chest_closed/open/sheet` 不变。
- 配殿深黛瓦屋面、院墙端柱、正殿匾额由 `tools/compose-kunning-map.py` 程序重绘（非 AI 素材）；正殿内门/偏门竖向双扇门面由 `src/world/kunning-puzzles.ts` 在 Canvas 程序绘制（非 AI 素材）。详见 `docs/KUNNING-IMPLEMENTATION.md` §14。


## 56. 坤宁宫 UX 修复轮：蒋妃 4 张情绪差分立绘 + 手谕图与底图脚本重绘（2026-12-30，0.1.132）

### 56.1 蒋妃 4 张情绪差分立绘（Seedream 5.5 原生 Alpha，无抠像）

| 情绪（`PortraitEmotion`） | 图片 key（`PORTRAIT_ASSET_KEYS.jiangfeiEmotions`） | 仓库路径 | 成品规格 | 字节 | SHA-256（前 16） | 生成 jobId |
|---|---|---|---|---|---|---|
| `frown`（冷怒斥责） | `img.char.portrait.jiangfei_frown` | `public/assets/img/character/ch01/portrait_jiangfei_frown.png` | 720×900 RGBA | 775,041 | `8bd657e8bc0e9d43` | `imy9n6oeu57f914` |
| `shocked`（惊愕僵住） | `img.char.portrait.jiangfei_shocked` | `public/assets/img/character/ch01/portrait_jiangfei_shocked.png` | 720×900 RGBA | 775,450 | `a40e20936f88f18d` | `imy9n6of2abb0cc` |
| `awkward`（羞恼强撑） | `img.char.portrait.jiangfei_awkward` | `public/assets/img/character/ch01/portrait_jiangfei_awkward.png` | 720×900 RGBA | 775,963 | `5b8ee8ca328c4b65` | `imy9n1b3y5c655e` |
| `happy`（初见惊喜红晕） | `img.char.portrait.jiangfei_happy` | `public/assets/img/character/ch01/portrait_jiangfei_happy.png` | 720×900 RGBA | 775,392 | `9d84ced02aae6501` | `imy9n7eze407a77` |

- 模型与透明口径：游戏素材大师 Seedream 5.5（`arkModel: doubao-seedream-5-5-261028`），`keyBackdrop: "transparent"` 原生 Alpha 透明，**参考原蒋妃立绘 `portrait_jiangfei.png`**（720×900 微笑原脸未改），强调严格保持同一人物五官比例、红金海棠宫装、发髻珠花钗环与流苏、构图一致，只换指定面部表情。不使用绿幕抠像（遵循规则 21）。
- 后处理唯一脚本：`tools/kunning-assets/build_jiangfei_portrait_emotions.py`（Pillow LANCZOS 等比缩至 720×900 并对齐人物 bbox 高度 886px；原生成源图 1024×1280，源文件留 `.evidence/kunning-fix/portraits/` 与 `assets-src/kunning/` 溯源路径，对照板 `.evidence/kunning-fix/portraits/emotion-board.png`）。
- 注册与消费：`keys.ts`（`PORTRAIT_ASSET_KEYS.jiangfeiEmotions`）→ `bundles.ts`（`ch01.portraits` 4 项，budgetKB 调为 **10752**）→ `src/story/portraits.ts` `SPEAKER_PORTRAIT_EMOTIONS['蒋妃']`（`neutral` 回落默认微笑立绘 `portrait_jiangfei.png`；不给 `'周全（蒋妃形态）'` 配差分，避免共享 key 串脸）。消费走 `reducePortraitForLine` 行 cue `portraitEmotion`（表现型，切换 `soft:true`）。
- 计费：共 4 次 Seedream 5.5 原生透明出图（4 个 jobId 如上表），无重跑失败废弃稿计费；原 `portrait_jiangfei.png` 基础脸与 `portrait_eunuch.png` 等既有立绘零改动。

### 56.2 手谕图与地图底图脚本重绘（非新生成计费，沿用既有立物源）

- `edict_clue.png`（`img.kunning.edict_clue`，640×800 RGB PNG，678,629 B，SHA-256 前 16 `8728a533b2f583f4`）：由 `tools/kunning-assets/build_edict.py` 程序重绘（沿用在库宣纸底图，重画两方竖池夹中轴御桥、4 个朱圈+指向池内的朱线箭头、淡波纹、无印章无霉斑）。未调生成模型、无计费。
- 坤宁宫地形 20 块 `public/assets/img/map/ch01/kunning/terrain-0..19.webp`（`img.map.ch01.kunning.terrain0..19`）：由 `tools/compose-kunning-map.py` 重绘烘焙（底座碰撞探针与树冠视觉探针分离、`m` 走廊与 `s` 御路立物/碰撞清理、汉白玉圆月门、落地宫灯与柔光、朱柱朱门立面、竖瓦垄金琉璃与瓦当、对称祥云宝相花匾额、端柱黛瓦帽、墙帽叠层与牙石修正）。立物源 webp 未重新生成、零 AI 计费。


## 57. 坤宁宫美术修改计划 · 批次 C：立物尺度收敛 + 南横街新增石凳 / 八角井栏（2026-12-31）

> 批次 C 只做两件事：①把香炉 / 瑞鹤 / 花缸三样装饰立物缩到不超过主角（源图一个字节不改，只改 `KUNNING_PROPS` 的 `w/h`）；
> ②用游戏素材大师补 2 种新立物、摆 3 处，填南横街 50 格长只有 2 丛绿篱的空。**新增 AI 生成 2 张（各 1 次，无重跑）**。

### 57.1 尺度收敛（无生成、无计费）

| 立物 | 改前显示 px | 改后显示 px | 件数 | 源图（未改） |
|---|---|---|---:|---|
| `censer` 青铜香炉 | 288×300 | **160×167** | 2 | `standees/censer.webp` 144×150 |
| `crane` 青铜瑞鹤 | 224×304 | **120×163** | 2 | `standees/crane.webp` 112×152 |
| `flowerpot` 青花海棠花缸 | 272×248 | **160×146** | 10 | `standees/flowerpot.webp` 136×124 |

- 主角按拍板口径约 170 设计 px（战斗 / 矿工同档 371×0.458；探索站立帧实际屏显 371×0.6138≈228），缩完后三样都低于主角。
- 缩放后重跑 compose 重算接地底座探针：`BASE_PROBE_SPEC` 比例未改（香炉 0.60/0.22、瑞鹤 0.70/0.18、花缸 0.42/0.26），
  中心格 `boxSolid` 分别为 0.405 / 0.525 / 0.822，全部高于 0.15 护栏阈值，探针格数不变（各 1 格）。

### 57.2 新增立物（游戏素材大师 image 模块，Seedream 5.5 原生 Alpha）

- 生成口径：`imageProvider=ark`、模型 `doubao-seedream-5-5-261028`、全局 `keyBackdrop=transparent`（原生 RGBA，不抠像、未调用 `keyImageJob`）、
  `watermark=false`、每次 `count=1`；prompt 沿用 §52/§53 的「明制宫廷御花园 2.5D 独立立物」模板（正前微俯视 35°–45°、国风手绘半写实水彩水粉、
  左上柔光、背景完全透明、四周约 6% 透明边距）。**未修改任何全局配置**。
- 后处理（`.evidence/kunning-art-fix-20261231/props/process_new_standees.py`，沿用 §53.3 的 `fit_standee` 口径）：
  原生 RGBA → 低 alpha 坡道去底影（`alpha'=clip((alpha-46)*255/209,0,255)`）→ alpha bbox 裁切 → premultiplied `RGBa` LANCZOS 等比 contain 进
  `(W-4)×(H-4)` → 水平居中、底边留 2px → WebP `quality=92, method=6, exact=True`。**无 Pillow 重绘**。
- 源图按「2× 设计显示尺寸」存（运行时 `setDisplaySize` 贴 1×）：

| 素材 | 资源 key | 文件 | 规格（源 px） | 显示 px | 字节 | sha256（前 16） | jobId | raw 尺寸 / sha256（前 16） |
|---|---|---|---|---|---:|---|---|---|
| 汉白玉石条凳 | `img.map.ch01.kunning.standee.stoneBench` | `assets/img/map/ch01/kunning/standees/stone-bench.webp` | 320×146 RGBA | 160×73 | 14,044 | `6d4f9d4c5447f9e8` | `imyb32ivj9f9131` | 2496×1248 / `c9e374c986855866` |
| 八角石井栏 | `img.map.ch01.kunning.standee.well` | `assets/img/map/ch01/kunning/standees/well.webp` | 256×200 RGBA | 128×100 | 18,902 | `90c6fc82ed91b975` | `imyb32ivt0f362a` | 2048×1936 / `eff939200f9f1f9b` |

- **尺寸二次收敛（2026-12-31 主会话拍板，无新增生成 / 无新增计费）**：首版源图 384×176（显示 192×88）/ 288×224（显示 144×112）实体仍探进邻格，
  改为把同一批 raw 用同一 `fit_standee` 流程**重新处理**成 320×146 / 256×200（显示 160×73 / 128×100）并覆盖；AI 原图归档 `props/raw/` 未改动。

- 摆放（`KUNNING_PROPS` 末尾追加，不动既有 `propIndex`）：`stone-bench` `[21,74]` 与 `[44,74]`（flip，北墙根、御路东西两侧对称）、
  `well` `[52,80]`（东段开阔处）。底座格 `KUNNING_ROOM_ASCII` 写 `o`、`KUNNING_TERRAIN` 保持 `o`；`BASE_PROBE_SPEC`
  新增 `"stone-bench": (0.80, 0.45, 1)` / `"well": (0.90, 0.40, 1)`（各严格 1 格）。
- 溯源：raw PNG 归档 `.evidence/kunning-art-fix-20261231/props/raw/`；完整 prompt、settings、处理参数与校验见
  `.evidence/kunning-art-fix-20261231/props/new-standees-manifest.json`；对照板 `new-standees-board.png`（原图 / 处理后 / 1:1 显示 / 浅底）。

## 58. 坤宁宫绿篱返工：正俯视绿篱 + 有机体立物不描边（2026-12-31）

> 用户真机反馈（857×1920 截图，QQ）：「这个灌木是不是有些出戏」「而且灌木的角度也不太对」。
> 根因两条：①坤宁宫沿用慈宁宫 `hedge-h.webp`（平视侧立的灌木墙，296×144 = 3 格宽，正立面占 ~62%），与地图的俯视斜投影不符，
> 且贴图以锚格为中心比 2 格底座各宽出半格，东/西月门两侧那 4 丛直接压到旁边宫墙上；②批次 C 给所有立物加的 1 源 px 深色描边
> 落在细碎叶尖上，变成一圈硬黑锯齿，像贴纸。

### 58.1 新素材（游戏素材大师 image 模块，Seedream 5.5 原生 Alpha）

- 资源 key `img.map.ch01.kunning.standee.hedge`（`KUNNING_ASSET_KEYS.map.standees.hedge` 改指它；慈宁宫 `hedgeH` 一个字节未动、仍由 `ch01.cining` 提供）
  → `assets/img/map/ch01/kunning/standees/hedge.webp`，**384×192 RGBA（显示 192×96 = 正好 2×1 格）**，41,796 B，sha256 见
  `.evidence/kunning-art-fix-20261231/props/hedge-standee-manifest.json`。
- 生成口径：`model=doubao-seedream-5-5-261028`、`sizeMode=custom 2496x1248`、`watermark=false`、原生 RGBA（`keying.enabled=false`，未抠像）。
  **本轮真实计费 4 张**：v1（job `imyb5v9ttbecbf3`，2 张）俯角只有 35°–40°、正立面仍占 ~62%，**未采用**；
  v2（job `imyb5xjnf70c7df`，2 张）改「严格正俯视 70°–75°、顶面 ~70% / 正立面 ~30%」，采用 `img-01`（轮廓更方、无侧面）。
- 后处理：`.evidence/kunning-art-fix-20261231/props/process_hedge_standee.py`，沿用 §53.3 `fit_standee`（低 alpha 坡道去底影 → bbox 裁切 →
  premultiplied `RGBa` LANCZOS contain → 水平居中、底边留 2px → WebP `quality=92, method=6, exact=True`）。**无 Pillow 重绘**。
  raw 归档 `props/raw/hedge_raw.png`；对照板 `props/hedge-standee-board.png`（原图 / 处理后 / 1:1 显示 / 地图底色）。

### 58.2 贴图居中到 2 格底座（`KUNNING_PROPS.offsetX`，不改 ASCII / 不改碰撞）

- `KunningProp` 新增可选 `offsetX`（设计 px）：只挪贴图与底座盒，锚格与 ASCII `o` 不变。
  `tools/compose-kunning-map.py` 新增 `prop_anchor_x_src()`，底座探针、接触影、运行时 meta `x` 与预览统一读它。
- 8 丛绿篱显示尺寸 296×144 → **192×96**，`offsetX` 按各自底座两格的中线给 `±48`（锚格是右格给 −48，是左格给 +48）。
- 探针结果不变：每丛仍是原来那两格（`interFrac` 0.263、`boxSolid` 0.88–0.90），底座探针 87 格 / 审计 75 条 / 可走 2390 全部不变。

### 58.3 有机体立物不描边

`FieldGardenStandeeOutlineDef` 新增可选 `skipNames`；`KUNNING_STANDEE_OUTLINE` 跳过
`hedge / tree-bloom / tree-bare / peony / peony-white / hosta / reeds`（树冠、花、草、芦苇、绿篱），
硬质器物（花缸 / 香炉 / 瑞鹤 / 宫灯 / 石凳 / 井栏 / 假山 / 纸堆）保留 1 源 px 描边。慈宁宫仍不传 `standeeOutline`，不受影响。

## 59. Q 版主角行走帧整身配色校准（2026-12-31，邮件 uid=290，无新增 AI 生成）

> 用户反馈（邮件 290）：第一次「主角在移动时，皮肤颜色有明显的变化（颜色变深），请通过调色等手段解决，让玩家感觉不到。」；
> 同一封邮件追加「主角行走的时候衣服也有些变色。」截图显示慈宁宫行走朝左时脸/脖子发暗发黄，白衬衫发灰发紫、深蓝裤子发黑、白鞋发灰发紫。

### 59.1 根因与范围

- 运行时 `src/explore/explore-scene.ts` / `src/scenes/ch01-dorm-scene.ts` 的 Q 版主角**没有 `setTint` 或叠色层**（真 Chromium 探针：
  站立 `img.char.ch01.q.left`、行走 `img.char.ch01.q.walk_left` 的 `tintTopLeft` 均为 `0xffffff`、alpha=1）。
- 偏差来自源素材：Q 版行走帧是另一次生成/抽帧，**皮肤与整套服饰、头发、描边**的颜色分布都偏离站立图。
  修复前用固定区域掩码量站立 vs 每帧行走（RGB 各通道均值差，单帧最大绝对值）：
  皮肤 **22.09**（普通 up G −19.4）、衬衫 **35.5**、蓝领条 **36.1**、裤子 **38.7**（down 裤子 R −37、G −18.6、B −34.5）、白鞋 **33.8**、头发 3.1。
- 方向间天然有明暗差（朝上背影皮肤本就比朝下暗），所以**不统一成一个全局色号**：每个朝向各自以该朝向站立图为基准。
- 覆盖 `public/assets/img/character/ch01/q/zhou_q_walk_<dir>.webp`（8 向×20 帧，3360×400）
  与 `public/assets/img/character/ch01/q/crouch/zhou_crouch_walk_<dir>.png`（8 向×8 帧，1920×400），共 16 个文件。

### 59.2 调色方法（`tools/calibrate-zhou-walk-skin.py`，可复现、幂等）

1. **实心前景 / 区域**：只处理 alpha ≥ 200 的实心像素；alpha < 200 的半透明边缘、阴影保持原字节（alpha 逐字节不变）。
   背景 alpha=0 不动。皮肤掩码沿用原规则（alpha>200、R>G+10、G>B+8、R−B>30、饱和度 0.10–0.80）。
2. **皮肤**：沿用已验证的 CIELAB 亮度 25 点分位数 + 按亮度分 8 档的 a*/b* 9 点分位数匹配（保留原皮肤容差 2.5/3.5）。
3. **整体服饰/头发/描边两段法**：非皮肤实心前景先做整体 Lab 三通道 25 点分位数粗对齐到站立图；再按
   「头 0–0.34 / 上身 0.34–0.65 / 腿 0.65–0.86 / 脚 0.86–1（bbox 归一化 y）× 明/蓝/深色」拆成 10 个互不重叠 cell
   （头、上身深/蓝/浅、腿描边/浅/裤、脚浅/蓝饰/深），**每个 cell 分别匹配站立图同 cell 的 Lab 分位数**。
   分区避免仅靠颜色把行走帧里「很暗的深蓝裤子」误判成黑描边，也避免淡紫衬衫阴影被误判成蓝领条；分位数曲线映射不重采样，不出现色阶断层。
4. **RGB 均值对齐**：Lab 边缘分布一致不等于饱和深蓝的 RGB 均值一致，各 cell 与皮肤再以站立图同区域 RGB 均值做 ≤3 轮的小幅整体平移（只作用该 cell 像素），保证量化与目视一致。
5. **绿幕溢色清理**：皮肤外缘 3px 内黄绿色溢色（R≈G、G−B≥25、R−G≤30、R≥90）保留明度、色度取站立图同亮度肤色中位曲线；只改色度。
6. **编码回读闭环**：WebP q92 的 4:2:0 色度下采样会把皮肤/白衬衫/深蓝裤/白鞋/头发/蓝领条的区域均值再拉偏 1–4；
   工具对成品解码回读，逐帧在 skin/hair/shirt/trim/pants/shoes 六个固定区域上做小幅 RGB 补偿直到残差 ≤0.6（PNG 无损也走同循环）。
   WebP 不改无损，仍 `quality=92, method=6`（成品 310–385KB，与原件同量级）；PNG 保持无损 PNG（374–564KB）；尺寸/帧数/alpha 不变。
7. **幂等 / 原件**：首次 `--apply` 把改前公共文件原样备份到 `assets-src/character/ch01/q/skin-tone/originals/{walk,crouch}/`；
   以后每次 `--apply` 一律从 originals 重新生成（不会在已校准成品上叠加；重复运行逐字节一致）；
   `assets-src/character/ch01/q/skin-tone/manifest.json` v2 记录 originals/outputs sha256 与容差/区域表。

### 59.3 实测前后（16 个朝向，`--check --json`；区域掩码由原件结构 + 整体粗对齐固定，改前改后同一批像素）

| 区域 | 修复前单帧最大偏差（16 向最大） | 修复后单帧最大 | 修复后整组均值最大 |
| --- | --- | --- | --- |
| skin | 22.09 | **0.62** | 0.35 |
| hair | 3.10 | **1.28** | 0.67 |
| shirt（白/浅上衣） | 35.50 | **0.79** | 0.39 |
| trim（领口/袖口蓝条） | 36.10 | **3.47** | 2.09 |
| pants（深蓝运动裤） | 38.70 | **2.81** | 1.16 |
| shoes（白色鞋面主体） | 33.80 | **0.66** | 0.16 |

- 容差：皮肤整组均值 ≤2.5 / 单帧 ≤3.5；hair/shirt/trim/pants/shoes 整组均值 ≤2.5 / 单帧 ≤5.0。16 个成品 alpha 与原件逐字节一致（alphaMaxDelta=0），shapePreserved=true。
- 鞋蓝饰 `shoeAccent` 仅诊断（部分帧被腿/鞋姿态遮挡只剩 <20 像素，不设硬阈值）；鞋子硬护栏量白色鞋面主体 `shoes`。
- 旧非 Q 版 `zhou_down.png` / `zhou_walk_<dir>.png`（64×96 / 4×128）：同一皮肤掩码实测最大差约 2.6，且当前探索/卧室已不用，未改。

### 59.4 证据与护栏

- 回归护栏 `test/zhou-walk-skin-tone.test.ts`（6 条）：调用 `--check --json`，断言 16 向 `ok`、格式/尺寸/帧数/alpha、
  皮肤与 hair/shirt/trim/pants/shoes 每帧与整组容差、shirt/trim/pants/shoes 修复前确实 >5（整体 >30）、manifest v2 originals/outputs sha256 一致。
- 真 Chromium 390×844 DPR2 慈宁宫预览（spot=24,32、hud=0，真实键盘方向键行走）：
  `.evidence/email/290/before-*`（原版）与 `after-*`（整身校准后）包含站立朝左/行走朝左、站立朝下/行走朝下、潜行站立/行走；
  局部放大并排板 `skin-tone-closeup-board.jpg`（前两列改前站立/行走，后两列改后站立/行走）与 `skin-tone-walk-before-after.jpg`；
  `report-before.json` / `report-after.json` 记录真实 Sprite 纹理 key、tint、位置、console error=0、preview localStorage 不变。
- 本轮无新增 AI 生成、无新 key、无计费；只覆盖重出上述 16 个行走文件，并 `pnpm assets:scan` 更新 catalog 字节数。

## 60. 《小皇帝的心事》战斗重制（2026-12-31 邮件 uid=294，Suno chirp-v6，选候选 B）

> 用户原话：「《小皇帝的心事》应该是战斗曲，但是没有战斗的节奏感，请重新生成。」
> 目标：同一首蒋妃 Boss 曲（key/路径/曲名不变），从 v1 104 BPM 3/4 圆舞曲重制为 152 BPM 4/4 古风 Boss 战斗曲。

### 60.1 生成参数与提示词

- 工具：game_material 音乐模块（Suno `chirp-v6`，custom，instrumental，reviewMode auto；用户已明确要求重新生成，自主定稿）。
- job `amybk5u1tded51b`（名「坤宁宫蒋妃 Boss 战斗曲《小皇帝的心事》重制」），generation `gmybk5wij406239`，task `aa3ea6fb-d00b-4d2e-a948-48de6928c54b`。
- prompt：`《小皇帝的心事》战斗重制版：与《小皇帝的早朝》《小皇帝的心事》同一宫廷古风与五声调式骨架的少年皇帝主题，但把暗恋心事化作蒋妃 Boss 战的火力全开——执念与斗志化作 4/4 战鼓推进，压迫感强、节奏凌厉、紧张而热血。`
- note：`游戏《刺客大战矿工》第一章·坤宁宫蒋妃 Boss 战专属 BGM 重制；纯音乐可循环，约 105–125 秒；4/4 拍、152 BPM，主战鼓/堂鼓/电子鼓点推进，持续紧张弦乐+琵琶轮指+古筝扫弦 ostinato，铜管/唢呐/笛子奏主题号角动机；保留小皇帝主题的俏皮机灵气质，但不再圆舞曲、不轻飘；结构：蓄势 intro → 爆发主题 → 循环收尾；不要人声/合唱/独白，不要慢歌/民谣/氛围长音/悲伤/平静/lo-fi。`
- tags：`instrumental, Chinese guofeng boss battle, hybrid orchestral Chinese action, 152 BPM, 4/4, urgent driving battle drums, war drums tanggu, punchy electronic drum kit, distorted bass synth, tense staccato strings ostinato, pipa tremolo, guzheng sweeping riff, suona fanfare, dizi flute motif, brass stabs, heroic mischievous young emperor theme, dark pressure, high energy, loopable, modern game bgm production`
- negative_tags：`vocals, choir, spoken word, slow, waltz, romantic ballad, soft, ambient drone, sad, calm, lo-fi`
- params：title `小皇帝的心事`；duration 115；style_weight 0.85；weirdness_constraint 0.25；is_max_mode true；instrumental true；model chirp-v6。
- 两首候选（均 title《小皇帝的心事》，Suno 报 114.0s）：
  - A `song-82b54769-e717-4192-9985-759b43cf1367`（实际 114.0s，opus-in-m4a 1,922,788 B）
  - B `song-df334cab-d474-4dd1-8737-2ca64eee4c99`（实际 114.4s，1,970,495 B）→ **选中**
- 原始候选归档 `.evidence/email/294/candidates/songA.m4a`、`songB.m4a`（来自 `~/.dsh/game-material-master/music-jobs/amybk5u1tded51b/songs/`）。

### 60.2 候选客观指标与选中理由（`tools/kunning-assets/analyze_bgm.py`）

| 指标 | 旧 v1 成品（104 BPM 圆舞曲） | 新候选 A | 新候选 B（选中） |
| --- | ---: | ---: | ---: |
| 时长 / 编码 | 113.952s MP3 128k | 114.0s opus-in-m4a | 114.4s opus-in-m4a |
| 主 BPM（onset 自相关） | 104.0 | 153.0 | **152.0** |
| 节拍自相关 @最佳拍 | 0.601 | 0.591 | **0.709** |
| 低频鼓（30–150Hz）包络主 BPM / 强度 | 104.5 / 0.296 | 77.0 / 0.634 | **152.0 / 0.618** |
| 30–120Hz 能量占比 | 9.45% | 34.21% | 25.04% |
| 2k–6k 能量占比 | 0.52% | 9.82% | 9.54% |
| onset 密度 / 秒 | 3.05 | 4.25 | 4.31 |
| 频谱质心 | 618.8 Hz | 857.7 Hz | 816.7 Hz |
| integrated LUFS / TP | −16.4 / −2.5 | −14.2 / −0.1 | −13.7 / −1.6 |
| LRA / 2s-RMS 动态范围 | 3.9 / 8.88 dB | 5.0 / 19.77 dB | 4.4 / 14.85 dB |

- 选 **B**：主 BPM 152.0 正中设定目标 152 BPM，节拍自相关最强（0.709 vs A 0.591），低频鼓包络主峰锁在 152 BPM（A 偏半速 77 BPM）；4/4 律动更明确，同时具备 25% 低频鼓体量与 9.5% 高频瞬态、LRA 4.4 的段落起伏。A 低频更重（34.2%）但更偏半速重低音感；无人工试听，仅客观指标选优（auto 审核）。
- 结构曲线（2s RMS）：B 前 14s 均 −18.7 dB → 主体均 −15.4 dB → 尾 14s 均 −14.2 dB（104s 峰值 −11.4 dB），末 2s 收至 −26.2 dB；旧版全程较平（2s RMS 范围 8.9 dB，B 为 14.9 dB）。

### 60.3 母带与成品指标

- `tools/kunning-assets/process_audio.py bgm`（更新新源/新统计路径 `.evidence/email/294/audio-stats.json`）：选中 B 原始 m4a → 归档为 `assets-src/audio/ch01_kunning_boss_source_raw.m4a`（1,970,495 B，sha256 `dcba4866d52bfc5fab88de20ee0c4ede6a6e580de6102409a5eb1576d50f00d7`）+ 320kbps MP3 `assets-src/audio/ch01_kunning_boss_source.mp3`（4,579,449 B，sha256 `5f48bc3ec0c1c2f1db90bd8b482317daacf7fa76b274c38bf8cdd857952b1b18`）；atrim 0.092–113.8s（节目 113.708s，去头 0.092s / 尾约 0.61s 静音尾音）、10ms 淡入、1.5s 淡出 → loudnorm 两遍（I=−16、TP=−1.0、LRA=7，linear）→ libmp3lame 128kbps CBR、48kHz、立体声、`-write_xing 0` → `public/assets/audio/bgm/ch01_kunning_boss.mp3`。
- **成品**：113.736s，128.0 kbps CBR，48kHz 2ch，1,820,025 B，sha256 `ff3ac43e921fa1b27b9f301a6cb0d714a909801195e8974e74a778819c41a5a1`；**−16.3 LUFS、LRA 4.2 LU、TP −4.1 dBFS**（≤ −1）；首尾静音 0.028s / 0.333s，首 1s −21.0 dBFS / 尾 1s −46.1 dBFS，可循环。
- 旧版 v1 圆舞曲源完整保留为 `assets-src/audio/ch01_kunning_boss_source_v1_waltz.mp3`（4,594,809 B，sha256 `2005f920ccb955ed77613115e8842d53ab3f4c5321b0b34a8e2e97b47f0ad11f`）和 `ch01_kunning_boss_source_v1_waltz_raw.m4a`（2,101,822 B，sha256 `d4ab9ebaf2753f8a79ff33a3d5a1cf9c7095608464994eee397abdf960a10cba`）；旧成品试听与指标留档 `.evidence/email/294/old_boss.mp3`、`analysis_final.json`。
- 母带统计 `.evidence/email/294/audio-stats.json`、日志 `bgm-master.log`；对比图 `.evidence/email/294/analysis_final.png`；候选/旧版分析 `analysis_raw.json` / `analysis_raw.png` / `analysis_raw.log`。
- 源母带（现行 `ch01_kunning_boss_source.mp3` / `_raw.m4a`、旧版 `_v1_waltz.mp3` / `_v1_waltz_raw.m4a`）只留本机 `assets-src/audio/`，已由 `.gitignore` 忽略不入库（体积大；成品 MP3 正常入库；试听样本在 `.evidence/email/294/old_boss.mp3` / `new_boss.mp3`）。

### 60.4 接线与验证

- key/路径/曲目 id 不变：`audio.bgm.ch01_kunning_boss` → `public/assets/audio/bgm/ch01_kunning_boss.mp3`，`bgm-tracks.ts` 的 `ch01KunningBoss` 注释更新为战斗重制说明；`src/assets/catalog.gen.json` 经 `pnpm assets:scan` 更新（bytes 1,820,025）。
- 接线护栏保留：`battleEntryBgmId('battle.ch01.kunning.boss')==='ch01KunningBoss'`，其余 `battle.ch01.kunning*`（普通遭遇/突围）返回 undefined → `ch01Battle`；`test/battle-kunning-scene-wiring.test.ts` 增补 BGM_TRACKS key/label 与 bundle url 断言。
- 真 Chromium 390×844 DPR2 预览 `battle.ch01.kunning.boss`：见 `.evidence/email/294/` 的 `verify-mail-294.mjs`、`report.json`、`boss-battle-390x844.png`（`__avmBgm.snapshot().currentId === 'ch01KunningBoss'`、资源 key `audio.bgm.ch01_kunning_boss`、console error 0、预览不写存档）。
- 试听：老/新成品 `.evidence/email/294/old_boss.mp3` / `new_boss.mp3`；game_material 插件入口 `http://localhost/?dsh-gmm=1&module=music&job=amybk5u1tded51b&stage=generate`。

## 61. 蒋妃 8 向行走素材重生成：端正步态 v2（2026-12-31，用户对话任务）

> 用户原话：「蒋妃现在走路摇头晃脑的不好，请重新生成八方向素材，走路姿势要端正。」
> 只重做 8 向行走帧，原 Q 版画风/服装/体型/8 向站立静态图、`KUNNING_WALK_FRAME`、探索/战斗代码均未改。

### 61.1 生成（游戏素材大师 sprite 项目 `pmy8qfxxe036485`，auto 审核）

- `runVideos({ regenerate: true })` 逐向重生成行走视频，8/8 ready（269.8s）；提示词见 `.evidence/jiangfei-walk/prompts-v2.json`（同步写入项目 `prompts.video` / `prompts.videoPerDirection`）：
  固定机位、纯 `#00FF00` 绿幕、原 Q 版三头身/朱红金边宫装/高髻金钗步摇/淡金粉披帛；**抬头挺胸、上身挺直、双肩水平、头部端正稳定，不左右摆头/不摇头晃脑/不点头/不歪头/不低头/不仰头/不东张西望，视线平视前方**；原地稳健行走、双腿在裙下交替迈步、步幅适中、双臂自然小幅摆动、完整走 3–4 步；逐方向锁定朝向（back 无五官、四斜向 45°）。
- 新 taskId：down `video-01a2cc15-6b79-7c64-ad7b-2ef73aba45a9`、up `…-6ad7-7e57-b053-f763cf2d4d9a`、left `…-64ae-7072-a8f0-daec36de1c31`、right `…-6e91-77f4-9d5c-9d0175ff8d2e`、down_left `…-6ddc-76e3-8028-efcdb666a9be`、down_right `…-7788-7ddd-87f8-13dae8447cc6`、up_left `…-7125-7528-ab89-f3a75493a165`；up_right 新视频 `…-76b3-722b-b48f-ecca77bf7700` 整段漂成朝右正侧脸，**未采用**。
- 采用：7 向直接采用新视频；`walk_up_right.webp` 取新 `up_left` 逐帧水平镜像（与静态 `jiangfei_up_right.png` 同源，与旧版镜像做法一致），manifest `walk.fallbacksAndDeviations` 已登记（若需 8 向全部独立视频，需先替换项目 `images/upRight.png` 再单跑 1 次）。
- raw mp4：`assets-src/kunning/jiangfei/raw/walk/*.mp4`（新 8 段，含弃用 upRight）、`raw/walk-v1/*.mp4`（旧 8 段）约 180MB，仅留本机、已 gitignore 不入库；证据 `old-raw-videos/` 留档。

### 61.2 成品（`public/assets/img/character/kunning/jiangfei/walk_*.webp`，8 个）

| 方向 | 来源视频 | bytes | sha256（前 16） | cycle start/lag |
| --- | --- | ---: | --- | --- |
| down | front | 524,680 | `89e5792d1aea9736` | 27 / 26 |
| up | back | 497,486 | `b52a4793beba8bfb` | 78 / 33 |
| left | left | 358,398 | `f41cd93c0faec588` | 38 / 36 |
| right | right | 407,394 | `6afebca3b2832f4a` | 90 / 27 |
| down_left | downLeft | 427,496 | `eda32b1bfd2a3575` | 11 / 31 |
| down_right | downRight | 472,344 | `675279ec1aee3056` | 28 / 30 |
| up_left | upLeft | 427,642 | `b3e8e4c3d6bb7e4e` | 14 / 30 |
| up_right | upLeft 镜像 | 425,410 | `e009e488ca6fc167` | 14 / 30 |

- 规格不变：4032×400（18 帧×224×400）、WebP q92，共 3,540,850 B；抽帧/抠像/对齐/循环工具 `tools/kunning-assets/build_walk_sheets.py`（`--mirror-map "up_right=up_left"`）；清单 `assets-src/kunning/jiangfei-manifest.json`（新 taskId/sha256/cycle/quality/rawVideos + `jobIds.spriteWalkVideoTasks`）。

### 61.3 量化前后对比（`tools/kunning-assets/check_jiangfei_walk.py`，数据 `.evidence/jiangfei-walk/walk-quality-report.json`）

- 8 向头部横向摆动极差：**5.62–15.26px → 1.12–2.07px**（降 70–92%）；头部横向 std：**1.84–5.44px → 0.29–0.55px**（降 75–95%）；头顶纵向起伏：**5–8px → 0–2px**。
- 上身上轴倾角极差：down 8.61→2.96°、down_left 2.96→1.58°、down_right 3.02→2.46°；侧/背向因袖摆/披帛轮廓略升（非头部摇摆）。
- 仍正常迈步：下肢轮廓运动量 0.0278–0.0380 → 0.0306–0.0416（均 ≥ 旧版 82%，`gaitPreserved` 8 向 true）；下肢面积变化 1936–3278px²；循环接缝/相邻帧差 0.217–0.406（全 ≤1）；身高 370–372、底边 394、无贴边、`edgeGreenP95=0.0`、`greenDominantPx=0`。
- 护栏 `test/kunning-jiangfei-walk.test.ts`（3 条）；`pnpm check` EXIT:0（354 文件 / 3893 用例，vendor 281/314/426/404，assets 505 key）；`pnpm assets:scan` 更新 catalog（512 files）。

### 61.4 实机验收与证据（`.evidence/jiangfei-walk/`）

- 素材层：`board-old-vs-new-front.jpg`、`board-old-vs-new-diag.jpg`、`board-stand-vs-walk-new.jpg`、`walk-old-8dir.gif`、`walk-new-8dir.gif`、`walk-old-vs-new-8dir.gif`。
- 真 Chromium 390×844 DPR2，坤宁宫 `?stage=scene.ch01.kunning&phase=form`、[32,55] 真实方向键 8 向行走：`live/report.json` 38/38 通过、console/pageerror/network failed 0、预览不写存档；`live/live-walk-8dir.gif`（8 向循环 4×2）、`live/live-board-stand-vs-walk.jpg`、`live/live-board-full-walk-390x844.jpg`、`live/live-full-walk-<dir>.jpg`、`live/frames/`。
- 合并说明见 `.evidence/jiangfei-walk/doc-summary.md`、`docs/KUNNING-IMPLEMENTATION.md` §22、`docs/RESOURCE-SPEC.md` 末节。


### 61.5 头顶水平裁切修复（0.1.144，2026-12-31）

> 用户：「为啥这个蒋妃八方向行走素材里，头上都被水平切了一点？」

- 根因在抽帧脚本而非 AI 原始视频（原视频头顶完整）：`build_walk_sheets.py` `compose_cells()` 的 scale-trend 临时画布固定脚底基线 600，新版人物缩略后高 >600 导致 `py<0`，`alpha_composite` 静默裁掉头顶；随后又按被裁高度缩到 371，因此每帧头顶呈同一水平线。
- 修复：动态画布（`baseline_y = max(frame scaled heights) + 128`，上/下各留 128），越界抛错；新增 `topRowOpaque`/`topNotFlatCutLe32` 护栏（最顶行 alpha>60 宽度 ≤32px；正常 8–27px，静态立绘 9–16px，裁切 bug 45–82px）。
- 用现有原视频重抽全部 8 向（`python3 tools/kunning-assets/build_walk_sheets.py --project ~/.dsh/game-material-master/projects/pmy8qfxxe036485 --static-dir public/assets/img/character/kunning/jiangfei --out <staging> --out-report <...> --mirror-map "up_right=up_left"`），无新增计费/无新 taskId；8 个成品 3,557,318 B，新 sha256 已写入 `assets-src/kunning/jiangfei-manifest.json` 与 `src/assets/catalog.gen.json`。
- 结果：`topRowOpaqueMax` down 21 / down_left 18 / down_right 27 / left 16 / right 24 / up 22 / up_left 20 / up_right 21（修复前 45–82）；`check_jiangfei_walk.py` allPass；真 Chromium 390×844 DPR2 实机 38/38、console 0。
- 证据 `.evidence/jiangfei-walk/topcut/topcut-before-after-board.jpg`、`staging-quality.json`、`staging-report.json`；`.evidence/jiangfei-walk/walk-*.gif`、`live/*` 已按修复后重生成；旧裁切版备份 `.evidence/jiangfei-walk/before-topcut-fix-v2/`。

---

## 62. 坤宁宫「蒋妃形态让路」跪迎八向静帧（2027-01-01 邮件 uid=297，游戏素材大师 image + sprite）

- **用途**：坤宁宫蒋妃形态下，金吾卫 / 太监在蒋妃接近（≤3.0 格）时切跪迎静帧并在头顶弹漫画气泡敬语，走远（>4.5 格）或退出形态恢复站立（行为口径见 `docs/KUNNING-IMPLEMENTATION.md` §24.3）。
- **生成链路**（两个角色各 1 张 image 源图 + 1 段 sprite 转圈视频，自动审核，无额外重试）：
  - 金吾卫：image job `imycg7wuh104ddc`（Seedream 5.5，`sizeMode=custom, size=1024x1536, count=1, watermark=false`，参考 `pmvx6m43lfd5e4a/source/guard-v2-q.png`：黑铁盔红缨、暗红甲胄、Q 版三头身、平涂赛璐璐）→ sprite 项目 `pmycgat59be4e92`（`imageMode=turn` 绿幕绕竖轴转圈 1 段视频；keying `keyLow=14,keyHigh=80,despill=0.65,#00FF00`）。
  - 太监：image job `imycg7wuq6cde1d`（参考 `pmvx29apx5002be/source/eunuch-q.png`：深色圆帽、无须、灰蓝圆领长袍）→ sprite 项目 `pmycgat5j991f28`（同一 turn 流程）。
  - **朝向映射修正（用户追加反馈「你这面朝哪儿跪呢？」）**：转圈视频并非匀速（前后有静止头/尾帧），sprite 默认 8 位等间隔截帧（front=0, downRight=4, right=8, …）实际把 left/right 与斜向配错（金吾卫 right 帧其实是朝左、太监多张正面重复），导致金吾卫背对蒋妃跪。改为把 `turn.mp4` 抽成 32 张等分帧后按 `assets-src/kunning/kneel/turn-map.json` 人工核对逐向指定：金吾卫 `down=0, down_right=24, right=21, up_right=20, up=15, up_left=12, left=10, down_left=7`；太监 `down=0, down_right=10, right=12, up_right=14, up=17`（真实朝右/背面帧）；追加反馈「太监修正之后和原来不是一样吗？」核实太监 turn.mp4 只向屏幕右侧转再转回、32 帧无朝左帧（原 left=22 与 right=12 实际都朝右），故 `down_left/left/up_left` 取 `down_right/right/up_right` 同帧后水平镜像（turn-map.json 标 `mirror:true`+`mirrorOf`，manifest 记 `mirrored`/`mirrorOf`/同 `turnFrameIndex`；成品 `eunuch_left.png` 等已真正翻转）。工具 `tools/import-kunning-kneel-stills.py` 按 turn-map 取帧/翻转并在 manifest 记录；护栏 `test/kunning-yield-bubble-kneel.test.ts` 锁（帧号+镜像）组合唯一、金吾卫 8 真帧、太监左向必须镜像自右向、importer 必须翻转并写清单。未新增 AI 生成（零计费）。
  - 源图 prompt 要点：「保持同一个人、同一套服饰配色与头身比；姿态改为双膝跪地跪迎——两腿屈膝、双膝与小腿着地、臀部不坐脚跟、上身挺直端正、双手在身前抱拳/拢袖拱手、头微低目光朝前下、表情恭敬；正面朝镜头；纯绿幕 #00FF00 均匀无阴影无地面无道具无文字无水印；全身居中不裁切约 70% 画高」。sprite turn prompt 要点：「固定机位固定构图；起始即参考图跪迎姿态；仅绕自身竖直轴匀速转 360° 并回到初始朝向首尾可接；禁止站起/行走/摆手/点头等其它动作；膝始终贴地；全员保持身高体型脸型配色一致；纯绿幕无阴影；完整居中无转场无运镜」。
- **成品**（入库）：`public/assets/img/character/kunning/kneel/{guard,eunuch}_{down,up,left,right,down_left,down_right,up_left,up_right}.png` 共 16 张 PNG（约 1.2MB），每张 224×400 RGBA，人物底边 394、水平中心 112；按「与站立头宽一致」统一缩放（guard 0.5248 / eunuch 0.4352），跪姿高 273–321 < 站立 371；渲染沿用站立 `castScale(cast, dir)`。新 key `img.char.kunning.kneel_{guard,eunuch}_<dir>`（16 个）登记进 `ch01.kunning` bundle 与 `src/assets/catalog.gen.json`，`src/assets/keys.ts` 新增 `KUNNING_KNEEL_CAST / kneelKeyFor`。
- **可复现工具**：`tools/import-kunning-kneel-stills.py [--apply]`（抠像 → 按站立头宽定比例 → 裁切落 224×400 底边 394 中心 112 → 写 manifest）；清单 `assets-src/kunning/kneel/manifest.json` 记录 job/项目/参数/度量/sha256；原始源图/绿幕中间图仅留本机 `assets-src/kunning/kneel/raw/`（`.gitignore` 新增忽略）。上游项目深链：`?dsh-gmm=1&module=image&job=imycg7wuh104ddc` / `…&module=sprite&project=pmycgat59be4e92`、`…&module=image&job=imycg7wuq6cde1d` / `…&module=sprite&project=pmycgat5j991f28`。
- **验收**：`pnpm assets:scan` 512→528 文件；`pnpm assets:check` 521 key/521 URL 通过；真 Chromium 390×844 DPR2 27/27（金吾卫/太监/巡逻与偏门哨兵均近跪远起、气泡敬语与旧字清零、console 0、预览不写档），证据 `.evidence/email/297/`。


## 63. 两宫补景轮：5 种新立物（2027-01-01，游戏素材大师 image，两图共用）

- **用途**：慈宁宫/坤宁宫补景轮新增 5 种立物，全部登记在 `ch01.cining` bundle（坤宁已 require 慈宁，两图共用同一文件）：`stone-table` 汉白玉圆石桌（单柱须弥座）显示 144×108、`bronze-vat` 宫廷太平缸/鎏金铜缸 156×156、`flower-cluster-pink` 低矮粉团花丛 128×100、`flower-cluster-iris` 低矮蓝紫鸢尾花丛 116×92、`stone-spire` 小石笋 92×136。
- **生成**：`game_material.image`，Seedream 5.5 `doubao-seedream-5-5-261028`，2K 原生 RGBA 透明（`keying.enabled=false`）、`count=1`、`watermark=false`；画风沿用 §52/§53「明制宫廷御花园 2.5D 独立立物」模板。5 种各 1 张 + `stone-table` 重跑 1 次（v1 长方石桌与石条凳同形，实机三条并排读作三条凳子 → v2 改圆形桌面+单柱须弥座一眼可辨）共 **6 张真实计费**。
- **jobId**：stone-table v2 `imyd5aqd6a34c19`（v1 `imyd4d8606c2a1a` 废弃，raw 留档 `raw/stone-table-v1_raw.png`）、bronze-vat `imyd4d86974daf7`、flower-cluster-pink `imyd4d86g7a4a30`、flower-cluster-iris `imyd4d86m6dc687`、stone-spire `imyd4d8773bafcf`。
- **成品**（源片 = 显示一半，慈宁惯例；`assets-src/cining-polish/slices/<kind>.png` + `public/assets/img/map/ch01/cining/standees/<kind>.webp`，q92/method6/exact）：stone-table 72×54/144×108 2,140 B sha16 `acf204ffd4a64e22`；bronze-vat 78×78/156×156 3,864 B `09b5721b25024be1`；flower-cluster-pink 64×50/128×100 3,110 B `d208d1f3dbcc5fed`；flower-cluster-iris 58×46/116×92 2,812 B `9fdf0a463b6bfb43`；stone-spire 46×68/92×136 2,546 B `bf6e12a464619ec1`。四角 alpha=0、绿边 0、PNG/WebP 同尺寸；处理沿用 `.evidence/kunning-opt/process_standees.py` 的 `fit_standee`（无手绘）。manifest/prompt/settings/raw/审阅板见 `.evidence/standees-20270101/`（`manifest.json`、`board.png`、`raw/`、`process.py`）。
- **落地**：两图 compose `STANDEE_SOURCES`/`STANDEE_KEY`/`BASE_PROBE_SPEC`/`PROP_DISPLAY_SIZE` 引用 `img.map.ch01.cining.standee.{stoneTable,bronzeVat,flowerClusterPink,flowerClusterIris,stoneSpire}`（`src/assets/keys.ts` + `bundles.ts` 登记，assets 528 key）；复用坤宁 `stone-bench`/`flowerpot` 在慈宁以独立 key `img.map.ch01.cining.standee.{stoneBench,flowerpot}` 指向同一 kunning 文件（不拉 `ch01.kunning` bundle）。有机花丛 `peony-pink`/`flower-cluster-pink`/`flower-cluster-iris` 加入 `KUNNING_STANDEE_OUTLINE.skipNames` 免硬描边。详见 `docs/KUNNING-IMPLEMENTATION.md` §25、`docs/CINING-IMPLEMENTATION.md` 末节。

## 第一章第五节 · 养心殿（2027-01-02）

- 原创战斗曲《精英清除协议》：游戏素材大师 scoremill `amye3zu8l813ca0` / `cmye43mt44396bd`，FluidSynth 渲染，合成锯鸣与战鼓，尾响折回首拍。D 小调、150 BPM、64 小节、102.4 秒；`audio/bgm/ch01_elite_chu.mp3`，48 kHz 立体声 192 kbps，−16.0 LUFS、真峰值 −4.0 dBTP。
- `audio/sfx/yangxin_*.mp3`：Seed-Audio 每条一次，裁去首尾静音、限幅，48 kHz、128 kbps。`saw` 电锯 `fmye40gs4b45d05`；`parry` 金铁交击 `fmye40gsbc63288`；`shatter` 伪装爆散 `fmye40gsh814f6e`；`extract` 强制抽离 `fmye40gsnca1826`。
- 内廷眼线立绘 `assets/img/character/ch01/portrait_scrutiny.webp`：由项目既有 `portrait_eunuch.png` 本地换色/金纹处理导出，720×900 RGBA，Alpha 与源图逐像素一致，102,592 B；不含新增模型生成。
- 地图 8 块底图及存档缩略图由 `tools/compose-yangxin-map.py` 确定性合成，底图各 960×672；立物独立记录在本节资源键与地图包配置中。
- 楚公公精英图由游戏素材大师 sprite 任务生成并统一八方向裁帧。配置/源图清单见 `assets-src/character/battle/elite-chu-manifest.json`，游戏帧与动作条存于 `assets/img/character/battle/elite-chu/` 和同级 `elite_chu_attack_*.webp`。终结技当前成品 SHA-256 `58472db91b60bd756c3990623dd4fc28702e0618ae805cc9e8b4d672e3fd83ff`，用于记录这次遮幕清理后的版本。
- 过场双镜 `assets/video/ch01-yangxin-v1.mp4`：游戏素材大师 sequence 任务 `smye52srqb3223f`（楚公公变形，第一镜）与 `smye7eiytac6afb`（郑卿反打，首版）；2027-01-02 仅重做郑卿段为全程闭口，任务 `smyeh8bz0c6a0ed`，平台 taskId `video-01a2d6ab-d4e9-76ae-bfed-b18a94221de3`。最终成片为第一镜原 6 秒＋郑卿新 4 秒，720×1280 H.264 Main yuv420p 24fps、240 帧、10.000 秒、3,241,082 B、无音轨，SHA-256 `1524b4a12bbfde44f261e8ccccf0524fbbb949125d16f3c78a9a38b00f71696f`；降级静帧 `assets/img/cg/ch01/yangxin-v1.webp` 仍取第一镜 5.81 秒。两镜均以游戏玉院战场与关卡实景作参考。
