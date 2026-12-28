import type { BattleStatusKind } from '../types';
import type { SkillStatModifier } from '../types';

/**
 * 战斗具名状态（buff / debuff）的唯一真值（2026-12-28 邮件 uid=287）。
 *
 * - 状态名称、类型、数值、持续回合与说明文案只在这里写一份；
 * - `skills.ts` 的 `statusId` / `statModifier` 与技能描述都从本表派生；
 * - `makeStatus` 从技能上的 `statusId` 取具名定义写入 `BattleStatus`；
 * - 图鉴状态表 / 状态面板 / 战斗记录都读同一份定义，不在 UI 另抄文案。
 */

export interface BattleStatusDef {
  readonly id: string;
  readonly name: string;
  readonly kind: BattleStatusKind;
  readonly critDelta: number;
  readonly dodgeDelta: number;
  readonly turns: number;
  /** 同 id 重复施加是否可叠加（true=新增一层独立实例；false=刷新同一条）。 */
  readonly stackable: boolean;
  /** 效果说明（不含名称与持续规则），如「暴击点 +8、闪避点 +8」。 */
  readonly effectText: string;
  /** 持续规则说明，如「持续到目标下一回合结束」。 */
  readonly durationText: string;
  /** 叠加规则说明：「可叠加」/「不可叠加」。 */
  readonly stackableText: string;
  /** 完整说明：效果 + 持续规则 + 叠加规则。 */
  readonly desc: string;
}

/** 正负号统一排版：+8 / −6（U+2212），0 记作 0。 */
export function formatStatusDelta(delta: number): string {
  if (delta === 0) return '0';
  return `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`;
}

/** 把暴击/闪避点增减拼成一句效果说明；空白/全 0 时给「无属性变化」。 */
export function formatStatusEffectText(
  effect: Pick<BattleStatusDef, 'critDelta' | 'dodgeDelta'>,
): string {
  const parts: string[] = [];
  if (effect.critDelta !== 0) parts.push(`暴击点 ${formatStatusDelta(effect.critDelta)}`);
  if (effect.dodgeDelta !== 0) parts.push(`闪避点 ${formatStatusDelta(effect.dodgeDelta)}`);
  return parts.length > 0 ? parts.join('、') : '无属性变化';
}

/** `turns: 1` 即「持续到目标下一回合结束」。 */
export function statusDurationText(turns: number): string {
  return turns === 1 ? '持续到目标下一回合结束' : `持续目标自己的 ${turns} 次行动`;
}

export function statusKindLabel(kind: BattleStatusKind): string {
  return kind === 'buff' ? '增益' : '减益';
}

/** 叠加分类的展示文案（唯一来源，UI / 技能描述 / 日志都从这里派生）。 */
export function statusStackableText(stackable: boolean): string {
  return stackable ? '可叠加' : '不可叠加';
}

function defineStatus(
  id: string,
  name: string,
  kind: BattleStatusKind,
  critDelta: number,
  dodgeDelta: number,
  turns: number,
  stackable: boolean,
): BattleStatusDef {
  const effectText = formatStatusEffectText({ critDelta, dodgeDelta });
  const durationText = statusDurationText(turns);
  const stackableText = statusStackableText(stackable);
  return {
    id,
    name,
    kind,
    critDelta,
    dodgeDelta,
    turns,
    stackable,
    effectText,
    durationText,
    stackableText,
    desc: `${effectText}，${durationText}，${stackableText}。`,
  };
}

export const BATTLE_STATUS_DEFS = {
  /** 矿工·巡逻单元「信息优势」施加的增益：暴击点 +8、闪避点 +8，不可叠加。 */
  precision: defineStatus('precision', '精准', 'buff', 8, 8, 1, false),
  /** 矿工·巡逻单元「侦查攻击」命中后施加的减益：暴击点 −6、闪避点 −6，不可叠加。 */
  exposed: defineStatus('exposed', '露馅', 'debuff', -6, -6, 1, false),
} as const;

export type StatusId = keyof typeof BATTLE_STATUS_DEFS;

export const BATTLE_STATUS_IDS = Object.keys(BATTLE_STATUS_DEFS) as StatusId[];

export function getBattleStatusDef(id: string | undefined): BattleStatusDef | undefined {
  if (!id) return undefined;
  return (BATTLE_STATUS_DEFS as Readonly<Record<string, BattleStatusDef>>)[id];
}

/** 状态表里可枚举的全部定义（顺序固定：先精准后露馅）。 */
export function battleStatusDefinitions(): readonly BattleStatusDef[] {
  return BATTLE_STATUS_IDS.map((id) => BATTLE_STATUS_DEFS[id]);
}

/** 技能 `statModifier` 从状态定义派生，避免数值抄两份。 */
export function statusModifierFor(id: StatusId): SkillStatModifier {
  const def = BATTLE_STATUS_DEFS[id];
  return { critDelta: def.critDelta, dodgeDelta: def.dodgeDelta, turns: def.turns };
}

/** 技能描述里引用状态的一句话（名称 / 类型 / 数值 / 持续规则全部来自状态真值）。 */
export function statusSkillSentence(id: StatusId): string {
  const def = BATTLE_STATUS_DEFS[id];
  return `「${def.name}」（${statusKindLabel(def.kind)}）：${def.effectText}，${def.durationText}，${def.stackableText}`;
}
