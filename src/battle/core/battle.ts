import type {
  BattleAction,
  BattleActionResult,
  BattleEvent,
  BattleLogEntry,
  BattleLogTone,
  BattlePartySetup,
  BattleSetup,
  BattleState,
  BattleUnit,
  BattleUnitSetup,
  ExtractionCause,
  Facing8,
  PendingMove,
  SkillDef,
  SlotId,
  Zone,
} from '../types';
import {
  isKunningBossUnit,
  pickBossSummonSlot,
  planEnemyIntent,
  planEnemyIntents,
  planScriptedSkillIntent,
} from './ai';
import { backstabFactor, computeDamage, zoneLabel } from './damage';
import { rollCrit } from './crit';
import { applyStatus, effectiveDodge, makeStatus, tickStatusesOnActionEnd } from './status-effects';
import { planGuardProtocolSwap, swapUnitSlots } from './guard-protocol';
import { recoverWill, spendWill } from './will';
import { FLOUR_CRIT_DOWN, flourDamage, healAmount, itemDef } from '../../rpg/items';
import { dodgeChance } from './dodge';
import { battleRandom } from './rng';
import { compareSurpriseOrder, planNextActor } from './gauge';
import {
  getSkill,
  JIANGFEI_DIXIN_SKILL,
  resolveSkill,
} from '../data/skills';
import { statusKindLabel } from '../data/statuses';
import { skillPowerMultiplier } from '../../rpg/skills-upgrade';
import { placeUnits } from './placement';
import { enemySetupFromTemplate } from '../data/enemy-template';
import {
  JIANGFEI_CODEX_ID,
  KUNNING_ENEMY_TEMPLATES,
  KUNNING_GATE_GAP_RETREAT_TEXT,
  KUNNING_GATE_RETREAT_TEXT,
  KUNNING_GUARD_CODEX_ID,
} from '../data/kunning-battle';
import { skillIdsForEnemyUnit } from './enemy-skills';
import { BATTLE_FIELD_CAP } from '../../map/core/alarm';
import {
  adjacentSlots,
  CORNER_SLOTS,
  facingFromPoints,
  facingLabel,
  isAdjacentSlot,
  isBackstabPoint,
  KUNNING_REDIRECT_PRIORITY,
  MIDDLE_SEVEN_SLOTS,
  pointDistance,
  slotLabel,
  zoneOfPoint,
} from './slots';

function appendLog(
  log: readonly BattleLogEntry[],
  seq: number,
  text: string,
  tone: BattleLogTone,
  detail = false,
): BattleLogEntry[] {
  return [...log, { seq, text, tone, ...(detail ? { detail } : {}) }];
}

function makeUnit(
  setup: BattleUnitSetup,
  team: 'party' | 'enemy',
  extras: {
    readonly slot: SlotId;
    readonly facing?: Facing8;
    readonly art?: BattleUnit['art'];
    readonly behavior?: BattleUnit['behavior'];
    readonly codexId?: string;
  },
): BattleUnit {
  const maxHp = Math.max(1, Math.round(setup.maxHp ?? setup.hp));
  const hp = Math.max(0, Math.min(maxHp, Math.round(setup.hp)));
  const willMax = Math.max(0, Math.round(setup.willMax ?? (team === 'party' ? 99 : 0)));
  return {
    id: setup.id,
    name: setup.name,
    team,
    hp,
    maxHp,
    level: Math.max(1, Math.floor(setup.level ?? 1)),
    crit: Math.max(0, Math.round(setup.crit ?? 0)),
    will: team === 'party' ? willMax : 0,
    willMax,
    atk: setup.atk,
    spd: setup.spd,
    defense: Math.max(0, setup.defense ?? 0),
    dodge: Math.max(0, Math.round(setup.dodge ?? 0)),
    gauge: 0,
    guarding: false,
    slot: extras.slot,
    facing: extras.facing ?? null,
    cooldowns: {},
    ...(setup.skillLevels === undefined ? {} : { skillLevels: setup.skillLevels }),
    skillIds: [...setup.skills],
    turnsSinceAttack: 0,
    ...(extras.art === undefined ? {} : { art: extras.art }),
    ...(extras.behavior === undefined ? {} : { behavior: extras.behavior }),
    ...(extras.codexId === undefined ? {} : { codexId: extras.codexId }),
  };
}

function initialEnemyFacing(enemySlot: SlotId, partySlot: SlotId): Facing8 {
  return enemySlot === partySlot ? 'down' : facingFromPoints(enemySlot, partySlot);
}

export function createBattle(setup: BattleSetup, seed = 1): BattleState {
  if (setup.party.length === 0) throw new Error(`[battle] ${setup.id} 没有 party`);
  if (setup.enemies.length === 0) throw new Error(`[battle] ${setup.id} 没有 enemies`);
  for (const enemy of setup.enemies) {
    if (enemy.skills.length === 0) {
      throw new Error(`[battle] ${setup.id} 的 ${enemy.id} 没有技能`);
    }
  }

  const placement = placeUnits(setup, seed);
  const firstPartySlot = placement.partySlots[0]!;
  const party = setup.party.map((unit, index) =>
    makeUnit(unit, 'party', { slot: placement.partySlots[index]! }),
  );
  const enemies = setup.enemies.map((unit, index) => {
    const slot = placement.enemySlots[index]!;
    return makeUnit(unit, 'enemy', {
      slot,
      facing: initialEnemyFacing(slot, firstPartySlot),
      art: unit.art,
      behavior: unit.behavior ?? 'chaser',
      ...(unit.codexId === undefined ? {} : { codexId: unit.codexId }),
    });
  });

  const initiative = setup.initiative ?? null;
  const introLog = initiative === 'party'
    ? [`${enemies.map((enemy) => enemy.name).join('、')}还没反应过来——你先出手。`]
    : initiative === 'enemy'
      ? [`${enemies.map((enemy) => enemy.name).join('、')}抢在了你前面。`]
      : [`${enemies.map((enemy) => enemy.name).join('、')}挡住了去路。`];

  const base: BattleState = {
    encounterId: setup.id,
    title: setup.title,
    seed,
    phase: 'player',
    activeId: null,
    party,
    enemies,
    intents: {},
    pendingMove: null,
    enemyActions: 0,
    seq: 0,
    reserve: setup.reserve ?? [],
    reserveSpawned: 0,
    surprise: initiative,
    surpriseActed: [],
    items: { ...(setup.items ?? {}) },
    itemsUsed: {},
    // 坤宁宫计数器（2026-12-29）：新战斗一律从 0 起；旧手写 state 缺失时核心按 ?? 0 容错。
    playerActions: 0,
    playerAttackActions: 0,
    bossSummons: 0,
    guardActions: 0,
    reinforcementsSpawned: 0,
    log: introLog.reduce(
      (log, text, index) => appendLog(log, index, text, initiative === 'enemy' ? 'danger' : 'normal'),
      [] as readonly BattleLogEntry[],
    ),
  };
  return { ...base, intents: planEnemyIntents(base, setup) };
}

function unitById(state: BattleState, id: string): BattleUnit | null {
  return (
    state.party.find((unit) => unit.id === id) ??
    state.enemies.find((unit) => unit.id === id) ??
    null
  );
}

function replaceUnit(state: BattleState, unit: BattleUnit): BattleState {
  if (unit.team === 'party') {
    return { ...state, party: state.party.map((current) => (current.id === unit.id ? unit : current)) };
  }
  return {
    ...state,
    enemies: state.enemies.map((current) => (current.id === unit.id ? unit : current)),
  };
}

function applyGauges(
  state: BattleState,
  gauges: Readonly<Record<string, number>>,
): BattleState {
  const apply = (unit: BattleUnit): BattleUnit => {
    const gauge = gauges[unit.id];
    return gauge === undefined ? unit : { ...unit, gauge };
  };
  return {
    ...state,
    party: state.party.map(apply),
    enemies: state.enemies.map(apply),
  };
}

function livingParty(state: BattleState): readonly BattleUnit[] {
  return state.party.filter((unit) => unit.hp > 0);
}

function livingEnemies(state: BattleState): readonly BattleUnit[] {
  return state.enemies.filter((unit) => unit.hp > 0);
}

export function isSlotOccupied(state: BattleState, slot: SlotId): boolean {
  return [...state.party, ...state.enemies].some((unit) => unit.hp > 0 && unit.slot === slot);
}

interface DodgeResult {
  readonly to: SlotId;
  readonly chance: number;
  readonly roll: number;
}

/**
 * 闪避判定：先确认有相邻空位（没有就不掷骰），再按
 * `1 - 200/(3x+200)` 用战斗 seed 掷骰。成功后在相邻空位里优先选离攻击者最远的一个；
 * 攻击者不在近身时这只是「相邻空位」，不保证比原站位更远，说明文案不要写成「远离攻击者」。
 */
function tryDodge(
  state: BattleState,
  defender: BattleUnit,
  attacker: BattleUnit,
  skillId: string,
  aoe: boolean,
): DodgeResult | null {
  const chance = dodgeChance(effectiveDodge(defender));
  if (chance <= 0) return null;
  const candidates = adjacentSlots(defender.slot).filter(
    (slot) => !isSlotOccupied(state, slot),
  );
  if (candidates.length === 0) return null;

  const ordered = [...candidates].sort((a, b) => {
    const da = pointDistance(attacker.slot, a);
    const db = pointDistance(attacker.slot, b);
    if (da !== db) return db - da;
    return a < b ? -1 : a > b ? 1 : 0;
  });
  const to = ordered[0]!;
  const roll = battleRandom(
    state.seed,
    state.seq + 1,
    `${defender.id}:${attacker.id}:${skillId}:${aoe ? 'aoe' : 'hit'}`,
  );
  return roll < chance ? { to, chance, roll } : null;
}

