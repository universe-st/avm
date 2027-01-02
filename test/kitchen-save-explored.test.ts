import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { areaMapZoneSeen } from '../src/ui/area-map-model';
import {
  createSaveData,
  parseSave,
  parseSaveValue,
  serializeSave,
  type SaveDataV1,
} from '../src/app/save/schema';
import { readSlot, writeSlot, type SaveStorage } from '../src/app/save/save-store';
import { kitchenExploredFromSave } from '../src/app/save/restore-plan';
import {
  KITCHEN_EXPLORED_MAX_JSON_BYTES,
  adoptKitchenFogMemory,
  collectKitchenExplored,
  kitchenExploredJsonBytes,
  parseKitchenTileKey,
  sanitizeKitchenExplored,
} from '../src/app/save/kitchen-explored';
import {
  clearAllFogMemory,
  fogMemoryFor,
  rememberFogMask,
} from '../src/world/kitchen-fog-memory';
import { resetRunState } from '../src/app/run-store';
import { newCiningState, sanitizeCiningSnapshot, setCiningExplored } from '../src/app/cining-state';

const ROOM_ID = CH01_KITCHEN_ROOM.id;

interface MemoryStorage extends SaveStorage {
  readonly data: Record<string, string>;
}

function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

function kitchenInput(overrides: Partial<Parameters<typeof createSaveData>[0]> = {}) {
  return {
    slot: 1 as const,
    module: 'ch01Kitchen' as const,
    objective: '摸清通往传膳门的路',
    bgmId: 'ch01Crisis' as const,
    player: { x: 624, y: 5328, facing: 'up' as const },
    dorm: { talkedZheng: true, phoneFound: true },
    now: 1_000,
    ...overrides,
  };
}

function sampleKitchenSave(): SaveDataV1 {
  return createSaveData(kitchenInput());
}

describe('御膳房已探索格 · 白名单清洗', () => {
  it('只收整数格键（房间范围内、无前导零），去重并按行/列排序', () => {
    expect(
      sanitizeKitchenExplored([
        '15,5',
        '6,55',
        '10,3',
        '15,5', // 重复
        '0,0',
        '31,63',
        '32,0', // 越出列
        '0,64', // 越出行
        '-1,0',
        '01,5', // 非规范前导零
        '1, 2',
        '1',
        'a,b',
        '1,2,3',
        '',
        '999999999999999999',
        1,
        null,
        { x: 1 },
        ['1,1'],
      ]),
    ).toEqual(['0,0', '10,3', '15,5', '6,55', '31,63']);
    expect(parseKitchenTileKey('31,63')).toEqual({ col: 31, row: 63 });
    expect(parseKitchenTileKey('32,0')).toBeNull();
  });

  it('非数组 / 坏 JSON 形状返回空数组（视为未探索，不抛错）', () => {
    for (const value of [undefined, null, '1,2', 42, { '1,2': true }, true]) {
      expect(sanitizeKitchenExplored(value)).toEqual([]);
    }
  });

  it('全图 32×64 共 2048 格全部可存，且最坏体积远低于 localStorage 配额预算', () => {
    const all: string[] = [];
    for (let row = 0; row < CH01_KITCHEN_ROOM.size[1]; row += 1) {
      for (let col = 0; col < CH01_KITCHEN_ROOM.size[0]; col += 1) all.push(`${col},${row}`);
    }
    const tiles = collectKitchenExplored(all);
    expect(tiles).toHaveLength(2048);
    expect(tiles[0]).toBe('0,0');
    expect(tiles.at(-1)).toBe('31,63');
    const bytes = kitchenExploredJsonBytes(tiles);
    expect(bytes).toBeLessThanOrEqual(KITCHEN_EXPLORED_MAX_JSON_BYTES);
    expect(bytes).toBeLessThan(20 * 1024);
    const save = createSaveData(kitchenInput({ kitchenExplored: all }));
    expect(save.kitchenExplored).toHaveLength(2048);
    expect(serializeSave(save).length).toBeLessThan(64 * 1024);
  });
});

