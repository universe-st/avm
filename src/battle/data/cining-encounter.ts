import type { BattleEnemySetup, BattlePartySetup, BattleSetup } from '../types';
import { BATTLE_FIELD_CAP, battleGroupFromChasers } from '../../map/core/alarm';
import {
  CH01_CINING_BATTLE_ID,
  CH01_CINING_BATTLE_TITLE,
  CINING_DEFEAT,
  CINING_ENEMY_TEMPLATES,
  CINING_KEY_HOLDER_ID,
  CINING_VICTORY,
  uniqueEnemyNames,
  type CiningEnemyKind,
} from './cining-battle';
import { enemySetupFromTemplate } from './enemy-template';
import { defaultParty } from './party';
import { maxHpForLevel } from '../../rpg/level';
import { normalizeRunState, previewRun, type RunStateV1 } from '../../rpg/run-state';

/**
 * 慈宁宫遭遇战的「动态编制」与**往返契约**（2026-12-19 C3）。
 *
 * 编制规则沿用御膳房，一个字不改（`docs/DESIGN-BATTLE.md` / `src/map/core/alarm.ts`）：
 * **战斗人数 = 同时追击数 × 2**，场上最多 4 只，其余进 `reserve`，场上死一只从舞台边缘补一只。
 *
 * 慈宁宫自己的两条差异：
 * 1. 编制里**只允许** `eunuch` / `guard` 两种（不带厨子、帮厨、残影）；
 * 2. 每个追击者对应**两只同种**幻影（`floor(index / 2)` 取来源种类）——
 *    这样「1 只金吾卫追上来 → 打 2 只金吾卫」「太监+金吾卫一起追 → 各 2 只」读得出来。
 *
 * 本文件是纯逻辑（不 import Phaser）：场景只负责把 `CiningEnterInput` 变成 payload、把
 * `CiningBattleReturn` 交给 C2；判定/编制/钥匙归属都在这里，场景里不许再写第二套。
 */

/** 探索侧（enemies）能提供的进战事实。 */
export interface CiningEncounterInput {
  /** 同时追击你的怪数量（至少 1）。 */
  readonly chasers: number;
  /**
   * 参战来源的种类，按「谁先贴上来」排序；省略 = `['eunuch']`。
   *
   * 每个来源对应 2 只同种幻影；来源少于编制时按 `floor(index/2) % kinds.length` 轮转。
   */
  readonly kinds?: readonly CiningEnemyKind[];
  /**
   * 先手（判定真值 `src/map/core/stealth.ts` 的 `resolveEngagement()`）：
   * 「?」或正面主动攻击 = `party`；「!」追击中主动攻击 = `null`（按速度）；
   * 被追到 = `enemy`；背刺成功根本不进战斗。
   */
  readonly initiative?: 'party' | 'enemy' | null;
  /** 这场是不是「被追击进入」的：只影响战斗曲（《梁上君子 · 追击》），与先手无关。 */
  readonly chase?: boolean;
  /**
   * 本次参战名单里**是否含持钥金吾卫**。
   *
   * 由探索侧按稳定 id 判（`clearedIds.includes(CINING_KEY_HOLDER_ID)`），
   * 战斗侧再用 id 复核一次（`ciningBattleOutcome`）——两层都过才给钥匙。
   */
  readonly keyHolder?: boolean;
  /** 本次真实参战的地图怪稳定 id（只写巡逻 id，不写幻影/援军 id）。 */
  readonly clearedIds?: readonly string[];
  /** 场上同时最多几只；省略 4。 */
  readonly fieldCap?: number;
  /** 玩家队伍；省略 = Lv.1 默认队伍（预览/测试用，正式流程由场景从 RunState 覆盖）。 */
  readonly party?: readonly BattlePartySetup[];
}