function partySetup(setup: BattleSetup, id: string): BattlePartySetup | undefined {
  return setup.party.find((unit) => unit.id === id);
}

function activeParty(state: BattleState): BattleUnit | null {
  const active = state.activeId ? unitById(state, state.activeId) : null;
  if (active?.team === 'party') return active;
  return livingParty(state)[0] ?? null;
}

function allEnemiesDead(state: BattleState): boolean {
  // 援军没打完就不算胜利：场上死光还会从边缘补人。
  return state.enemies.every((unit) => unit.hp <= 0) && state.reserve.length === 0;
}

function allPartyDead(state: BattleState): boolean {
  return state.party.every((unit) => unit.hp <= 0);
}

/**
 * 推进到下一个行动者（不结算行动）。
 *
 * - 已经有一个 `activeId` 时不做任何事（防止场景重复调用把回合吞掉）；
 * - 玩家新回合开始时清掉自己的防御状态；
 * - 怪物新回合开始时该怪物所有技能冷却 −1。
 */
function startNextTurnCore(state: BattleState, setup: BattleSetup): BattleActionResult {
  if (state.phase === 'victory' || state.phase === 'defeat' || state.phase === 'retreat' || state.phase === 'extract') {
    return { state, events: [] };
  }
  if (state.activeId !== null) {
    return { state, events: [] };
  }
  if (allEnemiesDead(state)) {
    // 突围战是必撤退剧情战：即使场上金吾卫被清空也不走 victory 结算，改为撤退退出
    // （2026-12-29；正常流程每倒下一名金吾卫都会立即补员，几乎到不了这里）。
    if (setup.guardReinforce) {
      // 场上清空且尚未补回金吾卫：缺口出现，立即触发撤退（文案与「越聚越多」区分）。
      const text = KUNNING_GATE_GAP_RETREAT_TEXT;
      return {
        state: {
          ...state,
          phase: 'retreat',
          activeId: null,
          pendingMove: null,
          intents: {},
          log: appendLog(state.log, state.seq, text, 'system'),
        },
        events: [{ kind: 'retreat', text }],
      };
    }
    const text = setup.victory.text;
    return {
      state: {
        ...state,
        phase: 'victory',
        activeId: null,
        pendingMove: null,
        intents: {},
        log: appendLog(state.log, state.seq, text, 'player'),
      },
      events: [{ kind: 'victory', text }],
    };
  }
  if (allPartyDead(state)) {
    const text = setup.defeat.text;
    return {
      state: {
        ...state,
        phase: 'defeat',
        activeId: null,
        pendingMove: null,
        intents: {},
        log: appendLog(state.log, state.seq, text, 'danger'),
      },
      events: [{ kind: 'defeat', cause: 'hp', text }],
    };
  }

  // 先手回合：不走跑条，按阵营把每个单位各轮一次（2026-11-29 偷袭/被偷袭规则）。
  if (state.surprise !== null) {
    const surpriseActor = nextSurpriseActor(state);
    if (surpriseActor) {
      const started = beginTurn(
        { ...state, surpriseActed: [...state.surpriseActed, surpriseActor.id] },
        setup,
        surpriseActor,
      );
      return {
        state: started,
        events: [
          {
            kind: 'turn-start',
            actorId: surpriseActor.id,
            actorName: surpriseActor.name,
            team: surpriseActor.team,
          },
        ],
      };
    }
    // 这一方全动完了：清掉先手，回到正常跑条（跑条从 0 开始，双方都还没攒）。
    state = { ...state, surprise: null };
  }

  const advance = planNextActor(state);
  if (advance.actorId === null) return { state, events: [] };
  const actor = unitById(state, advance.actorId);
  if (!actor) return { state, events: [] };

  const next = beginTurn(applyGauges(state, advance.gauges), setup, actor);

  return {
    state: next,
    events: [
      {
        kind: 'turn-start',
        actorId: actor.id,
        actorName: actor.name,
        team: actor.team,
      },
    ],
  };
}

/**
 * 把某个单位推上「他的回合」：清防御、减冷却、写日志、排意图。
 *
 * 跑条路径和先手回合路径共用这一段，保证两边语义一致（玩家防御只在本回合有效、
 * 怪物冷却按自己的行动数递减）。
 */
function beginTurn(state: BattleState, setup: BattleSetup, actor: BattleUnit): BattleState {
  const updated = unitById(state, actor.id);
  if (!updated) return state;

  let next = state;
  if (updated.team === 'party') {
    next = replaceUnit(next, { ...updated, guarding: false });
  } else {
    next = replaceUnit(next, {
      ...updated,
      cooldowns: decrementCooldowns(updated.cooldowns),
    });
  }

  next = {
    ...next,
    phase: updated.team === 'party' ? 'player' : 'enemy',
    activeId: updated.id,
    pendingMove: null,
    log: appendLog(
      next.log,
      next.seq,
      updated.team === 'party' ? '你的回合。' : `${updated.name}的回合。`,
      updated.team === 'party' ? 'player' : 'enemy',
      true,
    ),
  };

  if (updated.team === 'enemy' && !next.intents[updated.id]) {
    const planned = planEnemyIntent(next, setup, updated.id);
    if (planned) next = { ...next, intents: { ...next.intents, [updated.id]: planned } };
  }

  return next;
}

/**
 * 先手回合里下一个该动的单位；那一方全动完（或死光）返回 null。
 *
 * 顺序按 SPD 降序、同速按 id 字典序——和跑条平局裁决同源，保证确定性。
 */
export function nextSurpriseActor(state: BattleState): BattleUnit | null {
  if (state.surprise === null) return null;
  const acted = new Set(state.surpriseActed);
  const pool = [...state.party, ...state.enemies].filter(
    (unit) => unit.team === state.surprise && unit.hp > 0 && !acted.has(unit.id),
  );
  if (pool.length === 0) return null;
  return [...pool].sort(compareSurpriseOrder)[0]!;
}

/* ------------------------------------------------------------------ *
 * 援军：场上死一只，队列里补一只（从舞台边缘入场）
 * ------------------------------------------------------------------ */

/** 空位点的优先顺序：先边缘四个角，再两翼，最后中间。 */
const REINFORCE_SLOT_ORDER: readonly SlotId[] = [
  'upperFarLeft',
  'lowerFarLeft',
  'upperFarRight',
  'lowerFarRight',
  'upperLeft',
  'lowerLeft',
  'upperRight',
  'lowerRight',
  'left',
  'right',
  'center',
];

function freeReinforceSlot(state: BattleState): SlotId | null {
  // 落点选择期间，`pendingMove.slots` 是玩家点亮的空位；援军不能抢这些点，
  // 否则玩家点下去时位置已被占，只能重新选（严重时看起来像点了没反应）。
  const reserved = new Set(state.pendingMove?.slots ?? []);
  for (const slot of REINFORCE_SLOT_ORDER) {
    if (reserved.has(slot)) continue;
    if (!isSlotOccupied(state, slot)) return slot;
  }
  return null;
}

/**
 * 「死一只补一只」的结算。
 *
 * 条件：队列非空、场上活着的怪没到上限、死亡数 > 已补数（`reserveSpawned`）。
 * 补进来的一律作为 `reinforce` 事件交给场景播「从边缘走进来」。
 */
function settleReserve(result: BattleActionResult): BattleActionResult {
  let state = result.state;
  const events: BattleEvent[] = [...result.events];
  if (state.phase === 'victory' || state.phase === 'defeat' || state.phase === 'retreat' || state.phase === 'extract') {
    return result;
  }
  if (state.reserve.length === 0) return result;

  let guard = 0;
  while (guard < 8) {
    guard += 1;
    const dead = state.enemies.filter((unit) => unit.hp <= 0).length;
    if (dead <= state.reserveSpawned) break;
    if (livingEnemies(state).length >= BATTLE_FIELD_CAP) break;
    const nextUnit = state.reserve[0];
    if (!nextUnit) break;
    const slot = freeReinforceSlot(state);
    if (!slot) break;
    const partySlot = livingParty(state)[0]?.slot ?? state.party[0]?.slot ?? 'left';
    const unit = makeUnit(nextUnit, 'enemy', {
      slot,
      facing: initialEnemyFacing(slot, partySlot),
      art: nextUnit.art,
      behavior: nextUnit.behavior ?? 'chaser',
      ...(nextUnit.codexId === undefined ? {} : { codexId: nextUnit.codexId }),
    });
    state = {
      ...state,
      enemies: [...state.enemies, unit],
      reserve: state.reserve.slice(1),
      reserveSpawned: state.reserveSpawned + 1,
      log: appendLog(state.log, state.seq, `${unit.name}从边上挤了进来。`, 'enemy'),
    };
    events.push({
      kind: 'reinforce',
      actorId: unit.id,
      actorName: unit.name,
      slot,
      text: `${unit.name}从边上挤了进来。`,
    });
  }

  return { state, events };
}

/** 推进到下一个行动者（含先手回合与援军补位）。 */
export function startNextTurn(state: BattleState, setup: BattleSetup): BattleActionResult {
  return settleReserve(startNextTurnCore(state, setup));
}

/* ------------------------------------------------------------------ *
 * 坤宁宫：金吾卫增援 / 撤退（突围战）与召唤（Boss）
 * ------------------------------------------------------------------ */

/** 新生成敌人实例的下一个唯一 id（`<codexId>#N`；含已倒下与 reserve，保证不复用）。 */
function nextEnemyInstanceId(state: BattleState, codexId: string): string {
  const all = [...state.enemies, ...state.reserve];
  const used = new Set(all.map((unit) => unit.id));
  let index =
    all.filter((unit) => {
      const key = unit.codexId ?? unit.id;
      return key === codexId || unit.id.startsWith(`${codexId}#`);
    }).length + 1;
  while (used.has(`${codexId}#${index}`)) index += 1;
  return `${codexId}#${index}`;
}

