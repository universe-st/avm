import type { BattleAction, BattleSetup, BattleState, SlotId } from '../types';
import {
  applyBattleAction,
  createBattle,
  isSlotOccupied,
  livingEnemies,
  startNextTurn,
} from './battle';
import { isAdjacentSlot, pointDistance, shortestStepToward } from './slots';
import { hashSeed } from '../../dev/random';

/**
 * 舞台预览用的「把战斗推进到某个画面」。
 *
 * 和真实流程共用同一个 reducer，所以预览里看到的意图/站位/HP 都是真算出来的，
 * 不是摆拍。预览模式本身不写存档（由场景负责）。
 */
export type BattlePreviewPhase = 'opening' | 'mid' | 'victory' | 'defeat' | 'extract';

export function buildPreviewState(
  setup: BattleSetup,
  phase: BattlePreviewPhase,
  seed = 1,
): BattleState {
  if (phase === 'opening') return createBattle(setup, seed);
  if (phase === 'extract') {
    return setup.extraction ? drive(setup, seed, () => ({ kind: 'guard' })) : createBattle(setup, seed);
  }

  if (phase === 'mid') {
    if (setup.party[0]!.skills.length === 0) return driveToPlayerTurn(setup, seed);
    // 御膳房/沙盒：把玩家放到右侧、中心怪转向左，直接展示“背后一刀 + 双怪目标”。
    const atRight = withPartySlot(setup, 'right');
    let state = createBattle(atRight, seed);
    state = {
      ...state,
      enemies: state.enemies.map((enemy, index) =>
        index === 0 ? { ...enemy, facing: 'left' as const } : enemy,
      ),
    };
    return startNextTurn(state, atRight).state;
  }

  if (phase === 'victory') {
    if (setup.party[0]!.skills.length === 0) {
      // 第一场没有「解」，不可能赢；预览回退到中局，别给一个假胜利。
      return driveToPlayerTurn(setup, seed);
    }
    return drive(setup, seed, (state) => previewCombatAction(state, setup));
  }

  {
    /**
     * defeat 预览也只走真实 reducer 推演。偏门突围战的防御推演会先进入 `retreat`
     * （牵制满后撤退，不是战败），此时不能把「非战败终态」当成失败去播死亡/失败卡；
     * 回退到重算的 mid（与场景侧 phaseParam 回退同口径）。
     */
    const driven = drive(setup, seed, () => ({ kind: 'guard' }));
    if (driven.phase === 'defeat') return driven;
    return buildPreviewState(setup, 'mid', seed);
  }
}

// ------------------------------------------------------------------ 御膳房正式遭遇种子（纯逻辑）

/** 一场御膳房正式遭遇的稳定种子记录（持久化在 `run.maps.kitchen`）。 */
export interface KitchenEncounterSeedRecord {
  /** 首次遇到该 source 时分配的递增序号（不同遭遇不同）。 */
  readonly serial: number;
  /** 稳定 encounter source（敌人 id + 进入方式 + 先手 + 追击数）。 */
  readonly source: string;
  /** 由 chestSeed + serial + source 派生的确定性 seed。 */
  readonly seed: number;
}

/** `run.maps.kitchen` 里的遭遇 seed 持久化状态。 */
export interface KitchenEncounterSeedState {
  readonly nextSerial: number;
  readonly encounters: Readonly<Record<string, KitchenEncounterSeedRecord>>;
}

export interface KitchenEncounterSeedSource {
  readonly clearedId?: string;
  readonly chasers: number;
  readonly initiative?: 'party' | 'enemy' | null;
  readonly chase?: boolean;
}

const KITCHEN_ENCOUNTER_SOURCE_MAX = 160;
const KITCHEN_ENCOUNTER_MAX_RECORDS = 64;
const UINT32_MAX = 0xffffffff;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeSerial(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const serial = Math.floor(value);
  if (serial < 1) return null;
  return Math.min(UINT32_MAX, serial);
}

function sanitizeSeed(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.floor(value) >>> 0;
}

/**
 * 稳定 encounter source：同一敌人 + 同一进入方式/先手/追击数 → 同一 source。
 * 同 source 重放（战败重来 / 读档后再次触发 / 战斗场景重开）拿到同一条记录与同一个 seed；
 * 不同敌人或不同遭遇构成则是不同 source，分配新 serial 与新 seed。
 */
