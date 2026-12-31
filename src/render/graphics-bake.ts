import Phaser from 'phaser';

/**
 * 静态 Graphics 烘焙：把一次性/偶发重画的矢量 Graphics 画进 CanvasTexture，
 * 之后以 Image 贴图参与合批渲染。
 *
 * 背景（2027-01-01 性能优化）：Phaser 4 的 `GraphicsWebGLRenderer` 每帧都会
 * 遍历 commandBuffer 重新三角化路径（earcut/描边细分）。像慈宁宫四狮水槽
 * （2640 条指令，约 1.25 ms/帧）、五座门框（各 725 条，合计约 1.5 ms/帧）
 * 这类几乎不变的矢量层，站着不动也在每帧重复三角化，是中低端机掉帧的主因之一。
 * 烘焙成贴图后每帧只是一次普通 Image 合批。
 *
 * 行为约定：
 * - 只处理 `g.x === 0 && g.y === 0`、无旋转/缩放的顶层世界 Graphics（本项目静态机关均如此）；
 * - 自动解析 commandBuffer 求包围盒（含 SAVE/TRANSLATE/SCALE/ROTATE 与线宽外扩），
 *   超过 `MAX_DIM` 或像素预算时返回 null，调用方继续用 Graphics（不改变任何行为）；
 * - 测试替身 / 无 generateTexture 的假场景返回 null，调用方保持原路；
 * - 调用方负责在 destroy 时 `destroyBakedGraphics()` 释放贴图。
 */
