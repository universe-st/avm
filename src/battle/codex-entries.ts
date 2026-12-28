/**
 * 小白图鉴的展示数据装配（纯逻辑，不 import Phaser）。
 *
 * 2026-12-28 邮件 uid=285：图鉴从「一次性平铺名字列表」改为「点条目看详情」，
 * 每条怪物除了数值外还要带完整技能列表（名称 + 描述）。这里只负责把战斗 setup/state
 * 与 `SKILLS` 真值装成 UI 可直接渲染的条目，技能描述不抄第二份（一律走 `resolveSkill`）。
 *
 * 2026-12-28 邮件 uid=287：图鉴同时包含**我方**（`state.party` + `setup.party` 技能）与
 * **敌方**（按 `codexId` 去重）；双方条目都带当前生效的 buff / debuff（`instances`），
 * 并另出「状态表」快照（当前生效 + 状态说明表）；状态文案/数值从 `data/statuses.ts` 真值生成。
 *
 * 未知怪（`known === false`）的隐私口径也收在这里：`codexAttributes` / `codexVisibleSkills`
 * / `codexVisibleInstances` / `codexRowSummary` 对未知条目只给问号或空表，UI 不需要自己记得
 * 「这里不能显示真数据」。存档/解锁语义仍在 `src/battle/codex.ts`（`avm.battle.codex.v1`），
 * 本文件不碰 storage。
 */

import { BATTLE_HEAD_FOR_ART, BATTLE_HEAD_KEYS } from '../assets/keys';
import { resolveSkill } from './data/skills';
import {
  BATTLE_STATUS_DEFS,
  formatStatusEffectText,
  statusKindLabel,
  statusStackableText,
} from './data/statuses';
import { effectiveCrit, effectiveDodge } from './core/status-effects';
import { buffBonusText, type ActiveBuff } from '../rpg/items';
import type {
  BattleEnemySetup,
  BattlePartySetup,
  BattleSetup,
  BattleState,
  BattleStatusKind,
  BattleUnit,
  SkillKind,
} from './types';

export type BattleCodexSide = 'party' | 'enemy';

export interface BattleCodexSkill {
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  /** 技能类型：`passive`（被动，如防御协议）/ `buff`（辅助）/ `attack`。 */
  readonly kind: SkillKind;
  /** 我方技能等级（来自 `skillLevels`；敌人缺省 1）。 */
  readonly level?: number;
}

/** 一条当前生效的战斗状态（精准 / 露馅），展示字段全部来自 `BattleStatus` 真值。 */
export interface BattleCodexStatus {
  readonly id: string;
  readonly name: string;
  readonly kind: BattleStatusKind;
  readonly kindLabel: string;
  readonly stackable: boolean;
  readonly stackableText: string;
  readonly critDelta: number;
  readonly dodgeDelta: number;
  /** 效果说明（如「暴击点 +8、闪避点 +8」）。 */
  readonly effectText: string;
  /** 效果 + 持续规则说明。 */
  readonly desc: string;
  readonly remainingTurns: number;
  readonly skillId: string;
  readonly skillName: string;
  readonly sourceId: string;
  readonly sourceName: string | null;
}

/** 某个战斗实例的当前状态（敌方同类型多只按 `#n` 逐只列出）。 */
export interface BattleCodexUnit {
  readonly unitId: string;
  readonly label: string;
  readonly hp: number;
  readonly maxHp: number;
  /** 计入当前状态后的实时暴击点（`effectiveCrit`）。 */
  readonly crit: number;
  /** 计入当前状态后的实时闪避点（`effectiveDodge`）。 */
  readonly dodge: number;
  readonly statuses: readonly BattleCodexStatus[];
}

export interface BattleCodexEntry {
  readonly id: string;
  /** `party` 我方 / `enemy` 敌方；列表按它分组。 */
  readonly side: BattleCodexSide;
  readonly name: string;
  readonly known: boolean;
  readonly level: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly atk: number;
  readonly defense: number;
  readonly spd: number;
  /** 计入状态后的实时闪避点（我方 / 已知敌方）。 */
  readonly dodge: number;
  /** 计入状态后的实时暴击点（我方 / 已知敌方）。 */
  readonly crit: number;
  readonly skills: readonly BattleCodexSkill[];
  /** 当前状态（我方单个单位 / 已知敌方各存活实例；未知怪为空表，不泄露）。 */
  readonly instances: readonly BattleCodexUnit[];
  /** 头像纹理 key（`BATTLE_HEAD_FOR_ART`）；未知怪不给头像，走程序剪影。 */
  readonly headKey?: string | null;
}

/** 图鉴详情里的一条属性（已知怪给真实值，未知怪统一 `？？？`）。 */
export interface BattleCodexAttribute {
  readonly label: string;
  readonly value: string;
}

