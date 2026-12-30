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
  const scene = `${readFileSync('src/scenes/ch01-cining-scene.ts', 'utf8')}\n${readFileSync('src/explore/explore-scene.ts', 'utf8')}`;
  const controller = readFileSync('src/ui/area-map.ts', 'utf8');
  const open = scene.slice(
    scene.indexOf('  private openMap(): void {'),
    scene.indexOf('  protected override openMapForDebug(): void {'),
  );
  const close = scene.slice(
    scene.indexOf('  protected closeMap(): void {'),
    scene.indexOf('  // ------------------------------------------------------------------ 菜单 / 存读档'),
  );
  const shutdown = scene.slice(
    scene.indexOf('  private onShutdown(): void {'),
    scene.indexOf('  // ------------------------------------------------------------------ DEV / 预览验收'),
  );

  it('打开地图时把签名交给公共 AreaMapController：命中缓存就不再重建 canvas', () => {
    expect(open).toContain('ciningMapSignature(view)');
    expect(open).toContain('this.areaMap().open({');
    expect(open).toContain('signature: ciningMapSignature(view)');
    expect(open).toContain('draw: ciningAreaMapDrawSpec(view)');
    expect(open).toContain('textureKey: CINING_MAP_TEXTURE_KEY');
    // 共享控制器：只有「signature 提供且与上次相同 + 纹理还在」才复用，否则重新 drawAreaMap。
    expect(controller).toMatch(/const reuse = spec\.signature !== undefined[\s\S]{0,120}?this\.signature === spec\.signature[\s\S]{0,80}?scene\.textures\.exists\(spec\.textureKey\)/);
    expect(controller).toContain('const drawn = drawAreaMap(scene, spec.draw, spec.textureKey)');
    expect(controller).toContain('if (!reuse)');
    expect(controller).toContain('this.signature = spec.signature ?? null');
  });

  it('关闭地图只销毁覆盖层，纹理留到场景关停再释放', () => {
    expect(close).toContain('this.areaMapCtl?.close()');
    expect(close).not.toMatch(/textures\.remove|onMapPointerDown/);
    expect(scene).toContain('keepTextureOnClose: true');
    expect(shutdown).toContain('this.areaMapCtl?.destroy()');
    expect(shutdown).toContain('this.areaMapCtl = null');
    expect(shutdown).not.toContain('onMapPointerDown');
    // 共享控制器：默认关地图释放纹理（御膳房），keepTextureOnClose 时保留；destroy 总会释放。
    expect(controller).toMatch(/if \(this\.options\.keepTextureOnClose !== true\) \{\s*this\.releaseTexture\(\)/);
    expect(controller).toMatch(/private releaseTexture\(\): void \{[\s\S]{0,220}?scene\.textures\.remove\(this\.textureKey\)/);
    const init = scene.slice(scene.indexOf('  init(data: unknown): void {'), scene.indexOf('  override create(): void {'));
    expect(init).toContain('this.areaMapCtl?.destroy()');
    expect(init).toContain('this.areaMapCtl = null');
  });
});