/** 是否金吾卫单位（`guard-cining`，坤宁宫突围战 / Boss 召唤共用同一图鉴身份）。 */
function isKunningGuardUnit(unit: { readonly codexId?: string; readonly id?: string }): boolean {
  const key = unit.codexId ?? unit.id ?? '';
  return key === KUNNING_GUARD_CODEX_ID || key.startsWith(`${KUNNING_GUARD_CODEX_ID}#`);
}

/** 突围战增援落点：优先中间七点（`MIDDLE_SEVEN_SLOTS`），其次四角，跳过 pendingMove 占位。 */
function freeGateReinforceSlot(state: BattleState): SlotId | null {
  const reserved = new Set(state.pendingMove?.slots ?? []);
  for (const slot of [...MIDDLE_SEVEN_SLOTS, ...CORNER_SLOTS]) {
    if (reserved.has(slot)) continue;
    if (!isSlotOccupied(state, slot)) return slot;
  }
  return null;
}

/** 当前场上存活的金吾卫数量（按图鉴身份）。 */
function livingKunningGuards(state: BattleState, codexId: string = KUNNING_GUARD_CODEX_ID): number {
  return state.enemies.filter((unit) => {
    const key = unit.codexId ?? unit.id;
    return unit.hp > 0 && (key === codexId || key.startsWith(`${codexId}#`));
  }).length;
}

function deadKunningGuards(state: BattleState, codexId: string = KUNNING_GUARD_CODEX_ID): number {
  return state.enemies.filter((unit) => {
    const key = unit.codexId ?? unit.id;
    return unit.hp <= 0 && (key === codexId || key.startsWith(`${codexId}#`));
  }).length;
}

function templateForGuardReinforce(codexId: string) {
  return (
    Object.values(KUNNING_ENEMY_TEMPLATES).find((template) => template.type === codexId) ??
    KUNNING_ENEMY_TEMPLATES.guard
  );
}

/**
 * 生成 1 名金吾卫增援（若存活金吾卫已达上限或无空位则返回 null）。
 * 新单位 gauge=0、满血、朝左；入 `reinforce` 事件 + 日志，`reinforcementsSpawned++`。
 */
function spawnKunningGuard(
  state: BattleState,
  reinforce: NonNullable<BattleSetup['guardReinforce']>,
): { readonly state: BattleState; readonly event: BattleEvent } | null {
  if (livingKunningGuards(state, reinforce.templateCodexId) >= reinforce.cap) return null;
  const slot = freeGateReinforceSlot(state);
  if (!slot) return null;
  const template = templateForGuardReinforce(reinforce.templateCodexId);
  const unitId = nextEnemyInstanceId(state, template.type);
  const enemySetup = enemySetupFromTemplate(template, unitId);
  const unit = makeUnit(enemySetup, 'enemy', {
    slot,
    facing: 'left',
    art: enemySetup.art,
    behavior: enemySetup.behavior ?? 'chaser',
    codexId: enemySetup.codexId,
  });
  const text = `${unit.name}从场边涌入，补上了阵位。`;
  const nextState: BattleState = {
    ...state,
    enemies: [...state.enemies, unit],
    reinforcementsSpawned: (state.reinforcementsSpawned ?? 0) + 1,
    log: appendLog(state.log, state.seq, text, 'enemy'),
  };
  return {
    state: nextState,
    event: { kind: 'reinforce', actorId: unit.id, actorName: unit.name, slot, text },
  };
}

/**
 * 「重重护驾」结算（突围战）：
 * 1. 本次行动新击倒 N 名金吾卫 → 逐个补 1 名（直到 cap 或无空位）；
 * 2. 本次行动者是金吾卫，且其累计行动数达到 `everyActions` 的倍数 → 补 1 名；
 * 3. 撤退检查：累计行动 ≥ `retreatAfterActions`，或满 cap 且已有增援 → `phase='retreat'`
 *    并发出唯一一次 `retreat` 事件（之后核心不再接受行动）。
 */
function settleGuardReinforce(
  before: BattleState,
  result: BattleActionResult,
  setup: BattleSetup,
): BattleActionResult {
  const reinforce = setup.guardReinforce;
  if (!reinforce) return result;
  if (result.state.seq === before.seq) return result;
  if (
    result.state.phase === 'victory' ||
    result.state.phase === 'defeat' ||
    result.state.phase === 'retreat'
  ) {
    return result;
  }

  let state = result.state;
  const events: BattleEvent[] = [...result.events];
  const codexId = reinforce.templateCodexId;
  const actorBefore = before.activeId
    ? before.enemies.find((unit) => unit.id === before.activeId) ?? null
    : null;
  // 只有真正执行了出招/移动/施加状态等有效行动的守卫才计入行动与节奏（纯空过不计）。
  const guardActed =
    actorBefore !== null &&
    actorBefore.team === 'enemy' &&
    isKunningGuardUnit(actorBefore) &&
    events.some(
      (event) =>
        (event.kind === 'enemy-skill' || event.kind === 'enemy-move' || event.kind === 'status-apply') &&
        event.actorId === actorBefore.id,
    );

  const newKills = Math.max(
    0,
    deadKunningGuards(state, codexId) - deadKunningGuards(before, codexId),
  );
  for (let index = 0; index < newKills; index += 1) {
    const spawned = spawnKunningGuard(state, reinforce);
    if (!spawned) break;
    state = spawned.state;
    events.push(spawned.event);
  }

  const actions = state.guardActions ?? 0;
  const every = Math.max(1, Math.floor(reinforce.everyActions));
  if (guardActed && actions > 0 && actions % every === 0) {
    const spawned = spawnKunningGuard(state, reinforce);
    if (spawned) {
      state = spawned.state;
      events.push(spawned.event);
    }
  }

  const living = livingKunningGuards(state, codexId);
  const fullWithReinforcement =
    reinforce.retreatWhenFull &&
    living === reinforce.cap &&
    (state.reinforcementsSpawned ?? 0) >= 1;
  if (living === 0 || actions >= reinforce.retreatAfterActions || fullWithReinforcement) {
    const text = living === 0 ? KUNNING_GATE_GAP_RETREAT_TEXT : KUNNING_GATE_RETREAT_TEXT;
    state = {
      ...state,
      phase: 'retreat',
      activeId: null,
      pendingMove: null,
      intents: {},
      log: appendLog(state.log, state.seq, text, 'system'),
    };
    events.push({ kind: 'retreat', text });
  }
  return { state, events };
}

/** 精英剧情战的唯一收束口：普通攻击、技能、道具以及被动反击一律在这里抢占落点选择。 */
function settleExtraction(
  before: BattleState,
  result: BattleActionResult,
  setup: BattleSetup,
  rules: NonNullable<BattleSetup['extraction']>,
): BattleActionResult {
  const elite = result.state.enemies.find((unit) => unit.id === rules.eliteId);
  const player = result.state.party[0];
  if (!elite || !player) return result;
  const eliteActions = (before.eliteActions ?? 0) + Number(before.activeId === elite.id);
  let state = { ...result.state, eliteActions };
  const events = [...result.events];
  const overload = elite.hp * 100 <= elite.maxHp * rules.hpPercent;
  const counter = !overload && isAdjacentSlot(elite.slot, player.slot) && events.some((event) =>
    event.kind === 'attack' && event.targetId === elite.id && event.backstab && !event.dodged,
  );
  if (counter) {
    // 用同一个出招函数处理闪避、暴击、防御；反制属于玩家本动，不消费敌方条/冷却/次数。
    const response = applyEnemyAction({ ...state, seq: before.seq }, setup, elite, rules.counterSkillId);
    events.push(...response.events);
    state = { ...state, party: response.state.party, log: response.state.log };
    state = { ...state, intents: planEnemyIntents(state, setup) };
  }
  const lethal = events.some((event) => event.kind === 'enemy-skill' && event.lethalPrevented);
  const cause: ExtractionCause | null = lethal ? 'lethal' : overload ? 'overload'
    : eliteActions >= rules.actions ? 'pressure' : null;
  if (!cause) return { state, events };
  const text = resolveSkill(rules.finisherSkillId).name + '——精英矿工过载！';
  events.push({ kind: 'extract', text, cause });
  return {
    state: {
      ...state, phase: 'extract', extractionCause: cause, activeId: null, pendingMove: null,
      intents: {}, log: appendLog(state.log, state.seq, text, 'danger'),
    },
    events,
  };
}

/** 结算一个行动（含剧情抽离、援军补位、突围战增援/撤退）。 */
export function applyBattleAction(
  state: BattleState,
  action: BattleAction,
  setup: BattleSetup,
): BattleActionResult {
  const result = applyBattleActionCore(state, action, setup);
  const actor = state.activeId ? unitById(state, state.activeId) : null;
  const progressed = result.state.seq !== state.seq;
  let next = result.state;
  // 玩家成功完成的行动次数（用于 5-A 触发）；解离突刺的落点选择（post-move）是同一动的收尾，不重复计。
  if (progressed && actor?.team === 'party' && action.kind !== 'post-move') {
    next = { ...next, playerActions: (state.playerActions ?? 0) + 1 };
  }
  // 玩家攻击类行动次数（普攻/技能/攻击道具；移动、防御、待机、回血物品、post-move 均不计）。
  if (
    progressed &&
    actor?.team === 'party' &&
    (action.kind === 'attack' || action.kind === 'attack-item')
  ) {
    next = { ...next, playerAttackActions: (state.playerAttackActions ?? 0) + 1 };
  }
  // 金吾卫累计有效行动次数（出招/移动/状态，纯空过不计）。
  const guardEffectiveAction =
    progressed &&
    actor?.team === 'enemy' &&
    isKunningGuardUnit(actor) &&
    result.events.some(
      (event) =>
        event.kind === 'enemy-skill' || event.kind === 'enemy-move' || event.kind === 'status-apply',
    );
  if (guardEffectiveAction) {
    next = { ...next, guardActions: (state.guardActions ?? 0) + 1 };
  }
  let settled: BattleActionResult = next === result.state ? result : { ...result, state: next };
  if (progressed && setup.extraction) settled = settleExtraction(state, settled, setup, setup.extraction);
  const ticked = tickActorStatusesAfterAction(state, settled.state);
  if (ticked !== settled.state) settled = { ...settled, state: ticked };
  settled = settleReserve(settled);
  return settleGuardReinforce(state, settled, setup);
}

