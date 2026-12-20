/**
 * 慈宁宫断桥池锦鲤的纯逻辑编排（无 Phaser 依赖，2026-12-20）。
 *
 * 背景：用户反馈「这个池子里有树的倒影却没有树，很突兀。把倒影删了换点别的东西。」
 * ——南池（断桥池）原来的 `reflection.webp`（海棠倒影）整套删除，改成在断桥池四面
 * 永久水带里缓慢游动的锦鲤。四条花色静图来自 Seedream 5.5 原生 Alpha 2×2 出图
 * （`tools/build-cining-koi-assets.py`）；用户随后要求「鱼要会动」→ 四条鱼各用 MiniMax-H3
 * 生成 5s 俯视游动视频并抽 24 帧绿幕抠像，`tools/build-cining-koi-anim.py` 拼成 4 张
 * 3072×176 的 sprite strip（单帧 128×176、24 帧）→ `CINING_ASSET_KEYS.map.koi[0..3]`。
 *
 * 水域口径（设计 px，96/格）与 C1 地图一致：
 * - 断桥池西半：cols 16..22（x 1536..2208），东半：cols 26..32（x 2496..3168）；
 * - 桥面占 rows 42..44（y 4032..4320），故永久水带只有北带 rows 39..41（y 3744..4032）
 *   与南带 rows 45..47（y 4320..4608）；锦鲤只在四条水带里游，不进桥面/中轴/岸边。
 * 运动：利萨如曲线（x/y 两个不同周期），朝向 = 速度方向（贴图头朝上 → rotation = heading + π/2），
 * 另叠 ±0.05 rad 摆尾。纯函数、确定性：同一 `tMs` 恒得同一姿态；`reduced` 由场景停在 t=0 的静态姿态。
 */
export interface CiningKoiBand {
  readonly id: 'westNorth' | 'eastNorth' | 'westSouth' | 'eastSouth';
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly cx: number;
  readonly cy: number;
}

/** 断桥池四条永久水带（不含 rows 42..44 的桥面；边界留出 8px 余量由 plan 检查）。 */
export const CINING_KOI_BANDS = [
  { id: 'westNorth', x0: 1536, y0: 3744, x1: 2208, y1: 4032, cx: 1872, cy: 3888 },
  { id: 'eastNorth', x0: 2496, y0: 3744, x1: 3168, y1: 4032, cx: 2832, cy: 3888 },
  { id: 'westSouth', x0: 1536, y0: 4320, x1: 2208, y1: 4608, cx: 1872, cy: 4464 },
  { id: 'eastSouth', x0: 2496, y0: 4320, x1: 3168, y1: 4608, cx: 2832, cy: 4464 },
] as const satisfies readonly CiningKoiBand[];

export interface CiningKoiSpec {
  /** 花色贴图下标：0 红白 / 1 橙金 / 2 三色 / 3 墨鲤（`CINING_ASSET_KEYS.map.koi`）。 */
  readonly texture: 0 | 1 | 2 | 3;
  /** `CINING_KOI_BANDS` 下标。 */
  readonly band: 0 | 1 | 2 | 3;
  /** 轨迹中心相对水带中心的偏移（设计 px）。 */
  readonly dx: number;
  readonly dy: number;
  /** 轨迹半幅（设计 px）。 */
  readonly ax: number;
  readonly ay: number;
  /** x/y 周期（毫秒），互质一些以形成自然游动。 */
  readonly periodX: number;
  readonly periodY: number;
  readonly phaseX: number;
  readonly phaseY: number;
  /** 显示高度（设计 px）；宽度按贴图比例（137/200 或 130/200）由场景算。 */
  readonly size: number;
  readonly swayPhase: number;
}

