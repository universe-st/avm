import type { AttributeKey, CharacterStats } from './attributes';
import {
  FRAGMENT_TIER_ORDER,
  fragmentCount,
  fragmentId,
  fragmentTierDef,
  removeFragments,
  virtueKindName,
  type FragmentTier,
} from './fragments';
import { statsForLevel } from './level';
// 只取类型：`run-state.ts` 运行时依赖本文件，反之只能是 `import type`（依赖必须单向）。
import type { CharacterStateV1, RunStateV1 } from './run-state';

/**
 * 心图（纯函数，2026-12-16 设计定稿）。
 *
 * 7 条品格分支 × 4 个节点：从「本心」沿分支点亮，每个节点给一条属性加成，
 * `勇敢 · 瑰宝` 额外解禁主动技能「破釜突刺」。**分支不互斥，28 个节点可以全部点满**。
 *
 * - 节点 id：`heart.<virtue>.<tier>`（例如 `heart.brave.treasure`）；
 * - 前置：同一分支的**前一节点**（首节点无前置）；
 * - 消耗：对应品格碎片该档位 ×1（`virtue.<virtue>.<tier>`）；
 * - 生命节点点亮时，当前生命同步 +同值（不超新上限，见 `unlockHeartNode`）。
 *
 * 这里不依赖 Phaser、也不 import `battle/`：战斗与菜单都只消费本文件的表与归约。
 * 设计见 `docs/DESIGN-GROWTH.md` §6。
 */

/** 「破釜突刺」的技能 id。真值定义在这里（心图负责解禁），战斗技能表引用它。 */
export const POFU_SKILL_ID = 'player.pofu';
/** 「破釜突刺」的中文名：与 `battle/data/skills.ts` 的 `name` 必须一致（有单测对拍）。 */
export const POFU_SKILL_NAME = '破釜突刺';

/** 心图节点总数（7 × 4）。 */
export const HEART_NODE_COUNT = 28;

export interface HeartNodeDef {
  /** `heart.<virtue>.<tier>`。 */
  readonly id: string;
  readonly virtue: string;
  readonly virtueName: string;
  readonly tier: FragmentTier;
  readonly tierName: string;
  readonly attribute: AttributeKey;
  readonly attributeName: string;
  /** 点亮后获得的属性点数（正数）。 */
  readonly bonus: number;
  /** 前置节点 id；首节点为 null。 */
  readonly requires: string | null;
  /** 消耗的品格碎片 id（`virtue.<virtue>.<tier>`）。 */
  readonly fragmentId: string;
  /** 碎片中文名（`勇敢的瑰宝`）。 */
  readonly fragmentName: string;
  /** 解禁的技能 id；没有为 null。 */
  readonly grantedSkillId: string | null;
  /** 解禁技能的中文名（`破釜突刺`）；没有为 null。 */
  readonly grantedSkillName: string | null;
}

export interface HeartBranch {
  readonly virtue: string;
  readonly name: string;
  readonly attribute: AttributeKey;
  readonly attributeName: string;
  readonly nodes: readonly HeartNodeDef[];
}

const ATTRIBUTE_NAMES: Readonly<Record<AttributeKey, string>> = {
  hp: '生命',
  atk: '攻击',
  defense: '防御',
  dodge: '闪避',
  crit: '暴击',
  spd: '速度',
  willpower: '意识强度',
};

interface BranchSpec {
  readonly virtue: string;
  readonly attribute: AttributeKey;
  /** 残片 / 结晶 / 凝珠 / 瑰宝 四档加成（`DESIGN-GROWTH.md` §6.1 的表格逐行照抄）。 */
  readonly bonuses: readonly [number, number, number, number];
  /** 哪个档位额外解禁技能。 */
  readonly grant?: { readonly tier: FragmentTier; readonly skillId: string; readonly skillName: string };
}

/**
 * 分支定义（**展示顺序即设计表顺序**：仁义 / 勇敢 / 忠诚 / 谦逊 / 理性 / 勤奋 / 节制）。
 *
 * 不要改成 `VIRTUE_FRAGMENT_KINDS` 的顺序：那个是碎片图鉴顺序，两件事互不约束。
 * 加成数值严格按 `docs/DESIGN-GROWTH.md` §6.1，任何一个数字改动都要同步文档与单测。
 */
