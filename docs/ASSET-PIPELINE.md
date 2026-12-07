# 素材加工流水线

这里只记「图怎么从源素材变成 `public/assets` 里的运行时贴图」以及**怎么自检**。
素材的来源与授权记录在 [`ASSET-CREDITS.md`](ASSET-CREDITS.md)；资源 key / bundle 的接入规则见
[`RESOURCE-SPEC.md`](RESOURCE-SPEC.md)。

---

## 行走 sheet（多帧横条）

适用：`public/assets/img/character/**/<slug>_walk_<dir>.webp`（20 帧 × 192×400 横排，
单张纹理必须 < 4096 px，见 `test/kitchen-sheet-size.test.ts`）。

### 1. 三条铁律

**① 整张 sheet 一个缩放，不逐帧。**
所有帧用**同一个比例**、按「8 帧（本作 20 帧）的**并集 bbox**」等比缩放，脚底对齐同一条基线
（`tools/repair-kitchen-walk-assets.py` 的 `fit_sheet()`，`FIGURE_BOTTOM = 394`）。
逐帧按各自 bbox 缩放（哪怕只是「逐帧等高」）会把步态里的姿势差**当成尺寸差**补偿掉：
抬帽子/迈大步的帧被缩小，收腿的帧被放大 → 播起来就是**忽胖忽瘦**、看着像「走路时越走越瘦」。
2026-12-06 之前 `tools/normalize-walk-sheet.py` 就是逐帧等高，老麦/太监都栽在这上面。

**② 抠像之后必须做 edge despill。**
抠图（绿幕/白底）出来的边缘一定有 1–3 px 半透明像素，它们的 RGB 是「角色色 + 背景色」的混色：
白底就是一圈白边、绿幕就是一圈绿边，缩到 237 px 高就是肉眼可见的**描边**。
despill = 把半透明像素的 RGB 换成**最近实心像素的颜色**（`nearest_solid_color()`，多源 BFS），
alpha 不动（抗锯齿保留）。做完用 `--check` 量「轮廓上近白/高饱和绿像素占比」验收，不能靠肉眼。

**③ 改完用 WebP `quality=92` 重存。**
`save(..., quality=92, method=6)`。用无损会把体积撑到约 3 倍（一张 sheet 20×192×400），
真机加载和包体都吃不消。

### 2. 自检：`--check`

```bash
python3 tools/repair-kitchen-walk-assets.py --check        # 只报告；超标 exit 1
python3 tools/repair-kitchen-walk-assets.py --check --json  # 给 vitest / CI 读
python3 tools/repair-kitchen-walk-assets.py --self-test     # 用合成坏图证明检查真的会红
python3 tools/repair-kitchen-walk-assets.py --check --all   # 连带报告其它角色（只 warn）
```

护栏用例 `test/kitchen-walk-assets.test.ts` 直接消费 `--check --json`，所以**测试和工具是同一套判定**，
不会出现「工具说好、测试说坏」。

| 指标 | 含义 | 上限 | 坏素材实测 |
| --- | --- | --- | --- |
| `whiteRim` | 轮廓（不透明且 3px 内有透明）里「近白低彩度」像素占比 | **8%** | 老麦 245 之后 12.4–64.3% |
| `greenRim` | 同上，`G − max(R,B) > 30` 的绿边占比 | **3%** | downLeft 23.6% / upRight 8.3% |
| `faceHole` | 头部带里「被实心像素包住的透明区」面积 | **400 px** | 脸谱被整块抠掉时一帧约 2900 |
| `faceWhite` | 头部带白色不透明像素的中位数 ≥ 静态图的 55% | 派生 | 老麦 down 只剩 228（静态 2838） |
| `bodyWidthDev` | 帧间「人体宽度」波动（头肩带逐行宽度中位数） | **12%** | 逐帧缩放会到 20%+ |
| `bodyHeightDev` | 帧间身高波动 | **12%** | — |
| `minMargin` | 内容到帧边的最小留白 | ≥ 1 px | 顶到边会在 NEAREST 采样时蹭到隔壁帧 |

干净素材的实测参考（老麦 8 方向，2026-12-07 修完）：白边 1.0–3.1%、绿边 0%、空洞 0–103 px、
体宽波动 2.1–3.5%、身高波动 0–1.7%。

> `bodyWidth` 为什么量「头肩带」而不是整张 bbox：bbox 会被甩出去的袖子/下摆带着走
> （同一组帧 ±20%+，那是**姿势**不是缩放）。头肩带是刚性锚——只有真的被逐帧缩放/横向压扁时才会变。

### 3. 两次事故与根因（别再犯）

**2026-12-06 邮件 245：脸补回来了，边上却长了白块。**
老麦的白色脸谱在抠图时整块变成透明（RGB 还在），修法是「从边框泛洪、只穿过 `alpha == 0`，
走不到的透明区就是脸」。问题：背景里有一层 `alpha ≈ 1..10` 的抠像噪声，泛洪被它挡住，
于是**整片半透明背景**都被当成「脸」补成 `alpha=255` 的白块 —— 一个方向一帧一两万像素。
现在的泛洪穿的是「**一切非实心像素**（`alpha < 200`）」，被实心像素包住的才是洞；
补洞还加了「只在头部带、先腐蚀掉细缝、面积够大才补」，避免把领口缝补成白条。

**2026-12-07 邮件 246：边上没抠干净 + 朝东北走变瘦。**
两件事一起爆：白块残留（上一条的直接后果）+ 老麦走 NE 时身形变窄。修法即上面的三条铁律。
`assets-src` 里没有老麦行走的原始视频，所以「干净基线」只能从 git 取：

```bash
# public/ 下的 sheet 已经被写坏（整块白）时：从 245 之前那一版重新加工
python3 tools/repair-kitchen-walk-assets.py --apply --source-git 2a89c0a
```

`--apply` 会：清抠像噪声 → 补脸谱（灰白底补成脸谱白 `(250,248,250)`、有彩度的五官保留）→
despill → 整张统一缩放 → `quality=92` 存盘。**已经通过自检的方向不会再重存**（WebP 有损，
反复存会一代代掉画质）；要强制重生就显式给 `--source-git` / `--source-dir`。行走帧身高变了要同步
`src/assets/keys.ts` 的 `KITCHEN_CAST.<slug>.walkHeightByDir`（运行时按它把角色缩到 237 设计像素）。

### 4. 什么时候该重生成而不是修

脚本只能修**抠像/缩放**问题。遇到下面这些，回游戏素材大师重出（`game_material`，先读 `topic:"sprite"` 手册）：

- 源视频里人物**转了向**（本该正背面的帧画成 3/4 侧），或一个循环里朝向漂移 → 修不出来，只能重出；
- 源视频里人物**往远处走**（同一段动画里先小后大）→ 逐帧等高只是把症状抹平；
- 一个方向根本不是这个角色/混进了第二个人（残影）；
- 重出时必须：**单人、全身、纯色底、8 方向/步态周期**，且帧宽 × 帧数 < 4096。