export function kitchenEncounterSourceKey(options: KitchenEncounterSeedSource): string {
  const id =
    typeof options.clearedId === 'string' && options.clearedId.trim() !== ''
      ? options.clearedId.trim()
      : 'unknown';
  const mode = options.chase === true ? 'chase' : 'direct';
  const initiative = options.initiative ?? 'normal';
  const chasers = Number.isFinite(options.chasers) ? Math.max(1, Math.floor(options.chasers)) : 1;
  return `${id}|${mode}|${initiative}|${chasers}`;
}

/** 从 `run.maps.kitchen` 的原始值规整出遭遇 seed 状态（坏数据回默认起点）。 */
export function readKitchenEncounterSeedState(raw: unknown): KitchenEncounterSeedState {
  if (!isRecord(raw)) return { nextSerial: 1, encounters: {} };
  const encounters: Record<string, KitchenEncounterSeedRecord> = {};
  const rawEncounters = raw.encounters;
  if (isRecord(rawEncounters)) {
    for (const [key, value] of Object.entries(rawEncounters)) {
      if (Object.keys(encounters).length >= KITCHEN_ENCOUNTER_MAX_RECORDS) break;
      if (FORBIDDEN_KEYS.has(key) || !isRecord(value)) continue;
      const serial = sanitizeSerial(value.serial);
      const seed = sanitizeSeed(value.seed);
      const source = typeof value.source === 'string' && value.source === key ? value.source : null;
      if (serial === null || seed === null || source === null) continue;
      if (source.length === 0 || source.length > KITCHEN_ENCOUNTER_SOURCE_MAX) continue;
      encounters[source] = { serial, source, seed };
    }
  }
  const maxSerial = Object.values(encounters).reduce((max, entry) => Math.max(max, entry.serial), 0);
  const rawNext = sanitizeSerial(raw.nextSerial);
  const nextSerial = Math.min(
    UINT32_MAX,
    Math.max(maxSerial + 1, rawNext ?? maxSerial + 1),
  );
  return { nextSerial, encounters };
}

/** 确定性 seed 派生：同 chestSeed + serial + source 恒等；不同 source/serial 高概率不同。 */
export function deriveKitchenEncounterSeed(chestSeed: number, serial: number, source: string): number {
  const base = (Number.isFinite(chestSeed) ? Math.floor(chestSeed) : 0) >>> 0;
  const seq = Math.max(1, Math.min(UINT32_MAX, Number.isFinite(serial) ? Math.floor(serial) : 1));
  const mixed = (base ^ Math.imul(seq, 0x9e3779b1) ^ hashSeed(`kitchen.encounter:${source}`)) >>> 0;
  const seed = hashSeed(`kitchen.seed:${mixed}:${seq}:${source}`) >>> 0;
  return seed === 0 ? 0x9e3779b1 : seed;
}

/**
 * 解析一段正式遭遇的 seed：已有同 source 记录直接复用（稳定重放）；否则分配下一个 serial
 * 并持久化到调用方传回的 state（调用方把它写进 `run.maps.kitchen`）。
 */
export function resolveKitchenEncounterSeed(
  raw: unknown,
  options: { readonly chestSeed?: number; readonly source: string },
): {
  readonly record: KitchenEncounterSeedRecord;
  readonly state: KitchenEncounterSeedState;
  readonly changed: boolean;
} {
  const state = readKitchenEncounterSeedState(raw);
  const trimmed = options.source.trim();
  const source = (trimmed === '' ? 'unknown' : trimmed).slice(0, KITCHEN_ENCOUNTER_SOURCE_MAX);
  const existing = state.encounters[source];
  if (existing) return { record: existing, state, changed: false };
  const serial = state.nextSerial;
  const record: KitchenEncounterSeedRecord = {
    serial,
    source,
    seed: deriveKitchenEncounterSeed(options.chestSeed ?? 0, serial, source),
  };
  const encounters: Record<string, KitchenEncounterSeedRecord> = { ...state.encounters, [source]: record };
  const keys = Object.keys(encounters);
  if (keys.length > KITCHEN_ENCOUNTER_MAX_RECORDS) {
    for (const key of keys.slice(0, keys.length - KITCHEN_ENCOUNTER_MAX_RECORDS)) delete encounters[key];
  }
  return {
    record,
    state: {
      nextSerial: serial >= UINT32_MAX ? UINT32_MAX : serial + 1,
      encounters,
    },
    changed: true,
  };
}