const BRANCH_SPECS: readonly BranchSpec[] = [
  { virtue: 'kind', attribute: 'hp', bonuses: [10, 20, 30, 40] },
  {
    virtue: 'brave',
    attribute: 'atk',
    bonuses: [1, 1, 2, 2],
    grant: { tier: 'treasure', skillId: POFU_SKILL_ID, skillName: POFU_SKILL_NAME },
  },
  { virtue: 'loyal', attribute: 'defense', bonuses: [1, 1, 2, 2] },
  { virtue: 'humble', attribute: 'dodge', bonuses: [1, 2, 2, 3] },
  { virtue: 'reason', attribute: 'crit', bonuses: [2, 3, 5, 8] },
  { virtue: 'diligent', attribute: 'spd', bonuses: [1, 1, 1, 2] },
  { virtue: 'temper', attribute: 'willpower', bonuses: [1, 1, 1, 1] },
];

function buildBranches(): HeartBranch[] {
  return BRANCH_SPECS.map((spec) => {
    const virtueName = virtueKindName(spec.virtue);
    const attributeName = ATTRIBUTE_NAMES[spec.attribute];
    let previous: string | null = null;
    const nodes = FRAGMENT_TIER_ORDER.map((tier, index) => {
      const fragment = fragmentId('virtue', spec.virtue, tier);
      const grant = spec.grant?.tier === tier ? spec.grant : null;
      const tierName = fragmentTierDef(tier).name;
      const node: HeartNodeDef = {
        id: `heart.${spec.virtue}.${tier}`,
        virtue: spec.virtue,
        virtueName,
        tier,
        tierName,
        attribute: spec.attribute,
        attributeName,
        bonus: spec.bonuses[index]!,
        requires: previous,
        fragmentId: fragment,
        fragmentName: `${virtueName}的${tierName}`,
        grantedSkillId: grant?.skillId ?? null,
        grantedSkillName: grant?.skillName ?? null,
      };
      previous = node.id;
      return node;
    });
    return {
      virtue: spec.virtue,
      name: virtueName,
      attribute: spec.attribute,
      attributeName,
      nodes,
    };
  });
}

/** 7 条分支（顺序即 UI 展示顺序）。 */
export const HEART_BRANCHES: readonly HeartBranch[] = buildBranches();
/** 28 个节点（分支顺序 → 档位顺序）。 */
export const HEART_NODES: readonly HeartNodeDef[] = HEART_BRANCHES.flatMap((branch) => branch.nodes);
export const HEART_NODE_IDS: readonly string[] = HEART_NODES.map((node) => node.id);

const NODE_BY_ID: ReadonlyMap<string, HeartNodeDef> = new Map(
  HEART_NODES.map((node) => [node.id, node]),
);

export function isHeartNodeId(id: string): boolean {
  return NODE_BY_ID.has(id);
}

export function heartNode(id: string): HeartNodeDef | null {
  return NODE_BY_ID.get(id) ?? null;
}

/** 某条分支的节点（首 → 尾）。 */
export function heartNodesForVirtue(virtue: string): readonly HeartNodeDef[] {
  return HEART_BRANCHES.find((branch) => branch.virtue === virtue)?.nodes ?? [];
}

/* ------------------------------------------------------------------ *
 * 存档规范化
 * ------------------------------------------------------------------ */

/**
 * 把不可信数据规整成 `heartNodes`。
 *
 * - 只认 28 个 id，重复与未知一律丢弃；
 * - **保持合法顺序**：按「分支顺序 → 档位顺序」重排，并且只保留前置链完整的节点
 *   （`requires` 已经在这一份列表里）。所以坏档里孤立的 `heart.brave.bead`
 *   会被丢掉，而不是让玩家凭空吃到高级加成。
 */
