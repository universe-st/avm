import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  NAMING_GLYPH_RING,
  namingGlyphLocal,
  namingGlyphOffset,
  namingGlyphCoversSprite,
} from '../src/ui/naming-fx-geometry';
import {
  placeSpotlightLabel,
  type SpotlightRect,
} from '../src/ui/spotlight-input';

const DEG = Math.PI / 180;

const overlap = (a: SpotlightRect, b: SpotlightRect, pad = 0): boolean =>
  a.x < b.x + b.width + pad &&
  a.x + a.width > b.x - pad &&
  a.y < b.y + b.height + pad &&
  a.y + a.height > b.y - pad;

describe('命名段符号环几何（2026-12-24 精修）', () => {
  it('全参数扫掠：任何角度 / 半径 / 摆动相位下，符号外框都不压到小白本体', () => {
    const { minRadius, maxRadius, swingDeg } = NAMING_GLYPH_RING;
    for (let angleDeg = 0; angleDeg < 360; angleDeg += 7.5) {
      for (let r = minRadius; r <= maxRadius; r += 3) {
        for (let swing = -swingDeg; swing <= swingDeg; swing += 6.5) {
          const offset = namingGlyphOffset(angleDeg * DEG, r, swing * DEG);
          expect(
            namingGlyphCoversSprite(offset),
            `angle=${angleDeg} r=${r} swing=${swing} offset=${JSON.stringify(offset)}`,
          ).toBe(false);
        }
      }
    }
  });

  it('反向证明：旧参数（环心只抬 48px、半径 36–92、0.74 压扁、字号 30–44）确实会压脸', () => {
    const oldSpriteHalf = 22;
    const oldGlyphHalf = 26;
    let hits = 0;
    for (let angleDeg = 0; angleDeg < 360; angleDeg += 7.5) {
      for (let r = 36; r <= 92; r += 4) {
        const a = angleDeg * DEG;
        const x = Math.cos(a) * r;
        const y = -48 + Math.sin(a) * r * 0.74;
        if (Math.abs(x) < oldSpriteHalf + oldGlyphHalf && Math.abs(y) < oldSpriteHalf + oldGlyphHalf) hits += 1;
      }
    }
    expect(hits, '旧几何若扫不到交点，这条护栏就没有意义').toBeGreaterThan(10);
  });

  it('环心高于本体上沿一个字号以上，且符号环在横向仍围成一圈', () => {
    expect(NAMING_GLYPH_RING.lift - NAMING_GLYPH_RING.maxRadius * NAMING_GLYPH_RING.squash - NAMING_GLYPH_RING.glyphHalf)
      .toBeGreaterThan(NAMING_GLYPH_RING.spriteHalf);
    // 左右两侧的符号确实分布在环心两侧（不是被压成一条竖线）
    const left = namingGlyphLocal(Math.PI, NAMING_GLYPH_RING.maxRadius);
    const right = namingGlyphLocal(0, NAMING_GLYPH_RING.maxRadius);
    expect(left.x).toBeLessThan(-NAMING_GLYPH_RING.minRadius);
    expect(right.x).toBeGreaterThan(NAMING_GLYPH_RING.minRadius);
  });

  it('源码接线：符号环容器建在「精灵中心上方 lift」处，字号上限不超过几何的 glyphHalf 预留', () => {
    const source = readFileSync('src/ui/naming-fx.ts', 'utf8');
    expect(source).toContain('this.xiaobai.y - NAMING_GLYPH_RING.lift');
    expect(source).toContain('namingGlyphLocal(angle, radius)');
    const size = /const GLYPH_SIZE = \{ min: (\d+), spread: (\d+) \}/.exec(source);
    expect(size).not.toBeNull();
    const maxFont = Number(size![1]) + Number(size![2]);
    expect(maxFont).toBeLessThanOrEqual(40);
    expect(maxFont / 2 + 8).toBeLessThanOrEqual(NAMING_GLYPH_RING.glyphHalf);
  });
});