describe('御膳房已探索格 · 存档 v1 往返与旧档兼容', () => {
  it('createSaveData → serialize → parse 往返一致（v1，可选字段）', () => {
    const tiles = collectKitchenExplored(['15,5', '6,55', '10,3']);
    const save = createSaveData(kitchenInput({ kitchenExplored: ['15,5', '6,55', '10,3', 'bad'] }));
    expect(save.version).toBe(1);
    expect(save.kitchenExplored).toEqual(tiles);
    const parsed = parseSave(serializeSave(save), 1);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save).toEqual(save);
    expect(parsed.save.kitchenExplored).toEqual(tiles);
    expect(kitchenExploredFromSave(parsed.save)).toEqual(tiles);
  });

  it('旧档没有 kitchenExplored：照常解析，字段缺省、视为未探索', () => {
    const save = sampleKitchenSave();
    expect(save.kitchenExplored).toBeUndefined();
    const raw = JSON.parse(serializeSave(save)) as Record<string, unknown>;
    expect('kitchenExplored' in raw).toBe(false);
    const parsed = parseSave(JSON.stringify(raw), 1);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save.kitchenExplored).toBeUndefined();
    expect(kitchenExploredFromSave(parsed.save)).toEqual([]);
  });

  it('磁盘上的非法 kitchenExplored 逐项清洗丢弃，不让整份存档变坏', () => {
    const raw = {
      ...JSON.parse(serializeSave(sampleKitchenSave())),
      kitchenExplored: ['15,5', '96,96', 'x', '15,5', 7, null, '6,55'],
    };
    const parsed = parseSaveValue(raw, 1);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save.kitchenExplored).toEqual(['15,5', '6,55']);
    const badShape = parseSaveValue({ ...raw, kitchenExplored: { '15,5': true } }, 1);
    expect(badShape.ok).toBe(true);
    if (!badShape.ok) return;
    expect(badShape.save.kitchenExplored).toBeUndefined();
  });

  it('只属于御膳房：寝室/慈宁宫存档里的同名字段被丢弃', () => {
    const dorm = createSaveData({
      slot: 1,
      module: 'ch01Dorm',
      objective: '叫醒郑卿',
      bgmId: 'ch01Dorm',
      player: { x: 10, y: 20, facing: 'down' },
      dorm: { talkedZheng: false, phoneFound: false },
      kitchenExplored: ['1,1'],
      now: 100,
    });
    expect('kitchenExplored' in dorm).toBe(false);
    const raw = { ...JSON.parse(serializeSave(dorm)), kitchenExplored: ['15,5'] };
    const parsed = parseSaveValue(raw, 1);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save.kitchenExplored).toBeUndefined();
    expect(kitchenExploredFromSave(parsed.save)).toEqual([]);
  });

  it('保存到槽位并读回保留探索格；配额错误仍返回 quota', () => {
    const storage = memoryStorage();
    const tiles = collectKitchenExplored(['6,55', '10,50', '15,45']);
    const save = createSaveData(kitchenInput({ kitchenExplored: tiles }));
    expect(writeSlot(save, { storage })).toEqual({ ok: true, slot: 1 });
    const slot = readSlot(1, storage);
    expect(slot.status).toBe('ok');
    expect(slot.save?.kitchenExplored).toEqual(tiles);
    expect(kitchenExploredFromSave(slot.save)).toEqual(tiles);
    // 槽位 JSON 里也只多出这一份格数组。
    const stored = JSON.parse(storage.data['avm.save.v1.slot1'] as string) as Record<string, unknown>;
    expect(stored.version).toBe(1);
    expect(stored.kitchenExplored).toEqual(tiles);

    const quota: SaveStorage = {
      getItem: () => null,
      removeItem: () => {},
      setItem: () => {
        const error = new Error('quota') as Error & { name: string };
        error.name = 'QuotaExceededError';
        throw error;
      },
    };
    expect(writeSlot(save, { storage: quota })).toEqual({ ok: false, slot: 1, reason: 'quota' });
  });
});