/**
 * 「状态持续到目标自己的下一回合结束」的唯一扣减点：
 * 一次行动真正完成（activeId 归 null 且无 pendingMove、seq 前进）后，给该行动者扣 1。
 */
function tickActorStatusesAfterAction(before: BattleState, after: BattleState): BattleState {
  const actorId = before.activeId;
  if (!actorId || after.seq === before.seq) return after;
  if (after.activeId !== null || after.pendingMove !== null) return after;
  const tick = (units: readonly BattleUnit[]): BattleUnit[] =>
    units.map((unit) =>
      unit.id === actorId
        ? tickStatusesOnActionEnd(unit, after.seq)
        : unit,
    );
  return { ...after, party: tick(after.party), enemies: tick(after.enemies) };
}

function decrementCooldowns(
  cooldowns: Readonly<Record<string, number>>,
): Record<string, number> {
  const next: Record<string, number> = {};
  for (const [id, value] of Object.entries(cooldowns)) {
    next[id] = Math.max(0, value - 1);
  }
  return next;
}

/**
 * 结算当前行动者的一个行动。
 *
 * 返回新 state + 表现层事件；结算结果是确定的，场景只负责播动画。
 * 行动结束后 `activeId` 置空，由场景调用 `startNextTurn` 继续。
 */
function applyBattleActionCore(
  state: BattleState,
  action: BattleAction,
  setup: BattleSetup,
): BattleActionResult {
  if (state.phase === 'victory' || state.phase === 'defeat' || state.phase === 'retreat' || state.phase === 'extract') {
    return { state, events: [] };
  }
  // pending 落点选择期间只接受 post-move；其他行动一律拒绝。
  if (state.pendingMove) {
    if (action.kind !== 'post-move') return { state, events: [] };
  } else if (action.kind === 'post-move') {
    return { state, events: [] };
  }
  if (state.activeId === null) {
    return { state, events: [] };
  }

  const actor = unitById(state, state.activeId);
  if (!actor) return { state, events: [] };

  if (state.pendingMove) {
    return actor.team === 'party'
      ? applyPostMove(state, action, actor)
      : { state, events: [] };
  }

  if (actor.team === 'party' && action.kind === 'enemy-act') {
    return { state, events: [] };
  }
  if (actor.team === 'enemy' && action.kind !== 'enemy-act') {
    return { state, events: [] };
  }

  return actor.team === 'party'
    ? applyPartyAction(state, action, actor, setup)
    : applyEnemyAction(state, setup, actor, action.kind === 'enemy-act' ? action.forceSkillId : undefined);
}

/**
 * 落点选择：`slot` 必须是 pending.slots 之一，或玩家当前点（留在原地）。
 * 结算后 gauge 归零、activeId 置空、pending 清空，回到正常回合循环。
 */
function applyPostMove(
  state: BattleState,
  action: BattleAction,
  actor: BattleUnit,
): BattleActionResult {
  const pending = state.pendingMove;
  if (!pending || pending.actorId !== actor.id || action.kind !== 'post-move') {
    return { state, events: [] };
  }
  const from = actor.slot;
  const to = action.slot;
  if (to !== from && (!pending.slots.includes(to) || isSlotOccupied(state, to))) {
    return { state, events: [] };
  }
  const moved = to !== from;
  const seq = state.seq + 1;
  const text = moved ? `你借势落到${slotLabel(to)}。` : '你留在原地。';
  const party = state.party.map((unit) =>
    unit.id === actor.id ? { ...unit, slot: to, gauge: 0 } : unit,
  );
  const events: BattleEvent[] = moved
    ? [{ kind: 'move', actorId: actor.id, from, to, text }]
    : [{ kind: 'log', text, tone: 'player' }];
  return {
    state: {
      ...state,
      activeId: null,
      pendingMove: null,
      party,
      seq,
      log: appendLog(state.log, seq, text, 'player'),
    },
    events,
  };
}

function finishPartyAction(
  state: BattleState,
  player: BattleUnit,
  enemies: readonly BattleUnit[],
  seq: number,
  log: readonly BattleLogEntry[],
  events: readonly BattleEvent[],
  intents: BattleState['intents'] = state.intents,
  items: Readonly<Record<string, number>> = state.items,
  itemsUsed: Readonly<Record<string, number>> = state.itemsUsed,
): BattleActionResult {
  return {
    state: {
      ...state,
      activeId: null,
      pendingMove: null,
      party: state.party.map((unit) => (unit.id === player.id ? { ...player, gauge: 0 } : unit)),
      enemies,
      intents,
      items,
      itemsUsed,
      seq,
      log,
    },
    events,
  };
}

function consumeBattleItem(
  state: BattleState,
  itemId: string,
): { items: Record<string, number>; itemsUsed: Record<string, number> } | null {
  const count = Math.max(0, Math.floor(state.items[itemId] ?? 0));
  if (count <= 0) return null;
  const items = { ...state.items };
  if (count - 1 > 0) items[itemId] = count - 1;
  else delete items[itemId];
  return {
    items,
    itemsUsed: { ...state.itemsUsed, [itemId]: (state.itemsUsed[itemId] ?? 0) + 1 },
  };
}

/** 该敌人是否带「帝心所钟」被动（setup 的 skills 含 `jiangfei.dixin`，或 codexId/art 为蒋妃）。 */
function hasDixinPassive(setup: BattleSetup, unit: BattleUnit): boolean {
  if (unit.team !== 'enemy' || unit.hp <= 0) return false;
  const declared = skillIdsForEnemyUnit(setup, unit).includes(JIANGFEI_DIXIN_SKILL);
  const jiangfei = unit.codexId === JIANGFEI_CODEX_ID || unit.art === 'jiangfei';
  if (!declared && !jiangfei) return false;
  return resolveSkill(JIANGFEI_DIXIN_SKILL).kind === 'passive';
}

export interface DixinRedirect {
  /** 实际承伤目标（未转移时原样返回原目标）。 */
  readonly target: BattleUnit;
  /** 发生转移时为原目标（蒋妃）id。 */
  readonly redirectedFrom?: string;
}

/**
 * 帝心所钟：目标为蒋妃、非全站位 AOE、且周围网格距离 1 内有其他存活友方时，
 * 按 `KUNNING_REDIRECT_PRIORITY` 固定点位顺序取第一个友方代承本次攻击。
 * 普通攻击 / 解离突刺 / 破釜突刺 / 攻击道具共用这一份判定。
 */
export function resolveDixinRedirect(
  state: BattleState,
  setup: BattleSetup,
  target: BattleUnit,
  aoe: boolean,
): DixinRedirect {
  if (aoe || !hasDixinPassive(setup, target)) return { target };
  const ally = state.enemies
    .filter(
      (unit) =>
        unit.team === 'enemy' &&
        unit.hp > 0 &&
        unit.id !== target.id &&
        isAdjacentSlot(target.slot, unit.slot),
    )
    .sort((a, b) => {
      const pa = KUNNING_REDIRECT_PRIORITY.indexOf(a.slot);
      const pb = KUNNING_REDIRECT_PRIORITY.indexOf(b.slot);
      if (pa !== pb) return pa - pb;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })[0];
  if (!ally) return { target };
  return { target: ally, redirectedFrom: target.id };
}

/** 找出本场已倒下的蒋妃（Boss）；无则返回 null。 */
function defeatedJiangfei(enemies: readonly BattleUnit[]): BattleUnit | null {
  return (
    enemies.find(
      (unit) =>
        unit.hp <= 0 &&
        (unit.codexId === JIANGFEI_CODEX_ID || unit.art === 'jiangfei'),
    ) ?? null
  );
}