/**
 * 探索侧交给战斗**原样带回**的整份周目快照（2026-12-19 lead 复核）。
 *
 * 为什么需要它：C2 每次 `create()` 都会 `new FieldBag()`，所以「只带回清怪 id 与钥匙」
 * 会让返场后的慈宁宫丢掉机关状态、20 箱、已清怪与探索记录——玩家打一场回来发现门又关了。
 * 战斗**不解读**这份数据（不 import `CiningState` / `FieldBag` 的类型，避免两边 schema 缠在一起），
 * 只保证：进战拿到的对象，返场原样送回；清怪/钥匙另用 `cleared` / `keyEarned` 表达，
 * 由 C2 先恢复 `carry` 再归约这两项（预览同样恢复，但只在内存里）。
 *
 * 约定：必须是 JSON 可序列化的快照（存档/预览重放都走同一条路）。
 */
export type CiningCarry = Readonly<Record<string, unknown>>;

/**
 * 显式 `phase=victory` 舞台预览用的**演示周目**（2026-12-19 复核口径）。
 *
 * 为什么需要它：`buildPreviewState(...,'victory')` 是拿一套朴素的自动战斗**真打一场**
 * （`previewCombatAction` 只会「打相邻最低血、否则走一步」）。Lv.1 预览队伍碰上有甲的金吾卫
 * （HP 48 / 防御 4 / 攻击 12）**必输**（实测种子 1–20 全败），于是「胜利结算」这个画面根本到不了。
 * 但这是**预览队伍的等级问题，不是关卡问题**：探索预览本来就不代表正式进度。
 *
 * 口径（复核要求）：只给**显式 victory 预览**换一份演示等级，仍走正常 reducer 实打获胜；
 * 打不赢就退回重算的 mid。**不许**直接把敌人血量清零伪造胜利。
 * 实测（`.tmp` 扫描，种子 1–12）：Lv.6 → 标准双怪 12/12、混合四只 12/12、四金吾卫 12/12。
 * 正式流程与 `phase=mid|opening|defeat` 一格都不改。
 */
export const CINING_VICTORY_PREVIEW_LEVEL = 6;

/**
 * 从探索侧送进来的 `carry.run` 里读「预览周目」。
 *
 * 预览里的背包/等级/HP 只有这一份真值（C2 每次 `create()` 都会重建 FieldBag），
 * 所以进战必须真的读它、战后把结算后的 run 写回去；坏数据（缺字段/旧版本/非对象）返回 null，
 * 让调用方退回 Lv.1 样本，不覆盖记忆里的东西。
 */
export function readCiningCarryRun(
  carry: Readonly<Record<string, unknown>> | undefined,
): RunStateV1 | null {
  if (!carry) return null;
  return normalizeRunState(carry.run);
}

export function ciningVictoryPreviewRun(): RunStateV1 {
  const base = previewRun();
  const hp = maxHpForLevel(CINING_VICTORY_PREVIEW_LEVEL);
  return {
    ...base,
    party: base.party.map((character) => ({
      ...character,
      level: CINING_VICTORY_PREVIEW_LEVEL,
      exp: 0,
      hp,
    })),
  };
}

/** 战斗结束后回到探索的落点（遇敌点，不是出生点）。 */
export interface CiningBattlePoint {
  readonly x: number;
  readonly y: number;
  /** 弧度，玩家被打断时的朝向；C2 用它恢复八向。 */
  readonly heading?: number;
}

/**
 * 场景 → 战斗的启动数据（`enterModule(this, 'battleCining', payload)`）。
 *
 * 字段名与御膳房 payload 同构（`returnTo` / `point` / `preview`），只把 `returnTo` 换成 `'cining'`，
 * 并用 `encounter.clearedIds` 取代单只的 `clearedEnemyId`（一场可能同时清掉几只巡逻）。
 */
export interface CiningBattleLaunch {
  readonly encounterId: typeof CH01_CINING_BATTLE_ID;
  readonly encounter: CiningEncounterInput;
  readonly returnTo: 'cining';
  /** 与御膳房一致的检查点名；慈宁宫只有自由探索，写别的值按 `explore` 处理。 */
  readonly resumeAt?: 'explore';
  readonly point?: CiningBattlePoint;
  readonly preview?: boolean;
  readonly seed?: number;
  /**
   * 探索侧整份周目快照（机关 / 箱子 / 已清怪 / 探索记录……）。战斗只存不读，返场原样送回。
   *
   * 不传也合法（战斗不需要它就能打完），但**正式流程与预览都应传**：
   * 否则 C2 返场时只能拿到清怪与钥匙，机关与箱子会被 `new FieldBag()` 清空。
   */
  readonly carry?: CiningCarry;
  /**
   * 便捷字段：允许调用方把参战 id 放在顶层（与 `point` / `preview` 同级）。
   *
   * 优先取 `encounter.clearedIds`；两边都写时以 encounter 为准，避免「一份真值两个来源」。
   */
  readonly clearedIds?: readonly string[];
}

