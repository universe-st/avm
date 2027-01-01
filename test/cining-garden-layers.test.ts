import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/ui/pixel', () => ({ setPixelTextures: vi.fn() }));
vi.mock('../src/audio/cining-sound', () => ({
  ciningSfx: { startAmbience: vi.fn(() => true), setLevel: vi.fn(), stopAmbience: vi.fn() },
}));
vi.mock('phaser', () => ({ default: {} }));

import { CiningGarden } from '../src/world/cining-garden';
import {
  CINING_MAP_STANDEES,
  CINING_MAP_SILK,
  CINING_MAP_SILK_ANCHORS,
  CINING_MAP_TILE,
} from '../src/world/cining-map.gen';
import { CINING_ASSET_KEYS } from '../src/assets/keys';
import { LAYERS } from '../src/render/layers';
import { CINING_FOG } from '../src/world/cining-fog';
import { ciningPropDepth } from '../src/world/cining-garden-reveal';

interface FakeImage {
  x: number; y: number; key: string; alpha: number; visible: boolean; depth: number; scale: number;
  originX: number; originY: number; displayW: number; displayH: number; destroyed: boolean;
  setOrigin(x: number, y: number): FakeImage;
  setDisplaySize(w: number, h: number): FakeImage;
  setDepth(d: number): FakeImage;
  setAlpha(a: number): FakeImage;
  setVisible(v: boolean): FakeImage;
  setScale(s: number): FakeImage;
  setTexture(k: string): FakeImage;
  setY(y: number): FakeImage;
  setPosition(x: number, y: number): FakeImage;
  setRotation(r: number): FakeImage;
  setFrame(f: number): FakeImage;
  setFlipX(v: boolean): FakeImage;
  destroy(): void;
}
interface FakeGraphics {
  depth: number; destroyed: boolean;
  setDepth(d: number): FakeGraphics;
  clear(): void; lineStyle(...a: unknown[]): void; fillStyle(...a: unknown[]): void;
  beginPath(): void; moveTo(...a: unknown[]): void; lineTo(...a: unknown[]): void; strokePath(): void;
  strokeRect(...a: unknown[]): void; fillRect(...a: unknown[]): void;
  save(): void; restore(): void; translateCanvas(...a: unknown[]): void; rotateCanvas(...a: unknown[]): void; fillEllipse(...a: unknown[]): void;
  destroy(): void;
}

function makeImage(key: string, x: number, y: number): FakeImage {
  const img: FakeImage = {
    x, y, key, alpha: 1, visible: true, depth: 0, scale: 1, originX: 0.5, originY: 0.5, displayW: 0, displayH: 0, destroyed: false,
    setOrigin(ox, oy) { img.originX = ox; img.originY = oy; return img; },
    setDisplaySize(w, h) { img.displayW = w; img.displayH = h; return img; },
    setDepth(d) { img.depth = d; return img; },
    setAlpha(a) { img.alpha = a; return img; },
    setVisible(v) { img.visible = v; return img; },
    setScale(s) { img.scale = s; return img; },
    setTexture(k) { img.key = k; return img; },
    setY(yy) { img.y = yy; return img; },
    setPosition(xx, yy) { img.x = xx; img.y = yy; return img; },
    setRotation(r) { (img as unknown as { rotation: number }).rotation = r; return img; },
    setFrame(f) { (img as unknown as { frame: number }).frame = f; return img; },
    setFlipX(v) { (img as unknown as { flipped: boolean }).flipped = v; return img; },
    destroy() { img.destroyed = true; },
  };
  return img;
}
function makeGraphics(): FakeGraphics {
  const g: FakeGraphics = {
    depth: 0, destroyed: false,
    setDepth(d) { g.depth = d; return g; },
    clear() {}, lineStyle() {}, fillStyle() {}, beginPath() {}, moveTo() {}, lineTo() {}, strokePath() {}, strokeRect() {}, fillRect() {}, save() {}, restore() {}, translateCanvas() {}, rotateCanvas() {}, fillEllipse() {},
    destroy() { g.destroyed = true; },
  };
  return g;
}

