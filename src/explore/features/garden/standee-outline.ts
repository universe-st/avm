/**
 * 立物 1 源 px 深色描边（运行时派生纹理，默认关闭，由花园 def 显式开启）。
 *
 * 背景：像素底图 + AI 厚涂立物 + 像素角色同屏时笔触有三种；给立物统一加一圈 1 源 px 深色描边，
 * 让厚涂立物与像素底图/角色的轮廓语言一致。
 *
 * 做法（纹理准备阶段，纯派生）：
 * - 从**现有源纹理**读像素（不改任何源 webp、不新增资源 key、不改 bundles），
 *   用 alpha 膨胀法在轮廓外沿填一圈描边色，得到与源**同尺寸**的派生纹理；
 * - 只描外轮廓：从画布四边沿「非有图」像素泛洪，只有与画布外连通（或完全透明）的像素才参与描边，
 *   立物内部的半透明区域（柔光/纱质）不会被涂成黑块；
 * - 派生纹理仍是 NEAREST 过滤；任何一步失败（无 `document`、读回被拒、缺 `createCanvas`）都回落源纹理，
 *   不留半成品纹理、不抛错。
 */
import Phaser from 'phaser';
import type { FieldGardenStandeeOutlineDef } from './garden-types';

/** 源像素 alpha ≥ 该值算「有图」（不参与描边）；低于它的像素若紧邻有图像素才填描边色。 */
export const STANDEE_OUTLINE_SOLID_ALPHA = 128;

/** 描边宽度上限（源 px）：防止配置写错时把整张立物涂黑。 */
const MAX_OUTLINE_PX = 8;

function normalizePx(px: number): number {
  if (!Number.isFinite(px)) return 1;
  return Math.max(1, Math.min(MAX_OUTLINE_PX, Math.floor(px)));
}

/**
 * 派生纹理 key：带源 key、描边色、宽度与源尺寸——源图换尺寸后自然换一张派生纹理，
 * 不会复用旧尺寸的画布纹理（运行时 key，不是资源 key，不进 bundles）。
 */
export function standeeOutlineTextureKey(
  sourceKey: string,
  def: FieldGardenStandeeOutlineDef,
  width: number,
  height: number,
): string {
  const color = (def.color & 0xffffff).toString(16).padStart(6, '0');
  return `${sourceKey}::outline-${color}-${normalizePx(def.px)}px-${width}x${height}`;
}

/**
 * 纯函数：给 RGBA 像素缓冲加一圈外轮廓描边，返回**新**缓冲（不改入参）。
 *
 * - 「有图」= alpha ≥ `STANDEE_OUTLINE_SOLID_ALPHA`；
 * - 参与描边的像素 = 非有图，且（与画布四边经非有图像素连通，或本身完全透明），且 `px` 邻域（切比雪夫）内有有图像素；
 * - 描边像素写成不透明描边色，其余像素逐字节保持源值。
 */
export function standeeOutlinePixels(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  def: FieldGardenStandeeOutlineDef,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(source);
  const count = width * height;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) return out;
  if (source.length < count * 4) return out;
  const px = normalizePx(def.px);
  const r = (def.color >> 16) & 0xff;
  const g = (def.color >> 8) & 0xff;
  const b = def.color & 0xff;

  const solid = new Uint8Array(count);
  for (let index = 0; index < count; index += 1) {
    solid[index] = (source[index * 4 + 3] ?? 0) >= STANDEE_OUTLINE_SOLID_ALPHA ? 1 : 0;
  }

  // 外轮廓泛洪：从四边出发沿非有图像素走，标出与画布外连通的透明/半透明区。
  const outside = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0;
  let tail = 0;
  const visit = (index: number): void => {
    if (solid[index] === 1 || outside[index] === 1) return;
    outside[index] = 1;
    queue[tail] = index;
    tail += 1;
  };
  for (let x = 0; x < width; x += 1) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 1) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  while (head < tail) {
    const index = queue[head]!;
    head += 1;
    const x = index % width;
    const y = (index - x) / width;
    if (x > 0) visit(index - 1);
    if (x < width - 1) visit(index + 1);
    if (y > 0) visit(index - width);
    if (y < height - 1) visit(index + width);
  }

  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - px);
    const y1 = Math.min(height - 1, y + px);
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      if (solid[index] === 1) continue;
      if (outside[index] === 0 && source[index * 4 + 3] !== 0) continue;
      const x0 = Math.max(0, x - px);
      const x1 = Math.min(width - 1, x + px);
      let near = false;
      for (let yy = y0; yy <= y1 && !near; yy += 1) {
        const row = yy * width;
        for (let xx = x0; xx <= x1; xx += 1) {
          if (solid[row + xx] === 1) {
            near = true;
            break;
          }
        }
      }
      if (!near) continue;
      const offset = index * 4;
      out[offset] = r;
      out[offset + 1] = g;
      out[offset + 2] = b;
      out[offset + 3] = 255;
    }
  }
  return out;
}

