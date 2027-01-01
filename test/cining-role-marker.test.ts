import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  CINING_FLOWER_MARKER,
  CINING_FLOWER_MISSING_ANGLE,
  CINING_FLOWER_MISSING_PETAL,
  CINING_FLOWER_PETAL_ANGLES,
  CINING_ROLE_MARKER_COLORS,
  ciningFlowerMarkerBounds,
  ciningFlowerMarkerPetals,
  ciningPetalOutline,
} from '../src/map/core/cining-role-marker';

const ROOT = process.cwd();
const read = (rel: string): string => readFileSync(resolve(ROOT, rel), 'utf8');

describe('掌花太监身上标记的几何（唯一真值 cining-role-marker）', () => {
  it('五瓣、只缺右上角一瓣：缺口索引 1、角度 -18°（右上象限），其余四瓣都在', () => {
    expect(CINING_FLOWER_PETAL_ANGLES).toHaveLength(5);
    expect(CINING_FLOWER_MISSING_PETAL).toBe(1);
    expect(CINING_FLOWER_MISSING_ANGLE).toBeCloseTo(Math.PI * 1.9, 10);
    expect(Math.cos(CINING_FLOWER_MISSING_ANGLE)).toBeGreaterThan(0); // 右
    expect(Math.sin(CINING_FLOWER_MISSING_ANGLE)).toBeLessThan(0); // 上
    const petals = ciningFlowerMarkerPetals();
    expect(petals).toHaveLength(5);
    expect(petals.filter((petal) => petal.missing).map((petal) => petal.index)).toEqual([1]);
    // 缺的那一瓣落在花心右上；其余四瓣分别在正上/右下/左下/左上。
    const center = CINING_FLOWER_MARKER;
    expect(petals[1]!.x).toBeGreaterThan(center.x);
    expect(petals[1]!.y).toBeLessThan(center.y);
    for (const index of [0, 2, 3, 4]) {
      const petal = petals[index]!;
      expect(petal.missing).toBe(false);
      expect(Math.hypot(petal.x - center.x, petal.y - center.y)).toBeCloseTo(center.petalDistance, 6);
    }
  });

  it('花门铜镜与太监腰侧坠子读同一组角度/同一个缺口（不是两份手抄）', () => {
    const art = read('src/world/cining-puzzles-art.ts');
    expect(art).toContain("from '../map/core/cining-role-marker'");
    expect(art).toContain('CINING_FLOWER_PETAL_ANGLES.forEach((angle, index) => {');
    expect(art).toContain('if (index === CINING_FLOWER_MISSING_PETAL) {');
    expect(art).not.toContain('const angles = [Math.PI * 1.5');
    expect(art).not.toContain('if (index === 1)');
  });

  it('记号别在帽上（y≈-214）、尺寸够大：外接盒含别针到红穗（宽 ≥ 34、高 ≥ 50 设计 px）', () => {
    const bounds = ciningFlowerMarkerBounds();
    expect(bounds.width).toBeGreaterThanOrEqual(34);
    expect(bounds.height).toBeGreaterThanOrEqual(50);
    // 别在帽子上：要露在落花砖南侧海棠树冠之上（树冠压到胸口，腰侧记号看不见）。
    expect(CINING_FLOWER_MARKER.y).toBeLessThan(-200);
    expect(CINING_FLOWER_MARKER.y).toBeGreaterThan(-232);
    expect(bounds.left).toBeGreaterThan(-10);
    expect(bounds.right).toBeLessThan(50);
    expect(bounds.top).toBeLessThan(-225);
    expect(bounds.bottom).toBeGreaterThan(-195);
    expect(bounds.bottom).toBe(CINING_FLOWER_MARKER.y + CINING_FLOWER_MARKER.backingRadius + CINING_FLOWER_MARKER.tasselLength);
  });

  it('四片实瓣轮廓是闭合旋转椭圆（12 点），角度决定朝向并随角度旋转', () => {
    const petals = ciningFlowerMarkerPetals();
    const up = ciningPetalOutline(petals[0]!.x, petals[0]!.y, petals[0]!.angle, 5, 8, 12);
    const downRight = ciningPetalOutline(petals[2]!.x, petals[2]!.y, petals[2]!.angle, 5, 8, 12);
    expect(up).toHaveLength(12);
    expect(downRight).toHaveLength(12);
    const spanY = (pts: readonly { x: number; y: number }[]) =>
      Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
    const spanX = (pts: readonly { x: number; y: number }[]) =>
      Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
    // 正上的花瓣纵向长；右下斜向的花瓣横纵跨度相近（旋转过）。
    expect(spanY(up)).toBeGreaterThan(spanX(up));
    expect(spanX(downRight)).toBeGreaterThan(6);
  });

  it('配色对比：亮金花瓣 + 深色底盘（不用会混进海棠花冠的粉/珊瑚色）', () => {
    const { backing, petal, gold } = CINING_ROLE_MARKER_COLORS;
    const lum = (hex: number) =>
      0.2126 * ((hex >> 16) & 255) + 0.7152 * ((hex >> 8) & 255) + 0.0722 * (hex & 255);
    expect(petal).toBe(0xffd76a);
    expect(gold).toBe(0xf0d79a);
    expect(lum(petal) - lum(backing)).toBeGreaterThan(140);
    // 蓝袍上的红/粉花瓣会融进海棠背景；金瓣的蓝通道显著低于红/绿。
    expect(petal & 0xff).toBeLessThan(160);
    expect(backing).toBeLessThan(0x404040);
  });
});

