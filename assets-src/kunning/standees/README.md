# 坤宁宫立物源图与生成说明（assets-src/kunning/standees）

本目录存放坤宁宫 8 种立物的 **游戏素材大师（game_material.image）真实图片生成** 源文件：
`{kind}_raw.png` 为选中的 2K 原始 RGBA PNG 备份，`{kind}.png` 为经过 alpha 清理、裁切、contain 后的精确尺寸 RGBA 源 PNG（与 `public/assets/img/map/ch01/kunning/standees/{kind}.webp` 像素一致，webp 为 q92 method=6 有损压缩）。

旧版由 `tools/kunning_art.py`（纯 Pillow 程序绘制）生成的 10 件立物已全部弃用；其中 `stall` 与 `draft-box` 与本轮生成无关，已从 `public/assets/img/map/ch01/kunning/standees/` **物理删除**（旧图备份在 `.evidence/kunning-props/before/`）。`draft-box` 由 lead 改为复用御膳房/慈宁宫同款宝箱素材，不属本目录。

## 生成配置（未改全局配置）

- 入口：`game_material` → `image` 模块：`createImageJob` → `saveImageJob`（prompt + suffix）→ `runImageJob(count:1)` → 等待就绪 → 取 `dir/out/img-00.png`
- `imageProvider=ark`，`arkModel=doubao-seedream-5-5-261028`，`arkSize=2K`，`arkWatermark=false`
- `keyBackdrop=transparent`，`keying.enabled=false`（Seedream 5.5 原生 RGBA 透明通道，不做本地绿幕抠像）
- 每个 job `count:1`；画面只画单个物件；所有 prompt 均包含统一约束：
  - 「背景完全透明（真实 RGBA 透明通道）」
  - 「只画本体，不要地面/天空/场景背景，不要文字水印，不要拼图/网格，不要多个对象」
  - 统一画风：《刺客大战矿工》明制宫廷御花园 2.5D 俯视偏斜视角（顶视约 45°）半写实国风像素风独立立物：细密手绘与像素混合质感、温润低饱和配色、较清晰边缘与暗部层次、光源柔和来自左上方，与慈宁宫立物同一档；不要扁平矢量卡通/粗线条/塑料高光/照片写实/3D 渲染感。
- 完整 prompt 逐条保存在 `.evidence/kunning-props/report.json` 的 `kinds[kind].prompt` 与 `jobs.json`。

## 最终 8 件清单

| kind | 最终尺寸(px) | 选中 jobId | raw 尺寸 | alpha 清理后裁切 | contain 缩放 | webp 字节 | 透明边 上/下/左/右 | 选型 |
|---|---|---|---|---|---|---|---|---|
| `rockery` | 144×140 | `imy8tm6l45da072` | 2496×1664 | 1127×1339 | 114×136 | 8080 | 2/2/15/15 | 首次入选 |
| `flowerbed` | 144×92 | `imy8tmlh17d8621` | 2496×1664 | 2340×1507 | 137×88 | 8056 | 2/2/3/4 | 首次入选 |
| `stele` | 96×140 | `imy8tmlhce8ebfa` | 2048×2048 | 923×1687 | 74×136 | 5416 | 2/2/11/11 | 首次入选 |
| `hedge` | 144×46 | `imy8tpusm24445d` | 2496×1664 | 2097×933 | 94×42 | 2536 | 2/2/25/25 | 首轮 `imy8tmlhj69d5b6` → 重跑 `imy8tpusm24445d` 入选 |
| `lantern` | 44×92 | `imy8tpuswef4242` | 1456×2912 | 1416×2870 | 40×81 | 3464 | 9/2/2/2 | 首轮 `imy8tmlhp73fc7c` → 重跑 `imy8tpuswef4242` 入选 |
| `edict-pile` | 144×94 | `imy8tmlhv8c4d00` | 2048×2048 | 1801×1368 | 118×90 | 7674 | 2/2/13/13 | 首次入选 |
| `tree-bloom` | 144×188 | `imy8tmli125fd5c` | 1664×2496 | 1556×1709 | 140×154 | 15114 | 32/2/2/2 | 首次入选 |
| `tree-bare` | 144×188 | `imy8tput50d9762` | 1776×2368 | 1523×1654 | 140×152 | 15516 | 34/2/2/2 | 首轮 `imy8tmli600e14b` → 重跑 `imy8tput50d9762` 入选 |

