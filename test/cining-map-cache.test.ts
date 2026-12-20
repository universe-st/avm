import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CINING_LIONS_SOLUTION, newCiningState } from '../src/app/cining-state';
import { CINING_GATES, CINING_POINTS } from '../src/map/rooms/ch01-cining';
import type { RoomDef } from '../src/map/types';
import {
  ciningMapSignature,
  type CiningMapView,
} from '../src/ui/cining-map-model';

const room: RoomDef = {
  id: 'ch01.cining',
  chapter: 'ch01',
  title: '慈宁宫',
  size: [8, 8],
  tileSize: 96,
  origin: { x: 0, y: 0 },
  ascii: Array.from({ length: 8 }, () => '########'),
  spawn: { at: [1, 1], facing: 'down' },
  interactables: [],
};

function makeView(overrides: Partial<CiningMapView> = {}): CiningMapView {
  return {
    room,
    state: newCiningState(),
    explored: new Set(['1,1', '2,1']),
    visible: new Set(['1,1']),
    player: { x: 144, y: 144 },
    facing: 'up',
    gates: CINING_GATES,
    lions: CINING_POINTS.lions,
    exit: CINING_POINTS.exit,
    ...overrides,
  };
}

describe('慈宁宫地图重绘签名', () => {
  it('集合插入顺序不影响签名', () => {
    const a = makeView();
    const b = makeView({
      explored: new Set(['2,1', '1,1']),
      visible: new Set(['1,1']),
    });
    expect(ciningMapSignature(a)).toBe(ciningMapSignature(b));
  });

  it('探索 / 视野 / 玩家位置 / 朝向变化都会失效缓存', () => {
    const base = ciningMapSignature(makeView());
    expect(ciningMapSignature(makeView({ explored: new Set(['1,1', '2,1', '3,1']) }))).not.toBe(base);
    expect(ciningMapSignature(makeView({ visible: new Set(['1,1', '2,1']) }))).not.toBe(base);
    expect(ciningMapSignature(makeView({ player: { x: 145, y: 144 } }))).not.toBe(base);
    expect(ciningMapSignature(makeView({ facing: 'right' }))).not.toBe(base);
  });

  it('门桥/石狮/出口状态变化会失效缓存，与标记同源', () => {
    const seen = new Set<string>();
    for (const cells of Object.values(CINING_GATES)) {
      for (const [col, row] of cells) seen.add(`${col},${row}`);
    }
    for (const [col, row] of [...CINING_POINTS.lions, CINING_POINTS.exit]) seen.add(`${col},${row}`);
    const base = ciningMapSignature(makeView({ explored: seen }));
    expect(ciningMapSignature(makeView({ explored: seen, state: { ...newCiningState(), westDoor: true } }))).not.toBe(base);
    expect(ciningMapSignature(makeView({ explored: seen, state: { ...newCiningState(), northOpen: true } }))).not.toBe(base);
    expect(ciningMapSignature(makeView({ explored: seen, state: { ...newCiningState(), completed: true } }))).not.toBe(base);
    const unlocked = ciningMapSignature(makeView({ explored: seen, state: { ...newCiningState(), northOpen: true } }));
    expect(ciningMapSignature(makeView({
      explored: seen,
      state: { ...newCiningState(), northOpen: true, lions: [...CINING_LIONS_SOLUTION] },
    }))).not.toBe(unlocked);
  });
});

describe('慈宁宫地图缓存接线护栏', () => {
  const scene = readFileSync('src/scenes/ch01-cining-scene.ts', 'utf8');
  const open = scene.slice(
    scene.indexOf('  private openMap(): void {'),
    scene.indexOf('  private onMapPointerDown(): void {'),
  );
  const close = scene.slice(
    scene.indexOf('  private closeMap(): void {'),
    scene.indexOf('  // ------------------------------------------------------------------ 菜单 / 存读档'),
  );
  const shutdown = scene.slice(
    scene.indexOf('  private onShutdown(): void {'),
    scene.indexOf('  // ------------------------------------------------------------------ DEV / 预览验收'),
  );

  it('打开地图时先比较签名，命中缓存就不再重建 canvas', () => {
    expect(open).toContain('ciningMapSignature(view)');
    expect(open).toMatch(/if \(this\.mapSignature !== signature \|\| !this\.textures\.exists\(MAP_TEXTURE_KEY\)\)/);
    const drawAt = open.indexOf('drawCiningMap(this, view, MAP_TEXTURE_KEY)');
    const checkAt = open.indexOf('this.mapSignature !== signature');
    expect(drawAt).toBeGreaterThan(checkAt);
    expect(open).toContain('this.mapSignature = signature');
  });

  it('关闭地图只销毁覆盖层，纹理留到场景关停再释放', () => {
    expect(close).not.toContain('textures.remove(MAP_TEXTURE_KEY)');
    expect(shutdown).toMatch(/textures\.remove\(MAP_TEXTURE_KEY\)/);
    expect(shutdown).toContain('this.mapSignature = null');
    const init = scene.slice(scene.indexOf('  init(data: unknown): void {'), scene.indexOf('  private resetState('));
    expect(init).toContain('this.mapSignature = null');
  });
});