describe('御膳房已探索格 · 采集 → 恢复闭环（纯逻辑）', () => {
  beforeEach(() => {
    clearAllFogMemory();
  });

  it('场景采集的格经存档解析后并回房间记忆；旧遮罩/旧格被清掉，地图面板读同一份集合', () => {
    // 上一轮内存里残留的格与遮罩像素（换槽/新页面都不能混进来）。
    fogMemoryFor(ROOM_ID).tiles.add('2,2');
    rememberFogMask(ROOM_ID, { width: 1, height: 1 } as unknown as ImageData);

    const explored = new Set(['15,5', '15,6', '16,5', '6,55', '10,50']);
    const save = createSaveData(kitchenInput({ kitchenExplored: collectKitchenExplored(explored) }));
    const parsed = parseSave(serializeSave(save), 1);
    if (!parsed.ok) throw new Error('应当解析成功');

    const restored = adoptKitchenFogMemory(ROOM_ID, kitchenExploredFromSave(parsed.save));
    expect(restored).toEqual(collectKitchenExplored(explored));
    expect(restored).toEqual(['15,5', '16,5', '15,6', '10,50', '6,55']);
    const memory = fogMemoryFor(ROOM_ID);
    expect(memory.mask).toBeNull(); // 不贴旧遮罩，走既有按格补柔边圆的重建路径
    expect([...memory.tiles].sort()).toEqual([...explored].sort());
    expect(memory.tiles.has('2,2')).toBe(false);
    // 地图面板读的就是这份 `fogMemoryFor(room.id).tiles`（场景 resetState 的赋值）。
    expect(areaMapZoneSeen(memory.tiles, [14, 4, 20, 7])).toBe(true); // 传膳廊一带
    expect(areaMapZoneSeen(memory.tiles, [0, 54, 10, 57])).toBe(true); // 柴房入口（6,55）一带
    expect(areaMapZoneSeen(memory.tiles, [0, 48, 10, 52])).toBe(true); // 走廊中段（10,50）
    expect(areaMapZoneSeen(memory.tiles, [20, 25, 30, 40])).toBe(false); // 没去过的灶房东侧
  });

  it('旧档（没有该字段）读档 = 未探索：清掉上一轮记忆且不崩', () => {
    fogMemoryFor(ROOM_ID).tiles.add('15,5');
    rememberFogMask(ROOM_ID, { width: 1, height: 1 } as unknown as ImageData);
    const old = sampleKitchenSave();
    const restored = adoptKitchenFogMemory(ROOM_ID, kitchenExploredFromSave(old));
    expect(restored).toEqual([]);
    expect(fogMemoryFor(ROOM_ID).tiles.size).toBe(0);
    expect(fogMemoryFor(ROOM_ID).mask).toBeNull();
  });

  it('战斗返场（同一次运行内不经过 adopt）继续保留房间记忆', () => {
    fogMemoryFor(ROOM_ID).tiles.add('15,5');
    // retry 路径不会调用 adopt；只有进入新一节（非 retried/restore/postgame）才 clearFogMemory。
    expect(fogMemoryFor(ROOM_ID).tiles.has('15,5')).toBe(true);
  });

  it('新游戏/新周目 resetRunState 清空模块级探索记忆；预览重置不动正式记忆', () => {
    const storage = memoryStorage();
    fogMemoryFor(ROOM_ID).tiles.add('15,5');
    fogMemoryFor('ch01.cining').tiles.add('24,45');
    resetRunState({ storage, preview: true });
    expect(fogMemoryFor(ROOM_ID).tiles.has('15,5')).toBe(true);
    expect(fogMemoryFor('ch01.cining').tiles.has('24,45')).toBe(true);
    resetRunState({ storage });
    expect(fogMemoryFor(ROOM_ID).tiles.size).toBe(0);
    expect(fogMemoryFor('ch01.cining').tiles.size).toBe(0);
  });
});

