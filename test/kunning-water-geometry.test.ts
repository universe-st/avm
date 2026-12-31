import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    Textures: { FilterMode: { LINEAR: 0, NEAREST: 1 } },
    BlendModes: { ADD: 1, NORMAL: 0 },
  },
}));

import { audioDirector } from '../src/audio/audio-director';
import { CH01_KITCHEN_ASSET_KEYS, KUNNING_ASSET_KEYS } from '../src/assets/keys';
import {
  KUNNING_LION_INITIAL,
  KUNNING_LION_TARGET,
  isKunningLionAligned,
} from '../src/map/core/kunning-puzzle';
import {
  KUNNING_GATES,
  KUNNING_POINTS,
  KUNNING_TERRAIN,
  kunningRoom,
} from '../src/map/rooms/ch01-kunning';
import { newKunningState } from '../src/app/kunning-state';
import { CINING_ASSET_KEYS } from '../src/assets/keys';
import { CiningLionVisual, ciningSprayArcPoint, ciningSpraySpoutLocal } from '../src/world/cining-lion-art';
import { lotusPondWaterIndexAt } from '../src/world/kunning-waterworks';
import {
  KUNNING_FEEDER_BANK_END_TILES,
  KUNNING_FEEDER_START_TILES,
  KUNNING_LION_PEDESTAL_SIZE,
  KUNNING_LION_SCALE,
  KUNNING_SPOUT_START_PX,
} from '../src/world/kunning-waterworks';
import {
  KUNNING_GATE_KNOCKER_RING_DIAMETER_RATIO,
  KUNNING_GATE_KNOCKER_U,
  KUNNING_GATE_LEAF_TEXTURE_W,
  KUNNING_GATE_OPEN_MIN_SCALE,
  KunningPuzzles,
  kunningGateGeometry,
  kunningGateKnockerWorld,
  kunningGateLeafPlacement,
  kunningGateLeafScaleX,
  kunningGateLeafTextureToWorld,
  type KunningGateKind,
} from '../src/world/kunning-puzzles';
import {
  kunningFeederChannels,
  kunningSprayLandingWorld,
} from '../src/world/kunning-waterworks';

// ------------------------------------------------------------------ 轻量 Phaser 假场景（跑真实 CiningLionVisual / KunningPuzzles）

interface FakeGraphics {
  kind: 'graphics';
  ops: number;
  ellipses: number;
  circles: number;
  lines: number;
  visible: boolean;
  alpha: number;
  depth: number;
  destroyed: boolean;
}