describe('聚光提示卡落点（2026-12-24 精修）', () => {
  const viewport = { width: 720, height: 1558 };
  const safe = { top: 0, bottom: 0, left: 0, right: 0 };
  // 任务卷宗：Panel(50,573,620,412) + 内部控件（与 390×844 实测 appliedRect 同值）
  const panel: SpotlightRect = { x: 50, y: 573, width: 620, height: 412 };
  const questRow: SpotlightRect = { x: 72, y: 738, width: 471, height: 82 };
  const closeButton: SpotlightRect = { x: 520, y: 858, width: 128, height: 82 };
  const hintLabel: SpotlightRect = { x: 72, y: 854, width: 576, height: 21 };
  const obstacles: SpotlightRect[] = [
    { x: 0, y: 0, width: 720, height: 130 },
    panel,
    { x: 78, y: 591, width: 150, height: 44 },
    { x: 78, y: 641, width: 299, height: 21 },
    questRow,
    closeButton,
    hintLabel,
  ];
  const box = { width: 380, height: 62 };

  it('quest.list：卡片移到任务卷宗外侧（上沿或下沿之外），不再压住「仅追踪…/关闭」', () => {
    const at = placeSpotlightLabel({ ...viewport, safe, holes: [questRow], obstacles, box });
    const rect = { x: at.x, y: at.y, width: box.width, height: box.height };
    expect(overlap(rect, panel, 0), JSON.stringify(at)).toBe(false);
    expect(overlap(rect, closeButton, 0)).toBe(false);
    expect(overlap(rect, hintLabel, 0)).toBe(false);
    expect(at.y + box.height <= panel.y || at.y >= panel.y + panel.height, JSON.stringify(at)).toBe(true);
    // 紧贴面板外侧 32px，不会跑到屏幕另一头
    expect(Math.min(Math.abs(at.y + box.height - panel.y), Math.abs(at.y - panel.y - panel.height))).toBeLessThanOrEqual(33);
    expect(at.y + box.height).toBeLessThanOrEqual(viewport.height);
  });

  it('quest.detail：关闭按钮在详情卡底角，提示卡仍落到卡片外', () => {
    const detail: SpotlightRect = { x: 50, y: 545, width: 620, height: 470 };
    const close: SpotlightRect = { x: 84, y: 905, width: 168, height: 82 };
    const at = placeSpotlightLabel({
      ...viewport,
      safe,
      holes: [close],
      obstacles: [detail, close, { x: 84, y: 620, width: 560, height: 120 }],
      box,
    });
    const rect = { x: at.x, y: at.y, width: box.width, height: box.height };
    expect(overlap(rect, detail, 0), JSON.stringify(at)).toBe(false);
  });

  it('顶部目标（dorm.quests / dorm.menu）：提示卡落在页眉下沿之外，不压页眉其他文字', () => {
    const header: SpotlightRect = { x: 0, y: 0, width: 720, height: 130 };
    for (const hole of [
      { x: 24, y: 55, width: 108, height: 32 },
      { x: 590, y: 24, width: 82, height: 82 },
    ]) {
      const at = placeSpotlightLabel({ ...viewport, safe, holes: [hole], obstacles: [header, hole], box });
      const rect = { x: at.x, y: at.y, width: box.width, height: box.height };
      expect(overlap(rect, header, 0), `${JSON.stringify(hole)} → ${JSON.stringify(at)}`).toBe(false);
      expect(at.y + box.height).toBeGreaterThan(hole.y + hole.height);
    }
  });

  it('底部摇杆（dorm.move）：提示卡仍贴在摇杆上方', () => {
    const joystick: SpotlightRect = { x: 24, y: 1236, width: 214, height: 230 };
    const at = placeSpotlightLabel({
      ...viewport, safe, holes: [joystick], obstacles: [{ x: 0, y: 0, width: 720, height: 130 }], box,
    });
    expect(at.y + box.height).toBeLessThanOrEqual(joystick.y - 32 + 0.5);
  });

  it('多视口设计高（1177 / 1558 / 1560 / 1561）下都不越出安全区、不压障碍', () => {
    for (const height of [1177, 1558, 1560, 1561]) {
      const safeArea = { top: 47, bottom: 34, left: 8, right: 8 };
      const scaledPanel: SpotlightRect = { x: 50, y: Math.round(height * 0.368), width: 620, height: 412 };
      const row: SpotlightRect = { x: 72, y: scaledPanel.y + 165, width: 471, height: 82 };
      const at = placeSpotlightLabel({
        width: 720,
        height,
        safe: safeArea,
        holes: [row],
        obstacles: [scaledPanel, row],
        box,
      });
      const rect = { x: at.x, y: at.y, width: box.width, height: box.height };
      expect(overlap(rect, scaledPanel, 0), `h=${height} ${JSON.stringify(at)}`).toBe(false);
      expect(at.y).toBeGreaterThanOrEqual(safeArea.top);
      expect(at.y + box.height).toBeLessThanOrEqual(height - safeArea.bottom);
      expect(at.x).toBeGreaterThanOrEqual(safeArea.left);
      expect(at.x + box.width).toBeLessThanOrEqual(720 - safeArea.right);
    }
  });

  it('没有可用空位时退回旧行为：优先相邻目标洞（不抛错、仍在安全区内）', () => {
    const hole: SpotlightRect = { x: 200, y: 700, width: 300, height: 80 };
    const wall: SpotlightRect = { x: 0, y: 0, width: 720, height: 1558 };
    const at = placeSpotlightLabel({ ...viewport, safe, holes: [hole], obstacles: [wall], box });
    // 目标在上半屏：旧行为是优先放到目标下方 32px
    expect(at.y).toBe(hole.y + hole.height + 32);
    expect(at.y).toBeGreaterThanOrEqual(0);
  });
});