function applyPartyAction(
  state: BattleState,
  action: BattleAction,
  actor: BattleUnit,
  setup: BattleSetup,
): BattleActionResult {
  if (action.kind === 'move') {
    const from = actor.slot;
    if (
      action.slot === from ||
      !isAdjacentSlot(from, action.slot) ||
      isSlotOccupied(state, action.slot)
    ) {
      return { state, events: [] };
    }
    const seq = state.seq + 1;
    const text = `你闪到${slotLabel(action.slot)}。`;
    return finishPartyAction(
      state,
      recoverWill({ ...actor, slot: action.slot }, 1),
      state.enemies,
      seq,
      appendLog(state.log, seq, text, 'player'),
      [{ kind: 'move', actorId: actor.id, from, to: action.slot, text }],
    );
  }

  if (action.kind === 'guard') {
    const seq = state.seq + 1;
    const text = '你护住要害，准备卸掉这一下。';
    return finishPartyAction(
      state,
      recoverWill({ ...actor, guarding: true }, 1),
      state.enemies,
      seq,
      appendLog(state.log, seq, text, 'player'),
      [{ kind: 'guard', actorId: actor.id, text }],
    );
  }

  if (action.kind === 'wait') {
    const seq = state.seq + 1;
    const text = '你原地不动，缓了一口气。';
    return finishPartyAction(
      state,
      recoverWill(actor, 1),
      state.enemies,
      seq,
      appendLog(state.log, seq, text, 'player'),
      [{ kind: 'wait', actorId: actor.id, text }],
    );
  }

  if (action.kind === 'use-item') {
    const def = itemDef(action.itemId);
    if (!def || !def.contexts.includes('battle') || def.kind !== 'consumable') {
      return { state, events: [] };
    }
    if (actor.hp >= actor.maxHp) return { state, events: [] };
    const consumed = consumeBattleItem(state, action.itemId);
    if (!consumed) return { state, events: [] };
    const amount = healAmount();
    const hp = Math.min(actor.maxHp, actor.hp + amount);
    const seq = state.seq + 1;
    const text = `你用掉${def.name}，恢复 ${hp - actor.hp} 点生命。`;
    return finishPartyAction(
      state,
      recoverWill({ ...actor, hp }, 1),
      state.enemies,
      seq,
      appendLog(state.log, seq, text, 'player'),
      [
        {
          kind: 'heal',
          actorId: actor.id,
          itemId: def.id,
          itemName: def.name,
          amount: hp - actor.hp,
          hp,
          text,
        },
      ],
      state.intents,
      consumed.items,
      consumed.itemsUsed,
    );
  }

  if (action.kind === 'attack-item') {
    const def = itemDef(action.itemId);
    if (!def || !def.contexts.includes('attack') || def.kind !== 'consumable') {
      return { state, events: [] };
    }
    const intendedTarget = state.enemies.find((unit) => unit.id === action.targetId && unit.hp > 0);
    if (!intendedTarget || !isAdjacentSlot(actor.slot, intendedTarget.slot)) {
      return { state, events: [] };
    }
    // 攻击道具也是单体攻击：帝心所钟先解析代承者，之后按实际承伤者结算伤害/暴击扣减。
    const redirect = resolveDixinRedirect(state, setup, intendedTarget, false);
    const target = redirect.target;
    const redirectedFrom = redirect.redirectedFrom;
    const consumed = consumeBattleItem(state, action.itemId);
    if (!consumed) return { state, events: [] };

    const damage = flourDamage(actor.atk, target.defense, target.guarding);
    const amount = setup.extraction?.eliteId === target.id ? Math.min(target.hp - 1, damage) : damage;
    const targetHp = Math.max(0, target.hp - amount);
    const critDown = Math.min(target.crit, FLOUR_CRIT_DOWN);
    const updatedTarget: BattleUnit = {
      ...target,
      hp: targetHp,
      crit: Math.max(0, target.crit - FLOUR_CRIT_DOWN),
      ...(targetHp > 0 ? { facing: facingFromPoints(target.slot, actor.slot) } : {}),
    };
    const enemies = state.enemies.map((unit) => (unit.id === target.id ? updatedTarget : unit));
    const seq = state.seq + 1;
    const text = `你把${def.name}砸在${target.name}脸上（-${amount} · 暴击 −${critDown}）。`;
    const redirectText =
      redirectedFrom === undefined
        ? null
        : `帝心所钟：${target.name}替${intendedTarget.name}挡下了攻击。`;
    const events: BattleEvent[] = [
      {
        kind: 'item-attack',
        actorId: actor.id,
        itemId: def.id,
        itemName: def.name,
        targetId: target.id,
        targetSlot: target.slot,
        amount,
        targetHp,
        critDown,
        ...(redirectedFrom === undefined
          ? {}
          : { redirectedFrom, redirectedTo: target.id }),
        text,
      },
    ];
    let log = state.log;
    if (redirectText) log = appendLog(log, seq, redirectText, 'enemy', true);
    log = appendLog(log, seq, text, 'player');
    if (targetHp > 0) {
      events.push({
        kind: 'enemy-face',
        actorId: target.id,
        facing: facingFromPoints(target.slot, actor.slot),
        reason: 'hit',
        text: `${target.name}转过身，面朝${slotLabel(actor.slot)}。`,
      });
    } else {
      log = appendLog(log, seq, `${target.name}散尽了。`, 'player');
    }

    // 蒋妃 HP 归零 → 立即胜利（即便还有随从存活）；突围战不走 victory 结算。
    const bossDown = defeatedJiangfei(enemies);
    if (bossDown || (!setup.guardReinforce && allEnemiesDead({ ...state, enemies }))) {
      const victoryText = setup.victory.text;
      if (bossDown && enemies.some((unit) => unit.hp > 0)) {
        log = appendLog(log, seq, '蒋妃倒下的瞬间，残余的幻影随之崩解。', 'player');
      }
      log = appendLog(log, seq, victoryText, 'player');
      return {
        state: {
          ...state,
          phase: 'victory',
          activeId: null,
          pendingMove: null,
          party: state.party.map((unit) =>
            unit.id === actor.id ? { ...unit, gauge: 0 } : unit,
          ),
          enemies,
          intents: {},
          items: consumed.items,
          itemsUsed: consumed.itemsUsed,
          seq,
          log,
        },
        events: [...events, { kind: 'victory', text: victoryText }],
      };
    }

    const intents = { ...state.intents };
    if (targetHp <= 0) delete intents[target.id];
    return finishPartyAction(
      state,
      actor,
      enemies,
      seq,
      log,
      events,
      intents,
      consumed.items,
      consumed.itemsUsed,
    );
  }

  if (action.kind !== 'attack') {
    return { state, events: [] };
  }

  const setupParty = partySetup(setup, actor.id);
  if (!setupParty?.skills.includes(action.skillId)) return { state, events: [] };
  const skill = getSkill(action.skillId);
  if (!skill) return { state, events: [] };
  const paidActor = spendWill(actor, skill.willCost ?? 0);
  if (!paidActor) return { state, events: [] };
  actor = paidActor;

  const intendedTarget = state.enemies.find((unit) => unit.id === action.targetId && unit.hp > 0);
  if (!intendedTarget) return { state, events: [] };
  if (!isAdjacentSlot(actor.slot, intendedTarget.slot)) return { state, events: [] };

  const from = actor.slot;
  // 帝心所钟（被动）：单体攻击指向蒋妃时，相邻存活友方按固定点位顺序代承；
  // 全站位 AOE 不转移。之后的位置/背袭/防御/闪避全部按实际承伤者重算。
  const redirect = resolveDixinRedirect(state, setup, intendedTarget, skill.hit === 'all-slots');
  let target = redirect.target;
  const redirectedFrom = redirect.redirectedFrom;
  const redirectText =
    redirectedFrom === undefined
      ? null
      : `帝心所钟：${target.name}替${intendedTarget.name}挡下了攻击。`;
  // 防御协议（被动）：命中判定前，目标身边 1 距离的守卫有 30% 概率与它换位，替它吃下这一击。
  // 玩家攻击全部是单体招式；投掷道具（attack-item）在上面单独结算，不触发。
  const guardSwap = planGuardProtocolSwap(state, setup, target, {
    attackerId: actor.id,
    skillId: skill.id,
  });
  const swapEvent: BattleEvent | null = guardSwap
    ? {
        kind: 'guard-swap',
        guardId: guardSwap.guard.id,
        allyId: guardSwap.ally.id,
        attackerId: actor.id,
        skillId: skill.id,
        guardFrom: guardSwap.guard.slot,
        allyFrom: guardSwap.ally.slot,
        text: `防御协议发动——${guardSwap.guard.name}挡在${guardSwap.ally.name}身前！`,
      }
    : null;
  if (guardSwap) {
    state = swapUnitSlots(state, guardSwap.guard.id, guardSwap.ally.id);
    // 站位变了：敌方意图是按旧点位算的（命中集合 / 指向点位），换位后整体按新站位重排。
    // 执行时 `applyEnemyAction` 本来就会按当前站位重新计划，这里让 `state.intents`
    // （调试快照与任何读意图的界面）和换位后的站位保持同一份真相。
    state = { ...state, intents: planEnemyIntents(state, setup) };
    target = state.enemies.find((unit) => unit.id === guardSwap.guard.id) ?? target;
  }
  const targetFacing = target.facing ?? facingFromPoints(target.slot, from);
  const zone: Zone = zoneOfPoint(from, target.slot, targetFacing);
  const backstab = skill.positional && isBackstabPoint(from, target.slot, targetFacing);

  const dodge = tryDodge(state, target, actor, skill.id, false);
  if (dodge) {
    const seq = state.seq + 1;
    const text = `${skill.name}擦过——${target.name}闪到${slotLabel(dodge.to)}。`;
    const enemies = state.enemies.map((unit) =>
      unit.id === target.id ? { ...unit, slot: dodge.to } : unit,
    );
    const events: BattleEvent[] = [
      ...(swapEvent ? [swapEvent] : []),
      {
        kind: 'dodge',
        actorId: target.id,
        attackerId: actor.id,
        skillId: skill.id,
        from: target.slot,
        to: dodge.to,
        aoe: false,
        text: `${target.name}闪到${slotLabel(dodge.to)}。`,
      },
      {
        kind: 'attack',
        actorId: actor.id,
        targetId: target.id,
        targetSlot: target.slot,
        skillId: skill.id,
        skillName: skill.name,
        amount: 0,
        zone,
        backstab,
        targetHp: target.hp,
        from,
        dodged: true,
        ...(redirectedFrom === undefined
          ? {}
          : { redirectedFrom, redirectedTo: target.id }),
        text,
      },
    ];
    let dodgeLog = state.log;
    if (redirectText) dodgeLog = appendLog(dodgeLog, seq, redirectText, 'enemy', true);
    if (swapEvent) dodgeLog = appendLog(dodgeLog, seq, swapEvent.text, 'enemy', true);
    dodgeLog = appendLog(dodgeLog, seq, text, 'enemy');
    return finishPartyAction(
      state,
      { ...actor, slot: from },
      enemies,
      seq,
      dodgeLog,
      events,
      state.intents,
    );
  }

  const critResult = rollCrit(state, actor, target, skill.id);
  // 技能等级只加玩家技能的威力（每级 +10%）；旧数据/没有 skillLevels 时 level = 1，倍率 1.0。
  const damage = computeDamage({
    atk: actor.atk,
    power: playerSkillPower(actor, skill),
    backstab,
    ...(skill.backstabMultiplier === undefined
      ? {}
      : { backstabMultiplier: skill.backstabMultiplier }),
    defense: target.defense,
    ...(skill.backstabDefensePierce === undefined
      ? {}
      : { backstabDefensePierce: skill.backstabDefensePierce }),
    guarding: false,
    ...(critResult.crit ? { critMultiplier: critResult.multiplier } : {}),
  });
  const amount = setup.extraction?.eliteId === target.id ? Math.min(target.hp - 1, damage) : damage;
  const targetHp = Math.max(0, target.hp - amount);
  const targetSurvives = targetHp > 0;
  const counterFacing = facingFromPoints(target.slot, from);
  const updatedTarget: BattleUnit = {
    ...target,
    hp: targetHp,
    ...(targetSurvives ? { facing: counterFacing } : {}),
  };

  const seq = state.seq + 1;
  const critText = critResult.crit ? ' · 暴击' : '';
  const text = backstab
    ? `${skill.name}从背后扎进去（-${amount} · 背袭 ×${backstabFactor(skill.backstabMultiplier)}${critText}）。`
    : `${skill.name}命中${zoneLabel(zone)}（-${amount}${critText}）。`;

  const enemies = state.enemies.map((unit) => (unit.id === target.id ? updatedTarget : unit));
  const events: BattleEvent[] = [
    ...(swapEvent ? [swapEvent] : []),
    {
      kind: 'attack',
      actorId: actor.id,
      targetId: target.id,
      targetSlot: target.slot,
      skillId: skill.id,
      skillName: skill.name,
      amount,
      zone,
      backstab,
      targetHp,
      from,
      ...(critResult.crit ? { crit: true, critMultiplier: critResult.multiplier } : {}),
      ...(redirectedFrom === undefined
        ? {}
        : { redirectedFrom, redirectedTo: target.id }),
      text,
    },
  ];
  let log = state.log;
  if (redirectText) log = appendLog(log, seq, redirectText, 'enemy', true);
  if (swapEvent) log = appendLog(log, seq, swapEvent.text, 'enemy', true);
  log = appendLog(log, seq, text, backstab || critResult.crit ? 'danger' : 'player');

  if (targetSurvives) {
    events.push({
      kind: 'enemy-face',
      actorId: target.id,
      facing: counterFacing,
      reason: 'hit',
      text: `${target.name}转过身，面朝${slotLabel(from)}。`,
    });
    log = appendLog(
      log,
      seq,
      `${target.name}转过身，面朝${slotLabel(from)}。`,
      'enemy',
      true,
    );
  }

  // 蒋妃 HP 归零 → 立即胜利（即便残余随从仍存活）；突围战不走 victory 结算。
  const bossDown = defeatedJiangfei(enemies);
  if (bossDown || (!setup.guardReinforce && allEnemiesDead({ ...state, enemies }))) {
    const victoryText = setup.victory.text;
    if (bossDown && enemies.some((unit) => unit.hp > 0)) {
      log = appendLog(log, seq, '蒋妃倒下的瞬间，残余的幻影随之崩解。', 'player');
    }
    log = appendLog(log, seq, victoryText, 'player');
    return {
      state: {
        ...state,
        phase: 'victory',
        activeId: null,
        pendingMove: null,
        party: state.party.map((unit) =>
          unit.id === actor.id ? { ...actor, slot: from, gauge: 0 } : unit,
        ),
        enemies,
        intents: {},
        seq,
        log,
      },
      events: [...events, { kind: 'victory', text: victoryText }],
    };
  }

  if (!targetSurvives) {
    log = appendLog(log, seq, `${target.name}散尽了。`, 'player');
  }

  const intents = { ...state.intents };
  if (!targetSurvives) delete intents[target.id];

  // 非背袭 + near-target：进入落点选择；没有空闲点就按普通行动结束。
  const pendingSlots =
    !backstab && skill.postHitMove === 'near-target'
      ? adjacentSlots(target.slot).filter(
          (slot) => slot !== from && !isSlotOccupied(state, slot),
        )
      : [];
  if (pendingSlots.length > 0) {
    const pending: PendingMove = {
      actorId: actor.id,
      targetId: target.id,
      targetSlot: target.slot,
      slots: pendingSlots,
    };
    return {
      state: {
        ...state,
        activeId: actor.id,
        party: state.party.map((unit) =>
          unit.id === actor.id ? { ...actor, slot: from } : unit,
        ),
        enemies,
        intents,
        pendingMove: pending,
        seq,
        log,
      },
      events,
    };
  }

  return finishPartyAction(
    state,
    { ...actor, slot: from },
    enemies,
    seq,
    log,
    events,
    intents,
  );
}