/** 列表摘要：已知怪给压缩数值与招式名；未知怪只有问号。 */
export interface BattleCodexRowSummary {
  readonly stats: string;
  readonly skills: string;
}

/** 状态说明表的一行（从 `BATTLE_STATUS_DEFS` 真值生成，UI 不硬编码）。 */
export interface BattleCodexStatusDefView {
  readonly id: string;
  readonly name: string;
  readonly kind: BattleStatusKind;
  readonly kindLabel: string;
  readonly stackable: boolean;
  readonly stackableText: string;
  readonly critDelta: number;
  readonly dodgeDelta: number;
  readonly effectText: string;
  readonly durationText: string;
  readonly desc: string;
}

/** 我方探索持续效果（`run.activeBuffs`，如辣条），有则列在状态表，没有不显示。 */
export interface BattleCodexPersistentBuff {
  readonly id: string;
  readonly name: string;
  readonly effect: string;
  readonly battlesLeft: number;
}

/** 小白图鉴「状态表」：双方当前生效 + 状态说明表，每次打开按当前 `BattleState` 快照生成。 */
export interface BattleCodexStatusTable {
  readonly party: readonly BattleCodexUnit[];
  readonly enemies: readonly BattleCodexUnit[];
  readonly definitions: readonly BattleCodexStatusDefView[];
  readonly persistentBuffs: readonly BattleCodexPersistentBuff[];
  /** 双方当前生效的状态总条数；0 = 显示「当前没有生效中的 buff / debuff」。 */
  readonly activeCount: number;
}

export interface BuildBattleCodexOptions {
  readonly activeBuffs?: readonly ActiveBuff[];
}

export interface BattleCodexView {
  readonly entries: readonly BattleCodexEntry[];
  readonly statusTable: BattleCodexStatusTable;
}

export const CODEX_UNKNOWN_VALUE = '？？？';

const CODEX_ATTRIBUTE_LABELS = ['等级', '生命', '攻击', '防御', '速度', '闪避', '暴击'] as const;

/** 我方头像 key（当前只有周全；后续多角色按 id 扩展）。 */
const CODEX_PARTY_HEAD_KEYS: Readonly<Record<string, string>> = {
  'zhou-quan': BATTLE_HEAD_KEYS.zhou,
};

/** 技能 id → 图鉴条目里的技能信息（名称 + 完整描述 + 类型，全部来自 `SKILLS`）。 */
export function codexSkillView(skillId: string, level?: number): BattleCodexSkill {
  const skill = resolveSkill(skillId);
  return {
    id: skill.id,
    name: skill.name,
    desc: skill.desc,
    kind: skill.kind ?? 'attack',
    ...(level === undefined ? {} : { level }),
  };
}

function sourceNameResolver(
  state: Pick<BattleState, 'party' | 'enemies'>,
): (id: string) => string | null {
  return (id) =>
    state.party.find((unit) => unit.id === id)?.name ??
    state.enemies.find((unit) => unit.id === id)?.name ??
    null;
}

function codexStatuses(
  unit: Pick<BattleUnit, 'statuses'>,
  sourceName: (id: string) => string | null,
): BattleCodexStatus[] {
  return (unit.statuses ?? []).map((status) => ({
    id: status.id,
    name: status.name,
    kind: status.kind,
    kindLabel: statusKindLabel(status.kind),
    stackable: status.stackable,
    stackableText: statusStackableText(status.stackable),
    critDelta: status.critDelta,
    dodgeDelta: status.dodgeDelta,
    effectText: formatStatusEffectText(status),
    desc: status.desc,
    remainingTurns: status.remainingTurns,
    skillId: status.skillId,
    skillName: resolveSkill(status.skillId).name,
    sourceId: status.sourceId,
    sourceName: sourceName(status.sourceId),
  }));
}

function unitStatusView(
  unit: Pick<BattleUnit, 'id' | 'name' | 'hp' | 'maxHp' | 'crit' | 'dodge' | 'statuses'>,
  label: string,
  sourceName: (id: string) => string | null,
): BattleCodexUnit {
  const hasStats = Number.isFinite(unit.crit) && Number.isFinite(unit.dodge);
  return {
    unitId: unit.id,
    label,
    hp: Math.max(0, unit.hp),
    maxHp: unit.maxHp,
    crit: hasStats ? effectiveCrit(unit) : 0,
    dodge: hasStats ? effectiveDodge(unit) : 0,
    statuses: codexStatuses(unit, sourceName),
  };
}

