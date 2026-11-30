/**
 * 七属性与派生公式（纯函数，不依赖 Phaser）。
 *
 * 这里是暴击 / 闪避 / 意志上限的唯一真值；战斗核心、角色面板、图鉴都从这里取，
 * 场景和 UI 不得自己再抄一份公式。
 */

export type AttributeKey =
  | 'hp'
  | 'atk'
  | 'defense'
  | 'dodge'
  | 'crit'
  | 'spd'
  | 'willpower';

export interface CharacterStats {
  readonly hp: number;
  readonly atk: number;
  readonly defense: number;
  readonly dodge: number;
  readonly crit: number;
  readonly spd: number;
  readonly willpower: number;
}

export const ATTRIBUTE_LABELS: Readonly<Record<AttributeKey, string>> = {
  hp: '生命',
  atk: '攻击',
  defense: '防御',
  dodge: '闪避',
  crit: '暴击',
  spd: '速度',
  willpower: '意识强度',
};

export const ATTRIBUTE_ORDER: readonly AttributeKey[] = [
  'hp',
  'atk',
  'defense',
  'dodge',
  'crit',
  'spd',
  'willpower',
];

function nonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

/** 闪避点 → 闪避率；沿用 v3 公式，100 点 60%，永不 100%。 */
export function dodgeChance(dodge: number): number {
  const x = nonNegative(dodge);
  if (x <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - 200 / (3 * x + 200)));
}

/** 暴击点 → 暴击率；x=10 为 10%，x=100 为 80%，x→∞ 趋近 100%。 */
export function critChance(crit: number): number {
  const x = nonNegative(crit);
  if (x <= 0) return 0;
  const denominator = 9 * x * x + 160 * x + 6500;
  return Math.min(0.9999, (9 * x * x) / denominator);
}

/** 暴击点 → 暴击增伤（小数，0.2 = +20%）。10 点 20%，100 点 100%，之后线性。 */
export function critDamageBonus(crit: number): number {
  const x = nonNegative(crit);
  return (8 * x + 100) / 900;
}

/** 暴击点 → 暴击伤害倍率（1.2 = ×1.2）。 */
export function critMultiplier(crit: number): number {
  return 1 + critDamageBonus(crit);
}

/** 意识强度 → 意志上限；Lv.1～9 为 2，Lv.10～19 为 3，每 10 级 +1。 */
export function willMaxForLevel(level: number): number {
  const safe = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  return 2 + Math.floor(safe / 10);
}