/**
 * 战斗 → 场景的返场数据（`enterModule(this, 'ch01Cining', payload)`）。
 *
 * C2 的消费口径（已对齐）：胜利把 `cleared` **累加**进 `state.cleared`，`keyEarned === true`
 * 才置 `state.hasKey` 并清掉地面钥匙；战败 `cleared` 为空、一只都不清，玩家落 `point` + 宽限。
 */
export interface CiningBattleReturn {
  readonly retry: 'explore';
  readonly victory: boolean;
  /** 本次真正清掉的巡逻 id；战败为空。预览与正式同一套结果（C2 在内存里归约、不写盘）。 */
  readonly cleared: readonly string[];
  /** 只有「真实持钥来源 + 胜利」才为 true（不占背包、不走随机掉落）。 */
  readonly keyEarned: boolean;
  readonly point?: CiningBattlePoint;
  readonly preview?: boolean;
  /**
   * 进战时拿到的整份周目快照，**原样**带回（未传则不带）。
   *
   * C2 的顺序：先按 `carry` 重建 `CiningState` + `FieldBag`，再把 `cleared` 归约进 `state.cleared`、
   * `keyEarned` 写 `state.hasKey`；预览走同一条路但只改内存。
   */
  readonly carry?: CiningCarry;
}

/** 去重 + 丢空串：地图 id 来自存档/参数，坏值不能变成「清掉一只空 id 的怪」。 */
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
export function ciningEngagedIds(input: CiningEncounterInput | null | undefined, fallback?: readonly string[]): string[] {
  const fromEncounter = normalizeIds(input?.clearedIds);
  if (fromEncounter.length > 0) return fromEncounter;
  return normalizeIds(fallback);
}

/**
 * 本场慈宁宫普通遭遇的稳定 source（持久化遭遇 seed 的键）：
 * 参战巡逻 id 集合 + 编制种类 + 进入方式 + 先手 + 追击数。
 * 同 source 再解析（战败重打 / 读档重触发）复用同一条 seed；换一场遭遇就换 source。
 */
export function ciningEncounterSourceKey(input: CiningEncounterInput): string {
  const ids = normalizeIds(input.clearedIds);
  ids.sort();
  const kinds = input.kinds && input.kinds.length > 0 ? input.kinds.join(',') : 'eunuch';
  const engagement = input.chase === true ? 'chase' : 'direct';
  const initiative = input.initiative ?? 'normal';
  const chasers = Number.isFinite(input.chasers) ? Math.max(1, Math.floor(input.chasers)) : 1;
  return `${ids.join(',') || 'unknown'}|${kinds}|${engagement}|${initiative}|${chasers}`;
}

/**
 * 按「同时追击数」生成一场慈宁宫遭遇战。
 *
 * 纯函数（同输入同输出）：场景只把 `chasers/kinds/initiative` 交进来。
 * 生成顺序 = 先来源 1 的两只，再来源 2 的两只……所以 `field`（场上 4 只）永远是
 * 先到的来源，`reserve` 是后来的援军，与「谁先贴上来」一致。
 */