function applyEnemyAction(
  state: BattleState,
  setup: BattleSetup,
  enemy: BattleUnit,
  forceSkillId?: string,
): BattleActionResult {
  if (allPartyDead(state)) {
    const text = setup.defeat.text;
    return {
      state: {
        ...state,
        phase: 'defeat',
        activeId: null,
        pendingMove: null,
        intents: {},
        log: appendLog(state.log, state.seq, text, 'danger'),
      },
      events: [{ kind: 'defeat', cause: 'hp', text }],
    };
  }

  // 执行时按当前站位重新选目标：玩家移动后不会朝旧点位空放。
  // `forceSkillId` 是教程节拍用的「指定招式」，跳过选招（不看距离/冷却）。
  let planned =
    (forceSkillId ? planScriptedSkillIntent(state, setup, enemy.id, forceSkillId) : null) ??
    planEnemyIntent(state, setup, enemy.id);
  // 蒋妃永不移动：哪怕意图来源异常（剧本指定/旧意图），移动也一律降级为等待。
  if (planned && isKunningBossUnit(enemy) && planned.kind === 'move') planned = null;
  if (!planned) {
    const seq = state.seq + 1;
    const nearParty = state.party.some(
      (unit) => unit.hp > 0 && isAdjacentSlot(enemy.slot, unit.slot),
    );
    const text = isKunningBossUnit(enemy)
      ? `${enemy.name}端坐不动，静候时机。`
      : nearParty
        ? `${enemy.name}招式未就绪，蓄势待发。`
        : `${enemy.name}靠不近你，按住阵脚。`;
    const next: BattleState = {
      ...state,
      activeId: null,
      pendingMove: null,
      enemies: state.enemies.map((unit) =>
        unit.id === enemy.id
          ? { ...unit, gauge: 0, turnsSinceAttack: unit.turnsSinceAttack + 1 }
          : unit,
      ),
      enemyActions: state.enemyActions + 1,
      seq,
      log: appendLog(state.log, seq, text, 'enemy'),
    };
    return finishEnemyAction(next, setup, [{ kind: 'log', text, tone: 'enemy' }], enemy.id);
  }
  const intent = planned;
  state = { ...state, intents: { ...state.intents, [enemy.id]: planned } };

  const seq = state.seq + 1;

  if (intent.kind === 'summon') {
    const summonSkill = resolveSkill(intent.skillId);
    const slot = pickBossSummonSlot(state, enemy.slot);
    if (!slot) {
      // 场上无空位：本动改为等待（AI 已过滤，这里防御性兜底）。
      const text = `${enemy.name}端坐不动，静候时机。`;
      const next: BattleState = {
        ...state,
        activeId: null,
        pendingMove: null,
        enemies: state.enemies.map((unit) =>
          unit.id === enemy.id
            ? { ...unit, gauge: 0, turnsSinceAttack: unit.turnsSinceAttack + 1 }
            : unit,
        ),
        enemyActions: state.enemyActions + 1,
        seq,
        log: appendLog(state.log, seq, text, 'enemy'),
      };
      return finishEnemyAction(next, setup, [{ kind: 'log', text, tone: 'enemy' }], enemy.id);
    }
    const summonIndex = state.bossSummons ?? 0;
    // 类型交替：第 1 次（bossSummons=0）太监·幻影，第 2 次金吾卫，第 3 次太监……
    const kind = summonIndex % 2 === 0 ? 'eunuch' : 'guard';
    const template = KUNNING_ENEMY_TEMPLATES[kind];
    const unitId = nextEnemyInstanceId(state, template.type);
    const enemySetup = enemySetupFromTemplate(template, unitId);
    const unit = makeUnit(enemySetup, 'enemy', {
      slot,
      facing: 'left',
      art: enemySetup.art,
      behavior: enemySetup.behavior ?? 'chaser',
      codexId: enemySetup.codexId,
    });
    // 冷却口径：游标在自身回合开始时先 −1（beginTurn）。要让「冷却 base」表示间隔 base 次自身行动，
    // 施放时写入 base + 1：base=1 时下回合 2→1 不可用、再下回合 1→0 可用（隔 1 次自身行动）；
    // base=2（坤宁宫现行配置）时写入 3，之后第 1、2 次自身行动 3→2→1 不可用，第 3 次 1→0 恢复可用。
    const baseCooldown = Math.max(
      0,
      Math.floor(setup.bossRules?.summonCooldown ?? summonSkill.cooldown ?? 1),
    );
    const cooldowns =
      baseCooldown <= 0
        ? { ...enemy.cooldowns }
        : { ...enemy.cooldowns, [summonSkill.id]: baseCooldown + 1 };
    const text = `${enemy.name}轻抬凤袖，传下「${summonSkill.name}」——${unit.name}应声入场！`;
    const nextEnemy: BattleUnit = {
      ...enemy,
      gauge: 0,
      turnsSinceAttack: 0,
      cooldowns,
    };
    const events: BattleEvent[] = [
      {
        kind: 'summon',
        actorId: enemy.id,
        actorName: enemy.name,
        unitId: unit.id,
        unitCodexId: unit.codexId ?? template.type,
        unitName: unit.name,
        unitArt: unit.art ?? template.art,
        slot,
        text,
      },
    ];
    const next: BattleState = {
      ...state,
      activeId: null,
      pendingMove: null,
      enemies: [
        ...state.enemies.map((current) => (current.id === enemy.id ? nextEnemy : current)),
        unit,
      ],
      enemyActions: state.enemyActions + 1,
      bossSummons: summonIndex + 1,
      seq,
      log: appendLog(state.log, seq, text, 'enemy'),
    };
    return finishEnemyAction(next, setup, events, enemy.id);
  }

  if (intent.kind === 'move') {
    const blocked = isSlotOccupied(state, intent.to);
    const facing = intent.facing;
    const nextEnemy: BattleUnit = {
      ...enemy,
      slot: blocked ? enemy.slot : intent.to,
      facing,
      gauge: 0,
      // 挪位不算出手：计数继续累加，所以站桩怪会连着走，直到真打到人。
      turnsSinceAttack: enemy.turnsSinceAttack + 1,
    };
    const text = blocked
      ? `${enemy.name}想挪到${slotLabel(intent.to)}，被你挡住了。`
      : `${enemy.name}挪到${slotLabel(intent.to)}，面朝${facingLabel(facing)}。`;
    const events: BattleEvent[] = [
      {
        kind: 'enemy-move',
        actorId: enemy.id,
        from: enemy.slot,
        to: intent.to,
        facing,
        blocked,
        text,
      },
    ];
    const next: BattleState = {
      ...state,
      activeId: null,
      pendingMove: null,
      enemies: state.enemies.map((unit) => (unit.id === enemy.id ? nextEnemy : unit)),
      enemyActions: state.enemyActions + 1,
      seq,
      log: appendLog(state.log, seq, text, 'enemy'),
    };
    return finishEnemyAction(next, setup, events, enemy.id);
  }

  if (intent.kind === 'buff') {
    const buffTarget = state.enemies.find((unit) => unit.id === intent.targetId && unit.hp > 0);
    const buffSkill = resolveSkill(intent.skillId);
    if (!buffTarget) {
      const seq = state.seq + 1;
      const text = `${enemy.name}靠不近你，按住阵脚。`;
      const next: BattleState = {
        ...state,
        activeId: null,
        pendingMove: null,
        enemies: state.enemies.map((unit) =>
          unit.id === enemy.id
            ? { ...unit, gauge: 0, turnsSinceAttack: unit.turnsSinceAttack + 1 }
            : unit,
        ),
        enemyActions: state.enemyActions + 1,
        seq,
        log: appendLog(state.log, seq, text, 'enemy'),
      };
      return finishEnemyAction(next, setup, [{ kind: 'log', text, tone: 'enemy' }], enemy.id);
    }
    const seq = state.seq + 1;
    const facing = facingFromPoints(enemy.slot, buffTarget.slot);
    const status = makeStatus(buffSkill, enemy.id, seq);
    const cooldowns =
      buffSkill.cooldown === undefined || buffSkill.cooldown <= 0
        ? { ...enemy.cooldowns }
        : { ...enemy.cooldowns, [buffSkill.id]: buffSkill.cooldown };
    const enemies = state.enemies.map((unit) => {
      let nextUnit = unit;
      if (unit.id === enemy.id) {
        nextUnit = { ...nextUnit, facing, gauge: 0, turnsSinceAttack: 0, cooldowns };
      }
      if (unit.id === buffTarget.id) nextUnit = applyStatus(nextUnit, status);
      return nextUnit;
    });
    const text = `${enemy.name}对${buffTarget.name}施展${buffSkill.name}——${buffTarget.name}获得「${status.name}」（${statusKindLabel(status.kind)}）：${status.desc}`;
    const events: BattleEvent[] = [
      {
        kind: 'enemy-face',
        actorId: enemy.id,
        facing,
        reason: 'aim',
        text: `${enemy.name}转身，面朝${slotLabel(buffTarget.slot)}。`,
      },
      {
        kind: 'status-apply',
        actorId: enemy.id,
        targetId: buffTarget.id,
        targetTeam: 'enemy',
        skillId: buffSkill.id,
        skillName: buffSkill.name,
        statusId: status.id,
        statusName: status.name,
        statusKind: status.kind,
        statusDesc: status.desc,
        critDelta: status.critDelta,
        dodgeDelta: status.dodgeDelta,
        turns: status.remainingTurns,
        text,
      },
    ];
    const next: BattleState = {
      ...state,
      activeId: null,
      pendingMove: null,
      enemies,
      enemyActions: state.enemyActions + 1,
      seq,
      log: appendLog(state.log, seq, text, 'enemy'),
    };
    return finishEnemyAction(next, setup, events, enemy.id);
  }

  const skill = resolveSkill(intent.skillId);
  // 对局在自己的回合开始时先扣一格。剧情精英的冷却 1 必须真正隔过下一次出手。
  const actionCooldown = (skill.cooldown ?? 0) + Number(!!skill.cooldown && enemy.id === setup.extraction?.eliteId);
  const target = state.party.find((unit) => unit.id === intent.targetId && unit.hp > 0) ?? null;
  const targetSlot = target?.slot ?? intent.targetSlot;
  const hit = target !== null && intent.hitSlots.includes(target.slot);

  const dodge = hit && target ? tryDodge(state, target, enemy, skill.id, intent.aoe) : null;
  if (dodge && target) {
    const nextEnemy: BattleUnit = {
      ...enemy,
      facing: intent.facing,
      gauge: 0,
      turnsSinceAttack: 0,
      cooldowns:
        skill.cooldown === undefined || skill.cooldown <= 0
          ? { ...enemy.cooldowns }
          : { ...enemy.cooldowns, [skill.id]: actionCooldown },
    };
    const party = state.party.map((unit) =>
      unit.id === target.id ? { ...unit, slot: dodge.to } : unit,
    );
    const text = `${skill.name}擦过——你闪到${slotLabel(dodge.to)}。`;
    const events: BattleEvent[] = [
      {
        kind: 'enemy-face',
        actorId: enemy.id,
        facing: intent.facing,
        reason: 'aim',
        text: `${enemy.name}转身，面朝${slotLabel(intent.aim)}。`,
      },
      {
        kind: 'dodge',
        actorId: target.id,
        attackerId: enemy.id,
        skillId: skill.id,
        from: targetSlot,
        to: dodge.to,
        aoe: intent.aoe,
        text: `你闪到${slotLabel(dodge.to)}。`,
      },
      {
        kind: 'enemy-skill',
        actorId: enemy.id,
        targetId: target.id,
        targetSlot,
        skillId: skill.id,
        skillName: skill.name,
        from: enemy.slot,
        aim: intent.aim,
        facing: intent.facing,
        hitSlots: intent.hitSlots,
        hit: false,
        amount: 0,
        targetHp: target.hp,
        aoe: intent.aoe,
        dodged: true,
        text,
      },
    ];
    const next: BattleState = {
      ...state,
      activeId: null,
      pendingMove: null,
      party,
      enemies: state.enemies.map((unit) => (unit.id === enemy.id ? nextEnemy : unit)),
      enemyActions: state.enemyActions + 1,
      seq,
      log: appendLog(state.log, seq, text, 'player'),
    };
    return finishEnemyAction(next, setup, events, enemy.id);
  }

  const critResult = hit && target ? rollCrit(state, enemy, target, skill.id) : null;
  const damage =
    hit && target
      ? computeDamage({
          atk: enemy.atk,
          power: skill.power,
          backstab: false,
          defense: target.defense,
          backstabDefensePierce: 0,
          guarding: target.guarding,
          ...(critResult?.crit ? { critMultiplier: critResult.multiplier } : {}),
        })
      : 0;
  const lethalPrevented = !!setup.extraction && !!target && damage >= target.hp;
  const amount = lethalPrevented && target ? target.hp - 1 : damage;
  const targetHp = target ? Math.max(0, target.hp - amount) : 0;
  const targetSurvives = target !== null && targetHp > 0;
  const statMod = skill.statModifier;
  const debuffStatus =
    hit && target !== null && targetSurvives && (statMod !== undefined || skill.statusId !== undefined)
      ? makeStatus(skill, enemy.id, seq)
      : null;

  const nextEnemy: BattleUnit = {
    ...enemy,
    facing: intent.facing,
    gauge: 0,
    turnsSinceAttack: 0,
    cooldowns:
      skill.cooldown === undefined || skill.cooldown <= 0
        ? { ...enemy.cooldowns }
        : { ...enemy.cooldowns, [skill.id]: actionCooldown },
  };
  const party = target
    ? state.party.map((unit) => {
        if (unit.id !== target.id) return unit;
        const damaged = { ...unit, hp: targetHp };
        const recovered = unit.guarding && hit && amount > 0 ? recoverWill(damaged, 1) : damaged;
        return debuffStatus ? applyStatus(recovered, debuffStatus) : recovered;
      })
    : state.party;

  const critText = critResult?.crit ? ' · 暴击' : '';
  const statusSuffix =
    debuffStatus && target
      ? ` · ${target.name}陷入「${debuffStatus.name}」（${debuffStatus.desc.replace(/。$/, '')}）`
      : '';
  // 只有防御减半真的让结算伤害下降时才标注「防御减半」；若防御前最低保底也已是 1 点，
  // 标「防御减半 -1」会让玩家误以为不防御是 2 点（实际同为 1 点）。
  const unguardedAmount =
    target !== null
      ? computeDamage({
          atk: enemy.atk,
          power: skill.power,
          backstab: false,
          defense: target.defense,
          backstabDefensePierce: 0,
          guarding: false,
          ...(critResult?.crit ? { critMultiplier: critResult.multiplier } : {}),
        })
      : amount;
  const guardSuffix =
    target?.guarding && damage < unguardedAmount ? ' · 防御减半' : '';
  const text = hit
    ? `${skill.name}命中${slotLabel(targetSlot)}（-${amount}${critText}${guardSuffix}）${statusSuffix}。`
    : `${skill.name}扫过${slotLabel(targetSlot)}，打空了。`;
  const events: BattleEvent[] = [
    {
      kind: 'enemy-face',
      actorId: enemy.id,
      facing: intent.facing,
      reason: 'aim',
      text: `${enemy.name}转身，面朝${slotLabel(intent.aim)}。`,
    },
    {
      kind: 'enemy-skill',
      actorId: enemy.id,
      targetId: target?.id ?? intent.targetId,
      targetSlot,
      skillId: skill.id,
      skillName: skill.name,
      from: enemy.slot,
      aim: intent.aim,
      facing: intent.facing,
      hitSlots: intent.hitSlots,
      hit,
      amount,
      targetHp,
      ...(lethalPrevented ? { lethalPrevented: true } : {}),
      aoe: intent.aoe,
      ...(critResult?.crit ? { crit: true, critMultiplier: critResult.multiplier } : {}),
      text,
    },
  ];
  if (debuffStatus && target) {
    events.push({
      kind: 'status-apply',
      actorId: enemy.id,
      targetId: target.id,
      targetTeam: 'party',
      skillId: skill.id,
      skillName: skill.name,
      statusId: debuffStatus.id,
      statusName: debuffStatus.name,
      statusKind: debuffStatus.kind,
      statusDesc: debuffStatus.desc,
      critDelta: debuffStatus.critDelta,
      dodgeDelta: debuffStatus.dodgeDelta,
      turns: debuffStatus.remainingTurns,
      text: `${target.name}陷入「${debuffStatus.name}」（${statusKindLabel(debuffStatus.kind)}）——${debuffStatus.desc}`,
    });
  }
  let log = appendLog(state.log, seq, text, hit ? 'enemy' : 'normal');

  if (target && !targetSurvives) {
    if (party.every((unit) => unit.hp <= 0)) {
      const defeatText = setup.defeat.text;
      log = appendLog(log, seq, defeatText, 'danger');
      return {
        state: {
          ...state,
          phase: 'defeat',
          activeId: null,
          pendingMove: null,
          party,
          enemies: state.enemies.map((unit) => (unit.id === enemy.id ? nextEnemy : unit)),
          intents: {},
          enemyActions: state.enemyActions + 1,
          seq,
          log,
        },
        events: [...events, { kind: 'defeat', cause: 'hp', text: defeatText }],
      };
    }
    log = appendLog(log, seq, `${target.name}倒下了。`, 'danger');
  }

  const next: BattleState = {
    ...state,
    activeId: null,
    pendingMove: null,
    party,
    enemies: state.enemies.map((unit) => (unit.id === enemy.id ? nextEnemy : unit)),
    enemyActions: state.enemyActions + 1,
    seq,
    log,
  };
  return finishEnemyAction(next, setup, events, enemy.id);
}