/** 给单位列表按 `codexId`（缺省 = id）标 `#n`（仅同类型多只时编号）。 */
function labeledUnits<T extends { id: string; codexId?: string; name: string }>(
  units: readonly T[],
): Array<{ unit: T; label: string }> {
  const totals = new Map<string, number>();
  for (const unit of units) {
    const key = unit.codexId ?? unit.id;
    totals.set(key, (totals.get(key) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  return units.map((unit) => {
    const key = unit.codexId ?? unit.id;
    const total = totals.get(key) ?? 1;
    const index = (seen.get(key) ?? 0) + 1;
    seen.set(key, index);
    return { unit, label: total > 1 ? `${unit.name}#${index}` : unit.name };
  });
}

function partyCodexEntry(
  setup: Pick<BattleSetup, 'party'>,
  unit: BattleUnit,
  sourceName: (id: string) => string | null,
): BattleCodexEntry {
  const setupUnit: BattlePartySetup | undefined = (setup.party ?? []).find(
    (candidate) => candidate.id === unit.id,
  );
  const levels = unit.skillLevels ?? setupUnit?.skillLevels ?? {};
  return {
    id: `party:${unit.id}`,
    side: 'party',
    name: unit.name,
    known: true,
    level: unit.level,
    hp: Math.max(0, unit.hp),
    maxHp: unit.maxHp,
    atk: unit.atk,
    defense: unit.defense,
    spd: unit.spd,
    dodge: effectiveDodge(unit),
    crit: effectiveCrit(unit),
    skills: (setupUnit?.skills ?? []).map((skillId) =>
      codexSkillView(skillId, levels[skillId] ?? 1),
    ),
    instances: [unitStatusView(unit, unit.name, sourceName)],
    headKey: CODEX_PARTY_HEAD_KEYS[unit.id] ?? null,
  };
}

/**
 * 把战斗 setup/state 装成图鉴条目：先我方（`state.party`），再敌方按 `codexId`（缺省 = `id`）
 * 去重、保留首次出现的顺序（含援军）。`hp` 取当前场上单位的实时血量（援军/未入场/已倒下按 0），
 * `maxHp` 取 setup 模板；`crit` / `dodge` 用 `effectiveCrit` / `effectiveDodge` 实时口径。
 */
export function buildBattleCodexEntries(
  setup: Pick<BattleSetup, 'party' | 'enemies' | 'reserve'>,
  state: Pick<BattleState, 'party' | 'enemies'>,
  known: ReadonlySet<string>,
): BattleCodexEntry[] {
  const sourceName = sourceNameResolver(state);
  const partyEntries = (state.party ?? []).map((unit) => partyCodexEntry(setup, unit, sourceName));

  const allSetupEnemies: readonly BattleEnemySetup[] = [
    ...setup.enemies,
    ...(setup.reserve ?? []),
  ];
  const uniqueByCodex = new Map<string, BattleEnemySetup>();
  for (const setupEnemy of allSetupEnemies) {
    const key = setupEnemy.codexId ?? setupEnemy.id;
    if (!uniqueByCodex.has(key)) uniqueByCodex.set(key, setupEnemy);
  }
  const liveByCodex = new Map<string, BattleUnit[]>();
  for (const unit of state.enemies) {
    const key = unit.codexId ?? unit.id;
    const list = liveByCodex.get(key) ?? [];
    list.push(unit);
    liveByCodex.set(key, list);
  }
  const allEnemyInstances = labeledUnits(state.enemies);
  const enemyEntries = [...uniqueByCodex.entries()].map(([codexId, setupEnemy]) => {
    const live = liveByCodex.get(codexId) ?? [];
    const unit = live.find((candidate) => candidate.hp > 0) ?? live[0];
    const knownEnemy = known.has(codexId);
    const liveStats = unit !== undefined && Number.isFinite(unit.crit) && Number.isFinite(unit.dodge);
    const instances = knownEnemy
      ? allEnemyInstances
          .filter(({ unit: candidate }) => (candidate.codexId ?? candidate.id) === codexId && candidate.hp > 0)
          .map(({ unit: candidate, label }) => unitStatusView(candidate, label, sourceName))
      : [];
    return {
      id: codexId,
      side: 'enemy' as const,
      name: setupEnemy.name,
      known: knownEnemy,
      level: setupEnemy.level ?? 1,
      hp: Math.max(0, unit?.hp ?? 0),
      maxHp: setupEnemy.hp,
      atk: setupEnemy.atk,
      defense: setupEnemy.defense ?? 0,
      spd: setupEnemy.spd,
      dodge: liveStats ? effectiveDodge(unit!) : (setupEnemy.dodge ?? 0),
      crit: liveStats ? effectiveCrit(unit!) : (setupEnemy.crit ?? 0),
      skills: setupEnemy.skills.map((skillId) => codexSkillView(skillId)),
      instances,
      headKey: BATTLE_HEAD_FOR_ART[setupEnemy.art ?? 'miner'] ?? null,
    };
  });
  return [...partyEntries, ...enemyEntries];
}

/** 状态说明表：直接遍历状态定义真值表，UI 不写死任何状态名/数值/文案。 */
export function codexStatusDefinitions(): BattleCodexStatusDefView[] {
  return Object.values(BATTLE_STATUS_DEFS).map((def) => ({
    id: def.id,
    name: def.name,
    kind: def.kind,
    kindLabel: statusKindLabel(def.kind),
    stackable: def.stackable,
    stackableText: def.stackableText,
    critDelta: def.critDelta,
    dodgeDelta: def.dodgeDelta,
    effectText: def.effectText,
    durationText: def.durationText,
    desc: def.desc,
  }));
}

/**
 * 状态表快照：我方每个单位 + 敌方每个存活实例（同类型多只标 `#n`）当前身上状态，
 * 加本场可出现的状态定义与我方探索持续效果。每次打开图鉴时按当前 state 现算。
 */
export function buildBattleCodexStatusTable(
  state: Pick<BattleState, 'party' | 'enemies'>,
  activeBuffs: readonly ActiveBuff[] = [],
): BattleCodexStatusTable {
  const sourceName = sourceNameResolver(state);
  const party = (state.party ?? []).map((unit) =>
    unitStatusView(unit, unit.name, sourceName),
  );
  const enemies = labeledUnits(state.enemies)
    .filter(({ unit }) => unit.hp > 0)
    .map(({ unit, label }) => unitStatusView(unit, label, sourceName));
  const definitions = codexStatusDefinitions();
  const persistentBuffs = activeBuffs.map((buff) => ({
    id: buff.id,
    name: buff.name,
    effect: buffBonusText(buff),
    battlesLeft: buff.battlesLeft,
  }));
  const activeCount = [...party, ...enemies].reduce(
    (sum, unit) => sum + unit.statuses.length,
    0,
  );
  return { party, enemies, definitions, persistentBuffs, activeCount };
}

/** 图鉴打开时的一次性快照（条目 + 状态表），避免弹窗打开期间读到上一场/旧状态。 */
export function buildBattleCodexView(
  setup: Pick<BattleSetup, 'party' | 'enemies' | 'reserve'>,
  state: Pick<BattleState, 'party' | 'enemies'>,
  known: ReadonlySet<string>,
  options: BuildBattleCodexOptions = {},
): BattleCodexView {
  return {
    entries: buildBattleCodexEntries(setup, state, known),
    statusTable: buildBattleCodexStatusTable(state, options.activeBuffs ?? []),
  };
}

/** 详情页的完整属性（7 项）：未知怪全部是问号，不泄露真实等级/数值。 */
export function codexAttributes(entry: BattleCodexEntry): readonly BattleCodexAttribute[] {
  if (!entry.known) {
    return CODEX_ATTRIBUTE_LABELS.map((label) => ({ label, value: CODEX_UNKNOWN_VALUE }));
  }
  return [
    { label: '等级', value: `Lv.${entry.level}` },
    { label: '生命', value: `${entry.hp}/${entry.maxHp}` },
    { label: '攻击', value: `${entry.atk}` },
    { label: '防御', value: `${entry.defense}` },
    { label: '速度', value: `${entry.spd}` },
    { label: '闪避', value: `${entry.dodge}` },
    { label: '暴击', value: `${entry.crit}` },
  ];
}

/** 详情页可展示的技能列表：未知怪没有任何技能（连技能名/描述都不下发到 UI）。 */
export function codexVisibleSkills(entry: BattleCodexEntry): readonly BattleCodexSkill[] {
  return entry.known ? entry.skills : [];
}

/** 详情页可展示的当前状态：未知怪为空表（只显示问号，不泄露状态与来源技能）。 */
export function codexVisibleInstances(entry: BattleCodexEntry): readonly BattleCodexUnit[] {
  return entry.known ? entry.instances : [];
}

/** 列表行摘要：已知怪显示等级/HP/攻防与招式名，未知怪只显示问号；无技能显示「无」。 */
export function codexRowSummary(entry: BattleCodexEntry): BattleCodexRowSummary {
  if (!entry.known) {
    return {
      stats: 'HP ？？？ · 攻击 ？？？ · 防御 ？？？',
      skills: '技能 ？？？',
    };
  }
  const names = entry.skills.length > 0 ? entry.skills.map((skill) => skill.name).join(' / ') : '无';
  return {
    stats: `Lv.${entry.level} · HP ${entry.hp}/${entry.maxHp} · 攻击 ${entry.atk} · 防御 ${entry.defense}`,
    skills: `技能：${names}`,
  };
}
