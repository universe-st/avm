import type { MapPoint } from '../types';
import { canBackstab, type AmbushInput } from './ambush';
import type { KitchenEnemyKind } from '../../battle/data/kitchen-encounter';

/**
 * 御膳房探索规则 v2（2026-12-11 邮件 uid=255 第 5 条）。
 *
 * 用户原文：
 * 1「在背后偷袭敌方，视为偷袭成功，不进入战斗，如使用周全，角色变成被偷袭者的样子，
 *    持续10秒（头上显示电子屏风格倒计时数字），期间在敌人视野中不会被发现。偷袭敌人不获得战斗胜利经验。」
 * 2「在被敌人发现时露出「？」时进行攻击，进入战斗，为正常遭遇战，己方全体角色行动提前。」
 * 3「在被敌人发现到露出「！」后追击时，主动对敌人进行攻击，进入战斗，按速度决定先行动角色。」
 * 4「在被敌人发现且追击到时，被动进入战斗，敌方全体角色行动提前。」
 *
 * 这个模块是**唯一判定真值**（无 Phaser）：
 * - `resolveEngagement()`：按下攻击键时，这一下算「背刺变身」还是「进战斗」，以及谁先手；
 * - `STEALTH_DISGUISE_MS` / `formatStealthCountdown()`：背刺后的 10 秒伪装与头顶倒计时；
 * - `attackRangePx()`：主动攻击的搜索半径（比背刺的 1.2 格宽，不要求贴身）。
 *
 * 场景只消费，不要在 `ch01-kitchen-scene.ts` 里再写一份 if。
 */

/** 背刺成功后顶替被刺者样子的时长（毫秒）。 */
export const STEALTH_DISGUISE_MS = 10_000;

/**
 * 主动攻击的搜索半径（格）。
 *
 * 背刺是 `BACKSTAB_RANGE_TILES = 1.2`（贴着背才算），但「被发现之后主动打一下」
 * 不能要求玩家先贴到脸上——那会在被追的瞬间变成点不到按钮。2.2 格约等于
 * 一屏内一个身位多一点，够得着、又不会隔半条走廊出刀。
 */
export const ATTACK_RANGE_TILES = 2.2;

/** 倒计时进入琥珀色的阈值（最后 3 秒）。 */
export const STEALTH_CRITICAL_MS = 3_000;

export type EngagementMode = 'stealth' | 'battle';
export type EngagementInitiative = 'party' | 'enemy' | null;

/**
 * 为什么这一下会这样结算（只给验收/日志看，不参与任何判定）。
 *
 * - `backstab`：背后 + 未警觉（`canBackstab`）→ 不进战斗，变成对方的样子；
 * - `suspicious`：敌人头顶是「？」→ 正常遭遇战，我方全体先动（你抢先出手）；
 * - `chase`：敌人头顶是「！」→ 正常遭遇战，按速度跑条；
 * - `proactive`：其余情况（正面/侧面的主动攻击、它还没发现你）→ 我方先动。
 */
export type EngagementReason = 'backstab' | 'suspicious' | 'chase' | 'proactive';

export interface Engagement {
  readonly mode: EngagementMode;
  readonly initiative: EngagementInitiative;
  readonly reason: EngagementReason;
}

export type EngagementInput = AmbushInput;

/**
 * 按下攻击键（K）时唯一的结算判定。
 *
 * 优先级是「背刺 > 追击(!) > 疑心(?) > 主动出手」：
 * - 只有当 `canBackstab()` 为真（背后 120°、1.2 格内、警觉 < 0.6）才算 stealth；
 *   所以「在背后但离得远/它已经警觉」会落到后面的分支，是正面意义上的攻击；
 * - `chase` 的主动权在敌人，玩家只是「先动手」——按速度跑条（`initiative: null`）；
 * - `suspicious` 与其余情况都是玩家先手（`party`）。这和用户第 2 条「己方全体行动提前」
 *   以及「你主动打一个还没发现你的」保持一致。
 */
export function resolveEngagement(input: EngagementInput): Engagement {
  if (canBackstab(input)) {
    return { mode: 'stealth', initiative: null, reason: 'backstab' };
  }
  if (input.phase === 'chase') {
    return { mode: 'battle', initiative: null, reason: 'chase' };
  }
  if (input.phase === 'suspicious') {
    return { mode: 'battle', initiative: 'party', reason: 'suspicious' };
  }
  return { mode: 'battle', initiative: 'party', reason: 'proactive' };
}

/**
 * 背刺是否进战（2027-01-01 用户口径：「统一吧，金吾卫背刺进战」）。
 *
 * 金吾卫（`guard`）是硬目标：即使满足 `canBackstab()`（背后 120°、≤1.2 格、未警觉），
 * 按下攻击也不走「背刺直接得手 / 掉伪装」分支，而是进入遭遇战——仍是偷袭，我方先手
 * （`initiative: 'party'`）；若同伴有正在追击的，一起带入（群攻策略）。
 * 其余敌人（太监·幻影等）背刺直接得手、不进战斗（慈宁宫得 10 秒伪装，坤宁宫得太监伪装）。
 *
 * 慈宁宫（`attackStyle: 'single'`）与坤宁宫（`attackStyle: 'group'`）共用这一条唯一真值，
 * 不要再在地图包装或策略里各写一份 kind 判断。
 */
export function backstabEntersBattle(kind: string): boolean {
  return kind === 'guard';
}

/** 主动攻击的搜索半径（像素）。 */
export function attackRangePx(tileSize: number): number {
  return ATTACK_RANGE_TILES * Math.max(1, tileSize);
}

/** 目标在不在主动攻击范围内（不判角度；角度由 `resolveEngagement` 管）。 */
export function isWithinAttackRange(
  player: MapPoint,
  enemy: MapPoint,
  tileSize: number,
): boolean {
  return Math.hypot(player.x - enemy.x, player.y - enemy.y) <= attackRangePx(tileSize);
}

/**
 * 背刺后换哪一套 cast。
 *
 * 御膳房四个种类里 `helper`（帮厨）**没有独立的八方向素材**（`KITCHEN_CAST` 里没有），
 * 所以退回 `cook`：两个都是厨系人形，宁可换一张像的皮，也不要为一个一次性伪装去硬造素材。
 * 这条回落写在这里（纯逻辑、可单测），场景不要再判断一次。
 */
export type StealthCast = 'cook' | 'eunuch' | 'guard';

export function stealthCastFor(kind: KitchenEnemyKind): StealthCast {
  if (kind === 'eunuch') return 'eunuch';
  if (kind === 'guard') return 'guard';
  return 'cook';
}

/**
 * 头顶电子屏倒计时：整数秒、两位、10 → 0。
 *
 * 用 `ceil` 而不是 `floor`：10 秒整时显示 `10`，剩 0.4 秒仍显示 `1`，
 * 归零那一刻才变 `0`——玩家看到的秒数只会往小走，不会先少一秒。
 */
export function formatStealthCountdown(remainingMs: number): string {
  const seconds = Math.max(0, Math.min(99, Math.ceil(remainingMs / 1000)));
  return String(seconds).padStart(2, '0');
}

/** 最后 3 秒换成琥珀色（reduced-motion 只换颜色，不做抖动/闪烁）。 */
export function stealthCountdownCritical(remainingMs: number): boolean {
  return remainingMs > 0 && remainingMs <= STEALTH_CRITICAL_MS;
}