- 合计生成 **11 次（计费 11 次）**：8 次首轮 + 3 次单张重跑（`hedge` / `lantern` / `tree-bare` 各重跑 1 次，均因首轮 alpha 裁切后长宽比偏离目标画布导致 contain 后横向占比仅 52%–61%；首轮原图留档于 `.evidence/kunning-props/candidates/{kind}-v1.png`，重跑原因见 `report.json` 的 `reruns`）。
- 最终 webp 全部为 `RGBA`，尺寸与 `tools/kunning_art.py` 顶部 `STANDEE_SIZES` 中 8 件目标一致；四周透明边 ≥2px，主体水平居中、底边锚定 bottom-2px。
- 像素处理：Pillow 读 raw → 清零 `alpha<16` 的稀疏生成底噪并把全透明像素 RGB 归零 → alpha bbox 裁切 → 转 premultiplied `RGBa` 后用 LANCZOS 等比 contain 至 `(W-4)×(H-4)` 可用画布 → 清 `alpha<=2` 缩放残余 → 居中、底部锚定合成到精确尺寸透明画布 → 保存源 PNG 与 webp（quality=92, method=6, exact=True）→ 读回断言 RGBA/尺寸/透明边距。

## 证据与重建

- 报告：`.evidence/kunning-props/report.json`（每 kind 的 jobId、原始输出绝对路径、选中 `items[i].file`、prompt 摘要/全文、raw/裁切/缩放、最终尺寸/bytes/alpha 统计/透明边距、webp 读回校验、重跑记录、总数 11/11）
- 对比板：`.evidence/kunning-props/board-before-after.jpg`（1400×712：上排旧 10 件含 stall/draft-box，下排新 8 件）
- 游戏内观感：`.evidence/kunning-props/preview-2x-nearest.png`（1400×868：新 8 件 2× NEAREST 放大）
- 其它：`.evidence/kunning-props/raw/`（选中 raw 备份）、`candidates/`（清理后裁切图与首轮/重跑原图、检查板）、`before/`（旧 10 件备份）、`jobs.json`、`build_standees.py`、`make_boards.py`
- 重建：`python3 .evidence/kunning-props/build_standees.py && python3 .evidence/kunning-props/make_boards.py`（仅写本任务三个范围内的文件，并断言 stall/draft-box 不存在；不会修改 tools/src/test/docs）

## 给 lead 的交接提醒

1. `tools/compose-kunning-map.py` 顶部 0) 段仍会调用 `KA.standee(name)` 重新生成 10 张立物并写回 `STANDEE_DIR`（含 `stall.webp`、`draft-box.webp`），且 `KA.STANDEE_SIZES` 仍含这两件；重跑 compose 前必须由 lead 改造：去掉立物 Pillow 生成/覆盖逻辑（或改为校验这 8 张新 webp 存在且尺寸一致）、从 `STANDEE_KEY`/`STANDEE_SIZES` 移除 stall/draft-box，并把地图 ASCII / `KUNNING_PROPS` 中 stall 与 draft-box 的摆放与碰撞属于同步清理/替换。
2. `src/assets/bundles.ts`、`src/assets/keys.ts`、`src/assets/catalog.gen.json` 的 `stall`/`draft-box` 资源键与 bundle 条目清理（draft-box 改指向宝箱素材）。
3. `docs/ASSET-CREDITS.md`、`docs/RESOURCE-SPEC.md`（及 `docs/INDEX.md` 若新增说明）登记这批 AI 素材来源：game_material.image / Seedream 5.5 / 11 次生成 / 对应 jobIds。
4. 本任务未修改 `tools/`、`src/`、`test/`、`docs/` 任何文件，未发邮件、未 commit/push。