export function buildCiningEncounter(input: CiningEncounterInput): BattleSetup {
  const fieldCap = Math.max(1, Math.floor(input.fieldCap ?? BATTLE_FIELD_CAP));
  const group = battleGroupFromChasers(Math.max(1, Math.floor(input.chasers)), fieldCap);

  const kinds: readonly CiningEnemyKind[] =
    input.kinds && input.kinds.length > 0 ? input.kinds : ['eunuch'];

  const perType = new Map<string, number>();
  const makeEnemy = (index: number): BattleEnemySetup => {
    const kind = kinds[Math.floor(index / 2) % kinds.length] ?? 'eunuch';
    const template = CINING_ENEMY_TEMPLATES[kind];
    const seq = (perType.get(template.type) ?? 0) + 1;
    perType.set(template.type, seq);
    return enemySetupFromTemplate(template, `${template.type}#${seq}`);
  };

  const all = Array.from({ length: group.total }, (_value, index) => makeEnemy(index));
  const field = all.slice(0, group.field);
  const reserve = all.slice(group.field);

  return {
    id: CH01_CINING_BATTLE_ID,
    title: CH01_CINING_BATTLE_TITLE,
    arena: 'cining',
    party: input.party ? [...input.party] : defaultParty(),
    // 与御膳房同一条：未写点位的敌人只在中间七个点位里随机，四角排除。
    enemySpawn: 'middle-seven',
    enemies: field,
    ...(reserve.length > 0 ? { reserve } : {}),
    ...(input.initiative ? { initiative: input.initiative } : {}),
    ...(input.chase ? { chase: true } : {}),
    intro: {
      badge: 'ENCOUNTER / DREAM',
      title: CH01_CINING_BATTLE_TITLE,
      target: uniqueEnemyNames(field.map((enemy) => enemy.name)),
      // 卡片只留目标：本区无新剧情，不写介绍与操作说明。
      lines: [],
      ruleText: '',
    },
    victory: CINING_VICTORY,
    defeat: CINING_DEFEAT,
  };
}

/**
 * 返场结算的**唯一判定**：清哪些怪、给不给铜钥。
 *
 * - 战败 → `cleared` 为空（未清怪，目标仍在）、`keyEarned` 为 false；
 * - 胜利 → 清掉 `clearedIds` 里全部真实巡逻；铜钥要求**参战名单含持钥者**：
 *   `keyHolder === true`，或者 id 列表里确实有 `'key'`（两层复核，防止调用方漏填一个布尔）。
 */
export function ciningBattleOutcome(
  input: CiningEncounterInput | null | undefined,
  victory: boolean,
  fallbackClearedIds?: readonly string[],
): { readonly cleared: readonly string[]; readonly keyEarned: boolean } {
  if (!victory) return { cleared: [], keyEarned: false };
  const cleared = ciningEngagedIds(input, fallbackClearedIds);
  const keyEarned = input?.keyHolder === true || cleared.includes(CINING_KEY_HOLDER_ID);
  return { cleared, keyEarned };
}

/**
 * 组装返回给 C2 的 payload。
 *
 * **预览也要「照着真实结果回」**（2026-12-19 lead 口径）：`cleared` / `keyEarned` 与正式流程
 * 同一套判定，只多带一个 `preview: true`。预览的「不跟随」由 C2 负责——它只在内存里归约、
 * 不写 `FieldBag` / 存档；战斗侧不在这里替它清空，否则预览里「打赢了但怪还在、钥匙没到手」
 * 会变成另一种假象（玩家看不到流程真实的下一拍）。
 *
 * 钥匙仍然只认**真实持钥巡逻**：`clearedIds` 只收地图巡逻 id（`key` / `guard-east` 之类），
 * 幻影与援军的 id（`guard-cining#2`）永远进不了这张名单，所以「打赢了 4 只援军」不会给钥。
 */
export function ciningReturnPayload(
  input: CiningEncounterInput | null | undefined,
  options: {
    readonly victory: boolean;
    readonly preview?: boolean;
    readonly point?: CiningBattlePoint;
    readonly fallbackClearedIds?: readonly string[];
    readonly carry?: CiningCarry;
  },
): CiningBattleReturn {
  const outcome = ciningBattleOutcome(input, options.victory, options.fallbackClearedIds);
  return {
    retry: 'explore',
    victory: options.victory,
    cleared: outcome.cleared,
    keyEarned: outcome.keyEarned,
    ...(options.point ? { point: options.point } : {}),
    preview: options.preview === true,
    // 整份周目快照原样带回：胜利、失败、预览三条路都不丢（丢一次就等于把机关和箱子清了）。
    ...(options.carry ? { carry: options.carry } : {}),
  };
}

export { CH01_CINING_BATTLE_ID, CINING_KEY_HOLDER_ID };
export type { CiningEnemyKind } from './cining-battle';