describe('暗场冷光压边 / 释压音接线（源码护栏）', () => {
  const dark = readFileSync('src/ui/dark-pressure.ts', 'utf8');
  const scene = readFileSync('src/scenes/ch01-dorm-scene.ts', 'utf8');

  it('压边渐变贴图两端留透明 texel，并升级了纹理 key（旧贴图无留边会被边缘采样卷出亮线）', () => {
    expect(dark).toContain("'__avm.dark.edge.h.v2'");
    expect(dark).toContain("'__avm.dark.edge.v.v2'");
    expect(dark).toContain('const total = inner + 2;');
    expect(dark).toContain('ctx.fillRect(1, 0, horizontal ? inner : 1, horizontal ? 1 : inner);');
  });

  it('release 拍在收层之前播释压音 + 吐气（playSting 不再是死代码）', () => {
    const play = dark.slice(dark.indexOf('play(beat: DarkBeat): void'), dark.indexOf('private flickerAura'));
    const releaseBranch = play.slice(0, play.indexOf('if (!this.activeValue) this.start();'));
    expect(releaseBranch).toContain("this.playSting(DARK_BEATS[beat]);");
    expect(releaseBranch.indexOf('this.playSting(DARK_BEATS[beat]);')).toBeLessThan(
      releaseBranch.indexOf('this.release();'),
    );
  });

  it('场景按「先演 dark 拍、再撤黑屏」的顺序，否者 release 拍到的是已收层的 rig', () => {
    const body = scene.slice(scene.indexOf('private applyLineCue(line: DialogueLine): void'));
    const cue = body.slice(0, body.indexOf('if (line.sfx !== undefined)'));
    const darkAt = cue.indexOf('this.playDarkBeat(line.dark);');
    const blackoutAt = cue.indexOf('this.setBlackout(line.blackout)');
    expect(darkAt).toBeGreaterThanOrEqual(0);
    expect(blackoutAt).toBeGreaterThanOrEqual(0);
    expect(darkAt).toBeLessThan(blackoutAt);
  });
});
