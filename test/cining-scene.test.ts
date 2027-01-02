import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  CINING_MAP_TILE,
  ciningMapFacingWedge,
  ciningMapMarkers,
  type CiningMapView,
} from '../src/ui/cining-map-model';
import { CINING_MAP_TERRAIN_BLOCKS, ciningAreaMapDrawSpec } from '../src/ui/cining-map';
import {
  CINING_BATTLE_ID,
  applyCiningReturn,
  toCiningBattleLaunch,
} from '../src/scenes/cining-context';
import { newCiningState } from '../src/app/cining-state';
import type { RoomDef } from '../src/map/types';
import { CINING_GATES, CINING_POINTS } from '../src/map/rooms/ch01-cining';

function room(): RoomDef {
  return {
    id: 'ch01.cining',
    chapter: 'ch01',
    title: '慈宁宫',
    size: [8, 8],
    tileSize: 96,
    origin: { x: 0, y: 0 },
    ascii: [
      '########',
      '#......#',
      '#..##..#',
      '#..#=..#',
      '#......#',
      '#..o...#',
      '#......#',
      '########',
    ],
    spawn: { at: [1, 1], facing: 'down' },
    interactables: [],
  };
}

function view(overrides: Partial<CiningMapView> = {}): CiningMapView {
  return {
    room: room(),
    state: newCiningState(),
    explored: new Set<string>(),
    visible: new Set<string>(),
    player: { x: 96 * 1.5, y: 96 * 1.5 },
    facing: 'up',
    ...overrides,
  };
}

describe('慈宁宫屏幕地图：与御膳房同款的贴图预览数据（邮件 uid=271）', () => {
  it('每格 12px：48×72 → 576×864，落在 720 宽设计画面里，390×844 一屏放得下', () => {
    expect(CINING_MAP_TILE).toBe(12);
    expect(48 * CINING_MAP_TILE).toBe(576);
    expect(72 * CINING_MAP_TILE).toBe(864);
    expect(48 * CINING_MAP_TILE).toBeLessThanOrEqual(720);
    expect(72 * CINING_MAP_TILE).toBeLessThanOrEqual(1300);
  });

  it('绘制数据交给公共画布：8 块地形贴图 + 已探索集合 + 分区/标记/玩家朝向', () => {
    expect(CINING_MAP_TERRAIN_BLOCKS).toHaveLength(8);
    const explored = new Set(['1,1', '2,1']);
    const v = view({
      explored,
      visible: new Set(['1,1']),
      gates: { westDoor: [[1, 1]], northArch: [[3, 3]] },
      zones: [{ title: '西花院', rect: [1, 1, 3, 3] }, { title: '北夹道', rect: [5, 5, 7, 7] }],
      lions: [[2, 1]],
      exit: [6, 6],
      facing: 'down',
    });
    const spec = ciningAreaMapDrawSpec(v);
    expect(spec.room).toBe(v.room);
    expect(spec.tile).toBe(CINING_MAP_TILE);
    expect(spec.explored).toBe(explored);
    expect(spec.terrain.blocks).toBe(CINING_MAP_TERRAIN_BLOCKS);
    expect(spec.terrain.blocks).toHaveLength(8);
    expect(spec.zones).toBe(v.zones);
    expect(spec.player).toBe(v.player);
    expect(spec.facingRad).toBeCloseTo(ciningMapFacingWedge('down'));
    // 标记只来自已探索范围内的物件（未探索的北拱门/出口/石狮不出现）。
    expect(spec.markers).toEqual(ciningMapMarkers(v));
    expect(spec.markers?.map((m) => m.kind)).toEqual(['door', 'lion']);
  });
});