interface ScratchCanvas {
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
}

/** 临时画布（不注册进 TextureManager）：像素读写都在这里做，成功后才建正式派生纹理。 */
function createScratchCanvas(width: number, height: number): ScratchCanvas | null {
  const doc = (globalThis as { document?: { createElement?: (tag: string) => unknown } }).document;
  if (typeof doc?.createElement !== 'function') return null;
  const canvas = doc.createElement('canvas') as HTMLCanvasElement | null;
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  return { canvas, context };
}

/**
 * 为一张已存在的源纹理生成（或复用）带描边的派生 CanvasTexture，返回派生 key；
 * 源纹理不存在、缺 API 或读回失败时返回 `null`（调用方回落源 key）。
 */
export function ensureStandeeOutlineTexture(
  scene: Phaser.Scene,
  sourceKey: string,
  def: FieldGardenStandeeOutlineDef,
): string | null {
  const textures = scene.textures as Phaser.Textures.TextureManager | undefined;
  if (!textures || typeof textures.exists !== 'function' || typeof textures.get !== 'function') return null;
  // 源纹理守卫：没加载出来的立物不派生（与 FieldGarden 的 exists 守卫同口径）。
  if (!textures.exists(sourceKey)) return null;
  let image: { readonly width?: number; readonly height?: number } | null = null;
  try {
    const texture = textures.get(sourceKey) as Phaser.Textures.Texture & { getSourceImage?: () => unknown };
    image = typeof texture?.getSourceImage === 'function'
      ? (texture.getSourceImage() as { readonly width?: number; readonly height?: number } | null)
      : null;
  } catch {
    return null;
  }
  const width = Math.floor(Number(image?.width));
  const height = Math.floor(Number(image?.height));
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  const key = standeeOutlineTextureKey(sourceKey, def, width, height);
  if (textures.exists(key)) return key;
  if (typeof textures.createCanvas !== 'function') return null;
  const scratch = createScratchCanvas(width, height);
  if (!scratch) return null;
  try {
    scratch.context.clearRect(0, 0, width, height);
    scratch.context.drawImage(image as unknown as CanvasImageSource, 0, 0, width, height);
    const pixels = scratch.context.getImageData(0, 0, width, height);
    pixels.data.set(standeeOutlinePixels(pixels.data, width, height, def));
    scratch.context.putImageData(pixels, 0, 0);
  } catch {
    // 读回失败（如跨源污染）：宁缺毋滥，回落源纹理，不建半成品纹理。
    return null;
  }
  const canvas = textures.createCanvas(key, width, height);
  if (!canvas) return textures.exists(key) ? key : null;
  try {
    canvas.context.clearRect(0, 0, width, height);
    canvas.context.drawImage(scratch.canvas, 0, 0, width, height);
    canvas.refresh();
  } catch {
    return null;
  }
  const nearest = Phaser.Textures?.FilterMode?.NEAREST;
  if (typeof nearest === 'number') textures.get(key).setFilter(nearest);
  return key;
}