function makeWorld() {
  const images: FakeImage[] = [];
  const graphics: FakeGraphics[] = [];
  const scene = {
    textures: { exists: () => true, get: () => ({ setFilter() {} }) },
    add: {
      image: (x: number, y: number, key: string) => { const i = makeImage(key, x, y); images.push(i); return i; },
      graphics: () => { const g = makeGraphics(); graphics.push(g); return g; },
    },
  };
  const ctx = {
    scene,
    state: { lions: [0, 0, 0, 0], westDoor: false, eastDoor: false, westBridge: false, eastBridge: false, northOpen: false, completed: false, hasKey: false, cleared: [], keyDrop: null, explored: [] },
    visible: new Set<string>(),
    explored: new Set<string>(),
    visionRevision: 0,
    player: { position: { x: 24.5 * CINING_MAP_TILE, y: 66.5 * CINING_MAP_TILE } },
    reduced: false,
    preview: true,
    isWorldPaused: () => false,
    notify() {},
    changed() {},
  };
  return { ctx, images, graphics };
}

const bloomKey = CINING_ASSET_KEYS.map.standees.treeBloom;
const bloomMeta = CINING_MAP_STANDEES.find((s) => s.key === bloomKey)!;
const bareKey = CINING_ASSET_KEYS.map.standees.treeBare;
const bareMeta = CINING_MAP_STANDEES.find((s) => s.key === bareKey)!;

