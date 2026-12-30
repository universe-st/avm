import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ciningBridgeSpan,
  ciningGateOpening,
  ciningPuzzleLayoutFromPoints,
  ciningTileBox,
  type CiningGateTileSource,
  type CiningPointSource,
  type CiningTilePoint,
} from '../src/map/core/cining-puzzle';

/**
 * C4 不保留第二份坐标：布局全部由 C1 的 `CINING_POINTS` + `CINING_GATES` 派生。
 * 下面的夹具模拟 C1 交付的形状（草稿 v2：花门 11–13,47 / 铃门 35–37,47 /
 * 双闩 23–25 × 36–38 / 北拱门 23–25,14 / 桥 16–22 与 26–32 行 43）。
 */
const POINTS: CiningPointSource = {
  mirror: [12, 48],
  echo: [8, 49],
  lock: [36, 48],
  westBridge: [15, 43],
  eastBridge: [33, 43],
  northGate: [24, 39],
  exit: [28, 5],
  lions: [
    [20, 19],
    [28, 19],
    [28, 27],
    [20, 27],
  ],
};

function row(cols: readonly number[], rowIndex: number): CiningTilePoint[] {
  return cols.map((col) => [col, rowIndex] as CiningTilePoint);
}

function range(min: number, max: number): number[] {
  const out: number[] = [];
  for (let i = min; i <= max; i += 1) out.push(i);
  return out;
}

const GATES: CiningGateTileSource = {
  westDoor: row([11, 12, 13], 47),
  eastDoor: row([35, 36, 37], 47),
  northGate: [36, 37, 38].flatMap((r) => row([23, 24, 25], r)),
  northArch: row([23, 24, 25], 14),
  westBridge: [42, 43, 44].flatMap((r) => row(range(16, 22), r)),
  eastBridge: [42, 43, 44].flatMap((r) => row(range(26, 32), r)),
};

const WATERWORKS = [
  { from: 0, to: 1, tiles: row(range(21, 27), 19) },
  { from: 1, to: 2, tiles: range(20, 26).map((r) => [28, r] as CiningTilePoint) },
  { from: 2, to: 3, tiles: row(range(21, 27), 27) },
  { from: 3, to: 0, tiles: range(20, 26).map((r) => [20, r] as CiningTilePoint) },
];