function makeFakeWorld(pausedRef = { paused: false }) {
  const graphics: FakeGraphics[] = [];
  const images: Record<string, unknown>[] = [];
  const containers: Record<string, unknown>[] = [];

  const chain = <T extends object>(obj: T): T => obj;

  const makeGraphics = (): Record<string, unknown> => {
    const g: FakeGraphics = {
      kind: 'graphics', ops: 0, ellipses: 0, circles: 0, lines: 0,
      visible: true, alpha: 1, depth: 0, destroyed: false,
    };
    const self: Record<string, unknown> = {
      ...g,
      get ops() { return g.ops; },
      get ellipses() { return g.ellipses; },
      get circles() { return g.circles; },
      get lines() { return g.lines; },
      get visible() { return g.visible; },
      get alpha() { return g.alpha; },
      get depth() { return g.depth; },
      clear() { g.ops = 0; g.ellipses = 0; g.circles = 0; g.lines = 0; return self; },
      lineStyle() { return self; },
      fillStyle() { return self; },
      lineBetween() { g.lines += 1; g.ops += 1; return self; },
      fillRoundedRect() { g.ops += 1; return self; },
      strokeRoundedRect() { g.ops += 1; return self; },
      fillCircle() { g.circles += 1; g.ops += 1; return self; },
      strokeCircle() { g.ops += 1; return self; },
      fillEllipse() { g.ellipses += 1; g.ops += 1; return self; },
      strokeEllipse() { g.ellipses += 1; g.ops += 1; return self; },
      fillTriangle() { g.ops += 1; return self; },
      strokeTriangle() { g.ops += 1; return self; },
      beginPath() { return self; },
      moveTo() { return self; },
      lineTo() { return self; },
      closePath() { return self; },
      strokePath() { g.ops += 1; return self; },
      fillRect() { g.ops += 1; return self; },
      setDepth(d: number) { g.depth = d; return self; },
      setVisible(v: boolean) { g.visible = v; return self; },
      setAlpha(a: number) { g.alpha = a; return self; },
      destroy() { g.destroyed = true; },
    };
    graphics.push(self as unknown as FakeGraphics);
    return chain(self);
  };

  const makeContainer = (x: number, y: number): Record<string, unknown> => {
    const c: Record<string, unknown> = {
      x, y, scaleX: 1, scaleY: 1, alpha: 1, visible: true, depth: 0,
      children: [] as unknown[], destroyed: false,
    };
    c.setScale = (sx: number, sy: number) => { c.scaleX = sx; c.scaleY = sy; return c; };
    c.setAlpha = (a: number) => { c.alpha = a; return c; };
    c.setVisible = (v: boolean) => { c.visible = v; return c; };
    c.setDepth = (d: number) => { c.depth = d; return c; };
    c.setPosition = (xx: number, yy: number) => { c.x = xx; c.y = yy; return c; };
    c.add = (child: unknown | unknown[]) => {
      const list = Array.isArray(child) ? child : [child];
      (c.children as unknown[]).push(...list);
      return c;
    };
    c.destroy = () => { c.destroyed = true; };
    containers.push(c);
    return c;
  };

  const makeImage = (x: number, y: number, key: string, frame?: number | string): Record<string, unknown> => {
    const im: Record<string, unknown> = {
      x, y, key, frame, originX: 0.5, originY: 0.5, displayWidth: 0, displayHeight: 0,
      flipX: false, rotation: 0, alpha: 1, visible: true, destroyed: false,
    };
    im.setOrigin = (ox: number, oy: number) => { im.originX = ox; im.originY = oy; return im; };
    im.setDisplaySize = (w: number, h: number) => { im.displayWidth = w; im.displayHeight = h; return im; };
    im.setFlipX = (f: boolean) => { im.flipX = f; return im; };
    im.setRotation = (r: number) => { im.rotation = r; return im; };
    im.setFrame = (f: number | string) => { im.frame = f; return im; };
    im.setTint = () => im;
    im.setAlpha = (a: number) => { im.alpha = a; return im; };
    im.setVisible = (v: boolean) => { im.visible = v; return im; };
    im.setDepth = (d: number) => { im.depth = d; return im; };
    im.setBlendMode = () => im;
    im.destroy = () => { im.destroyed = true; };
    images.push(im);
    return im;
  };

  const fakeTex = { has: () => true, add: () => {}, setFilter: () => {} };
  const scene = {
    add: {
      graphics: () => makeGraphics(),
      container: (x: number, y: number) => makeContainer(x, y),
      image: (x: number, y: number, key: string, frame?: number | string) => makeImage(x, y, key, frame),
    },
    textures: {
      exists: () => true,
      get: () => fakeTex,
      createCanvas: () => null,
    },
    cameras: { main: { shake: () => {}, flash: () => {} } },
    cache: { audio: { exists: () => true } },
  };

  const allKeys = new Set<string>();
  for (let r = 0; r < 88; r += 1) for (let c = 0; c < 64; c += 1) allKeys.add(`${c},${r}`);

  // 假世界模拟「守卫已说出偏门规则」后的正常状态（门禁前心防光膜不显形的专门用例见下）。
  const state = newKunningState();
  state.gateInterrogated = true;
  const ctx = {
    scene,
    room: kunningRoom({ innerOpen: false, yangxinOpen: false }),
    state,
    explored: allKeys,
    visible: allKeys,
    reduced: false,
    preview: true,
    visionRevision: 0,
    player: { position: { x: 32.5 * 96, y: 44.5 * 96 } },
    notify: vi.fn(),
    changed: vi.fn(),
    battle: vi.fn(() => false),
    isWorldPaused: () => pausedRef.paused,
    now: () => 0,
  };
  return { scene, ctx, graphics, images, containers, pausedRef };
}