describe('慈宁宫屏幕地图：只画已知信息', () => {
  const gates = {
    westDoor: [[2, 3], [2, 4]] as const,
    eastDoor: [[6, 5]] as const,
    westBridge: [[3, 2]] as const,
    eastBridge: [[5, 2]] as const,
    northGate: [[4, 1]] as const,
  };

  it('未探索的门/桥/狮/出口一个都不画', () => {
    const markers = ciningMapMarkers(view({
      gates,
      lions: [[3, 3], [5, 3]],
      exit: [4, 1],
    }));
    expect(markers).toEqual([]);
  });

  it('探索到的门画开/关状态；未去的仍然隐藏', () => {
    const visited = new Set(['2,3', '2,4', '6,5']);
    const markers = ciningMapMarkers(view({
      explored: visited,
      gates,
      lions: [[3, 3]],
      exit: [4, 1],
      state: { ...newCiningState(), westDoor: true },
    }));
    // 每座门只出一个标记（西花门两格 → 一个；东铃门一格 → 一个）。
    expect(markers.filter(m => m.kind === 'door')).toHaveLength(2);
    expect(markers.some(m => m.kind === 'door' && m.col === 2 && m.row === 3 && m.open)).toBe(true);
    expect(markers.some(m => m.kind === 'door' && m.col === 6 && m.open === false)).toBe(true);
    expect(markers.some(m => m.kind === 'bridge')).toBe(false);
    expect(markers.some(m => m.kind === 'lion')).toBe(false);
    expect(markers.some(m => m.kind === 'exit')).toBe(false);
  });

  it('四狮、出口、桥都在探索到后才出现，并反映当前状态', () => {
    const visited = new Set(['3,3', '5,3', '4,1', '3,2']);
    const markers = ciningMapMarkers(view({
      explored: visited,
      gates,
      lions: [[3, 3], [5, 3]],
      exit: [4, 1],
      state: { ...newCiningState(), westBridge: true, northOpen: true, completed: true },
    }));
    expect(markers.filter(m => m.kind === 'lion')).toHaveLength(2);
    expect(markers.every(m => m.kind === 'lion' ? m.open === true : true)).toBe(true);
    expect(markers.some(m => m.kind === 'bridge' && m.open)).toBe(true);
    expect(markers.some(m => m.kind === 'exit' && m.open)).toBe(true);
  });

  it('多格桥/双闩/拱门各只出一个标记（按实际物件，不按格）', () => {
    const rect = (c0: number, r0: number, cols: number, rows: number) => {
      const cells: [number, number][] = [];
      for (let r = r0; r < r0 + rows; r += 1) for (let c = c0; c < c0 + cols; c += 1) cells.push([c, r]);
      return cells;
    };
    const fullGates = {
      westDoor: rect(11, 47, 3, 1),
      eastDoor: rect(35, 47, 3, 1),
      westBridge: rect(16, 42, 7, 3),
      eastBridge: rect(26, 42, 7, 3),
      northGate: rect(23, 36, 3, 3),
      northArch: rect(23, 14, 3, 1),
    };
    const all = new Set<string>();
    for (const cells of Object.values(fullGates)) for (const [c, r] of cells) all.add(`${c},${r}`);
    for (const [c, r] of [[20, 19], [28, 19], [28, 27], [20, 27], [28, 5]] as const) all.add(`${c},${r}`);
    const solved = { ...newCiningState(), westDoor: true, eastDoor: true, westBridge: true, eastBridge: true, northOpen: true, completed: true, lions: [1, 2, 3, 0] };
    const markers = ciningMapMarkers(view({ explored: all, gates: fullGates, lions: [[20, 19], [28, 19], [28, 27], [20, 27]], exit: [28, 5], state: solved }));
    expect(markers.filter(m => m.kind === 'door')).toHaveLength(3); // 西花门 + 东铃门 + 北拱门
    expect(markers.filter(m => m.kind === 'bridge')).toHaveLength(3); // 西半桥 + 东半桥 + 双闩
    expect(markers.filter(m => m.kind === 'lion')).toHaveLength(4);
    expect(markers.filter(m => m.kind === 'exit')).toHaveLength(1);
    expect(markers).toHaveLength(11);
    // 桥的标记落在这组格的包围盒中心（西桥 7×3 → 19,43）
    expect(markers.find(m => m.kind === 'bridge' && m.col === 19 && m.row === 43)?.open).toBe(true);
    expect(markers.find(m => m.kind === 'bridge' && m.col === 29 && m.row === 43)?.open).toBe(true);

    // 只探索到桥的一角：仍只出一个标记，不冒出一排；完全没探索则不画
    const corner = ciningMapMarkers(view({ explored: new Set(['16,42']), gates: fullGates, state: solved }));
    expect(corner).toHaveLength(1);
    expect(corner[0]).toMatchObject({ kind: 'bridge', col: 19, row: 43 });
    expect(ciningMapMarkers(view({ gates: fullGates, state: solved }))).toEqual([]);
  });

  it('真实 C1 闸格全开只出 11 个物件标记（不再是 65 个逐格牌）', () => {
    const all = new Set<string>();
    for (const cells of Object.values(CINING_GATES)) for (const [c, r] of cells) all.add(`${c},${r}`);
    for (const [c, r] of CINING_POINTS.lions) all.add(`${c},${r}`);
    all.add(`${CINING_POINTS.exit[0]},${CINING_POINTS.exit[1]}`);
    const solved = { ...newCiningState(), westDoor: true, eastDoor: true, westBridge: true, eastBridge: true, northOpen: true, completed: true, lions: [1, 2, 3, 0] };
    const markers = ciningMapMarkers(view({
      explored: all, gates: CINING_GATES, lions: CINING_POINTS.lions, exit: CINING_POINTS.exit, state: solved,
    }));
    expect(markers).toHaveLength(11);
    expect(markers.filter(m => m.kind === 'door')).toHaveLength(3);
    expect(markers.filter(m => m.kind === 'bridge')).toHaveLength(3);
    // 全未探索：一个都不画
    expect(ciningMapMarkers(view({ gates: CINING_GATES, lions: CINING_POINTS.lions, exit: CINING_POINTS.exit, state: solved }))).toEqual([]);
  });

  it('八个朝向各有一个扇形角度（不会全指北）', () => {
    const facings = ['up', 'upRight', 'right', 'downRight', 'down', 'downLeft', 'left', 'upLeft'] as const;
    const angles = facings.map(ciningMapFacingWedge);
    expect(new Set(angles).size).toBe(8);
    expect(ciningMapFacingWedge('up')).toBeCloseTo(-Math.PI / 2);
    expect(ciningMapFacingWedge('down')).toBeCloseTo(Math.PI / 2);
    expect(ciningMapFacingWedge('right')).toBe(0);
    expect(ciningMapFacingWedge('left')).toBeCloseTo(Math.PI);
  });
});