describe('慈宁宫 C4 · 布局只读 C1 数据', () => {
  it('没有 C1 点位直接抛错，不存在内置 fallback 坐标', () => {
    expect(() => ciningPuzzleLayoutFromPoints(null, GATES)).toThrow(/CINING_POINTS/);
    expect(() => ciningPuzzleLayoutFromPoints({}, GATES)).toThrow(/mirror/);
    expect(() =>
      ciningPuzzleLayoutFromPoints({ ...POINTS, lions: [[20, 19]] }, GATES),
    ).toThrow(/lions/);
  });

  it('点位同时接受裸 [col,row] 与 { at:[col,row] }；逐项照搬 C1', () => {
    const layout = ciningPuzzleLayoutFromPoints(
      {
        mirror: { at: [12, 48] },
        echo: [8, 49],
        lock: { at: [36, 48] },
        westBridge: [15, 43],
        eastBridge: { at: [33, 43] },
        northGate: [24, 39],
        exit: [28, 5],
        lions: [
          { at: [20, 19] },
          [28, 19],
          { at: [28, 27] },
          [20, 27],
        ],
      },
      GATES,
    );
    expect(layout.mirror).toEqual([12, 48]);
    expect(layout.echo).toEqual([8, 49]);
    expect(layout.lock).toEqual([36, 48]);
    expect(layout.westBridge).toEqual([15, 43]);
    expect(layout.eastBridge).toEqual([33, 43]);
    expect(layout.northGate).toEqual([24, 39]);
    expect(layout.exit).toEqual([28, 5]);
    expect(layout.lions).toEqual([
      [20, 19],
      [28, 19],
      [28, 27],
      [20, 27],
    ]);
  });

  it('开关格集合原样来自 C1；北拱门接受 northArch 或 arch 键', () => {
    const layout = ciningPuzzleLayoutFromPoints(POINTS, GATES);
    expect(layout.gates.flower).toEqual(GATES.westDoor);
    expect(layout.gates.bell).toEqual(GATES.eastDoor);
    expect(layout.gates.bolts).toEqual(GATES.northGate);
    expect(layout.gates.arch).toEqual(GATES.northArch);
    expect(layout.gates.westBridge).toEqual(GATES.westBridge);
    expect(layout.gates.eastBridge).toEqual(GATES.eastBridge);
    const alt = ciningPuzzleLayoutFromPoints(POINTS, { ...GATES, northArch: undefined, arch: GATES.northArch });
    expect(alt.gates.arch).toEqual(GATES.northArch);
    // 额外键（如 C1 未来追加）不影响解析。
    const extra = { ...GATES, someFutureKey: [[1, 1]] } as CiningGateTileSource;
    expect(ciningPuzzleLayoutFromPoints(POINTS, extra).gates.flower).toEqual(GATES.westDoor);
  });

  it('缺 gates 或缺某组开关格时该组为空数组，不会回落到内置坐标', () => {
    const empty = ciningPuzzleLayoutFromPoints(POINTS, {});
    expect(empty.gates.flower).toEqual([]);
    expect(empty.gates.bell).toEqual([]);
    expect(empty.gates.bolts).toEqual([]);
    expect(empty.gates.arch).toEqual([]);
    expect(empty.gates.westBridge).toEqual([]);
    expect(empty.gates.eastBridge).toEqual([]);
    const partial = ciningPuzzleLayoutFromPoints(POINTS, { westDoor: GATES.westDoor });
    expect(partial.gates.flower).toEqual(GATES.westDoor);
    expect(partial.gates.bell).toEqual([]);
  });

  it('点位坐标非数字或格式错误时抛错（不静默吞掉）', () => {
    expect(() =>
      ciningPuzzleLayoutFromPoints({ ...POINTS, mirror: [Number.NaN, 48] as unknown as CiningTilePoint }, GATES),
    ).toThrow(/mirror/);
    expect(() =>
      ciningPuzzleLayoutFromPoints({ ...POINTS, mirror: ['12', '48'] as unknown as CiningTilePoint }, GATES),
    ).toThrow(/mirror/);
    expect(() =>
      ciningPuzzleLayoutFromPoints(POINTS, { westDoor: [[11] as unknown as CiningTilePoint] }),
    ).toThrow(/westDoor/);
  });
});