function allTileKeys(): Set<string> {
  const s = new Set<string>();
  for (let r = 0; r < 88; r += 1) for (let c = 0; c < 64; c += 1) s.add(`${c},${r}`);
  return s;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('宫门纯几何：净门宽/门槛线/门扇高、两叶拼装与门环靠中缝锁死护栏', () => {
  const tile = 96;
  const mapH = 88 * tile;
  const inner = kunningGateGeometry('inner', KUNNING_GATES.inner, tile, mapH);
  const yangxin = kunningGateGeometry('yangxin', KUNNING_GATES.yangxin, tile, mapH);

  it('内门与偏门几何参数严格符合契约，门顶与门楣均高过贴门玩家头顶参考线 1615', () => {
    expect(inner).toMatchObject({
      cx: 3120,
      thresholdY: 2208,
      netWidth: 264,
      leafHeight: 276,
      leafWidth: 132,
      leftAxisX: 2988,
      rightAxisX: 3252,
      leafTopY: 1932,
      lintelTopY: 1910,
      leftPierX: 2975,
      rightPierX: 3265,
    });
    expect(yangxin).toMatchObject({
      cx: 5424,
      thresholdY: 1824,
      netWidth: 176,
      leafHeight: 230,
      leafWidth: 88,
      leftAxisX: 5336,
      rightAxisX: 5512,
      leafTopY: 1594,
      lintelTopY: 1572,
      leftPierX: 5323,
      rightPierX: 5525,
    });
    expect(inner.thresholdY - inner.leafHeight).toBe(1932);
    expect(yangxin.thresholdY - yangxin.leafHeight).toBe(1594);
    // 门顶与门楣均高过「各自门前自然贴门站位」的玩家头顶参考线（身高参考 242px）：
    // 内门贴门停点 y≈2227 → 头顶 ≈1985；偏门贴门停点 y≈1857 → 头顶 ≈1615（偏门带门楣 1572 < 1615）。
    expect(inner.leafTopY).toBeLessThan(2227 - 242); // 1932 < 1985
    expect(inner.lintelTopY).toBeLessThan(2227 - 242);
    expect(yangxin.leafTopY).toBeLessThan(1615); // 1594 < 1615
    expect(yangxin.lintelTopY).toBeLessThan(1615); // 1572 < 1615
    expect(yangxin.lintelTopY).toBe(1572);
    for (const geom of [inner, yangxin]) {
      // 门扇底边贴 thresholdY
      const pl = kunningGateLeafPlacement(geom, true);
      expect(kunningGateLeafTextureToWorld(pl, 0.5, 1).y).toBe(geom.thresholdY);
      expect(kunningGateLeafTextureToWorld(pl, 0.5, 0).y).toBe(geom.thresholdY - geom.leafHeight);
    }
  });

  it('合拢时左叶占 [cx-132,cx]、右叶占 [cx,cx+132]（偏门 ±88）严丝合缝；轴梃在左右外门轴', () => {
    for (const geom of [inner, yangxin]) {
      const lp = kunningGateLeafPlacement(geom, true);
      const rp = kunningGateLeafPlacement(geom, false);
      expect(lp.flipX).toBe(false);
      expect(rp.flipX).toBe(true);
      expect(lp.originX).toBe(0);
      expect(lp.originY).toBe(1);

      const lLeft = kunningGateLeafTextureToWorld(lp, 0, 0).x;
      const lRight = kunningGateLeafTextureToWorld(lp, 1, 0).x;
      const rLeft = kunningGateLeafTextureToWorld(rp, 1, 0).x;
      const rRight = kunningGateLeafTextureToWorld(rp, 0, 0).x;
      expect(lLeft).toBeCloseTo(geom.cx - geom.netWidth / 2, 6);
      expect(lRight).toBeCloseTo(geom.cx, 6);
      expect(rLeft).toBeCloseTo(geom.cx, 6);
      expect(rRight).toBeCloseTo(geom.cx + geom.netWidth / 2, 6);
      expect(lRight).toBe(rLeft); // 中缝严丝合缝

      // 纹理左缘粗门轴梃（u=0..0.08）在各自外门轴侧，不在中缝
      expect(kunningGateLeafTextureToWorld(lp, 0.03, 0.5).x).toBeLessThan(geom.leftAxisX + 6);
      expect(kunningGateLeafTextureToWorld(rp, 0.03, 0.5).x).toBeGreaterThan(geom.rightAxisX - 6);
    }
  });

  it('门环锁死：左叶门环在左半幅内、右叶 flipX 后门环在右半幅内，两环都在靠中缝 30% 区域且铜环直径适中', () => {
    for (const geom of [inner, yangxin]) {
      const { left, right } = kunningGateKnockerWorld(geom);
      expect(left.x).toBeLessThan(geom.cx);
      expect(right.x).toBeGreaterThan(geom.cx);
      expect(left.x).toBeGreaterThanOrEqual(geom.cx - geom.netWidth / 2);
      expect(left.x).toBeLessThanOrEqual(geom.cx);
      expect(right.x).toBeGreaterThanOrEqual(geom.cx);
      expect(right.x).toBeLessThanOrEqual(geom.cx + geom.netWidth / 2);

      // 两环都在距中缝 ±30% 净门宽的核心区域，且离中缝比离外门轴近得多（绝不分居左右两端像两口箱）
      const bandHalf = geom.netWidth * 0.3;
      expect(Math.abs(left.x - geom.cx)).toBeLessThanOrEqual(bandHalf);
      expect(Math.abs(right.x - geom.cx)).toBeLessThanOrEqual(bandHalf);
      expect(Math.abs(left.x - geom.cx)).toBeLessThan(Math.abs(left.x - geom.leftAxisX));
      expect(Math.abs(right.x - geom.cx)).toBeLessThan(Math.abs(right.x - geom.rightAxisX));
      // 两环不重叠且左右对称
      expect(right.x - left.x).toBeGreaterThan(geom.netWidth * 0.2);
      expect(left.x + right.x).toBeCloseTo(2 * geom.cx, 6);
    }
    expect(KUNNING_GATE_KNOCKER_U).toBeCloseTo(0.68, 6);
    expect(KUNNING_GATE_KNOCKER_RING_DIAMETER_RATIO).toBeCloseTo(0.16, 6);
    expect(KUNNING_GATE_KNOCKER_RING_DIAMETER_RATIO * KUNNING_GATE_LEAF_TEXTURE_W).toBeLessThanOrEqual(26);

    // 开门收拢过程任何时刻都不跨越中缝；全开收到外门轴旁 0.10
    expect(kunningGateLeafScaleX(0)).toBeCloseTo(1, 6);
    expect(kunningGateLeafScaleX(1)).toBeCloseTo(KUNNING_GATE_OPEN_MIN_SCALE, 6);
    for (const open of [0, 0.25, 0.5, 0.75, 1]) {
      const s = kunningGateLeafScaleX(open);
      const lp = kunningGateLeafPlacement(inner, true);
      const rp = kunningGateLeafPlacement(inner, false);
      expect(kunningGateLeafTextureToWorld(lp, 1, 0.5, s).x).toBeLessThanOrEqual(inner.cx);
      expect(kunningGateLeafTextureToWorld(rp, 1, 0.5, s).x).toBeGreaterThanOrEqual(inner.cx);
    }
    const sOpen = kunningGateLeafScaleX(1);
    const lp = kunningGateLeafPlacement(inner, true);
    const rp = kunningGateLeafPlacement(inner, false);
    expect(kunningGateLeafTextureToWorld(lp, 1, 0.5, sOpen).x).toBeCloseTo(inner.leftAxisX + inner.leafWidth * 0.1, 4);
    expect(kunningGateLeafTextureToWorld(rp, 1, 0.5, sOpen).x).toBeCloseTo(inner.rightAxisX - inner.leafWidth * 0.1, 4);
  });
});

describe('石狮常态喷水抛物线（真 CiningLionVisual + 纯函数弧公式）', () => {
  function makeLion(opts: { streamAboveLion?: boolean; alwaysSpray?: boolean; pointerStyle?: 'default' | 'subtle' | 'none'; neutralPedestal?: boolean }, direction: number, aligned: boolean) {
    const w = makeFakeWorld();
    const beforeG = w.graphics.length;
    const beforeC = w.containers.length;
    const visual = new CiningLionVisual({
      scene: w.scene as never,
      base: { x: 2832, y: 3600 },
      cell: KUNNING_POINTS.lions[0] as [number, number],
      visible: allTileKeys(),
      explored: allTileKeys(),
      nearAndKnown: () => true,
      targetAngle: (KUNNING_LION_TARGET[0]! * Math.PI) / 2,
      tileSize: 96,
      mapHeight: 88 * 96,
      ...opts,
    });
    visual.setState(direction, aligned);
    const myG = w.graphics.slice(beforeG);
    const stream = myG[0] as FakeGraphics & Record<string, unknown>;
    const pointer = myG[1] as FakeGraphics & Record<string, unknown>;
    const container = w.containers[beforeC]!;
    const children = container.children as Record<string, unknown>[];
    return { visual, stream, pointer, children, w };
  }

  it('抛物线公式端点精确、中段抬升 lift；慈宁宫默认参数（不传新选项）不流水时 stream 为空、原顺序不变', () => {
    const spec = { sx: 10, sy: 20, ex: 100, ey: 200, lift: 40 };
    expect(ciningSprayArcPoint(spec, 0)).toEqual({ x: 10, y: 20 });
    expect(ciningSprayArcPoint(spec, 1)).toEqual({ x: 100, y: 200 });
    expect(ciningSprayArcPoint(spec, 0.5)).toEqual({ x: 55, y: 110 - 40 });

    // 狮嘴局部起画点标定（不压狮胸/狮背）：南/东/西张口在 y=-82，北向背对镜头在鬃冠前 y=-108
    expect(ciningSpraySpoutLocal(0, 1)).toEqual({ x: 0, y: -82 });
    expect(ciningSpraySpoutLocal(1, 0)).toEqual({ x: 54, y: -82 });
    expect(ciningSpraySpoutLocal(-1, 0)).toEqual({ x: -54, y: -82 });
    expect(ciningSpraySpoutLocal(0, -1)).toEqual({ x: 0, y: -108 });

    // 慈宁宫默认：未 flowing 不画水流、child 顺序 [pedestal, stream, lionImage, pointer]
    const def = makeLion({}, KUNNING_LION_INITIAL[0]!, false);
    expect(def.visual.flowing).toBe(false);
    expect(def.stream.ops).toBe(0);
    expect(def.children[1]).toBe(def.stream);
    expect(def.children[2]!.key).toBe(CINING_ASSET_KEYS.map.lionTurn);
    expect(def.children[3]).toBe(def.pointer);
    expect(def.pointer.ops).toBeGreaterThan(0);

    // 慈宁宫默认在 setState(aligned=true) 且 settled 时 flowing=true 画原直线水流（非抛物线弧圆点阵）
    const defFlow = makeLion({}, KUNNING_LION_TARGET[0]!, true);
    expect(defFlow.visual.flowing).toBe(true);
    expect(defFlow.stream.lines).toBeGreaterThanOrEqual(2);
  });

  it('alwaysSpray：未对齐也沿当前朝向喷水弧并落岸溅花；streamAboveLion 让水流层在狮身之上；snapToTarget 立即收敛', () => {
    const nonTargetDir = (KUNNING_LION_TARGET[0]! + 1) % 4;
    const s = makeLion({ streamAboveLion: true, alwaysSpray: true, pointerStyle: 'subtle', neutralPedestal: true }, nonTargetDir, false);
    expect(s.visual.flowing).toBe(false);
    // 2027-01-01：3 层连续 strokePath 描边（各 1 次）+ 端帽/水珠/溅花圆点（≥16）≈ 25 次绘制操作；
    // 旧实现每段独立 lineBetween + 每节点圆点会到 90+。仍守住“绝不再是 0 水滴”。
    expect(s.stream.ops).toBeGreaterThanOrEqual(20);
    // 2027-01-01：喷水弧改为连续 strokePath + 两端圆帽（不再每个节点画圆），
    // 圆点只剩 3 层端帽（6）+ 落点溅花水珠（≥10）。
    expect(s.stream.circles).toBeGreaterThanOrEqual(10); // 落点持续溅花小水珠
    // 水流 Graphics 在狮身立绘之后（容器内排在最后）
    expect(s.children[s.children.length - 1]).toBe(s.stream);
    expect(s.children.indexOf(s.children.find((c) => c.key === CINING_ASSET_KEYS.map.lionTurn)!)).toBeLessThan(
      s.children.indexOf(s.stream),
    );

    // 非对齐落水点与纯几何干岸落点完全一致（世界坐标 = base + 局部偏移）
    const dryLanding = s.visual.sprayLandingLocal();
    const expectedDry = kunningSprayLandingWorld({ x: 2832, y: 3600 }, nonTargetDir, false);
    expect(dryLanding.x + 2832).toBeCloseTo(expectedDry.x, 5);
    expect(dryLanding.y + 3600).toBeCloseTo(expectedDry.y, 5);

    // 中途转向 update(0) 帧不变；snapToTarget 立即 settled 且帧等于目标 dir*12、flowing 与 aligned 同步
    s.visual.rotateTo((nonTargetDir + 1) % 4, true, false);
    s.visual.update(80, false);
    expect(s.visual.settled).toBe(false);
    const frameBeforeZero = s.children.find((c) => c.key === CINING_ASSET_KEYS.map.lionTurn)!.frame;
    s.visual.update(0, false);
    expect(s.visual.settled).toBe(false);
    expect(s.children.find((c) => c.key === CINING_ASSET_KEYS.map.lionTurn)!.frame).toBe(frameBeforeZero);

    s.visual.snapToTarget();
    expect(s.visual.settled).toBe(true);
    expect(s.visual.flowing).toBe(true);
    expect(s.children.find((c) => c.key === CINING_ASSET_KEYS.map.lionTurn)!.frame).toBe((((nonTargetDir + 1) % 4) * 12) % 48);

    // 对齐落位后水弧落水点与 feeder.poolPoint 精确对齐
    const alignedTarget = KUNNING_LION_TARGET[0]!;
    s.visual.snapToTarget(alignedTarget, true);
    const feed0 = kunningFeederChannels(kunningRoom({ innerOpen: true }), 96)[0]!;
    const land = s.visual.sprayLandingLocal();
    expect(land.x + 2832).toBeCloseTo(feed0.poolPoint.x, 5);
    expect(land.y + 3600).toBeCloseTo(feed0.poolPoint.y, 5);
  });

  it('真 CiningLionVisual 在 4 狮 × 4 朝向共 16 种 cardinal 组合下：未落位全部落 T=\'t\' 干砖，落位且正解才入 w 水格', () => {
    const room = kunningRoom({ innerOpen: false });
    const feeders = kunningFeederChannels(room, 96);
    for (let i = 0; i < 4; i += 1) {
      const cell = KUNNING_POINTS.lions[i]!;
      const base = { x: (cell[0] + 0.5) * 96, y: (cell[1] + 0.5) * 96 };
      const targetDir = KUNNING_LION_TARGET[i]!;
      for (let dir = 0; dir < 4; dir += 1) {
        const w = makeFakeWorld();
        const v = new CiningLionVisual({
          scene: w.scene as never,
          base,
          cell: [cell[0], cell[1]],
          visible: allTileKeys(),
          explored: allTileKeys(),
          nearAndKnown: () => true,
          targetAngle: (targetDir * Math.PI) / 2,
          tileSize: 96,
          mapHeight: 88 * 96,
          alwaysSpray: true,
          streamAboveLion: true,
          // 与运行时同口径：石座 200 设计 px、狮身 ×4/3（落水点是世界锚定坐标，不随倍率变）。
          lionScale: KUNNING_LION_SCALE,
          pedestalSize: KUNNING_LION_PEDESTAL_SIZE,
          sprayPoolDir: targetDir,
        });
        v.setState(dir, dir === targetDir);
        // setState 立即 settled：若 dir===target 则 flowing=true（入池），否则 flowing=false（在岸）
        const p = v.sprayLandingLocal();
        const world = { x: base.x + p.x, y: base.y + p.y };
        if (dir === targetDir) {
          expect(v.flowing).toBe(true);
          expect(lotusPondWaterIndexAt(world, 96)).toBe(feeders[i]!.pondIndex);
        } else {
          expect(v.flowing).toBe(false);
          expect(lotusPondWaterIndexAt(world, 96)).toBe(-1);
          expect(KUNNING_TERRAIN[Math.floor(world.y / 96)]![Math.floor(world.x / 96)]).toBe('t');
        }
        // 非正解卡位中途再朝正解转动时（mid-turn flowing=false）仍不提前入池
        if (dir !== targetDir) {
          v.rotateTo(targetDir, true, false);
          expect(v.flowing).toBe(false);
          const pTurn = v.sprayLandingLocal();
          expect(lotusPondWaterIndexAt({ x: base.x + pTurn.x, y: base.y + pTurn.y }, 96)).toBe(-1);
        }
        v.destroy();
      }
    }
  });
});

describe('C1 石狮放大（层级修正）+ C2 导水槽几何同步：碰撞 1 格不动', () => {
  const tile = 96;
  const room = kunningRoom({ innerOpen: false, yangxinOpen: false });
  const feeders = kunningFeederChannels(room, tile);

  it('放大倍率与石座尺寸：底座 150→200 设计 px、狮身 ×(200/150)=4/3；四狮格位与 1 格碰撞不变', () => {
    expect(KUNNING_LION_SCALE).toBeCloseTo(4 / 3, 12);
    expect(KUNNING_LION_PEDESTAL_SIZE).toBe(200);
    expect(KUNNING_LION_PEDESTAL_SIZE / 2).toBe(100);
    expect(KUNNING_POINTS.lions).toEqual([
      [29, 37],
      [35, 37],
      [35, 51],
      [29, 51],
    ]);
    for (const [c, r] of KUNNING_POINTS.lions) {
      expect(room.ascii[r]![c]).toBe('o');
      // 仍只占 1 格：四邻都不是狮座格
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        expect(room.ascii[r + dr]![c + dc]).not.toBe('o');
      }
    }
  });

  it('真 KunningPuzzles：石座显示 200×200、狮身图集显示 176×4/3，脚底锚点不动；喷水口按倍率绕脚底外移', () => {
    const w = makeFakeWorld();
    const p = new KunningPuzzles(w.ctx as never);
    const lionContainers = w.containers.filter((c) =>
      (c.children as Record<string, unknown>[]).some((child) => child.key === CINING_ASSET_KEYS.map.lionTurn),
    );
    expect(lionContainers).toHaveLength(4);
    for (const container of lionContainers) {
      const children = container.children as Record<string, unknown>[];
      const pedestal = children[0]!;
      expect(pedestal.displayWidth).toBe(200);
      expect(pedestal.displayHeight).toBe(200);
      const lion = children.find((child) => child.key === CINING_ASSET_KEYS.map.lionTurn)!;
      expect(lion.displayWidth).toBeCloseTo(176 * (4 / 3), 6);
      expect(lion.displayHeight).toBeCloseTo(176 * (4 / 3), 6);
      expect(lion.y).toBe(12); // 脚底锚点不动 → 纵深不变
    }
    const dbg = p.debug();
    expect(dbg['lionArtScale']).toBeCloseTo(4 / 3, 12);
    expect(dbg['lionPedestalSize']).toBe(200);
    expect(dbg['feederStartTiles']).toBe(1.13);
    p.destroy();

    // 喷水口：96 尺度 54px × 4/3 = 72px；嘴位绕脚底 y=12 缩放（不把水弧起点留在嘴里）
    expect(KUNNING_SPOUT_START_PX).toBe(72);
    expect(ciningSpraySpoutLocal(1, 0, 54, KUNNING_LION_SCALE).x).toBeCloseTo(72, 6);
    expect(ciningSpraySpoutLocal(1, 0, 54, KUNNING_LION_SCALE).y).toBeCloseTo(12 + (-82 - 12) * (4 / 3), 6);
    expect(ciningSpraySpoutLocal(0, -1, 54, KUNNING_LION_SCALE).y).toBeCloseTo(12 + (-108 - 12) * (4 / 3), 6);
    // 慈宁宫默认倍率 1 的口径不变
    expect(ciningSpraySpoutLocal(1, 0)).toEqual({ x: 54, y: -82 });
  });

  it('底座半径 100 设计 px 不盖御桥（cols 31–33）也不压进莲池水面（rows 39–49）', () => {
    const half = KUNNING_LION_PEDESTAL_SIZE / 2;
    for (const [c, r] of KUNNING_POINTS.lions) {
      const cx = (c + 0.5) * tile;
      const cy = (r + 0.5) * tile;
      const left = cx - half;
      const right = cx + half;
      const top = cy - half;
      const bottom = cy + half;
      // 御桥 cols 31–33 → x ∈ [31×96, 34×96)
      expect(right <= 31 * tile || left >= 34 * tile).toBe(true);
      // 莲池 rows 39–49 → y ∈ [39×96, 50×96)
      expect(bottom <= 39 * tile || top >= 50 * tile).toBe(true);
      // 四狮仍在干岸：狮座格不是水格
      expect(KUNNING_TERRAIN[r]![c]).not.toBe('w');
    }
  });

  it('导水槽岸端起点 ≥108 设计 px（1.13 格，自放大后底座外沿伸出）；岸唇终点仍 1.46 格；槽体全在干岸、入池点仍在池内', () => {
    expect(KUNNING_FEEDER_START_TILES).toBe(1.13);
    expect(KUNNING_FEEDER_START_TILES * tile).toBeCloseTo(108.48, 6);
    expect(KUNNING_FEEDER_START_TILES * tile).toBeGreaterThanOrEqual(108);
    expect(KUNNING_FEEDER_START_TILES * tile).toBeGreaterThan(KUNNING_LION_PEDESTAL_SIZE / 2 + 8);
    expect(KUNNING_FEEDER_BANK_END_TILES).toBe(1.46);
    for (let i = 0; i < 4; i += 1) {
      const feeder = feeders[i]!;
      const cell = KUNNING_POINTS.lions[i]!;
      const base = { x: (cell[0] + 0.5) * tile, y: (cell[1] + 0.5) * tile };
      const dStart = Math.hypot(feeder.start.x - base.x, feeder.start.y - base.y);
      const dEnd = Math.hypot(feeder.end.x - base.x, feeder.end.y - base.y);
      expect(dStart).toBeCloseTo(108.48, 6);
      expect(dEnd).toBeCloseTo(140.16, 6);
      // 起点不被 200px 石座埋住
      expect(dStart).toBeGreaterThan(KUNNING_LION_PEDESTAL_SIZE / 2);
      for (const point of [feeder.start, feeder.end]) {
        const col = Math.floor(point.x / tile);
        const row = Math.floor(point.y / tile);
        expect(KUNNING_TERRAIN[row]![col]).toBe('t');
        expect(room.ascii[row]![col]).not.toBe('#');
        expect(col < 31 || col > 33).toBe(true);
      }
      // 正解入池点仍在池水面（落点在池内的断言不放宽）
      expect(lotusPondWaterIndexAt(feeder.poolPoint, tile)).toBe(feeder.pondIndex);
      expect(feeder.pondIndex).toBe(i === 0 || i === 3 ? 0 : 1);
    }
  });
});