/**
 * 怪物行动后的统一收尾：先判清除协议，再只重算**这只怪**的下一意图
 * （其他怪物的意图保持锁定）。
 */
function finishEnemyAction(
  state: BattleState,
  setup: BattleSetup,
  events: readonly BattleEvent[],
  enemyId: string,
): BattleActionResult {
  const protocol = maybeProtocol(state, setup, events);
  if (protocol) return protocol;

  const current = state.enemies.find((unit) => unit.id === enemyId);
  const intents = { ...state.intents };
  if (current && current.hp > 0) {
    const planned = planEnemyIntent(state, setup, enemyId);
    if (planned) intents[enemyId] = planned;
    else delete intents[enemyId];
  } else {
    delete intents[enemyId];
  }
  return { state: { ...state, pendingMove: null, intents }, events };
}

function maybeProtocol(
  state: BattleState,
  setup: BattleSetup,
  events: readonly BattleEvent[],
): BattleActionResult | null {
  const script = setup.script;
  if (!script) return null;
  if (state.enemyActions < script.protocolAfterEnemyActions) return null;

  const text = script.protocolText;
  let log = appendLog(state.log, state.seq, text, 'danger');
  log = appendLog(log, state.seq, setup.defeat.text, 'danger');
  return {
    state: {
      ...state,
      phase: 'defeat',
      activeId: null,
      pendingMove: null,
      party: state.party.map((unit) => ({
        ...unit,
        hp: 0,
        gauge: 0,
        guarding: false,
      })),
      intents: {},
      log,
    },
    events: [
      ...events,
      { kind: 'protocol', amount: script.protocolDamage, text },
      { kind: 'defeat', cause: 'protocol', text: setup.defeat.text },
    ],
  };
}

