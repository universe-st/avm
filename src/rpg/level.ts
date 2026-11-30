import type { CharacterStats } from './attributes';
import { willMaxForLevel } from './attributes';

/**
 * 等级 / 经验 / 属性成长（纯函数）。
 *
 * 只存等级与当前级内经验；属性永远由表算出来，避免存档里出现「攻击 18 但等级表说 16」。
 */

export const LEVEL_CAP = 50;

/** 升到下一级所需经验：Lv.1→2 = 40，Lv.2→3 = 95，Lv.3→4 = 162。 */
export function expToNext(level: number): number {
  const safe = Math.max(1, Math.min(LEVEL_CAP, Math.floor(Number.isFinite(level) ? level : 1)));
  return Math.round(15 * Math.pow(safe, 1.6) + 25 * safe);
}

/**
 * 基础属性表。
 *
 * - 生命 +12/级，攻击 +2/级，防御 +1/级；
 * - 暴击 +1/级，逢 5 的倍数再 +2；
 * - 速度每 2 级 +1；闪避每 3 级 +1；意识强度每 10 级 +1。
 */
export function statsForLevel(level: number): CharacterStats {
  const lv = Math.max(1, Math.min(LEVEL_CAP, Math.floor(Number.isFinite(level) ? level : 1)));
  return {
    hp: 100 + 12 * (lv - 1),
    atk: 16 + 2 * (lv - 1),
    defense: 2 + (lv - 1),
    dodge: 1 + Math.floor(lv / 3),
    crit: 10 + (lv - 1) + 2 * Math.floor(lv / 5),
    spd: 14 + Math.floor(lv / 2),
    willpower: willMaxForLevel(lv),
  };
}

export interface LevelUpGain {
  readonly from: number;
  readonly to: number;
  readonly gains: Partial<Record<keyof CharacterStats, number>>;
}

export interface GrantExpResult {
  readonly level: number;
  readonly exp: number;
  readonly gainedLevels: readonly LevelUpGain[];
  /** 到上限后剩余经验（通常为 0）。 */
  readonly overflow: number;
}

function statDelta(before: CharacterStats, after: CharacterStats): LevelUpGain['gains'] {
  const keys = Object.keys(before) as (keyof CharacterStats)[];
  const gains: Partial<Record<keyof CharacterStats, number>> = {};
  for (const key of keys) {
    const delta = after[key] - before[key];
    if (delta !== 0) gains[key] = delta;
  }
  return gains;
}

/** 加经验并处理连续升级。level 夹在 1..50，exp 不越界。 */
export function grantExperience(level: number, exp: number, amount: number): GrantExpResult {
  let currentLevel = Math.max(1, Math.min(LEVEL_CAP, Math.floor(Number.isFinite(level) ? level : 1)));
  let currentExp = Math.max(0, Math.floor(Number.isFinite(exp) ? exp : 0));
  const safeAmount = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  currentExp += safeAmount;

  const gainedLevels: LevelUpGain[] = [];
  let guard = 0;
  while (currentLevel < LEVEL_CAP && currentExp >= expToNext(currentLevel) && guard < 100) {
    guard += 1;
    const need = expToNext(currentLevel);
    const before = statsForLevel(currentLevel);
    currentExp -= need;
    currentLevel += 1;
    const after = statsForLevel(currentLevel);
    gainedLevels.push({
      from: currentLevel - 1,
      to: currentLevel,
      gains: statDelta(before, after),
    });
  }
  if (currentLevel >= LEVEL_CAP) {
    currentExp = Math.min(currentExp, expToNext(LEVEL_CAP) - 1);
  }
  return {
    level: currentLevel,
    exp: currentExp,
    gainedLevels,
    overflow: 0,
  };
}

/** 给结算面板的「下一级还差多少」。 */
export function expProgress(level: number, exp: number): { readonly current: number; readonly next: number } {
  const lv = Math.max(1, Math.min(LEVEL_CAP, Math.floor(Number.isFinite(level) ? level : 1)));
  const next = expToNext(lv);
  return { current: Math.max(0, Math.min(next - 1, Math.floor(exp))), next };
}

export function maxHpForLevel(level: number): number {
  return statsForLevel(level).hp;
}
