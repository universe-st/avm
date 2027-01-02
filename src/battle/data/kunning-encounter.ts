import type { BattleEnemySetup, BattlePartySetup, BattleSetup } from '../types';
import { BATTLE_FIELD_CAP, battleGroupFromChasers } from '../../map/core/alarm';
import {
  CH01_KUNNING_BATTLE_ID,
  CH01_KUNNING_BATTLE_TITLE,
  KUNNING_DEFEAT,
  KUNNING_ENEMY_TEMPLATES,
  KUNNING_VICTORY,
  kunningEnemyFromTemplate,
  uniqueEnemyNames,
  type KunningEnemyKind,
} from './kunning-battle';
import { enemySetupFromTemplate } from './enemy-template';
import { defaultParty } from './party';
import { normalizeRunState, type RunStateV1 } from '../../rpg/run-state';

/**
 * 坤宁宫普通遭遇战（2026-12-29）：动态编制 + 往返契约，结构沿用 `cining-encounter.ts`。
 *
 * 编制规则（与御膳房/慈宁宫一致）：**场上人数 = 同时追击数 × 2**，场上最多 4 只，
 * 其余进 `reserve`，场上死一只从舞台边缘补一只；每只追击者对应两只同种幻影
 * （`floor(index / 2)` 取来源种类），只允许 `eunuch` / `guard` 两类。
 *
 * 与慈宁宫的两点差异：
 * 1. `arena: 'kunning'`；
 * 2. 不设 `noInfiltration`（普通遭遇沿用 10% 矿工蚀变）；突围战 / Boss 战各自设 true。
 */

/** 固定舞台预览 setup（`?stage=battle.ch01.kunning`）：太监·幻影 + 金吾卫各 1，中七点随机池。 */
export const CH01_KUNNING_BATTLE: BattleSetup = {
  id: CH01_KUNNING_BATTLE_ID,
  title: CH01_KUNNING_BATTLE_TITLE,
  arena: 'kunning',
  party: defaultParty(),
  enemySpawn: 'middle-seven',
  enemies: [
    kunningEnemyFromTemplate(KUNNING_ENEMY_TEMPLATES.eunuch, 'eunuch-phantom#1', undefined),
    kunningEnemyFromTemplate(KUNNING_ENEMY_TEMPLATES.guard, 'guard-cining#1', undefined),
  ],
  intro: {
    badge: 'ENCOUNTER / DREAM',
    title: CH01_KUNNING_BATTLE_TITLE,
    target: '太监·幻影 / 金吾卫',
    lines: [],
    ruleText: '',
  },
  victory: KUNNING_VICTORY,
  defeat: KUNNING_DEFEAT,
};

/** 探索侧能提供的进战事实。 */
export interface KunningEncounterInput {
  /** 同时追击你的怪数量（至少 1）。 */
  readonly chasers: number;
  /**
   * 参战来源的种类，按「谁先贴上来」排序；省略 = `['eunuch']`。
   * 每个来源对应 2 只同种幻影；来源少于编制时按 `floor(index/2) % kinds.length` 轮转。
   */
  readonly kinds?: readonly KunningEnemyKind[];
  /**
   * 先手（判定真值 `src/map/core/stealth.ts` 的 `resolveEngagement()`）：
   * 「?」或正面主动攻击 = `party`；「!」追击中主动攻击 = `null`；被追到 = `enemy`。
   */
  readonly initiative?: 'party' | 'enemy' | null;
  /** 只影响战斗曲（被追击进入 → 《梁上君子 · 追击》），与先手无关。 */
  readonly chase?: boolean;
  /** 本次真实参战的地图怪稳定 id（只写巡逻 id，不写幻影/援军 id）。 */
  readonly clearedIds?: readonly string[];
  /** 场上同时最多几只；省略 4。 */
  readonly fieldCap?: number;
  /** 玩家队伍；省略 = Lv.1 默认队伍（正式流程由场景从 RunState 覆盖）。 */
  readonly party?: readonly BattlePartySetup[];
  /** 战斗内道具快照；省略 = 无道具。 */
  readonly items?: Readonly<Record<string, number>>;
}

/** 探索侧交给战斗原样带回的周目快照（不解读，只透传）。 */
export type KunningCarry = Readonly<Record<string, unknown>>;

/** 战斗结束后回到探索的落点。 */
export interface KunningBattlePoint {
  readonly x: number;
  readonly y: number;
  /** 弧度，玩家被打断时的朝向。 */
  readonly heading?: number;
}

/** 场景 → 战斗的启动数据（`enterModule(this, 'battleKunning', payload)`）。 */
export interface KunningBattleLaunch {
  readonly encounterId: typeof CH01_KUNNING_BATTLE_ID;
  readonly encounter: KunningEncounterInput;
  readonly returnTo: 'kunning';
  readonly resumeAt?: 'explore';
  readonly point?: KunningBattlePoint;
  readonly preview?: boolean;
  readonly seed?: number;
  readonly carry?: KunningCarry;
  /** 便捷字段：优先取 `encounter.clearedIds`。 */
  readonly clearedIds?: readonly string[];
}

/**
 * 战斗 → 场景的返场数据（`enterModule(this, 'ch01Kunning', payload)`）。
 *
 * 胜利把 `cleared` 累加进 `state.cleared`；战败 `cleared` 为空、玩家落 `point` + 宽限。
 */
export interface KunningBattleReturn {
  readonly retry: 'explore';
  readonly victory: boolean;
  readonly cleared: readonly string[];
  readonly point?: KunningBattlePoint;
  readonly preview?: boolean;
  readonly carry?: KunningCarry;
}

