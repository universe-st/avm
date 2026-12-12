/**
 * 战斗经验（纯函数）。
 *
 * 每个敌人：基础经验 = 10 + 10 × 等级（数据可覆盖）；
 * 再乘等级差系数：越级 1.3～2.5，同级 1.0，低 6 级及以上 0。
 */

export interface EnemyExpInput {
  readonly level: number;
  readonly exp?: number;
}

export function enemyBaseExp(enemy: EnemyExpInput): number {
  const level = Math.max(1, Math.floor(Number.isFinite(enemy.level) ? enemy.level : 1));
  if (enemy.exp !== undefined && Number.isFinite(enemy.exp)) {
    return Math.max(0, Math.round(enemy.exp));
  }
  return 10 + 10 * level;
}

/** Δ = 敌人等级 − 己方综合等级。 */
export function levelGapMultiplier(delta: number): number {
  const d = Math.trunc(Number.isFinite(delta) ? delta : 0);
  if (d <= -6) return 0;
  if (d < 0) {
    const table = [0, 0.75, 0.5, 0.3, 0.15, 0.07];
    return table[Math.min(5, Math.abs(d))] ?? 0;
  }
  if (d === 0) return 1;
  return Math.min(2.5, 1 + 0.3 * d);
}

export function partyCompositeLevel(levels: readonly number[]): number {
  const valid = levels.filter((level) => Number.isFinite(level)).map((level) => Math.max(1, Math.floor(level)));
  if (valid.length === 0) return 1;
  return Math.max(1, Math.round(valid.reduce((sum, level) => sum + level, 0) / valid.length));
}

export interface EnemyExpBreakdown {
  readonly index: number;
  readonly base: number;
  readonly multiplier: number;
  readonly exp: number;
}

export interface BattleExpResult {
  readonly total: number;
  readonly breakdown: readonly EnemyExpBreakdown[];
}

/**
 * 战败只能拿到「本场本该获得的经验」的 10%（2026-12-12 邮件 uid=257）。
 *
 * 用户原话：「战斗中被怪物击败，触发失败结算，弹出失败结算窗口，只有10%的经验。」
 * 口径：**本场经验 × 10% 向下取整**（不是「按等级折算的另一种经验」），所以
 * `defeatExperience(59) = 5`、`defeatExperience(9) = 0`；0 还是 0，不会因为战败白送 1 点。
 *
 * 用 `×10 /100` 而不是 `×0.1`：整数输入先放大成整数倍，避免二进制小数把
 * 「刚好整成整十」的经验算成差一（例如 70 期望 7）。
 */
export const DEFEAT_EXP_PERCENT = 10;

export function defeatExperience(baseExp: number): number {
  const safe = Number.isFinite(baseExp) ? Math.max(0, baseExp) : 0;
  return Math.floor((safe * DEFEAT_EXP_PERCENT) / 100);
}

/** 一场战斗的总经验；每个敌人分别 round 后相加，避免小数累积。 */
export function battleExperience(
  enemies: readonly EnemyExpInput[],
  partyLevel: number,
): BattleExpResult {
  const level = Math.max(1, Math.floor(Number.isFinite(partyLevel) ? partyLevel : 1));
  const breakdown: EnemyExpBreakdown[] = [];
  let total = 0;
  enemies.forEach((enemy, index) => {
    const base = enemyBaseExp(enemy);
    const multiplier = levelGapMultiplier(enemy.level - level);
    const exp = Math.max(0, Math.round(base * multiplier));
    total += exp;
    breakdown.push({ index, base, multiplier, exp });
  });
  return { total, breakdown };
}