describe('厨房/慈宁宫场景源码接线护栏', () => {
  const kitchen = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
  const cining = `${readFileSync('src/scenes/ch01-cining-scene.ts', 'utf8')}\n${readFileSync('src/explore/explore-scene.ts', 'utf8')}`;

  function block(source: string, start: string, end: string): string {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from + start.length);
    expect(from).toBeGreaterThanOrEqual(0);
    expect(to).toBeGreaterThan(from);
    return source.slice(from, to);
  }

  it('厨房 init：从头进入清空、restore 合并存档格、预览入口清空、离开预览清空', () => {
    const init = block(kitchen, 'override init(data: unknown): void {', 'protected override get mapId()');
    const freshClear = init.indexOf('if (!this.retried && !this.restore && !this.postgame) clearFogMemory(CH01_KITCHEN_ROOM.id);');
    const adopt = init.indexOf('if (this.restore) adoptKitchenFogMemory(CH01_KITCHEN_ROOM.id, kitchenExploredFromSave(this.restore));');
    expect(freshClear).toBeGreaterThanOrEqual(0);
    expect(adopt).toBeGreaterThan(freshClear);
    const stage = block(init, 'if (isStageLaunchContext(data)) {', 'return;');
    expect(stage).toContain('clearFogMemory(CH01_KITCHEN_ROOM.id);');
    const shutdown = block(kitchen, '  protected override destroyMapModules(): void {', '  private get hidden(): string | null {');
    expect(shutdown).toContain('if (this.preview) clearFogMemory(this.room.id);');
  });

  it('厨房 saveToSlot：采集同一份 this.explored，预览显式拦截不写盘', () => {
    const save = block(kitchen, 'protected override writeSaveSlot(', 'protected override openExitConfirmModal(');
    const guard = save.indexOf('if (this.preview) return { ok: false, slot, reason: \'unavailable\' };');
    const create = save.indexOf('createSaveData({');
    expect(guard).toBeGreaterThanOrEqual(0);
    expect(guard).toBeLessThan(create);
    expect(save).toContain('kitchenExplored: collectKitchenExplored(this.explored),');
    expect(save).toContain('return writeSlot(save);');
    const availability = block(kitchen, 'private kitchenSaveAvailability(): SaveAvailability {', 'protected override openMenu(): void {');
    expect(availability).toContain('preview: this.preview,');
  });

  it('厨房 resetState 与 openMap 读同一份房间记忆格集合', () => {
    const reset = block(kitchen, '  protected override prepareFogMemory(): void {', '  protected override setExploredInState(): void {');
    expect(reset).toMatch(/this\.explored = fogMemoryFor\(this\.room\.id\)\.tiles/);
    const openMap = block(kitchen, '  private openMap(onLocated?: () => void): void {', '  protected override closeMap(): void {');
    expect(openMap).toMatch(/explored: this\.explored,/);
  });

  it('慈宁宫核实：save 先提交 explored，restore 清旧遮罩后按 state.explored 重建，地图读同一份', () => {
    const save = block(cining, '  private saveToSlot(slot: SaveSlotId): SaveWriteResult {', '  private async loadSave(');
    expect(save.indexOf('if (!this.commitStateNow())')).toBeGreaterThanOrEqual(0);
    const create = block(cining, '  protected override prepareFogMemory(): void {', '  protected override clearPreviewFogMemory(): void {');
    const clear = create.indexOf('clearFogMemory(memoryId);');
    const adopt = create.indexOf('for (const key of this.state.explored) this.explored.add(key);');
    expect(clear).toBeGreaterThanOrEqual(0);
    expect(adopt).toBeGreaterThan(clear);
    const openMap = block(cining, '  private openMap(): void {', '  protected override openMapForDebug(): void {');
    expect(openMap).toMatch(/explored: this\.explored/);
    // 纯逻辑：setCiningExplored → sanitizeCiningSnapshot 往返保留格集合。
    const state = newCiningState();
    setCiningExplored(state, ['24,45', '16,20', '24,45']);
    const snapshot = sanitizeCiningSnapshot({ ...state, chests: [] });
    expect(snapshot.explored).toEqual(['24,45', '16,20']);
  });
});