export interface GraphicsBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface BakedGraphics {
  readonly image: Phaser.GameObjects.Image;
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 单张烘焙贴图的最大边长（与移动端常见 4096 纹理上限对齐）。 */
export const GRAPHICS_BAKE_MAX_DIM = 4096;
/** 单张烘焙贴图的最大像素数（约 16 MB RGBA；超预算直接回退 Graphics）。 */
export const GRAPHICS_BAKE_MAX_PIXELS = 4_000_000;

type Mat = { a: number; b: number; c: number; d: number; e: number; f: number };

function apply(m: Mat, x: number, y: number): [number, number] {
  return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
}

/**
 * 求 Graphics commandBuffer 的包围盒（局部坐标，未含 `g.x/g.y`）。
 * 保守估计：取所有图元坐标 + 所有线宽的一半外扩，宁可多留 1–2px 也不裁边。
 */
export function graphicsCommandBounds(commandBuffer: readonly number[]): GraphicsBounds | null {
  if (commandBuffer.length === 0) return null;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let sawGeometry = false;
  const include = (px: number, py: number): void => {
    const [x, y] = apply(m, px, py);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    sawGeometry = true;
  };
  const includeRect = (x: number, y: number, w: number, h: number): void => {
    include(x, y);
    include(x + w, y);
    include(x, y + h);
    include(x + w, y + h);
  };
  let m: Mat = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const stack: Mat[] = [];
  let lineWidth = 1;
  let maxLineWidth = 1;
  let i = 0;
  while (i < commandBuffer.length) {
    const cmd = commandBuffer[i]!;
    switch (cmd) {
      case 0: { // ARC: x y radius startAngle endAngle anticlockwise overshoot
        const x = commandBuffer[i + 1]!;
        const y = commandBuffer[i + 2]!;
        const r = Math.abs(commandBuffer[i + 3]!);
        const [cx, cy] = apply(m, x, y);
        const rx = Math.hypot(m.a, m.b) * r;
        const ry = Math.hypot(m.c, m.d) * r;
        minX = Math.min(minX, cx - rx); maxX = Math.max(maxX, cx + rx);
        minY = Math.min(minY, cy - ry); maxY = Math.max(maxY, cy + ry);
        sawGeometry = true;
        i += 8;
        break;
      }
      case 1: // BEGIN_PATH
      case 2: // CLOSE_PATH
        i += 1;
        break;
      case 3: { // FILL_RECT x y w h
        includeRect(commandBuffer[i + 1]!, commandBuffer[i + 2]!, commandBuffer[i + 3]!, commandBuffer[i + 4]!);
        i += 5;
        break;
      }
      case 4: // LINE_TO x y
      case 5: { // MOVE_TO x y
        include(commandBuffer[i + 1]!, commandBuffer[i + 2]!);
        i += 3;
        break;
      }
      case 6: { // LINE_STYLE width color alpha
        lineWidth = Math.abs(commandBuffer[i + 1]!);
        if (lineWidth > maxLineWidth) maxLineWidth = lineWidth;
        i += 4;
        break;
      }
      case 7: // FILL_STYLE color alpha
        i += 3;
        break;
      case 8: // FILL_PATH
      case 9: // STROKE_PATH
        i += 1;
        break;
      case 10: // FILL_TRIANGLE x0 y0 x1 y1 x2 y2
      case 11: { // STROKE_TRIANGLE
        include(commandBuffer[i + 1]!, commandBuffer[i + 2]!);
        include(commandBuffer[i + 3]!, commandBuffer[i + 4]!);
        include(commandBuffer[i + 5]!, commandBuffer[i + 6]!);
        i += 7;
        break;
      }
      case 14: // SAVE
        stack.push({ ...m });
        i += 1;
        break;
      case 15: // RESTORE
        if (stack.length > 0) m = stack.pop()!;
        i += 1;
        break;
      case 16: { // TRANSLATE x y
        const tx = commandBuffer[i + 1]!;
        const ty = commandBuffer[i + 2]!;
        m = { ...m, e: m.e + m.a * tx + m.c * ty, f: m.f + m.b * tx + m.d * ty };
        i += 3;
        break;
      }
      case 17: { // SCALE x y
        const sx = commandBuffer[i + 1]!;
        const sy = commandBuffer[i + 2]!;
        m = { a: m.a * sx, b: m.b * sx, c: m.c * sy, d: m.d * sy, e: m.e, f: m.f };
        i += 3;
        break;
      }
      case 18: { // ROTATE radians
        const r = commandBuffer[i + 1]!;
        const cos = Math.cos(r);
        const sin = Math.sin(r);
        m = {
          a: m.a * cos + m.c * sin,
          b: m.b * cos + m.d * sin,
          c: -m.a * sin + m.c * cos,
          d: -m.b * sin + m.d * cos,
          e: m.e,
          f: m.f,
        };
        i += 2;
        break;
      }
      case 21: // GRADIENT_FILL_STYLE (8 args)
        i += 9;
        break;
      case 22: // GRADIENT_LINE_STYLE (5 args)
        i += 6;
        break;
      default:
        // 未知指令：放弃包围盒（调用方回退 Graphics），绝不冒险裁边。
        return null;
    }
  }
  if (!sawGeometry || !Number.isFinite(minX) || !Number.isFinite(maxX)) return null;
  const scale = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d), 1);
  const pad = (maxLineWidth / 2) * scale;
  const loX = Math.floor(minX - pad);
  const loY = Math.floor(minY - pad);
  const hiX = Math.ceil(maxX + pad);
  const hiY = Math.ceil(maxY + pad);
  return { x: loX, y: loY, width: Math.max(1, hiX - loX), height: Math.max(1, hiY - loY) };
}

function canBake(g: Phaser.GameObjects.Graphics, scene: Phaser.Scene): boolean {
  const anyG = g as unknown as {
    commandBuffer?: number[];
    generateTexture?: unknown;
    x?: number;
    y?: number;
    rotation?: number;
    scaleX?: number;
    scaleY?: number;
  };
  if (!Array.isArray(anyG.commandBuffer) || anyG.commandBuffer.length === 0) return false;
  if (typeof anyG.generateTexture !== 'function') return false;
  if ((anyG.x ?? 0) !== 0 || (anyG.y ?? 0) !== 0) return false;
  if ((anyG.rotation ?? 0) !== 0 || (anyG.scaleX ?? 1) !== 1 || (anyG.scaleY ?? 1) !== 1) return false;
  const anyScene = scene as unknown as { textures?: { createCanvas?: unknown; exists?: unknown }; add?: { image?: unknown } };
  return typeof anyScene.textures?.createCanvas === 'function'
    && typeof anyScene.textures?.exists === 'function'
    && typeof anyScene.add?.image === 'function';
}