function withPartySlot(setup: BattleSetup, slot: SlotId): BattleSetup {
  return {
    ...setup,
    party: setup.party.map((unit, index) => (index === 0 ? { ...unit, slot } : unit)),
  };
}

function driveToPlayerTurn(setup: BattleSetup, seed: number): BattleState {
  let state = createBattle(setup, seed);
  let playerTurns = 0;

  for (let guard = 0; guard < 48; guard += 1) {
    if (state.phase !== 'player' && state.phase !== 'enemy') return state;

    // 攻击后的落点选择：预览自动选第一个落点（没有就留在原地）。
    if (state.pendingMove) {
      const slot = state.pendingMove.slots[0] ?? state.party[0]!.slot;
      state = applyBattleAction(state, { kind: 'post-move', slot }, setup).state;
      continue;
    }

    if (state.activeId === null) {
      state = startNextTurn(state, setup).state;
      continue;
    }

    if (state.activeId === state.party[0]!.id) {
      playerTurns += 1;
      if (playerTurns === 1) {
        const from = state.party[0]!.slot;
        const target = isAdjacentSlot(from, 'upperLeft') && !isSlotOccupied(state, 'upperLeft')
          ? 'upperLeft'
          : null;
        if (target) {
          state = applyBattleAction(state, { kind: 'move', slot: target }, setup).state;
          continue;
        }
      }
      // 第二回合停在玩家行动前：画面里正好能看到怪物意图与新的站位。
      return state;
    }

    state = applyBattleAction(state, { kind: 'enemy-act' }, setup).state;
  }

  return state;
}

function drive(
  setup: BattleSetup,
  seed: number,
  decide: (state: BattleState) => BattleAction,
): BattleState {
  let state = createBattle(setup, seed);

  for (let guard = 0; guard < 240; guard += 1) {
    if (state.phase !== 'player' && state.phase !== 'enemy') return state;

    if (state.pendingMove) {
      const slot = state.pendingMove.slots[0] ?? state.party[0]!.slot;
      state = applyBattleAction(state, { kind: 'post-move', slot }, setup).state;
      continue;
    }

    if (state.activeId === null) {
      state = startNextTurn(state, setup).state;
      continue;
    }

    const action: BattleAction =
      state.activeId === state.party[0]!.id ? decide(state) : { kind: 'enemy-act' };
    state = applyBattleAction(state, action, setup).state;
  }

  return state;
}

/** 预览胜利用：打相邻最低 HP；没有相邻目标就走一步靠近最近敌人；否则防御。 */
function previewCombatAction(state: BattleState, setup: BattleSetup): BattleAction {
  const actor = state.party[0]!;
  const skillId = setup.party[0]!.skills[0];
  if (!skillId) return { kind: 'guard' };

  const adjacent = livingEnemies(state)
    .filter((enemy) => isAdjacentSlot(actor.slot, enemy.slot))
    .sort((a, b) => a.hp - b.hp || (a.id < b.id ? -1 : 1));
  const target = adjacent[0];
  if (target) return { kind: 'attack', skillId, targetId: target.id };

  const nearest = [...livingEnemies(state)].sort((a, b) => {
    const da = pointDistance(actor.slot, a.slot);
    const db = pointDistance(actor.slot, b.slot);
    if (da !== db) return da - db;
    return a.hp - b.hp || (a.id < b.id ? -1 : 1);
  })[0];
  if (!nearest) return { kind: 'guard' };

  const blocked = new Set<SlotId>(
    [...state.party, ...state.enemies]
      .filter((unit) => unit.hp > 0)
      .map((unit) => unit.slot),
  );
  blocked.delete(actor.slot);
  const step = shortestStepToward(actor.slot, nearest.slot, blocked);
  if (step) return { kind: 'move', slot: step };
  return { kind: 'guard' };
}
