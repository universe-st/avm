import { ATTRIBUTE_LABELS, ATTRIBUTE_ORDER, type AttributeKey } from '../rpg/attributes';
import { expToNext, grantExperience } from '../rpg/level';

/**
 * 胜利结算面板的**纯展示逻辑**（无 Phaser 依赖，可 Node 单测）。
 *
 * 场景只负责把 `RunState` 结算前后的两份数据交进来；这里回答三件事：
 * 1. 结算文案（与 2026-12 之前的 `settlementLines()` 逐字一致，别在场景里再写一份）；
 * 2. 经验条从哪里滚到哪里（含跨级时归零重来）；
 * 3. 入场/数值滚动的节拍（`prefers-reduced-motion` 下全部落到 0 = 终态）。
 */

export type AttributeGain = Partial<Record<AttributeKey, number>>;

/** 一次胜利结算，面板需要的全部数据。 */
export interface BattleVictoryReport {
  readonly expGained: number;
  readonly levelBefore: number;
  readonly expBefore: number;
  readonly levelAfter: number;
  readonly expAfter: number;
  readonly hp: number;
  readonly hpMax: number;
  readonly levelUps: readonly {
    readonly from: number;
    readonly to: number;
    readonly gains: AttributeGain;
  }[];
}

/** 某一刻的经验条状态（`gained` 是「本次结算已经滚过的经验」）。 */
export interface ExpSnapshot {
  readonly level: number;
  readonly exp: number;
  readonly need: number;
  /** 0..1，条内进度。 */
  readonly ratio: number;
}

/** 把「已滚过多少经验」映射成等级/当前级经验/进度条比例。 */
export function expSnapshotAt(
  levelBefore: number,
  expBefore: number,
  gainedSoFar: number,
): ExpSnapshot {
  const gained = Math.max(0, Math.floor(Number.isFinite(gainedSoFar) ? gainedSoFar : 0));
  const granted = grantExperience(levelBefore, expBefore, gained);
  const need = expToNext(granted.level);
  const exp = Math.max(0, Math.min(need, granted.exp));
  return {
    level: granted.level,
    exp,
    need,
    ratio: need > 0 ? Math.min(1, exp / need) : 0,
  };
}

/** 增益按固定顺序排成「生命 +12 · 攻击 +2」的片段（与旧文案同源）。 */
export function gainChips(gains: AttributeGain): readonly { readonly label: string; readonly text: string }[] {
  return ATTRIBUTE_ORDER.filter((key) => (gains[key] ?? 0) !== 0).map((key) => ({
    label: ATTRIBUTE_LABELS[key],
    text: `${ATTRIBUTE_LABELS[key]} +${gains[key]}`,
  }));
}

function gainsLine(gains: AttributeGain): string {
  return gainChips(gains)
    .map((chip) => chip.text)
    .join(' · ');
}

/**
 * 结算文案（旧 `settlementLines()`）：经验 → 未升级时的当前等级 → 每级一行 + 增益 → 当前生命。
 *
 * 面板把它当 `aria`/兜底文本与测试锚点；视觉上拆成了分块，但**信息一项不少**。
 */
export function buildVictoryRows(report: BattleVictoryReport): readonly string[] {
  const rows: string[] = [`获得经验 +${report.expGained}`];
  if (report.levelUps.length === 0) rows.push(`Lv.${report.levelAfter}`);
  for (const up of report.levelUps) {
    rows.push(`Lv.${up.from} → Lv.${up.to}`);
    const gains = gainsLine(up.gains);
    if (gains !== '') rows.push(gains);
  }
  rows.push(`生命 ${report.hp}/${report.hpMax}`);
  return rows;
}

/** 第一次升级发生在本次经验条的第几成（0..1）；不升级返回 null。 */
export function levelUpFraction(report: BattleVictoryReport): number | null {
  if (report.levelUps.length === 0 || report.expGained <= 0) return null;
  const needed = Math.max(0, expToNext(report.levelBefore) - report.expBefore);
  return Math.max(0, Math.min(1, needed / report.expGained));
}

export interface VictoryLevelUpView {
  readonly text: string;
  readonly chips: readonly { readonly label: string; readonly text: string }[];
}

/** 面板直接消费的视图模型。 */
export interface VictoryView {
  /** 旧文案，信息完整、逐字不变。 */
  readonly rows: readonly string[];
  readonly expGained: number;
  readonly start: ExpSnapshot;
  readonly end: ExpSnapshot;
  readonly levelUps: readonly VictoryLevelUpView[];
  readonly hp: { readonly text: string; readonly ratio: number };
  /** 第一次升级在经验滚动中的位置（0..1），用于安排高光；不升级为 null。 */
  readonly levelUpAt: number | null;
}

export function buildVictoryView(report: BattleVictoryReport): VictoryView {
  const start = expSnapshotAt(report.levelBefore, report.expBefore, 0);
  const end = expSnapshotAt(report.levelBefore, report.expBefore, report.expGained);
  const hpMax = Math.max(0, report.hpMax);
  return {
    rows: buildVictoryRows(report),
    expGained: report.expGained,
    start,
    end,
    levelUps: report.levelUps.map((up) => ({
      text: `Lv.${up.from} → Lv.${up.to}`,
      chips: gainChips(up.gains),
    })),
    hp: {
      text: `生命 ${report.hp}/${report.hpMax}`,
      ratio: hpMax > 0 ? Math.max(0, Math.min(1, report.hp / hpMax)) : 0,
    },
    levelUpAt: levelUpFraction(report),
  };
}

/** 入场 / 数值滚动 / 高光的节拍（毫秒）。 */
export interface VictoryTimeline {
  /** 卡片入场后，首个分块出现前的等待。 */
  readonly baseDelayMs: number;
  /** 相邻分块的错峰间隔。 */
  readonly staggerMs: number;
  /** 单个分块的淡入时长。 */
  readonly fadeMs: number;
  /** 经验数值开始滚动前的等待（让经验块先出现）。 */
  readonly counterDelayMs: number;
  /** 经验数值从 0 滚到总额的时长。 */
  readonly counterMs: number;
  /** 升级高光的时长。 */
  readonly flashMs: number;
}

/**
 * `reduced` 下全部为 0：所有进度直接落终态，不抖不闪。
 *
 * 节拍是 2026-12-05 在 390×844 上调的：整段约 1.2s，够看清经验条，
 * 又不至于让玩家在「回御膳房」按钮前干等。
 */
export function victoryTimeline(reduced: boolean): VictoryTimeline {
  if (reduced) {
    return {
      baseDelayMs: 0,
      staggerMs: 0,
      fadeMs: 0,
      counterDelayMs: 0,
      counterMs: 0,
      flashMs: 0,
    };
  }
  return {
    baseDelayMs: 40,
    staggerMs: 70,
    fadeMs: 240,
    counterDelayMs: 240,
    counterMs: 860,
    flashMs: 340,
  };
}