/** 从 carry 里读预览周目（口径同 `readCiningCarryRun`）。 */
export function readKunningCarryRun(
  carry: Readonly<Record<string, unknown>> | undefined,
): RunStateV1 | null {
  if (!carry) return null;
  return normalizeRunState(carry.run);
}

function normalizeIds(ids: readonly string[] | undefined): string[] {
  if (!ids || ids.length === 0) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (typeof id !== 'string') continue;
    const key = id.trim();
    if (key === '' || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

/** 本场真正参战的巡逻 id（`encounter` 优先，其次顶层便捷字段）。 */
export function kunningEngagedIds(
  input: KunningEncounterInput | null | undefined,
  fallback?: readonly string[],
): string[] {
  const fromEncounter = normalizeIds(input?.clearedIds);
  if (fromEncounter.length > 0) return fromEncounter;
  return normalizeIds(fallback);
}

/**
 * 本场坤宁宫普通遭遇的稳定 source（持久化遭遇 seed 的键）：
 * 参战巡逻 id 集合 + 编制种类 + 进入方式 + 先手 + 追击数。
 * 突围战 / Boss 战不参与（`noInfiltration: true`，不解析这条 seed）。
 */
export function kunningEncounterSourceKey(input: KunningEncounterInput): string {
  const ids = normalizeIds(input.clearedIds);
  ids.sort();
  const kinds = input.kinds && input.kinds.length > 0 ? input.kinds.join(',') : 'eunuch';
  const engagement = input.chase === true ? 'chase' : 'direct';
  const initiative = input.initiative ?? 'normal';
  const chasers = Number.isFinite(input.chasers) ? Math.max(1, Math.floor(input.chasers)) : 1;
  return `${ids.join(',') || 'unknown'}|${kinds}|${engagement}|${initiative}|${chasers}`;
}

/** 按「同时追击数」生成一场坤宁宫普通遭遇战（纯函数，同输入同输出）。 */
export function buildKunningEncounter(input: KunningEncounterInput): BattleSetup {
  const fieldCap = Math.max(1, Math.floor(input.fieldCap ?? BATTLE_FIELD_CAP));
  const group = battleGroupFromChasers(Math.max(1, Math.floor(input.chasers)), fieldCap);

  const kinds: readonly KunningEnemyKind[] =
    input.kinds && input.kinds.length > 0 ? input.kinds : ['eunuch'];

  const perType = new Map<string, number>();
  const makeEnemy = (index: number): BattleEnemySetup => {
    const kind = kinds[Math.floor(index / 2) % kinds.length] ?? 'eunuch';
    const template = KUNNING_ENEMY_TEMPLATES[kind];
    const seq = (perType.get(template.type) ?? 0) + 1;
    perType.set(template.type, seq);
    return enemySetupFromTemplate(template, `${template.type}#${seq}`);
  };

  const all = Array.from({ length: group.total }, (_value, index) => makeEnemy(index));
  const field = all.slice(0, group.field);
  const reserve = all.slice(group.field);

  return {
    id: CH01_KUNNING_BATTLE_ID,
    title: CH01_KUNNING_BATTLE_TITLE,
    arena: 'kunning',
    party: input.party ? [...input.party] : defaultParty(),
    ...(input.items === undefined ? {} : { items: { ...input.items } }),
    enemySpawn: 'middle-seven',
    enemies: field,
    ...(reserve.length > 0 ? { reserve } : {}),
    ...(input.initiative ? { initiative: input.initiative } : {}),
    ...(input.chase ? { chase: true } : {}),
    intro: {
      badge: 'ENCOUNTER / DREAM',
      title: CH01_KUNNING_BATTLE_TITLE,
      target: uniqueEnemyNames(field.map((enemy) => enemy.name)),
      lines: [],
      ruleText: '',
    },
    victory: KUNNING_VICTORY,
    defeat: KUNNING_DEFEAT,
  };
}

/** 返场结算的唯一判定：胜利清掉本次真实参战巡逻 id，战败一只都不清。 */
export function kunningBattleOutcome(
  input: KunningEncounterInput | null | undefined,
  victory: boolean,
  fallbackClearedIds?: readonly string[],
): { readonly cleared: readonly string[] } {
  if (!victory) return { cleared: [] };
  return { cleared: kunningEngagedIds(input, fallbackClearedIds) };
}

/** 组装返回给坤宁宫场景的 payload（预览走同一套结果，只多 preview: true）。 */
export function kunningReturnPayload(
  input: KunningEncounterInput | null | undefined,
  options: {
    readonly victory: boolean;
    readonly preview?: boolean;
    readonly point?: KunningBattlePoint;
    readonly fallbackClearedIds?: readonly string[];
    readonly carry?: KunningCarry;
  },
): KunningBattleReturn {
  const outcome = kunningBattleOutcome(input, options.victory, options.fallbackClearedIds);
  return {
    retry: 'explore',
    victory: options.victory,
    cleared: outcome.cleared,
    ...(options.point ? { point: options.point } : {}),
    preview: options.preview === true,
    ...(options.carry ? { carry: options.carry } : {}),
  };
}

export { CH01_KUNNING_BATTLE_ID };
export type { KunningEnemyKind } from './kunning-battle';

/** 场景做 `phase=victory` 预览时可直接从这里取（实现与常量在 Boss 文件，仍走真实 reducer）。 */
export {
  KUNNING_BOSS_VICTORY_PREVIEW_LEVEL,
  kunningBossVictoryPreviewRun,
} from './kunning-boss-battle';
