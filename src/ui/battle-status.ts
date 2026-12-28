import type { BattleSetup, BattleUnit } from '../battle/types';
import { effectiveCrit, effectiveDodge } from '../battle/core/status-effects';
import { critChance, critDamageBonus, dodgeChance } from '../rpg/attributes';
import { buffBonusText, type ActiveBuff } from '../rpg/items';

/** 面粉包降暴击只属于受影响的敌人。增援同样按实例 id 对照开场值。 */
export function critLoss(setup: BattleSetup, enemy: BattleUnit): number {
  const base = setup.enemies.find(unit => unit.id === enemy.id)
    ?? setup.reserve?.find(unit => unit.id === enemy.id);
  return Math.max(0, (base?.crit ?? 0) - enemy.crit);
}

/** 数值按战斗实时快照展示，避免用等级表覆盖道具效果。 */
export function statusLines(player: BattleUnit, buffs: readonly ActiveBuff[]): string[] {
  const percent = (ratio: number) => `${(ratio * 100).toFixed(1)}%`;
  const dodge = effectiveDodge(player);
  const crit = effectiveCrit(player);
  const lines = [
    `生命 ${player.hp}/${player.maxHp}　降到 0 时无法继续战斗。`,
    `攻击 ${player.atk}　影响攻击伤害。速度 ${player.spd}　影响行动顺序。`,
    `防御 ${player.defense}　抵消伤害。${player.guarding ? '防御中，受到的伤害减半。' : '选择防御可使伤害减半。'}`,
    `闪避 ${dodge}　闪避率 ${percent(dodgeChance(dodge))}。`,
    `暴击 ${crit}　暴击率 ${percent(critChance(crit))}，增伤 ${percent(critDamageBonus(crit))}。`,
  ];
  if (player.willMax > 0) {
    lines.push(`意志 ${player.will}/${player.willMax}　实心格可用于技能。移动、防御、待机、使用战斗物品或防御中受击各回复 1 格。`);
  }
  for (const status of player.statuses ?? []) {
    const parts: string[] = [];
    if (status.critDelta !== 0) parts.push(`暴击 ${status.critDelta > 0 ? '+' : ''}${status.critDelta}`);
    if (status.dodgeDelta !== 0) parts.push(`闪避 ${status.dodgeDelta > 0 ? '+' : ''}${status.dodgeDelta}`);
    const mark = status.critDelta + status.dodgeDelta >= 0 ? '▲' : '▼';
    lines.push(`${mark} ${status.name}　${parts.join('、') || '无属性变化'}，还剩 ${status.remainingTurns} 次自己的行动。`);
  }
  // 每个持续效果展开自己的加成（暴击 / 防御 / 速度），不要一律写成「暴击 +N」。
  for (const buff of buffs) {
    lines.push(`▲ ${buff.name}　${buffBonusText(buff)}，含本场还剩 ${buff.battlesLeft} 场。`);
  }
  return lines;
}

/** 受击立刻扣血，延迟一段再收残影。治疗只让新增部分从旧值向右长。 */
export function lifeFrame(from: number, to: number, t: number) {
  const healing = to > from;
  const progress = healing ? t : Math.max(0, (t - 0.35) / 0.65);
  return { solid: t === 1 ? to : Math.min(from, to), edge: from + (to - from) * progress, healing };
}

/** 只缩放发生变化的格子，消耗收缩，回复从空心长满。 */
export function willFill(index: number, from: number, to: number, t: number): number {
  const before = Number(index < from);
  return before + (Number(index < to) - before) * t;
}