export function sanitizeHeartNodes(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const wanted = new Set<string>();
  for (const raw of value) {
    if (wanted.size >= HEART_NODE_COUNT) break;
    if (typeof raw !== 'string') continue;
    if (!isHeartNodeId(raw)) continue;
    wanted.add(raw);
  }
  if (wanted.size === 0) return [];
  const out: string[] = [];
  for (const node of HEART_NODES) {
    if (!wanted.has(node.id)) continue;
    if (node.requires !== null && !out.includes(node.requires)) continue;
    out.push(node.id);
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * 查询 / 加成
 * ------------------------------------------------------------------ */

export type HeartNodeState = 'unlocked' | 'available' | 'locked';

/** 节点的三态：已点亮 / 可点亮（前置已满足、可以消耗碎片）/ 未解锁（前置没点亮）。 */
export function heartNodeStatus(
  nodes: readonly string[] | undefined | null,
  nodeId: string,
): HeartNodeState {
  const node = heartNode(nodeId);
  if (!node) return 'locked';
  const owned = new Set(nodes ?? []);
  if (owned.has(node.id)) return 'unlocked';
  return node.requires === null || owned.has(node.requires) ? 'available' : 'locked';
}

/**
 * 已点亮节点的属性总加成。
 *
 * 每个节点**只算一次**：按 28 个节点的规范顺序遍历并查集合，所以存档里重复的 id、
 * 顺序打乱的数组都不会把同一份加成加两遍。
 */
export function heartStatsBonus(
  nodes: readonly string[] | undefined | null,
): Partial<Record<AttributeKey, number>> {
  const owned = new Set(nodes ?? []);
  const bonus: Partial<Record<AttributeKey, number>> = {};
  for (const node of HEART_NODES) {
    if (!owned.has(node.id)) continue;
    bonus[node.attribute] = (bonus[node.attribute] ?? 0) + node.bonus;
  }
  return bonus;
}

/** 等级基础属性 + 心图加成（`statsForRun` 的唯一算法，生命上限也走这里）。 */
export function addHeartBonus(base: CharacterStats, nodes: readonly string[] | undefined | null): CharacterStats {
  const bonus = heartStatsBonus(nodes);
  return {
    hp: base.hp + (bonus.hp ?? 0),
    atk: base.atk + (bonus.atk ?? 0),
    defense: base.defense + (bonus.defense ?? 0),
    dodge: base.dodge + (bonus.dodge ?? 0),
    crit: base.crit + (bonus.crit ?? 0),
    spd: base.spd + (bonus.spd ?? 0),
    willpower: base.willpower + (bonus.willpower ?? 0),
  };
}

/** 有效生命上限 = 等级基础上限 + 仁义加成（`unlockHeartNode` 的生命夹取用它）。 */
export function heartMaxHp(level: number, nodes: readonly string[] | undefined | null): number {
  return statsForLevel(level).hp + (heartStatsBonus(nodes).hp ?? 0);
}

/** 已解禁的技能 id（按节点规范顺序；同一技能只出现一次）。 */
export function heartGrantedSkills(nodes: readonly string[] | undefined | null): string[] {
  const owned = new Set(nodes ?? []);
  const out: string[] = [];
  for (const node of HEART_NODES) {
    if (!owned.has(node.id)) continue;
    if (!node.grantedSkillId) continue;
    if (!out.includes(node.grantedSkillId)) out.push(node.grantedSkillId);
  }
  return out;
}

/** 某条分支当前的总加成（只为 UI 汇总，属性真值仍是 `heartStatsBonus`）。 */
export function heartBranchBonus(nodes: readonly string[] | undefined | null, virtue: string): number {
  const owned = new Set(nodes ?? []);
  return heartNodesForVirtue(virtue).reduce(
    (sum, node) => (owned.has(node.id) ? sum + node.bonus : sum),
    0,
  );
}

export interface HeartBranchSummary {
  readonly branch: HeartBranch;
  /** 已点亮节点数（0..4）。 */
  readonly unlocked: number;
  readonly total: number;
  /** 本分支已获得的属性加成合计。 */
  readonly bonus: number;
  /** 下一个可点亮的节点（前置满足且未点亮）；点满为 null。 */
  readonly nextNodeId: string | null;
  /** 下一个节点的消耗碎片 id；点满为 null。 */
  readonly nextFragmentId: string | null;
}

/** 7 条分支的汇总（心图页逐条渲染用）。 */
export function heartBranchSummaries(
  nodes: readonly string[] | undefined | null,
): HeartBranchSummary[] {
  const owned = new Set(nodes ?? []);
  return HEART_BRANCHES.map((branch) => {
    const unlocked = branch.nodes.filter((node) => owned.has(node.id)).length;
    const next = branch.nodes.find(
      (node) => !owned.has(node.id) && (node.requires === null || owned.has(node.requires)),
    );
    return {
      branch,
      unlocked,
      total: branch.nodes.length,
      bonus: heartBranchBonus(nodes, branch.virtue),
      nextNodeId: next?.id ?? null,
      nextFragmentId: next?.fragmentId ?? null,
    };
  });
}

/* ------------------------------------------------------------------ *
 * 解锁归约
 * ------------------------------------------------------------------ */

export type HeartUnlockFailure =
  | 'unknown-character'
  | 'unknown-node'
  | 'already-unlocked'
  | 'missing-prerequisite'
  | 'not-enough-fragments';

/** 失败原因 → 给玩家看的一句话（菜单直接显示，避免各页面各写一份文案）。 */
export const HEART_UNLOCK_REASON_TEXT: Readonly<Record<HeartUnlockFailure, string>> = {
  'unknown-character': '没有这个角色',
  'unknown-node': '未知心图节点',
  'already-unlocked': '已点亮',
  'missing-prerequisite': '先点亮同分支的前一节点',
  'not-enough-fragments': '碎片不足',
};

export interface HeartNodeStatus {
  readonly nodeId: string;
  readonly state: HeartNodeState;
  readonly unlocked: boolean;
  /** 现在能否点亮（前置满足 + 碎片够）。 */
  readonly canUnlock: boolean;
  /** 不能点亮的原因；可点亮时为 null。 */
  readonly reason: HeartUnlockFailure | null;
  readonly fragmentId: string;
  readonly fragmentName: string;
  readonly have: number;
  readonly need: number;
  readonly attribute: AttributeKey;
  readonly attributeName: string;
  readonly bonus: number;
  readonly requires: string | null;
}

/** 单个节点在当前 RunState 下的状态（已点亮 / 可点亮 / 未解锁 + 消耗与原因）。 */
export function heartNodeStatusOf(
  run: RunStateV1,
  characterId: string,
  nodeId: string,
): HeartNodeStatus {
  const node = heartNode(nodeId);
  const character = run.party.find((entry) => entry.id === characterId);
  const nodes = character?.heartNodes ?? [];
  const fallback: HeartNodeStatus = {
    nodeId,
    state: 'locked',
    unlocked: false,
    canUnlock: false,
    reason: 'unknown-node',
    fragmentId: '',
    fragmentName: '',
    have: 0,
    need: 1,
    attribute: 'hp',
    attributeName: ATTRIBUTE_NAMES.hp,
    bonus: 0,
    requires: null,
  };
  if (!node) return fallback;
  const state = heartNodeStatus(nodes, nodeId);
  const unlocked = state === 'unlocked';
  const have = fragmentCount(run.fragments, node.fragmentId);
  const prerequisiteMet = state !== 'locked';
  let reason: HeartUnlockFailure | null = null;
  if (!character) reason = 'unknown-character';
  else if (unlocked) reason = 'already-unlocked';
  else if (!prerequisiteMet) reason = 'missing-prerequisite';
  else if (have < 1) reason = 'not-enough-fragments';
  return {
    nodeId: node.id,
    state,
    unlocked,
    canUnlock: reason === null,
    reason,
    fragmentId: node.fragmentId,
    fragmentName: node.fragmentName,
    have,
    need: 1,
    attribute: node.attribute,
    attributeName: node.attributeName,
    bonus: node.bonus,
    requires: node.requires,
  };
}

export type HeartUnlockCheck =
  | { readonly ok: true; readonly status: HeartNodeStatus }
  | { readonly ok: false; readonly reason: HeartUnlockFailure; readonly status: HeartNodeStatus };

export function canUnlockHeartNode(
  run: RunStateV1,
  characterId: string,
  nodeId: string,
): HeartUnlockCheck {
  const status = heartNodeStatusOf(run, characterId, nodeId);
  return status.canUnlock
    ? { ok: true, status }
    : { ok: false, reason: status.reason ?? 'unknown-node', status };
}

export type HeartUnlockResult =
  | {
      readonly ok: true;
      readonly run: RunStateV1;
      readonly node: HeartNodeDef;
      /** 生命节点给当前生命同步加了多少（其它节点为 0）。 */
      readonly hpGained: number;
    }
  | { readonly ok: false; readonly reason: HeartUnlockFailure };

/**
 * 点亮一个节点的纯归约：扣 1 枚对应品格碎片、把 id 写进 `heartNodes`；
 * 生命节点让**当前生命**同步 +同值（不超过新的上限）。
 *
 * 失败时原样返回原因，不改 RunState（与 `upgradeSkill` 同一个约定）。
 */
export function unlockHeartNode(
  run: RunStateV1,
  characterId: string,
  nodeId: string,
): HeartUnlockResult {
  const check = canUnlockHeartNode(run, characterId, nodeId);
  if (!check.ok) return { ok: false, reason: check.reason };
  const node = heartNode(nodeId);
  const character = run.party.find((entry) => entry.id === characterId);
  if (!node || !character) return { ok: false, reason: node ? 'unknown-character' : 'unknown-node' };

  const fragments = removeFragments(run.fragments, node.fragmentId, 1);
  const nodes = sanitizeHeartNodes([...character.heartNodes, node.id]);
  const hpBonus = node.attribute === 'hp' ? node.bonus : 0;
  const oldMax = heartMaxHp(character.level, character.heartNodes);
  const hp = hpBonus > 0
    ? Math.min(oldMax + hpBonus, Math.max(0, character.hp) + hpBonus)
    : character.hp;
  const next: CharacterStateV1 = { ...character, heartNodes: nodes, hp };
  return {
    ok: true,
    run: { ...run, fragments, party: run.party.map((entry) => (entry.id === characterId ? next : entry)) },
    node,
    hpGained: hp - character.hp,
  };
}