/**
 * 把一个 Graphics 的当前指令烘焙成贴图并返回同深度/同位置的 Image。
 * 原 Graphics 的 commandBuffer 会被清空并隐藏（保留对象，供再次重画后重复烘焙）。
 *
 * 再次烘焙（`existing` 传入上次返回的 image）时：若包围盒与贴图尺寸一致则原地重绘贴图，
 * 不新建 Image/Texture；尺寸变了返回 null（调用方应销毁重建或回退 Graphics）。
 */
export function bakeGraphics(
  scene: Phaser.Scene,
  g: Phaser.GameObjects.Graphics,
  key: string,
  existing?: Phaser.GameObjects.Image | null,
): BakedGraphics | null {
  if (!canBake(g, scene)) return null;
  const cb = (g as unknown as { commandBuffer: number[] }).commandBuffer;
  const bounds = graphicsCommandBounds(cb);
  if (!bounds) return null;
  const width = bounds.width;
  const height = bounds.height;
  if (width > GRAPHICS_BAKE_MAX_DIM || height > GRAPHICS_BAKE_MAX_DIM) return null;
  if (width * height > GRAPHICS_BAKE_MAX_PIXELS) return null;

  const shift = (): void => {
    // SAVE → TRANSLATE(-x,-y) → 原指令 → RESTORE；generateTexture 以本地 (0,0) 为纹理左上角。
    cb.unshift(14, 16, -bounds.x, -bounds.y);
    cb.push(15);
  };

  if (existing) {
    if (!scene.textures.exists(key)) return null;
    const tex = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
    const src = tex.getSourceImage() as { width?: number; height?: number };
    if (src.width !== width || src.height !== height) return null;
    if (existing.x !== bounds.x || existing.y !== bounds.y) return null;
    const ctx = (tex as unknown as { getContext?: () => CanvasRenderingContext2D }).getContext?.();
    if (!ctx) return null;
    ctx.clearRect(0, 0, width, height);
    shift();
    g.generateTexture(key, width, height);
    cb.length = 0;
    g.setVisible(false);
    return { image: existing, key, x: bounds.x, y: bounds.y, width, height };
  }

  if (scene.textures.exists(key)) scene.textures.remove(key);
  shift();
  g.generateTexture(key, width, height);
  cb.length = 0;
  g.setVisible(false);
  const texture = scene.textures.exists(key) ? scene.textures.get(key) : null;
  texture?.setFilter(Phaser.Textures.FilterMode.LINEAR);
  const image = scene.add.image(bounds.x, bounds.y, key).setOrigin(0, 0).setDepth(g.depth);
  image.setAlpha(g.alpha);
  const anyG = g as unknown as {
    blendMode?: number;
    scrollFactorX?: number;
    scrollFactorY?: number;
    setBlendMode?: (mode: number) => unknown;
    setScrollFactor?: (x: number, y?: number) => unknown;
  };
  if (typeof anyG.blendMode === 'number' && typeof anyG.setBlendMode === 'function') {
    image.setBlendMode(anyG.blendMode);
  }
  if (typeof anyG.scrollFactorX === 'number' && typeof image.setScrollFactor === 'function') {
    image.setScrollFactor(anyG.scrollFactorX, anyG.scrollFactorY ?? anyG.scrollFactorX);
  }
  return { image, key, x: bounds.x, y: bounds.y, width, height };
}

/** 销毁烘焙产物（贴图 + Image）；对 null 安全。 */
export function destroyBakedGraphics(scene: Phaser.Scene, baked: BakedGraphics | null | undefined): void {
  if (!baked) return;
  const image = baked.image as Phaser.GameObjects.Image & { scene?: unknown };
  if (image?.scene) image.destroy();
  if (scene.textures.exists(baked.key)) scene.textures.remove(baked.key);
}

/** 给每个烘焙实例生成不冲突的纹理 key。 */
let bakeSeq = 0;
export function nextGraphicsBakeKey(prefix: string): string {
  bakeSeq += 1;
  return `bake-${prefix}-${bakeSeq}`;
}
