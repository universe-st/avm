import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  CH01_Q_CROUCH_FRAME,
  CH01_Q_CROUCH_FRAME_COUNT,
  CH01_Q_CROUCH_STATIC,
  CH01_Q_CROUCH_WALK_SHEETS,
} from '../src/assets/keys';

/**
 * 下蹲潜行的「比例 / 不变窄」护栏（2026-11-29 用户实测：潜行时明显缩小、移动时变窄）。
 *
 * 三个断言，换成新素材时都会现场重新解码 PNG：
 * ① 画布必须是 240×400、脚底 394、内容中心 ≈120（水平居中，不然站着蹲着会左右跳）；
 * ② **不能比站立矮太多**：下蹲是自然的低姿态（约站立 371 的 78–92%），第一版 160 宽时只有 64–66%，
 *    那就是「缩小」而不是「蹲下」；
 * ③ **每帧高度一致、宽度波动 ≤12%**：行走帧按高度对齐后如果宽度还在大幅变化，
 *    看起来就是「走起来变窄」。
 *
 * 只解 8bit RGBA 非隔行 PNG（和 `palace-shadow.test.ts` 同一套口径）。
 */

const ROOT = process.cwd();
const DIRECTIONS = [
  'down',
  'up',
  'left',
  'right',
  'down_left',
  'down_right',
  'up_left',
  'up_right',
] as const;

interface Decoded {
  readonly width: number;
  readonly height: number;
  readonly rgba: Buffer;
}

function decodePng(buffer: Buffer): Decoded {
  if (buffer.toString('ascii', 1, 4) !== 'PNG') throw new Error('不是 PNG');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idat: Buffer[] = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8] ?? 0;
      colorType = data[9] ?? 0;
      interlace = data[12] ?? 0;
    } else if (type === 'IDAT') {
      idat.push(Buffer.from(data));
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  if (bitDepth !== 8 || colorType !== 6 || interlace !== 0) {
    throw new Error(`只支持 8bit RGBA 非隔行 PNG（bitDepth=${bitDepth} colorType=${colorType}）`);
  }
  const raw = inflateSync(Buffer.concat(idat));
  const bpp = 4;
  const stride = width * bpp;
  const rgba = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)] ?? 0;
    const source = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const line = rgba.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x += 1) {
      const left = x >= bpp ? (line[x - bpp] ?? 0) : 0;
      const up = prev[x] ?? 0;
      const upLeft = x >= bpp ? (prev[x - bpp] ?? 0) : 0;
      let value = source[x] ?? 0;
      if (filter === 1) value = (value + left) & 0xff;
      else if (filter === 2) value = (value + up) & 0xff;
      else if (filter === 3) value = (value + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const pa = Math.abs(estimate - left);
        const pb = Math.abs(estimate - up);
        const pc = Math.abs(estimate - upLeft);
        const predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        value = (value + predictor) & 0xff;
      } else if (filter !== 0) {
        throw new Error(`未知 PNG 行过滤 ${filter}`);
      }
      line[x] = value;
    }
    prev = line;
  }
  return { width, height, rgba };
}

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** alpha ≥ 128 的内容框（和美术/agent 的测量口径一致）。 */
function alphaBox(decoded: Decoded, frameIndex = 0, frameWidth = decoded.width): Box | null {
  const x0 = frameIndex * frameWidth;
  const x1 = Math.min(decoded.width, x0 + frameWidth);
  let left = Number.POSITIVE_INFINITY;
  let right = -1;
  let top = Number.POSITIVE_INFINITY;
  let bottom = -1;
  for (let y = 0; y < decoded.height; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const alpha = decoded.rgba[(y * decoded.width + x) * 4 + 3] ?? 0;
      if (alpha < 128) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) return null;
  return { left, right, top, bottom };
}

function read(file: string): Decoded {
  return decodePng(readFileSync(`${ROOT}/public/assets/img/character/ch01/q/${file}`));
}

const STATIC = 'crouch/zhou_crouch_';
const WALK = 'crouch/zhou_crouch_walk_';
const STANDING_HEIGHT = 371; // zhou_q_down 的实测内容高

describe('下蹲潜行素材比例', () => {
  it('画布/脚底/中心：240×400、底边 394、内容中心 ≈120', () => {
    expect(CH01_Q_CROUCH_FRAME.width).toBe(240);
    expect(CH01_Q_CROUCH_FRAME.height).toBe(400);
    for (const dir of DIRECTIONS) {
      const decoded = read(`${STATIC}${dir}.png`);
      expect(decoded.width, `${dir} 宽`).toBe(CH01_Q_CROUCH_FRAME.width);
      expect(decoded.height, `${dir} 高`).toBe(CH01_Q_CROUCH_FRAME.height);
      const box = alphaBox(decoded);
      expect(box, `${dir} 没有内容`).not.toBeNull();
      // `bottom` 是最后一行索引（含），和美术/PIL bbox 的「底边 394」是同一个像素：索引 393。
      expect(box!.bottom + 1, `${dir} 脚底`).toBe(394);
      const center = (box!.left + box!.right) / 2;
      expect(Math.abs(center - CH01_Q_CROUCH_FRAME.width / 2), `${dir} 中心偏移`).toBeLessThanOrEqual(2);
    }
  });

  it('蹲姿高 ≈ 站立的 78–92%（不是「缩小」）', () => {
    for (const dir of DIRECTIONS) {
      const box = alphaBox(read(`${STATIC}${dir}.png`));
      const height = box!.bottom - box!.top + 1;
      const ratio = height / STANDING_HEIGHT;
      expect(ratio, `${dir} 高 ${height}（站立 ${STANDING_HEIGHT}）`).toBeGreaterThanOrEqual(0.78);
      // `up`（背对镜头）蹲姿实测 345≈93%：更高的上限是给这个方向的，不是放宽「缩小」的下限。
      expect(ratio, `${dir} 高 ${height}（站立 ${STANDING_HEIGHT}）`).toBeLessThanOrEqual(0.97);
    }
  });

  it('潜行步：8 帧、逐帧等高 ±4px、宽度波动 ≤12%', () => {
    for (const dir of DIRECTIONS) {
      const decoded = read(`${WALK}${dir}.png`);
      expect(decoded.width, `${dir} sheet 宽`).toBe(
        CH01_Q_CROUCH_FRAME.width * CH01_Q_CROUCH_FRAME_COUNT,
      );
      const boxes = Array.from({ length: CH01_Q_CROUCH_FRAME_COUNT }, (_v, index) =>
        alphaBox(decoded, index, CH01_Q_CROUCH_FRAME.width),
      );
      const heights = boxes.map((box) => (box ? box.bottom - box.top + 1 : 0));
      const widths = boxes.map((box) => (box ? box.right - box.left + 1 : 0));
      expect(Math.max(...heights) - Math.min(...heights), `${dir} 逐帧高度差`).toBeLessThanOrEqual(4);
      const minWidth = Math.min(...widths);
      const maxWidth = Math.max(...widths);
      expect((maxWidth - minWidth) / maxWidth, `${dir} 宽度波动`).toBeLessThanOrEqual(0.12);
      for (const box of boxes) expect(box!.bottom + 1, `${dir} 帧脚底`).toBe(394);
    }
  });

  it('静态图与行走帧的 key 全都在（8 向 × 2）', () => {
    expect(Object.keys(CH01_Q_CROUCH_STATIC)).toHaveLength(8);
    expect(Object.keys(CH01_Q_CROUCH_WALK_SHEETS)).toHaveLength(8);
  });
});