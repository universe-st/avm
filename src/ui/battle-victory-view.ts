import { ATTRIBUTE_LABELS, ATTRIBUTE_ORDER, type AttributeKey } from '../rpg/attributes';
import { expToNext, grantExperience } from '../rpg/level';
import type { DropLine } from '../rpg/drops';

/**
 * 战斗结算（胜利 / 失败）面板的**纯展示逻辑**（无 Phaser 依赖，可 Node 单测）。
 *
 * 场景只负责把 `RunState` 结算前后的两份数据交进来；这里回答三件事：
 * 1. 结算文案（与 2026-12 之前的 `settlementLines()` 逐字一致，别在场景里再写一份）；
 * 2. 经验条从哪里滚到哪里（含跨级时归零重来）；
 * 3. 入场/数值滚动的节拍（`prefers-reduced-motion` 下全部落到 0 = 终态）。
 *
 * 2026-12-12 邮件 uid=257 起失败结算也吃这一份视图：**数值口径只有一套**
 * （`expSnapshotAt` / `levelUpFraction` / `victoryTimeline`），失败面板只换文案标签
 * （「经验 +N（战败 · 仅 10%）」「生命 已恢复至 X/X」），不许另写第二条经验条公式。
 */

export type AttributeGain = Partial<Record<AttributeKey, number>>;

/** 结算类型：胜利走全额经验，战败只走 10%（规则在 `src/rpg/`，这里只管展示）。 */
export type SettlementKind = 'victory' | 'defeat' | 'story';

/** 金殿可能在协议前耗尽生命。两者都继续剧情，只有协议实际启动时才点名。 */
export function defeatPresentation(firstBattle: boolean, protocol: boolean) {
  if (firstBattle) return {
    kind: 'story', title: protocol ? '清除协议启动' : '梦域连接中断',
    caption: '金殿 · 剧情事件', hint: '这是必经的剧情。醒来后，故事将继续。',
  } as const;
  return { kind: 'defeat', title: '遭遇战败', caption: '遭遇战 · 结算' } as const;
}

/** 失败经验块上的徽标（用户口径：「只有10%的经验」）。 */
export const DEFEAT_EXP_BADGE = '战败 · 仅 10%';

/** 一次结算，面板需要的全部数据（胜利/失败共用一份结构）。 */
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
  /**
   * 本场掉落（2026-12-16 任务 2）：胜利才有，战败 / 旧调用方省略。
   *
   * 单独一块渲染，**不进 `rows`**：`rows` 是旧结算文案的逐字契约（经验/等级/成长/生命），
   * 掉落换了名字不该让那条契约跟着破。
   */
  readonly drops?: readonly DropLine[];
}

/** 语义别名：失败结算复用的是同一个报告结构，不另造一份。 */
export type BattleSettlementReport = BattleVictoryReport;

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
 * 经验块左侧标签（右侧是滚动的 `+N`）。
 *
 * 战败用「经验」而不是「获得经验」：这一行旁边会挂 `战败 · 仅 10%` 徽标，
 * 合起来读作「经验 +5（战败 · 仅 10%）」；`rows` 里有逐字完整句给验收/兜底文本。
 */
export function settlementExpLabel(kind: SettlementKind): string {
  return kind !== 'victory' ? '经验' : '获得经验';
}

/** 经验块右侧徽标；胜利没有。 */
export function settlementExpBadge(kind: SettlementKind): string | null {
  if (kind === 'story') return '剧情 · 10%';
  return kind === 'defeat' ? DEFEAT_EXP_BADGE : null;
}

/** 生命一行：战败是「已恢复至 X/X」（回满血），胜利是当前血量。 */
export function settlementHpText(hp: number, hpMax: number, kind: SettlementKind): string {
  return kind !== 'victory' ? `生命 已恢复至 ${hp}/${hpMax}` : `生命 ${hp}/${hpMax}`;
}

/**
 * 结算文案：经验 → 未升级时的当前等级 → 每级一行 + 增益 → 当前生命。
 *
 * 面板把它当 `aria`/兜底文本与测试锚点；视觉上拆成了分块，但**信息一项不少**。
 */
export function buildSettlementRows(
  report: BattleVictoryReport,
  kind: SettlementKind,
): readonly string[] {
  const badge = settlementExpBadge(kind);
  const head = `${settlementExpLabel(kind)} +${report.expGained}${badge ? `（${badge}）` : ''}`;
  const rows: string[] = [head];
  if (report.levelUps.length === 0) rows.push(`Lv.${report.levelAfter}`);
  for (const up of report.levelUps) {
    rows.push(`Lv.${up.from} → Lv.${up.to}`);
    const gains = gainsLine(up.gains);
    if (gains !== '') rows.push(gains);
  }
  rows.push(settlementHpText(report.hp, report.hpMax, kind));
  return rows;
}

/** 胜利文案（旧 `settlementLines()`）：保持既有输出逐字不变。 */
export function buildVictoryRows(report: BattleVictoryReport): readonly string[] {
  return buildSettlementRows(report, 'victory');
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

/** 面板直接消费的视图模型（胜利 / 失败共用）。 */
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

export interface SettlementView extends VictoryView {
  readonly kind: SettlementKind;
  /** 经验块左侧标签（胜利「获得经验」/ 失败「经验 +N」）。 */
  readonly expLabel: string;
  /** 经验块右侧徽标（失败「战败 · 仅 10%」，胜利 null）。 */
  readonly expBadge: string | null;
  /** 生命一行的完整文案（失败是「生命 已恢复至 X/X」）。 */
  readonly hpText: string;
  /** 生命条旁边那截数字（胜利 `80/112`、失败 `已恢复至 100/100`）。 */
  readonly hpValueText: string;
  /** 掉落清单（名称 × 数量）；战败 / 没有掉落时为空数组。 */
  readonly drops: readonly DropLine[];
  /** 一行兜底文本：`欢欣的残片 ×1 · 梦域结算晶片 ×1`。 */
  readonly dropsText: string;
}

export function buildSettlementView(
  report: BattleVictoryReport,
  kind: SettlementKind,
): SettlementView {
  const start = expSnapshotAt(report.levelBefore, report.expBefore, 0);
  const end = expSnapshotAt(report.levelBefore, report.expBefore, report.expGained);
  const hpMax = Math.max(0, report.hpMax);
  const hpText = settlementHpText(report.hp, report.hpMax, kind);
  const drops = report.drops ?? [];
  return {
    kind,
    rows: buildSettlementRows(report, kind),
    expGained: report.expGained,
    expLabel: settlementExpLabel(kind),
    expBadge: settlementExpBadge(kind),
    start,
    end,
    levelUps: report.levelUps.map((up) => ({
      text: `Lv.${up.from} → Lv.${up.to}`,
      chips: gainChips(up.gains),
    })),
    hp: {
      text: hpText,
      ratio: hpMax > 0 ? Math.max(0, Math.min(1, report.hp / hpMax)) : 0,
    },
    hpText,
    hpValueText: hpText.replace(/^生命 /u, ''),
    levelUpAt: levelUpFraction(report),
    drops,
    dropsText: drops.map((line) => line.text).join(' · '),
  };
}

/** 胜利视图（旧 API 保留：内部就是 `buildSettlementView(report, 'victory')`）。 */
export function buildVictoryView(report: BattleVictoryReport): SettlementView {
  return buildSettlementView(report, 'victory');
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
 * 又不至于让玩家在「回御膳房」按钮前干等。失败结算沿用同一套节拍
 * （用户 2026-12-12 要求，不另写一条时间线）。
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