describe('慈宁宫 C4 · 由 C1 格集合推导门洞与桥面', () => {
  it('格集合包围盒', () => {
    expect(ciningTileBox([])).toBeNull();
    expect(ciningTileBox(GATES.westDoor ?? [])).toEqual({
      minCol: 11,
      maxCol: 13,
      minRow: 47,
      maxRow: 47,
      cols: 3,
      rows: 1,
    });
  });

  it('花门/铃门：横向 3 格、中心 (12,47)/(36,47)', () => {
    const flower = ciningGateOpening(GATES.westDoor ?? []);
    expect(flower).toEqual({ axis: 'horizontal', cols: 3, rows: 1, widthCells: 3, center: [12, 47] });
    const bell = ciningGateOpening(GATES.eastDoor ?? []);
    expect(bell).toEqual({ axis: 'horizontal', cols: 3, rows: 1, widthCells: 3, center: [36, 47] });
  });

  it('双闩门 3×3 格：取横向门、宽 3、中心 (24,37)', () => {
    const opening = ciningGateOpening(GATES.northGate ?? []);
    expect(opening).toEqual({ axis: 'horizontal', cols: 3, rows: 3, widthCells: 3, center: [24, 37] });
  });

  it('北拱门：横向 3 格、中心 (24,14)', () => {
    const opening = ciningGateOpening(GATES.northArch ?? []);
    expect(opening).toEqual({ axis: 'horizontal', cols: 3, rows: 1, widthCells: 3, center: [24, 14] });
  });

  it('纵向门洞（南北向墙）按行展开', () => {
    const opening = ciningGateOpening([
      [10, 10],
      [10, 11],
    ]);
    expect(opening).toEqual({ axis: 'vertical', cols: 1, rows: 2, widthCells: 2, center: [10, 10.5] });
    expect(ciningGateOpening([])).toBeNull();
  });

  it('西桥 7×3 格（cols16–22 × rows42–44）：中线取第 43 行，宽 3 格', () => {
    const span = ciningBridgeSpan(GATES.westBridge ?? [], [15, 43]);
    expect(span).toEqual({ from: [16, 43], to: [22, 43], widthCells: 3, center: [19, 43] });
  });

  it('东桥 7×3 格（cols26–32 × rows42–44）：从靠东桥座一端（32）铺向池心一端（26）', () => {
    const span = ciningBridgeSpan(GATES.eastBridge ?? [], [33, 43]);
    expect(span).toEqual({ from: [32, 43], to: [26, 43], widthCells: 3, center: [29, 43] });
  });

  it('桥格按行/列任一轴向推导；空集合返回 null', () => {
    const vertical = [20, 21].flatMap((c) => [42, 43, 44, 45].map((r) => [c, r] as CiningTilePoint));
    expect(ciningBridgeSpan(vertical, [20, 46])).toEqual({
      from: [20.5, 45],
      to: [20.5, 42],
      widthCells: 2,
      center: [20.5, 43.5],
    });
    expect(ciningBridgeSpan([], [15, 43])).toBeNull();
  });

  it('水槽以 C1 的 CINING_WATERWORKS 为准：四段 from→to 与首尾格原样保留', () => {
    const layout = ciningPuzzleLayoutFromPoints(POINTS, GATES, WATERWORKS);
    expect(layout.waterworks).toEqual(WATERWORKS);
    expect(layout.waterworks.map((w) => [w.from, w.to])).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ]);
    expect(layout.waterworks[0]?.tiles[0]).toEqual([21, 19]);
    expect(layout.waterworks[0]?.tiles.at(-1)).toEqual([27, 19]);
    // 不传水槽时为空数组（不藏第二份坐标）。
    expect(ciningPuzzleLayoutFromPoints(POINTS, GATES).waterworks).toEqual([]);
  });

  it('由草稿 C1 数据生成的布局可一路驱动规则到完工', () => {
    const layout = ciningPuzzleLayoutFromPoints(POINTS, GATES);
    expect(layout.gates.flower.length).toBe(3);
    expect(layout.gates.bolts.length).toBe(9);
    expect(layout.gates.westBridge.length).toBe(21);
    expect(layout.gates.eastBridge.length).toBe(21);
    expect(ciningBridgeSpan(layout.gates.westBridge, layout.westBridge)?.widthCells).toBe(3);
    expect(ciningBridgeSpan(layout.gates.eastBridge, layout.eastBridge)?.widthCells).toBe(3);
    // 花门/铃门的可站格紧贴门洞南侧（门洞行 47，交互格行 48）。
    const flowerCenter = ciningGateOpening(layout.gates.flower)?.center;
    expect(flowerCenter?.[1]).toBe(layout.mirror[1] - 1);
    const bellCenter = ciningGateOpening(layout.gates.bell)?.center;
    expect(bellCenter?.[1]).toBe(layout.lock[1] - 1);
    // 桥座在各自门后（行 43 在北侧桥格同一行、花门北面）。
    expect(layout.westBridge[1]).toBe(43);
    expect(layout.eastBridge[1]).toBe(43);
  });
});