describe('战斗往返契约（场景 ↔ C3）', () => {
  it('请求补成完整 launch：encounterId / returnTo / resumeAt / preview / seed', () => {
    const launch = toCiningBattleLaunch({
      chasers: 2,
      kinds: ['eunuch', 'guard'],
      initiative: 'party',
      chase: false,
      keyHolder: true,
      clearedIds: ['key', 'flower'],
      point: { x: 10, y: 20, heading: -1.2 },
    }, { preview: false, seed: 7 });
    expect(launch.encounterId).toBe(CINING_BATTLE_ID);
    expect(launch.encounterId).toBe('battle.ch01.cining');
    expect(launch.returnTo).toBe('cining');
    expect(launch.resumeAt).toBe('explore');
    expect(launch.preview).toBe(false);
    expect(launch.seed).toBe(7);
    expect(launch.encounter.chasers).toBe(2);
    expect(launch.encounter.kinds).toEqual(['eunuch', 'guard']);
    expect(launch.encounter.initiative).toBe('party');
    expect(launch.encounter.keyHolder).toBe(true);
    expect(launch.encounter.clearedIds).toEqual(['key', 'flower']);
    expect(launch.point).toEqual({ x: 10, y: 20, heading: -1.2 });
  });

  it('预览启动保留 preview 标记，未传入敌人类型和清除名单时留空', () => {
    const launch = toCiningBattleLaunch({ chasers: 1 }, { preview: true, seed: 1 });
    expect(launch.preview).toBe(true);
    expect(launch.encounter.kinds).toBeUndefined();
    expect(launch.encounter.clearedIds).toBeUndefined();
  });

  it('胜利：cleared 累加去重，keyEarned 只在这里置钥匙并清地面掉落', () => {
    const state = { ...newCiningState(), cleared: ['flower'], keyDrop: { x: 1, y: 2 } };
    const result = applyCiningReturn(state, {
      retry: 'explore', victory: true, cleared: ['key', 'key', '', 'flower', 'guard'], keyEarned: true,
    });
    expect(state.cleared).toEqual(['flower', 'key', 'guard']);
    expect(state.hasKey).toBe(true);
    expect(state.keyDrop).toBeNull();
    expect(result.cleared).toEqual(['key', 'flower', 'guard']);
    expect(result.keyEarned).toBe(true);
  });

  it('失败：一只都不清、钥匙不动、机关/箱子状态原样保留', () => {
    const before = {
      ...newCiningState(),
      westDoor: true, eastDoor: true, westBridge: true, cleared: ['flower'],
      lions: [1, 2, 3, 0], keyDrop: { x: 5, y: 6 },
    };
    const state = { ...before, lions: [...before.lions], cleared: [...before.cleared] };
    const result = applyCiningReturn(state, {
      retry: 'explore', victory: false, cleared: ['key'], keyEarned: true,
    });
    expect(result.cleared).toEqual([]);
    expect(result.keyEarned).toBe(false);
    expect(state.cleared).toEqual(['flower']);
    expect(state.hasKey).toBe(false);
    expect(state.keyDrop).toEqual({ x: 5, y: 6 });
    expect(state.westDoor).toBe(true);
    expect(state.lions).toEqual([1, 2, 3, 0]);
  });

  it('胜利但 keyEarned=false（只赢了增援/同型怪）不登记钥匙', () => {
    const state = newCiningState();
    const result = applyCiningReturn(state, {
      retry: 'explore', victory: true, cleared: ['guard2'], keyEarned: false,
    });
    expect(state.hasKey).toBe(false);
    expect(result.keyEarned).toBe(false);
    expect(state.cleared).toEqual(['guard2']);
  });

  it('预览返场 cleared 为空/keyEarned=false 时状态不变（写盘由 FieldBag preview 挡住）', () => {
    const state = newCiningState();
    applyCiningReturn(state, { retry: 'explore', victory: true, cleared: [], keyEarned: false, preview: true });
    expect(state.cleared).toEqual([]);
    expect(state.hasKey).toBe(false);
  });
});