/** 这台战斗玩家能不能攻击（第一场没有「解」）。 */
export function playerCanAttack(setup: BattleSetup, partyId?: string): boolean {
  const party = partyId
    ? setup.party.find((unit) => unit.id === partyId)
    : setup.party[0];
  return (party?.skills.length ?? 0) > 0;
}

export interface PlayerAttackPreview {
  readonly skillId: string;
  readonly skillName: string;
  readonly zone: Zone;
  readonly backstab: boolean;
  readonly amount: number;
  readonly from: SlotId;
  /** 帝心所钟：发生转移时，`targetId/targetSlot` 为实际承伤友方；未转移省略。 */
  readonly targetId?: string;
  readonly targetSlot?: SlotId;
  readonly redirectedFrom?: string;
  readonly redirectedTo?: string;
  /**
   * 防御协议：本次攻击会先由相邻守卫换位承伤时，记为被挡下的原目标 id；
   * 此时 `targetId/targetSlot` 是换位后的守卫（实际承伤者），背袭 / 伤害按守卫重算。
   */
  readonly guardSwappedFrom?: string;
}

/** 玩家技能的实际威力（已乘技能等级倍率）；预览与结算必须共用这一份，不能各算各的。 */
function playerSkillPower(
  actor: Pick<BattleUnit, 'skillLevels'>,
  skill: Pick<SkillDef, 'id' | 'power'>,
): number {
  return skill.power * skillPowerMultiplier(actor.skillLevels?.[skill.id] ?? 1);
}

/** HUD 用的攻击预览。技能没解锁/目标不存在/不相邻时返回 null。 */
export function previewPlayerAttack(
  state: BattleState,
  setup: BattleSetup,
  skillId: string,
  targetId: string,
): PlayerAttackPreview | null {
  const actor = activeParty(state);
  if (!actor) return null;
  const setupParty = partySetup(setup, actor.id);
  if (!setupParty?.skills.includes(skillId)) return null;
  const skill = getSkill(skillId);
  if (!skill) return null;

  const intendedTarget = state.enemies.find((unit) => unit.id === targetId && unit.hp > 0);
  if (!intendedTarget) return null;
  if (!isAdjacentSlot(actor.slot, intendedTarget.slot)) return null;

  const from = actor.slot;
  const redirect = resolveDixinRedirect(state, setup, intendedTarget, skill.hit === 'all-slots');
  let target = redirect.target;
  const redirectedFrom = redirect.redirectedFrom;
  // 防御协议（被动）：与 `applyBattleAction` 共用同一份 planGuardProtocolSwap——
  // 会触发换位时，预览的承伤者 / 点位 / 背袭 / 预计伤害必须按换位后的守卫算，
  // 不能还按被挡下的原目标给一份与落地结算不一致的提示。
  const guardSwap = planGuardProtocolSwap(state, setup, target, {
    attackerId: actor.id,
    skillId: skill.id,
  });
  const guardSwappedFrom = guardSwap?.ally.id;
  if (guardSwap) {
    target = { ...guardSwap.guard, slot: guardSwap.ally.slot };
  }
  const targetFacing = target.facing ?? facingFromPoints(target.slot, from);
  const zone = zoneOfPoint(from, target.slot, targetFacing);
  const backstab = skill.positional && isBackstabPoint(from, target.slot, targetFacing);
  const amount = computeDamage({
    atk: actor.atk,
    power: playerSkillPower(actor, skill),
    backstab,
    ...(skill.backstabMultiplier === undefined
      ? {}
      : { backstabMultiplier: skill.backstabMultiplier }),
    defense: target.defense,
    ...(skill.backstabDefensePierce === undefined
      ? {}
      : { backstabDefensePierce: skill.backstabDefensePierce }),
    guarding: false,
  });
  return {
    skillId: skill.id,
    skillName: skill.name,
    zone,
    backstab,
    amount,
    from,
    ...(redirectedFrom === undefined && guardSwappedFrom === undefined
      ? {}
      : {
          targetId: target.id,
          targetSlot: target.slot,
        }),
    ...(redirectedFrom === undefined ? {} : { redirectedFrom, redirectedTo: target.id }),
    ...(guardSwappedFrom === undefined ? {} : { guardSwappedFrom }),
  };
}

export { livingEnemies, livingParty };