describe('CiningGarden 立物分层：与角色同表纵深 + 雾态不漏人/不穿雾', () => {
  it('立物按根底 y 使用 characterDepth；初始未知全隐；两处丝带都在各自树冠之上、未探索隐藏', () => {
    const { ctx, images, graphics } = makeWorld();
    const garden = new CiningGarden(ctx as never);
    const tree = images.find((i) => i.key === bloomKey)!;
    expect(bloomMeta).toBeTruthy();
    expect(tree.depth).toBe(ciningPropDepth(bloomMeta.y));
    expect(tree.depth).toBeGreaterThan(LAYERS.fog);
    // 玩家在树北（脚底 y 更小）深度小于树，被树遮；在树南深度大于树，玩家在前。
    expect(ciningPropDepth(52.5 * CINING_MAP_TILE)).toBeLessThan(tree.depth);
    expect(ciningPropDepth(56.5 * CINING_MAP_TILE)).toBeGreaterThan(tree.depth);
    expect(tree.alpha).toBe(0);
    expect(tree.visible).toBe(false);
    const dbg = garden.debug() as Record<string, number>;
    expect(dbg.terrainBlocks).toBe(8);
    expect(dbg.standees).toBe(CINING_MAP_STANDEES.length);
    expect(dbg.standeesUnknown).toBe(CINING_MAP_STANDEES.length);
    const passesAfterBuild = dbg.standeePasses as number;
    // 两处红绸（tree.west / tree.east）都挂实体树：在各自树层之上，并随未探索的树一起隐藏。
    // 北池倒影红绸已随 2026-12-20 邮件 260-B 整套删除，不存在第三处 props+6 丝带。
    const silks = images.filter((i) => CINING_MAP_SILK.keys.includes(i.key as never));
    expect(silks.length).toBe(CINING_MAP_SILK_ANCHORS.length);
    expect(silks.length).toBe(2);
    expect(silks[0]!.depth).toBe(tree.depth + 1);
    expect(silks[0]!.alpha).toBe(0);
    const eastTree = images.find((i) => i.key === bareKey)!;
    expect(bareMeta).toBeTruthy();
    expect(silks[1]!.depth).toBe(eastTree.depth + 1);
    expect(silks[1]!.alpha).toBe(0);
    expect(silks[1]!.visible).toBe(false);
    expect(silks.some((s) => s.depth === LAYERS.props + 6)).toBe(false);
    // 水纹/落瓣运行层降到 C4 桥面/门扇之下（props+1）。
    expect(graphics.filter((g) => g.depth === LAYERS.props + 1).length).toBeGreaterThanOrEqual(2);
    expect(graphics.some((g) => g.depth === LAYERS.props + 30 || g.depth === LAYERS.props + 32)).toBe(false);
    // 静止不重画：visible/explored 内容、玩家格与朝向不变时，连续 update 不进入雾态收敛。
    for (let i = 0; i < 20; i += 1) garden.update(16);
    expect((garden.debug() as Record<string, number>).standeePasses).toBe(passesAfterBuild);
  });

  it('已探索但不在视野：树按 1−fog.exploredAlpha 淡出；可见根脚邻近地面：alpha 1', () => {
    const { ctx, images } = makeWorld();
    const garden = new CiningGarden(ctx as never);
    const tree = images.find((i) => i.key === bloomKey)!;
    ctx.explored.add('8,55');
    garden.update(16);
    expect((garden.debug() as Record<string, number>).standeePasses).toBe(2);
    expect(tree.visible).toBe(true);
    expect(tree.alpha).toBeCloseTo(1 - CINING_FOG.exploredAlpha, 5);
    ctx.visible.add('8,55');
    ctx.visionRevision += 1;
    garden.update(16);
    expect(tree.visible).toBe(true);
    expect(tree.alpha).toBe(1);
  });

  it('回归：visible 复用同一 Set、同大小但内容换格（微移/转向）时靠 visionRevision 失效缓存并重算', () => {
    const { ctx, images } = makeWorld();
    const garden = new CiningGarden(ctx as never);
    const tree = images.find((i) => i.key === bloomKey)!;
    const sameSet = ctx.visible;
    sameSet.add('8,55');
    ctx.explored.add('8,55');
    ctx.visionRevision += 1;
    garden.update(16);
    expect(tree.alpha).toBe(1);
    const passesBefore = (garden.debug() as Record<string, number>).standeePasses as number;
    // 同一个 Set 对象 clear + add：数量仍为 1，但内容换成远离树根的格（模拟转向/同格内微移）。
    sameSet.clear();
    sameSet.add('24,66');
    expect(sameSet).toBe(ctx.visible);
    expect(sameSet.size).toBe(1);
    ctx.visionRevision += 1;
    garden.update(16);
    expect((garden.debug() as Record<string, number>).standeePasses).toBe(passesBefore + 1);
    expect(tree.visible).toBe(true);
    expect(tree.alpha).toBeCloseTo(1 - CINING_FOG.exploredAlpha, 5);
  });

  it('回归：玩家跨格而 visible/revision 均不变的极端情况，靠 actorCol/Row 失效缓存（贴树提亮）', () => {
    const { ctx, images } = makeWorld();
    const garden = new CiningGarden(ctx as never);
    const tree = images.find((i) => i.key === bloomKey)!;
    ctx.explored.add('8,55');
    ctx.visible.add('24,66');
    ctx.visionRevision = 1;
    garden.update(16);
    expect(tree.alpha).toBeCloseTo(1 - CINING_FOG.exploredAlpha, 5);
    const passesBefore = (garden.debug() as Record<string, number>).standeePasses as number;
    // 不改 visible、不改 explored、不改 visionRevision：只把玩家从远处移到树南侧相邻格。
    ctx.player.position = { x: 8.5 * CINING_MAP_TILE, y: 56.5 * CINING_MAP_TILE };
    garden.update(16);
    expect((garden.debug() as Record<string, number>).standeePasses).toBe(passesBefore + 1);
    expect(tree.alpha).toBe(1);
    expect(tree.visible).toBe(true);
  });

  it('完全陌生：只看到树顶远处一片叶子，不会点亮整棵在未探白雾里的树；丝带同样隐藏', () => {
    const { ctx, images } = makeWorld();
    const garden = new CiningGarden(ctx as never);
    const tree = images.find((i) => i.key === bloomKey)!;
    ctx.explored.add('8,48');
    ctx.visible.add('8,48');
    ctx.visionRevision += 1;
    garden.update(16);
    expect(tree.alpha).toBe(0);
    expect(tree.visible).toBe(false);
    const silk = images.find((i) => i.key === CINING_MAP_SILK.keys[0])!;
    expect(silk.visible).toBe(false);
    expect(silk.alpha).toBe(0);
  });

  it('树根未探索且人站在树冠下（(8,51)）：雾态仍是 visible（reveal alpha 1），按邮件 uid=281 遮挡淡到 0.4 让玩家看见自己', () => {
    const { ctx, images } = makeWorld();
    const garden = new CiningGarden(ctx as never);
    const tree = images.find((i) => i.key === bloomKey)!;
    ctx.visible.add('8,51');
    ctx.explored.add('8,51');
    ctx.player.position = { x: 8.5 * CINING_MAP_TILE, y: 51.5 * CINING_MAP_TILE };
    expect(ctx.explored.has('8,54')).toBe(false);
    garden.update(16);
    // 雾三态没变：树被 reveal 为 visible（底部 reveal.alpha 仍为 1）
    expect(tree.visible).toBe(true);
    expect((garden.debug() as { trees: { id: string; baseAlpha: number; state: string }[] }).trees[0]).toMatchObject({ id: 'tree.west', state: 'visible', baseAlpha: 1 });
    // 遮挡半透明逐帧淡入（16ms → 0.94），160ms 后落在 0.4；红绸同步跟随
    expect(tree.alpha).toBeCloseTo(0.94, 6);
    garden.update(80);
    garden.update(80);
    expect(tree.alpha).toBeCloseTo(0.4, 6);
    const silk = images.find((i) => i.key === CINING_MAP_SILK.keys[0])!;
    expect(silk.visible).toBe(true);
    expect(silk.alpha).toBeCloseTo(0.4, 6);
  });

  it('石灯显示宽高减半（邮件 270）：12 座运行期 display 全 82×140、锚点/深度不变，白雾三态仍正常', () => {
    const { ctx, images } = makeWorld();
    const garden = new CiningGarden(ctx as never);
    const lanternKey = CINING_ASSET_KEYS.map.standees.lantern;
    const lanternImages = images.filter((i) => i.key === lanternKey);
    const lanternMetas = CINING_MAP_STANDEES.filter((s) => s.name === 'lantern');
    expect(lanternImages).toHaveLength(12);
    expect(lanternMetas).toHaveLength(12);
    for (const meta of lanternMetas) {
      const img = lanternImages.find((i) => i.x === meta.x && i.y === meta.y);
      expect(img, `缺少石灯 ${meta.x},${meta.y}`).toBeTruthy();
      expect(img!.displayW, `石灯 ${meta.x},${meta.y} displayW`).toBe(82);
      expect(img!.displayH, `石灯 ${meta.x},${meta.y} displayH`).toBe(140);
      expect(img!.depth, `石灯 ${meta.x},${meta.y} depth`).toBe(ciningPropDepth(meta.y));
      expect(img!.originX).toBe(0.5);
      expect(img!.originY).toBe(1);
      // 初始白雾未知：整件隐藏，不露剪影。
      expect(img!.visible).toBe(false);
      expect(img!.alpha).toBe(0);
    }
    // 已探索但不在当前视野：只探索石灯所在 o 格（锚点邻域）→ 浅雾淡出 1 - exploredAlpha。
    ctx.explored.add('38,61');
    ctx.visionRevision += 1;
    garden.update(16);
    const top = lanternImages.find((i) => i.x === 3696 && i.y === 5972)!;
    const bottom = lanternImages.find((i) => i.x === 3696 && i.y === 6644)!;
    expect(top.visible).toBe(true);
    expect(top.alpha).toBeCloseTo(1 - CINING_FOG.exploredAlpha, 5);
    // 未探索的另一座同款石灯仍隐藏（新探针只覆盖自己 3 行，不会把旁边灯点亮）。
    expect(bottom.visible).toBe(false);
    expect(bottom.alpha).toBe(0);
    // 当前视野内：足额 alpha 1。
    ctx.visible.add('38,62');
    ctx.visionRevision += 1;
    garden.update(16);
    expect(top.visible).toBe(true);
    expect(top.alpha).toBe(1);
  });

  it('destroy 幂等：停止环境床并清空立物队列', async () => {
    const { ctx, images } = makeWorld();
    const garden = new CiningGarden(ctx as never);
    garden.destroy();
    garden.destroy();
    expect(images.every((i) => i.destroyed)).toBe(true);
    expect((garden.debug() as { standees: number }).standees).toBe(0);
  });
});