describe('慈宁宫探索场景：源码级接线护栏', () => {
  const SCENE_SOURCE = readFileSync(resolve(process.cwd(), 'src/scenes/ch01-cining-scene.ts'), 'utf8');
  const BASE_SOURCE = readFileSync(resolve(process.cwd(), 'src/explore/explore-scene.ts'), 'utf8');
  // 公共 plumbing 已迁入 ExploreScene；护栏跨两份源码断言，类专属钩子仍锁定在 cining 场景文件。
  const SOURCE = `${SCENE_SOURCE}\n${BASE_SOURCE}`;

  function block(start: string, end: string): string {
    const at = SOURCE.indexOf(start);
    expect(at, `找不到：${start}`).toBeGreaterThanOrEqual(0);
    const to = SOURCE.indexOf(end, at + start.length);
    expect(to, `找不到：${end}`).toBeGreaterThan(at);
    return SOURCE.slice(at, to);
  }

  it('场景 key 与导出类名', () => {
    expect(SCENE_SOURCE).toMatch(/export class Ch01CiningScene extends ExploreScene/);
    expect(SCENE_SOURCE).toMatch(/super\(SCENE_KEYS\.ch01Cining\)/);
  });

  it('不直接切场景、不 this.load、不读 window.innerWidth', () => {
    expect(SOURCE).not.toMatch(/this\.load\./);
    expect(SOURCE).not.toMatch(/game\.scene\.(start|stop)/);
    expect(SOURCE).not.toMatch(/this\.scene\.start\(/);
    expect(SOURCE).not.toMatch(/window\.innerWidth/);
    expect(SOURCE).not.toMatch(/Math\.random\(/);
    expect(SOURCE).toContain("enterModule(this, 'battleCining'");
  });

  it('init() 每次进入复位一次性闩（warp / 返场 / 预览 / 模态）', () => {
    const init = block('  init(data: unknown): void {', '  override create(): void {');
    for (const line of [
      'this.warping = false',
      'this.warp = null',
      'this.pendingBattle = null',
      'this.expelling = false',
      'this.areaMapCtl?.destroy()',
      'this.areaMapCtl = null',
      'this.menuModal = null',
      'this.exitModal = null',
      'this.ready = false',
      'this.returnData = null',
      'this.restore = null',
      'this.preview = false',
    ]) {
      expect(init, `init 缺复位：${line}`).toContain(line);
    }
  });

  it('init() 吃四种进入方式：舞台预览 / preview / 读档 / 战斗返场', () => {
    const init = block('  init(data: unknown): void {', '  override create(): void {');
    expect(init).toMatch(/isStageLaunchContext\(data\)/);
    expect(init).toMatch(/this\.restore = readRestorePayload\(data\)/);
    expect(init).toMatch(/this\.returnData = this\.readReturnPayload\(data\)/);
    expect(SCENE_SOURCE).toMatch(/return readCiningReturnPayload\(data\)/);
    expect(init).toMatch(/data\.preview === true/);
    // spot 只在舞台预览里读。
    expect(init).toMatch(/stageParam\(context, 'spot'\)/);
  });

  it('状态唯一来源：create 缓存 bag.cining()，changed() 走 refreshRoom → fog.rebuild → 提交', () => {
    const initState = block('  protected override initMapState(): void {', '  protected override afterStateLoaded(): void {');
    expect(initState).toMatch(/this\.state = carried \?\? this\.bag\.cining\(\)/);
    expect(initState).toMatch(/this\.bag\.adoptCiningCarry\(this\.carry\)/);
    const room = block('  protected override createRoom(): RoomDef {', '  protected override prepareFogMemory(): void {');
    expect(room).toMatch(/return ciningRoom\(this\.state\)/);
    expect(SOURCE).toMatch(/this\.room = this\.createRoom\(\)/);
    const changed = block('  protected changed(): void {', '  private refreshRoom(): boolean {');
    expect(changed).toMatch(/const geometryChanged = this\.refreshRoom\(\)/);
    expect(changed).toMatch(/if \(geometryChanged\) \{\s*if \(this\.fog\) this\.fog\.rebuild\(this\.room\)/);
    expect(changed).toMatch(/this\.commitStateNow\(\)/);
    // 开箱等不改几何的状态变更：不重建房间/白雾，也不强制重算视野
    const afterGeometry = changed.slice(changed.indexOf('    this.commitStateNow();\n    if (this.ready) this.syncMarkersAndBar();'));
    expect(afterGeometry).not.toMatch(/this\.fog\.rebuild|this\.updateVision/);
    const refresh = block('  private refreshRoom(): boolean {', '  /** 把当前状态（含探索格）写回周目；失败只提示，不回滚内存状态。 */');
    expect(refresh).toMatch(/private refreshRoom\(\): boolean/);
    expect(refresh).toMatch(/next\.ascii\.every\(\(line, index\) => line === this\.room\.ascii\[index\]\)/);
    expect(refresh).toMatch(/if \(same\) return false;/);
    expect(refresh).toMatch(/this\.ctx\.room = next;\s*return true;/);
    const commit = block('  protected commitStateNow(): boolean {', '  private flushExploreSave(): void {');
    expect(commit).toMatch(/this\.setExploredInState\(\)/);
    expect(commit).toMatch(/this\.persistState\(\)/);
    expect(commit).toMatch(/进度保存失败/);
    expect(commit).not.toMatch(/this\.state = /);
    const setExplored = block('  protected override setExploredInState(): void {', '  protected override persistState(): boolean {');
    expect(setExplored).toMatch(/setCiningExplored\(this\.state, this\.explored\)/);
    const persist = block('  protected override persistState(): boolean {', '  protected override saveExploreCheckpoint(): void {');
    expect(persist).toMatch(/this\.bag\.saveCining\(this\.state\)/);
  });

  it('交互优先级：机关 > 地面拾取 > 宝箱；只在按下时 run()', () => {
    const pick = block('  protected override pickAction()', '  protected updateNear(): void {');
    const puzzleAt = pick.indexOf('this.puzzles?.action()');
    const pickupAt = pick.indexOf('this.enemies?.pickup()');
    const chestAt = pick.indexOf('this.chests?.action()');
    expect(puzzleAt).toBeGreaterThanOrEqual(0);
    expect(pickupAt).toBeGreaterThan(puzzleAt);
    expect(chestAt).toBeGreaterThan(pickupAt);
    const interact = block('  protected interact(): void {', '  protected attack(): void {');
    expect(interact).toMatch(/picked\.action\.run\(\)/);
    expect(interact).toMatch(/this\.hardPaused\(\)/);
  });

  it('键鼠与触屏：WASD/方向键/R 跑、Shift 切换潜行、E 交互、K 攻击、摇杆', () => {
    expect(SOURCE).toMatch(/keyboard\.addKeys\('W,A,S,D,UP,DOWN,LEFT,RIGHT,R'\)/);
    expect(SOURCE).toMatch(/new VirtualJoystick\(/);
    expect(SOURCE).toMatch(/keydown-E/);
    expect(SOURCE).toMatch(/keydown-\$\{BACKSTAB_KEY\}/);
    expect(SOURCE).toMatch(/keydown-SHIFT/);
    expect(SOURCE).toMatch(/keydown-SPACE/);
    expect(SOURCE).toMatch(/keydown-ENTER/);
    expect(SOURCE).toMatch(/kitchenMovement\(/);
    expect(SOURCE).toMatch(/canStartSneak\(/);
    expect(SOURCE).toMatch(/canKeepSneak\(/);
    expect(SOURCE).toMatch(/player\??\.setCrouch\(on\)/);
  });

  it('视野与白雾同源：castVisionPolygon + tilesInPolygon 的结果原样喂给 fog.update', () => {
    const vision = block('  protected updateVision(', '  // ------------------------------------------------------------------ 交互 / 攻击');
    expect(vision).toMatch(/castVisionPolygon\(/);
    expect(vision).toMatch(/tilesInPolygon\(/);
    expect(vision).toMatch(/this\.fog\?\.update\(\{/);
    expect(vision).toMatch(/polygon,/);
    expect(vision).toMatch(/visible: this\.visible/);
    expect(vision).toMatch(/explored: this\.explored/);
    // 探索格只增不减。
    expect(vision).not.toMatch(/this\.explored\.delete\(/);
  });

  it('回归 273：updateVision 把脚下环境光圈（tilesInAmbient）同样并入 explored，不只 tilesInPolygon 视锥', () => {
    expect(SOURCE).toMatch(/import \{[^}]*\btilesInAmbient\b[^}]*\} from '\.\.\/map\/core\/vision'/);
    const vision = block('  protected updateVision(', '  // ------------------------------------------------------------------ 交互 / 攻击');
    expect(vision).toMatch(/tilesInAmbient\(this\.room, this\.player\.position, polygon\.ambient\?\.radius \?\? 0\)/);
    // 环境光格并入 explored（只增不减），不进 visible（敌人/宝箱的视锥判定口径不动）。
    expect(vision).toMatch(/for \(const key of ambientTiles\) \{\s*if \(!this\.explored\.has\(key\)\) \{\s*this\.explored\.add\(key\);\s*added = true;/);
    const ambientLoop = vision.slice(
      vision.indexOf('for (const key of ambientTiles) {'),
      vision.indexOf('if (visibleChanged) this.ctx.visionRevision'),
    );
    expect(ambientLoop).not.toContain('this.visible.add');
  });

  it('暂停/模态：世界更新与输入都用同一套 hardPaused()', () => {
    const hard = block('  protected hardPaused(): boolean {', '  // ------------------------------------------------------------------ 移动 / 视野');
    expect(hard).toMatch(/this\.warping/);
    expect(hard).toMatch(/this\.mapOpen/);
    expect(hard).toMatch(/this\.menuModal\?\.open === true/);
    expect(hard).toMatch(/this\.exitModal\?\.open === true/);
    expect(hard).toMatch(/this\.pendingBattle !== null/);
    expect(hard).toMatch(/this\.expelling/);
    const update = block('  override update(_time: number, delta: number): void {', '  // ------------------------------------------------------------------ 上下文回调');
    expect(update).toMatch(/if \(this\.hardPaused\(\)\)/);
    expect(update).toMatch(/return;/);
  });

  it('转场隐藏 HUD 与原生屏幕层，失败回滚控制；进战前落盘', () => {
    const warp = block('  private enterBattleWithWarp(', '  protected setJoystickVisible(');
    expect(warp).toMatch(/playDreamWarp\(this, \{/);
    expect(warp).toMatch(/reduced: this\.reduced/);
    expect(warp).toMatch(/this\.page\?\.setVisible\(false\)/);
    expect(warp).toMatch(/this\.questMarkers\?\.hide\(\)/);
    expect(warp).toMatch(/this\.setJoystickVisible\(false\)/);
    expect(warp).toMatch(/this\.setJoystickVisible\(true\)/);
    const request = block('  protected requestBattle(', '  protected hardPaused(): boolean {');
    expect(request).toMatch(/this\.commitStateNow\(\)/);
    const launch = block('  protected override createBattleLaunch(', '  protected override enterBattleScene(');
    expect(launch).toMatch(/toCiningBattleLaunch\(request, \{/);
    expect(launch).toMatch(/seed: this\.resolveEncounterSeed\(request\)/);
  });

  it('返场：applyCiningReturn 归约 + 落遇敌点 + resumeAfterReturn 宽限', () => {
    const apply = block('  protected override applyEntryPosition(): void {', '  protected override resolvePreviewSpot(');
    expect(apply).toMatch(/applyCiningReturn\(this\.state, ret\)/);
    expect(apply).toMatch(/resumeAfterReturn\(/);
    expect(apply).toMatch(/ret\.point/);
    expect(apply).toMatch(/facingFromVector\(Math\.cos\(heading\), Math\.sin\(heading\), 'up'\)/);
  });

  it('SHUTDOWN 逆序销毁全部模块并摘掉键盘/指针监听', () => {
    const shut = block('  private onShutdown(): void {', '  // ------------------------------------------------------------------ DEV / 预览验收');
    const destroy = block('  protected override destroyMapModules(): void {', '  // ------------------------------------------------------------------ ExploreScene 钩子：移动/世界');
    const order = ['this.chests?.destroy()', 'this.puzzles?.destroy()', 'this.enemies?.destroy()', 'this.fog?.destroy()', 'this.garden?.destroy()'];
    let last = -1;
    for (const line of order) {
      const at = destroy.indexOf(line);
      expect(at, `destroyMapModules 缺 ${line}`).toBeGreaterThan(last);
      last = at;
    }
    expect(shut).toContain('this.destroyMapModules();');
    expect(shut).toMatch(/keyboard\.off\('keydown-E'/);
    expect(shut).toMatch(/this\.joystick\?\.destroy\(\)/);
    expect(shut).toMatch(/this\.warp\?\.destroy\(\)/);
    expect(shut).toMatch(/delete \(window as unknown as Record<string, unknown>\)\[this\.debugGlobalName\]/);
    expect(SCENE_SOURCE).toContain("return '__avmCining';");
  });

  it('作弊接口只在 DEV 且只在预览暴露；生产快照只读', () => {
    const hook = block('  private installDebugHook(): void {', '/** 供类型检查/测试确认的通用常量重导。 */');
    expect(hook).toMatch(/if \(!import\.meta\.env\.DEV\) return;/);
    expect(hook).toMatch(/this\.preview\s*\n?\s*\? \{/);
    expect(hook).toMatch(/teleport:/);
    // teleportTo 本身也拒绝非预览/非 debug 调用。
    const teleport = block('  protected teleportTo(', '  /** 调试钩子里的 openMap 动作（地图可覆盖）。 */');
    expect(teleport).toMatch(/if \(!this\.preview && !this\.debug\) return;/);
  });

  it('进入自由探索写检查点 cining.explore（预览不落盘）', () => {
    expect(SOURCE).toMatch(/import \{ saveProgress \} from '\.\.\/app\/progress'/);
    const create = block('  override create(): void {', '  private createPlayer(): void {');
    expect(create).toMatch(/this\.ready = true/);
    expect(create).toMatch(/this\.saveExploreCheckpoint\(\)/);
    const checkpoint = block('  protected override saveExploreCheckpoint(): void {', '  protected override onExploreReady(): void {');
    expect(checkpoint).toMatch(/saveProgress\('cining\.explore', \{ preview: this\.preview \}\)/);
  });

  it('pendingBattle 在 hardPaused 早退之前消费（主动攻击进战不死锁）', () => {
    const update = block('  override update(_time: number, delta: number): void {', '  // ------------------------------------------------------------------ 上下文回调');
    const consume = update.indexOf('if (this.pendingBattle && !this.warping)');
    const paused = update.indexOf('if (this.hardPaused())');
    expect(consume).toBeGreaterThanOrEqual(0);
    expect(paused).toBeGreaterThan(consume);
    // 至少两处消费：帧间（K/按钮）+ 帧内（enemies.update 后被追上）
    expect(update.split('this.pendingBattle = null').length - 1).toBeGreaterThanOrEqual(2);
  });

  it('返场用 carry 单一契约：先 adoptCiningCarry 再 applyCiningReturn，无第二套预览会话补偿', () => {
    const initState = block('  protected override initMapState(): void {', '  protected override afterStateLoaded(): void {');
    const adopt = initState.indexOf('this.bag.adoptCiningCarry(this.carry)');
    const stateRead = initState.indexOf('this.state = carried ?? this.bag.cining()');
    expect(adopt).toBeGreaterThanOrEqual(0);
    expect(stateRead).toBeGreaterThan(adopt);
    const apply = block('  protected override applyEntryPosition(): void {', '  protected override resolvePreviewSpot(');
    expect(apply).toMatch(/applyCiningReturn\(this\.state, ret\)/);
    expect(SOURCE).not.toMatch(/pendingVictory|previewSessions|CINING_PREVIEW_SESSION_KEY/);
    // 读档（restore）必须清旧遮罩，换槽不混记忆
    const fog = block('  protected override prepareFogMemory(): void {', '  protected override clearPreviewFogMemory(): void {');
    expect(fog).toMatch(/this\.freshEntry \|\| this\.preview \|\| this\.restore !== null\) clearFogMemory\(memoryId\)/);
    // 不再播厨房室内环境循环
    expect(SOURCE).not.toMatch(/audio\.ambience/);
    expect(SOURCE).toContain('CH01_KITCHEN_ASSET_KEYS.audio.stepA');
  });

  it('地图走公共 AreaMapController + ciningAreaMapDrawSpec，不再自己画 canvas', () => {
    const open = block('  private openMap(): void {', '  protected override openMapForDebug(): void {');
    expect(open).toContain('this.areaMap().open({');
    expect(open).toContain('textureKey: CINING_MAP_TEXTURE_KEY');
    expect(open).toContain('signature: ciningMapSignature(view)');
    expect(open).toContain('draw: ciningAreaMapDrawSpec(view)');
    expect(open).toMatch(/room: this\.room/);
    expect(open).toMatch(/explored: this\.explored/);
    expect(open).toMatch(/visible: this\.visible/);
    expect(open).not.toMatch(/createCanvas|drawImage|drawCiningMap|new CiningMapOverlay/);
    const adapter = readFileSync(resolve(process.cwd(), 'src/ui/cining-map.ts'), 'utf8');
    expect(adapter).not.toMatch(/createCanvas|drawImage|getContext\(/);
    expect(adapter).not.toMatch(/img\.map\.ch01\.kitchen|kitchen\.webp/);
  });

  it('菜单存读档：module=ch01Cining、存档前 commit、预览走 preview 标记', () => {
    const menu = block('  protected openMenu(): void {', '  private saveToSlot(');
    expect(menu).toMatch(/this\.commitStateNow\(\)/);
    expect(menu).toMatch(/preview: this\.preview/);
    expect(menu).toMatch(/sceneLabel: this\.locationLabel/);
    expect(SCENE_SOURCE).toContain("return '慈宁宫';");
    expect(menu).toMatch(/onSave: \(slot\) => this\.saveToSlot\(slot\)/);
    expect(menu).toMatch(/onLoad: \(save\) =>/);
    const save = block('  private saveToSlot(', '  private async loadSave(');
    expect(SOURCE).toMatch(/import \{ saveCiningSlot \} from '\.\.\/app\/save\/cining-save'/);
    expect(save).toMatch(/player\.position\.x - this\.room\.origin\.x/);
    expect(save).toMatch(/run: this\.bag\.read\(\)/);
    const write = block('  protected override writeSaveSlot(', '  // ------------------------------------------------------------------ 地图');
    expect(write).toMatch(/return saveCiningSlot\(\{/);
    // 不再在场景里手拼 createSaveData/writeSlot
    expect(save).not.toMatch(/createSaveData|writeSlot/);
    const availability = block('  private saveAvailability(): SaveAvailability {', '  protected openMenu(): void {');
    expect(availability).toMatch(/module: this\.saveModule/);
    expect(SCENE_SOURCE).toContain("return 'ch01Cining';");
    expect(availability).toMatch(/phase: 'explore'/);
  });
});