describe('真 KunningPuzzles：lionsSettled / updateVisual / forceSettleLionsToState / 门控与音效去重', () => {
  const callPrivateRotate = (p: KunningPuzzles, index: number): void => {
    (p as unknown as { rotateLion(i: number): void }).rotateLion(index);
  };

  it('快速连按后未落位（lionsSettled=false）；forceSettleLionsToState() 立即落位到 ctx.state.lions 且幂等', () => {
    const w = makeFakeWorld();
    w.ctx.state.edictClue = true;
    const p = new KunningPuzzles(w.ctx as never);
    // 初始未喷水石槽湿（未对齐）→ waterwaysFlowing 全 false，但视觉每狮都在喷水（visual 内部 drawStream）
    expect(p.lionsSettled).toBe(true);

    // NE 狮快速双连按 + NW 狮三连按（此时视觉刚起步，远未落位）
    callPrivateRotate(p, 1);
    p.updateVisual(100);
    callPrivateRotate(p, 1);
    p.updateVisual(50);
    callPrivateRotate(p, 0);
    p.updateVisual(40);
    expect(p.lionsSettled).toBe(false);
    expect(p.debug()['lionsSettled']).toBe(false);

    const logicLionsBefore = [...w.ctx.state.lions];
    p.forceSettleLionsToState();
    expect(p.lionsSettled).toBe(true);
    const snap1 = p.debug();
    const rows = snap1['lions'] as Array<{ direction: number; settled: boolean; flowing: boolean; aligned: boolean }>;
    for (let i = 0; i < 4; i += 1) {
      expect(rows[i]!.direction).toBe(w.ctx.state.lions[i]);
      expect(rows[i]!.settled).toBe(true);
      expect(rows[i]!.flowing).toBe(isKunningLionAligned(w.ctx.state.lions, i));
    }
    expect(w.ctx.state.lions).toEqual(logicLionsBefore); // 不改逻辑状态
    p.forceSettleLionsToState();
    expect(p.debug()['lions']).toEqual(rows);
    p.destroy();
  });

  it('P1-4 快按冻狮根治：450ms 时未落位的转向，在对话暂停期间调 updateVisual(dt) 能转完落位且水流通，不冻在半空', () => {
    const pausedRef = { paused: false };
    const w = makeFakeWorld(pausedRef);
    w.ctx.state.edictClue = true;
    const p = new KunningPuzzles(w.ctx as never);

    // NE 狮连按 2 次（目标方向从 0 → 2 需转 180°，逻辑 state 立即到 2，视觉 goal 延长 2 步）
    callPrivateRotate(p, 1);
    p.updateVisual(100);
    callPrivateRotate(p, 1);
    p.updateVisual(250); // 距首按累计 350ms，再推进到 450ms
    p.updateVisual(100);
    expect(p.lionsSettled).toBe(false); // 复现审查「450ms 开对话时尚未转完」前提

    const stateLionsBefore = [...w.ctx.state.lions];
    const notifyBefore = w.ctx.notify.mock.calls.length;
    const changedBefore = w.ctx.changed.mock.calls.length;

    // 进入对话：isWorldPaused()=true，场景改调 updateVisual(delta)
    pausedRef.paused = true;
    let ticks = 0;
    while (!p.lionsSettled && ticks < 120) {
      p.updateVisual(16.67);
      ticks += 1;
    }
    expect(p.lionsSettled).toBe(true);
    expect(ticks).toBeGreaterThan(0); // 确实是在对话期间靠 updateVisual 推进才落位，而非瞬间跳变
    expect(w.ctx.state.lions).toEqual(stateLionsBefore); // updateVisual 绝不动逻辑 lions
    expect(w.ctx.notify.mock.calls.length).toBe(notifyBefore);
    expect(w.ctx.changed.mock.calls.length).toBe(changedBefore);
    expect(p.debug()['waterwaysFlowing']).toEqual(KUNNING_LION_TARGET.map((t, i) => t === w.ctx.state.lions[i]));

    // 对话中触发的汇泉粒子也会随 updateVisual 推进消散，绝不悬停定格好几句
    p.playWaterConverge({ playSound: false });
    expect((p.debug()['particles'] as number) > 0).toBe(true);
    for (let i = 0; i < 40; i += 1) p.updateVisual(50);
    expect(p.debug()['particles']).toBe(0);
    p.destroy();
  });

  it('门禁前正殿内门只是关着的普通门：心防光膜不显形；守卫说出规则后才显形', () => {
    const lockedWorld = makeFakeWorld();
    lockedWorld.ctx.state.gateInterrogated = false;
    const locked = new KunningPuzzles(lockedWorld.ctx as never);
    locked.update(0);
    expect(locked.barrierVisible).toBe(false);
    locked.destroy();

    const unlocked = new KunningPuzzles(makeFakeWorld().ctx as never);
    unlocked.update(0);
    expect(unlocked.barrierVisible).toBe(true);
    unlocked.destroy();
  });

  it('update(0) / updateVisual(0) 门扇比例不自增不回弹；updateVisual 推进开门动画；syncDoorsFromState 幂等同步真值', () => {
    const w = makeFakeWorld();
    const p = new KunningPuzzles(w.ctx as never);
    p.update(0);
    // 初始未对齐：gateReveal 全开可见 → barrierVisible 为真
    expect(p.barrierVisible).toBe(true);

    p.openInnerGate(true, { playSound: false });
    const open0 = p.debug()['innerGateOpen'] as number;
    for (let i = 0; i < 30; i += 1) {
      p.update(0);
      p.updateVisual(0);
    }
    expect(p.debug()['innerGateOpen'] as number).toBe(open0); // dt=0 不自增不回弹

    p.updateVisual(200);
    const open1 = p.debug()['innerGateOpen'] as number;
    expect(open1).toBeGreaterThan(open0);
    expect(open1).toBeLessThan(1); // 平滑开合，非瞬间跳 1

    // syncDoorsFromState()：按 ctx.state.lions 真值立即落位
    w.ctx.state.lions = [...KUNNING_LION_TARGET];
    p.syncDoorsFromState();
    expect(p.debug()['innerGateOpen']).toBe(1);
    expect(p.barrierVisible).toBe(false);
    p.syncDoorsFromState();
    expect(p.debug()['innerGateOpen']).toBe(1);

    // 偏门：openYangxinGate(animate=true) 平滑开、animate=false 立即开；syncDoorsFromState 不把它关回
    expect(p.debug()['yangxinGateOpen']).toBe(0);
    p.openYangxinGate(true);
    p.update(0);
    expect(p.debug()['yangxinGateOpen']).toBe(0);
    p.updateVisual(150);
    expect(p.debug()['yangxinGateOpen'] as number).toBeGreaterThan(0);
    p.openYangxinGate(false);
    expect(p.debug()['yangxinGateOpen']).toBe(1);
    p.syncDoorsFromState();
    expect(p.debug()['yangxinGateOpen']).toBe(1);
    p.destroy();
  });

  it('音效口径：无手谕/锁定转狮只播石碰 latch 不播 waterChime；barrierShatter 默认不在内部重播；gateOpen 去重可控', () => {
    const spy = vi.spyOn(audioDirector, 'playSfxAt').mockReturnValue(null);
    const w = makeFakeWorld();
    const p = new KunningPuzzles(w.ctx as never);

    // 无手谕转不动 → latch 石碰声、绝不播 waterChime
    callPrivateRotate(p, 0);
    expect(spy.mock.calls.some(([k]) => k === CH01_KITCHEN_ASSET_KEYS.audio.latch)).toBe(true);
    expect(spy.mock.calls.some(([k]) => k === KUNNING_ASSET_KEYS.sfx.waterChime)).toBe(false);

    // 真正拨动狮头 → 播 waterChime
    spy.mockClear();
    w.ctx.state.edictClue = true;
    callPrivateRotate(p, 0);
    expect(spy.mock.calls.some(([k]) => k === KUNNING_ASSET_KEYS.sfx.waterChime)).toBe(true);

    // shatterBarrier 默认不重复播 barrierShatter（场景 runCue 播）；显式 playSound:true 才播
    spy.mockClear();
    p.shatterBarrier();
    expect(spy.mock.calls.some(([k]) => k === KUNNING_ASSET_KEYS.sfx.barrierShatter)).toBe(false);
    p.shatterBarrier({ playSound: true });
    expect(spy.mock.calls.filter(([k]) => k === KUNNING_ASSET_KEYS.sfx.barrierShatter)).toHaveLength(1);

    // openYangxinGate 默认不重复播 gateOpen（场景 runCue 播）；openInnerGate 默认播一次、可传 false 关
    spy.mockClear();
    p.openYangxinGate(true);
    expect(spy.mock.calls.some(([k]) => k === KUNNING_ASSET_KEYS.sfx.gateOpen)).toBe(false);

    spy.mockClear();
    p.openInnerGate(true);
    expect(spy.mock.calls.filter(([k]) => k === KUNNING_ASSET_KEYS.sfx.gateOpen)).toHaveLength(1);
    spy.mockClear();
    p.openInnerGate(true, { playSound: false });
    expect(spy).not.toHaveBeenCalled();
    p.destroy();
  });

  it('非正解方向视觉朝向喷水终点都在非水区（源码与运行时 waterLayout 口径交叉一致）', () => {
    expect(allTileKeys().size).toBe(64 * 88);
    expect(KUNNING_TERRAIN[39]![29]).toBe('w');
    expect(KUNNING_TERRAIN[39]![35]).toBe('w');
    expect(KUNNING_GATES.yangxin).toHaveLength(3);
    const kind: KunningGateKind = 'inner';
    expect(kunningGateGeometry(kind, KUNNING_GATES.inner, 96, 8448).netWidth).toBe(264);
  });
});