/** 8 条锦鲤：四条水带各 2 条，花色/大小/周期错开。 */
export const CINING_KOI_PLAN: readonly CiningKoiSpec[] = [
  { texture: 0, band: 0, dx: -90, dy: 18, ax: 150, ay: 26, periodX: 17000, periodY: 11000, phaseX: 0.4, phaseY: 1.2, size: 90, swayPhase: 0.0 },
  { texture: 1, band: 0, dx: 96, dy: -16, ax: 142, ay: 24, periodX: 21000, periodY: 13000, phaseX: 2.6, phaseY: 0.3, size: 76, swayPhase: 1.7 },
  { texture: 2, band: 1, dx: 88, dy: 16, ax: 148, ay: 26, periodX: 19000, periodY: 12500, phaseX: 1.1, phaseY: 2.4, size: 84, swayPhase: 3.1 },
  { texture: 3, band: 1, dx: -94, dy: -18, ax: 140, ay: 24, periodX: 23000, periodY: 14500, phaseX: 4.0, phaseY: 0.9, size: 92, swayPhase: 4.2 },
  { texture: 1, band: 2, dx: -100, dy: -14, ax: 146, ay: 25, periodX: 20000, periodY: 12000, phaseX: 3.3, phaseY: 1.6, size: 82, swayPhase: 2.2 },
  { texture: 0, band: 2, dx: 92, dy: 20, ax: 138, ay: 24, periodX: 16000, periodY: 10500, phaseX: 5.1, phaseY: 3.8, size: 74, swayPhase: 0.9 },
  { texture: 3, band: 3, dx: 90, dy: -16, ax: 144, ay: 26, periodX: 22000, periodY: 13500, phaseX: 0.8, phaseY: 4.4, size: 86, swayPhase: 5.0 },
  { texture: 2, band: 3, dx: -96, dy: 18, ax: 140, ay: 24, periodX: 18000, periodY: 11500, phaseX: 2.0, phaseY: 5.6, size: 80, swayPhase: 2.7 },
];

export interface CiningKoiPose {
  readonly x: number;
  readonly y: number;
  /** Phaser 图像旋转（rad）；贴图头朝上，故 = 速度方向 + π/2。 */
  readonly rotation: number;
}

/** 单条鱼在 `tMs` 时刻的纯函数姿态（tMs=0 为减弱动效的静态落位）。 */
export function ciningKoiPose(spec: CiningKoiSpec, tMs: number): CiningKoiPose {
  const band = CINING_KOI_BANDS[spec.band];
  const t = Number.isFinite(tMs) ? tMs : 0;
  const wx = (Math.PI * 2) / spec.periodX;
  const wy = (Math.PI * 2) / spec.periodY;
  const px = wx * t + spec.phaseX;
  const py = wy * t + spec.phaseY;
  const x = band.cx + spec.dx + spec.ax * Math.sin(px);
  const y = band.cy + spec.dy + spec.ay * Math.sin(py);
  const vx = spec.ax * wx * Math.cos(px);
  const vy = spec.ay * wy * Math.cos(py);
  const heading = vx === 0 && vy === 0 ? Math.PI / 2 : Math.atan2(vy, vx);
  // 摆尾：±0.05rad 的轻微左右摆头（不改位置）
  const sway = 0.05 * Math.sin((t * Math.PI * 2) / 2400 + spec.swayPhase);
  return { x, y, rotation: heading + Math.PI / 2 + sway };
}

/**
 * 锦鲤游动帧动画规格（2026-12-20 用户：「你这鱼要是不会动可以生成序列帧，我不缺视频生成额度，不用给我省。」）。
 * 4 张 sprite strip：单帧 128×176、每张 24 帧横排（3072×176），90ms/帧循环 ≈ 2.16s 一圈。
 * 每帧为统一缩放的鱼身俯视序列（绿幕抠像后去位移、保留摆尾/扭身）。
 */
export const CINING_KOI_ANIM = { frameW: 128, frameH: 176, frames: 24, frameMs: 90 } as const;

/** 4 张锦鲤贴图的单帧宽 ÷ 高（同一 cell 128×176；运行期 setDisplaySize 以高度定尺寸）。 */
export const CINING_KOI_ASPECTS: readonly [number, number, number, number] = [
  CINING_KOI_ANIM.frameW / CINING_KOI_ANIM.frameH,
  CINING_KOI_ANIM.frameW / CINING_KOI_ANIM.frameH,
  CINING_KOI_ANIM.frameW / CINING_KOI_ANIM.frameH,
  CINING_KOI_ANIM.frameW / CINING_KOI_ANIM.frameH,
];

/** 贴图单帧最大宽高比——用于纯逻辑测试的包络半径估算。 */
export const CINING_KOI_MAX_ASPECT = Math.max(...CINING_KOI_ASPECTS);

/** 计算一条轨迹的半包络（旋转时以对角线为界）：用于保证整条鱼不越出水带。 */
export function ciningKoiEnvelope(spec: CiningKoiSpec): number {
  const halfH = spec.size / 2;
  const halfW = (spec.size * CINING_KOI_MAX_ASPECT) / 2;
  return Math.hypot(halfW, halfH);
}