describe('标记接线：场上演员 / 伪装替身共用同一支笔', () => {
  const actor = read('src/actors/cining-enemy.ts');
  const drawer = read('src/actors/cining-role-marker.ts');
  const disguise = read('src/actors/cining-disguise.ts');
  const world = read('src/explore/features/enemies/field-enemies.ts');

  it('演员不再自己数花瓣：drawRoleMarker 只调公共绘制，旧版五颗小圆点已删', () => {
    expect(actor).toContain("import { drawCiningRoleMarker } from './cining-role-marker';");
    expect(actor).toContain('drawCiningRoleMarker(this.marker, this.spec.role, this.ghost);');
    expect(actor).not.toContain('graphics.fillStyle(gold, 0.9).fillCircle(x + dx, y + dy, 3.2);');
    expect(actor).not.toContain('这一瓣故意不画');
  });

  it('绘制器：缺瓣只画空轮廓不填金；其余四瓣填亮金并描边；剪影/映影不画标记', () => {
    expect(drawer).toContain('if (ghost) return;');
    expect(drawer).toContain('if (role === \'flower\') drawFlowerHatPin(graphics);');
    expect(drawer).toContain('if (petal.missing) {');
    const missingBlock = drawer.slice(drawer.indexOf('if (petal.missing) {'), drawer.indexOf('graphics.fillStyle(C.petal, 0.98);'));
    expect(missingBlock).not.toContain('C.petal');
    expect(drawer).toContain('graphics.fillStyle(C.petal, 0.98);');
    expect(drawer).toContain('graphics.fillCircle(x, y, M.centerRadius);');
    expect(drawer).toContain('graphics.lineTo(x + dx, y + M.backingRadius + M.tasselLength);');
    // 演员在 hidden/剪影态整枚标记收掉（既有 updateVisibility 语义）。
    expect(actor).toContain('this.marker.setVisible(full);');
  });

  it('善变冒充掌花太监时替身也挂同一枚坠子；换成别的伪装不残留', () => {
    expect(disguise).toContain("import { drawCiningRoleMarker } from './cining-role-marker';");
    expect(disguise).toContain("markerRole: 'flower' | null = null,");
    expect(disguise).toContain("this.roleMarker = scene.add.graphics().setDepth(characterDepth(0, this.mapHeight));");
    expect(disguise).toContain("drawCiningRoleMarker(this.roleMarker, 'flower');");
    expect(disguise).toContain('this.roleMarker.setPosition(position.x, position.y)');
    expect(disguise).toContain('setDepthIfChanged(this.roleMarker, depth)');
    // 邮件 277 第 2 条：beginDisguise(source) 把掌花标记算好交给 beginDisguiseIdentity；
    // 剧情赐予的太监善变传 markerRole=null（不是掌花太监，不挂缺角金花）。
    expect(world).toContain("this.beginDisguiseIdentity(source.id, source.kind, source.role === 'flower' ? 'flower' : null);");
    expect(world).toContain("this.beginDisguiseIdentity(CINING_STORY_EUNUCH_ID, 'eunuch', null);");
    expect(world).toContain('this.disguiseBodyKind !== kind || this.disguiseMarker !== markerRole');
    expect(world).toContain('markerRole,');
    expect(world).toContain('this.disguiseMarker = markerRole;');
  });
});