describe('慈宁宫 C4 · 源码护栏（职责边界）', () => {
  const CORE = readFileSync('src/map/core/cining-puzzle.ts', 'utf8');
  const WORLD = readFileSync('src/world/cining-puzzles.ts', 'utf8');
  const ART = readFileSync('src/world/cining-puzzles-art.ts', 'utf8');
  // 通用石狮/水系视觉已迁到 explore/features/puzzles（唯一实现）；旧文件保留导出与地图注入。
  const WATERWAY = readFileSync('src/explore/features/puzzles/waterway-visual.ts', 'utf8');
  const LION =
    readFileSync('src/world/cining-lion-art.ts', 'utf8') +
    readFileSync('src/explore/features/puzzles/lion-visual.ts', 'utf8') +
    readFileSync('src/explore/features/puzzles/lion-rotation.ts', 'utf8') +
    readFileSync('src/explore/features/puzzles/waterway-geometry.ts', 'utf8');
  const STORY = readFileSync('src/story/cining-puzzle.ts', 'utf8');

  it('core 是纯逻辑：不引 Phaser、不读存档、不写随机', () => {
    expect(CORE).not.toContain("from 'phaser'");
    expect(CORE).not.toContain('Math.random');
    expect(CORE).not.toContain('cining-state');
    expect(CORE).not.toContain('CINING_PUZZLE_LAYOUT');
  });

  it('core 不保存第二份地图坐标（无硬编码点位表/默认桥跨度）', () => {
    expect(CORE).not.toMatch(/mirror:\s*\[/);
    expect(CORE).not.toMatch(/lions:\s*\[\s*\[\s*\d/);
    expect(CORE).not.toMatch(/keyFallback/);
    expect(CORE).not.toMatch(/widthCells:\s*3/);
    expect(CORE).toContain('export function ciningPuzzleLayoutFromPoints(');
  });

  it('world 不另存坐标表：动态件门/桥位置都由 layout 经 ciningGateOpening/ciningBridgeSpan 派生', () => {
    expect(WORLD).toContain('ciningGateOpening(layout.gates.flower)');
    expect(WORLD).toContain('ciningGateOpening(layout.gates.bell)');
    expect(WORLD).toContain('ciningGateOpening(layout.gates.bolts)');
    expect(WORLD).toContain('ciningBridgeSpan(layout.gates.westBridge, layout.westBridge)');
    expect(WORLD).toContain('ciningBridgeSpan(layout.gates.eastBridge, layout.eastBridge)');
    expect(WORLD).not.toContain('CINING_PUZZLE_LAYOUT');
  });

  it('world 文案不写死中文：提示/动作/目标全部走 story 表', () => {
    expect(WORLD).toContain('ciningPuzzleActionLabel');
    expect(WORLD).toContain('ciningPuzzleObjective');
    expect(WORLD).toContain('CINING_PUZZLE_NOTICES');
    const calls = WORLD.match(/notify\((?:[^()]|\([^()]*\))*\)/g) ?? [];
    for (const call of calls) {
      // notify 的实参只能是表值或三目表达式里的表值：不允许出现裸中文字符串。
      expect(call, `notify 写死了中文：${call}`).not.toMatch(/[\u4e00-\u9fff]/);
    }
    expect(STORY).toMatch(/[\u4e00-\u9fff]/);
  });

  it('机关美术：门/镜/锁/狮座/水槽/双闩用程序纹理，桥与桥座用入库贴图，狮身用地图图集，不临时加载', () => {
    for (const fn of [
      'function bakeWoodLeaf',
      'function bakeStoneLeaf',
      'function bakeMirror',
      'function bakeLock',
      'function bakeBell',
      'function bakeLionBase',
    ]) {
      expect(ART).toContain(fn);
    }
    // 2026-12-20 美化：桥面/栏杆与两座桥座改为 Seedream 5.5 原生 Alpha 入库贴图；
    // 旧程序石花（bakeStoneFlower）随 60px 小石花图标一起删除，石桥/铜铃/石莲由素材测试护栏看护。
    expect(ART).toContain('CINING_ASSET_KEYS.map.puzzle.bridge');
    expect(ART).toContain('CINING_BRIDGE_SEAT_ART');
    expect(ART).not.toContain('function bakeStoneFlower');
    expect(ART).not.toContain('this.load.');
    expect(ART).not.toContain('scene.load.');
    expect(ART).not.toContain('add.text(');
    expect(ART).not.toContain('makeSceneText');
    // 狮身按真实竖轴朝向切帧，不能把平面图转倒。逐帧方向与指针见 cining-lion-turn.test.ts。
    expect(ART).not.toContain('function bakeLion(');
    expect(LION).toContain('CINING_ASSET_KEYS.map.lionTurn');
    expect(LION).toContain('this.lionImage.setFrame(frame)');
    expect(LION).toContain('lionHeading(frame / LION_TURN.framesPerStep)');
    expect(LION).not.toMatch(/(?:this\.(?:container|lionImage)\.setRotation|tweens\.add|scene\.load\.)/);
    // 水流逐段：按对齐数组画亮水线与流动亮段。
    expect(WATERWAY).toContain('if (!this.aligned[i]) continue;');
    expect(WATERWAY).toContain('PUZZLE_COLORS.waterFoam');
  });

  it('表现层尊重减弱动效：转角/升桥/水流分支读 reduced，且静态水线保留', () => {
    expect(WATERWAY).toContain('if (reduced) {');
    expect(WATERWAY).toContain('if (!this.aligned[i]) continue;');
    // 水线主体在 reduced 分支之前画：减弱动效时仍有亮青槽线，只停掉流动短段与涟漪。
    const waterBody = WATERWAY.indexOf('g.lineStyle(7, PUZZLE_COLORS.water, 0.95);');
    const reducedBranch = WATERWAY.indexOf('if (reduced) {', waterBody);
    expect(waterBody).toBeGreaterThan(0);
    expect(reducedBranch).toBeGreaterThan(waterBody);
    expect(WORLD).toContain('return this.ctx.reduced === true;');
    expect(WORLD).toContain('this.reduced');
    expect(WORLD).toContain('rotateTo(rotation.to, rotation.aligned, this.reduced)');
    expect(WORLD).toContain('this.westBridge.raise(this.reduced)');
    expect(WORLD).toContain('this.eastBridge.raise(this.reduced)');
    // 已在转动时切换 reduced 也必须收敛到终值；水路跟随落位，不抢跑。
    expect(LION).toContain('this.turn.rotateTo(direction, aligned, instant)');
    expect(LION).toContain('this.turn.update(dtMs, reduced)');
    expect(WORLD).toContain('this.waterways.syncLions(this.lions)');
  });

  it('world 不重复敌人/钥匙归属逻辑：只读 enemies 判定、只调 startEcho、只读 hasKey', () => {
    expect(WORLD).toContain("this.enemies.disguiseId === 'flower'");
    expect(WORLD).toContain('this.enemies.startEcho()');
    expect(WORLD).not.toContain('state.hasKey =');
    expect(WORLD).not.toContain('state.cleared');
    expect(WORLD).toContain('state.keyDrop ?');
    // 每次状态提交都走 ctx.changed()
    expect(WORLD).toContain('this.ctx.changed()');
  });

  it('机关交互限雾外信息，且不隔墙交互', () => {
    expect(WORLD).toContain('this.ctx.visible.has(key) || this.ctx.explored.has(key)');
    expect(WORLD).toContain('if (!this.isAnchorKnown(id)) return null;');
    expect(WORLD).toContain('if (!this.isTileKnown(target)) return null;');
    expect(WORLD).toContain('if (!hasLineOfSight(this.ctx.room, this.ctx.player.position, anchor)) return null;');
    // 石狮基座是不可走物件格，视野不一定收进来：四邻任一格已知即算眼前机关已知。
    expect(WORLD).toContain('neighbors.some((entry) => this.isTileKnown(entry))');
  });
});
