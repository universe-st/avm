/**
 * 碎片体系（纯函数，2026-12-16 设计定稿）。
 *
 * 两大家族各 7 种 × 4 档 = 56 件：
 * - 情绪碎片：幸福 / 悲伤 / 愤怒 / 尴尬 / 忧虑 / 欢欣 / 宁静 → 升级技能；
 * - 品格碎片：忠诚 / 谦逊 / 仁义 / 勇敢 / 节制 / 理性 / 勤奋 → 点亮心图。
 *
 * 命名统一「种类 + 的 + 档位」（`幸福的残片`、`仁义的结晶`），内部 id 是
 * `emo.<kind>.<tier>` / `virtue.<kind>.<tier>`（保存进 `RunStateV1.fragments`）。
 * 折算值 1 / 5 / 25 / 100；**3 下位 → 1 上位**合成有增值（3 点残片合出 5 点结晶）。
 *
 * 这里只做数据与纯归约，不依赖 Phaser；掉落、心图、菜单都从这里取真值。
 * 设计见 `docs/DESIGN-GROWTH.md` §3。
 */

export type FragmentFamily = 'emotion' | 'virtue';

/** 档位：残片 → 结晶 → 凝珠 → 瑰宝。 */
export type FragmentTier = 'shard' | 'crystal' | 'bead' | 'treasure';

/** 单件碎片最多堆叠多少（与背包一致）。 */
export const FRAGMENT_STACK_MAX = 99;

/** 合成比例：3 下位 → 1 上位。 */
export const FRAGMENT_MERGE_RATIO = 3;

export interface FragmentKind {
  readonly key: string;
  readonly name: string;
}

/** 情绪 7 种（顺序即 UI 展示顺序）。 */
export const EMOTION_FRAGMENT_KINDS: readonly FragmentKind[] = [
  { key: 'happy', name: '幸福' },
  { key: 'sad', name: '悲伤' },
  { key: 'angry', name: '愤怒' },
  { key: 'awkward', name: '尴尬' },
  { key: 'worry', name: '忧虑' },
  { key: 'joy', name: '欢欣' },
  { key: 'calm', name: '宁静' },
];

/** 品格 7 种（顺序即心图分支顺序）。 */
export const VIRTUE_FRAGMENT_KINDS: readonly FragmentKind[] = [
  { key: 'loyal', name: '忠诚' },
  { key: 'humble', name: '谦逊' },
  { key: 'kind', name: '仁义' },
  { key: 'brave', name: '勇敢' },
  { key: 'temper', name: '节制' },
  { key: 'reason', name: '理性' },
  { key: 'diligent', name: '勤奋' },
];

export interface FragmentTierDef {
  readonly tier: FragmentTier;
  readonly name: string;
  /** 折算值：合成与未来兑换共用。 */
  readonly value: number;
}

export const FRAGMENT_TIERS: readonly FragmentTierDef[] = [
  { tier: 'shard', name: '残片', value: 1 },
  { tier: 'crystal', name: '结晶', value: 5 },
  { tier: 'bead', name: '凝珠', value: 25 },
  { tier: 'treasure', name: '瑰宝', value: 100 },
];

export const FRAGMENT_TIER_ORDER: readonly FragmentTier[] = FRAGMENT_TIERS.map((entry) => entry.tier);

export interface FragmentDef {
  readonly id: string;
  readonly family: FragmentFamily;
  /** 种类 key（`joy` / `brave` …）。 */
  readonly key: string;
  /** 种类中文（`欢欣` / `勇敢` …）。 */
  readonly kindName: string;
  readonly tier: FragmentTier;
  /** 档位中文（`残片` / `瑰宝` …）。 */
  readonly tierName: string;
  /** 完整中文名：`欢欣的残片`。 */
  readonly name: string;
  readonly value: number;
}

function familyPrefix(family: FragmentFamily): string {
  return family === 'emotion' ? 'emo' : 'virtue';
}

function buildDefs(family: FragmentFamily, kinds: readonly FragmentKind[]): FragmentDef[] {
  const prefix = familyPrefix(family);
  const out: FragmentDef[] = [];
  for (const kind of kinds) {
    for (const tier of FRAGMENT_TIERS) {
      out.push({
        id: `${prefix}.${kind.key}.${tier.tier}`,
        family,
        key: kind.key,
        kindName: kind.name,
        tier: tier.tier,
        tierName: tier.name,
        name: `${kind.name}的${tier.name}`,
        value: tier.value,
      });
    }
  }
  return out;
}

/** 全部 28 件情绪碎片。 */
export const EMOTION_FRAGMENT_DEFS: readonly FragmentDef[] = buildDefs('emotion', EMOTION_FRAGMENT_KINDS);
/** 全部 28 件品格碎片。 */
export const VIRTUE_FRAGMENT_DEFS: readonly FragmentDef[] = buildDefs('virtue', VIRTUE_FRAGMENT_KINDS);
/** 56 件全表（情绪在前、品格在后，组内按种类再按档位）。 */
export const FRAGMENT_DEFS: readonly FragmentDef[] = [...EMOTION_FRAGMENT_DEFS, ...VIRTUE_FRAGMENT_DEFS];

const FRAGMENT_BY_ID: ReadonlyMap<string, FragmentDef> = new Map(
  FRAGMENT_DEFS.map((def) => [def.id, def]),
);

/** 全部碎片 id（按展示顺序）；单测与存档校验共用。 */
export const FRAGMENT_IDS: readonly string[] = FRAGMENT_DEFS.map((def) => def.id);

export function fragmentId(family: FragmentFamily, key: string, tier: FragmentTier): string {
  return `${familyPrefix(family)}.${key}.${tier}`;
}

export function isFragmentId(id: string): boolean {
  return FRAGMENT_BY_ID.has(id);
}

export function fragmentDef(id: string): FragmentDef | null {
  return FRAGMENT_BY_ID.get(id) ?? null;
}

/** 中文名；未知 id 原样回给玩家看（不抛错，坏档也能显示）。 */
export function fragmentName(id: string): string {
  return FRAGMENT_BY_ID.get(id)?.name ?? id;
}

export function fragmentValue(id: string): number {
  return FRAGMENT_BY_ID.get(id)?.value ?? 0;
}

export function emotionKindName(key: string): string {
  return EMOTION_FRAGMENT_KINDS.find((kind) => kind.key === key)?.name ?? key;
}

export function virtueKindName(key: string): string {
  return VIRTUE_FRAGMENT_KINDS.find((kind) => kind.key === key)?.name ?? key;
}

export function fragmentTierDef(tier: FragmentTier): FragmentTierDef {
  return FRAGMENT_TIERS.find((entry) => entry.tier === tier) ?? FRAGMENT_TIERS[0]!;
}

/** 下一档；瑰宝已经是顶档，返回 null。 */
export function nextFragmentTier(tier: FragmentTier): FragmentTier | null {
  const index = FRAGMENT_TIER_ORDER.indexOf(tier);
  if (index < 0 || index + 1 >= FRAGMENT_TIER_ORDER.length) return null;
  return FRAGMENT_TIER_ORDER[index + 1]!;
}

function clampCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(FRAGMENT_STACK_MAX, Math.floor(value)));
}

/** 库存里某件碎片的数量（0..99）。 */
export function fragmentCount(
  inventory: Readonly<Record<string, number>> | null | undefined,
  id: string,
): number {
  return clampCount(inventory?.[id] ?? 0);
}

/** 是否够 `count` 件（合成 / 升级前的统一判定）。 */
export function hasFragments(
  inventory: Readonly<Record<string, number>> | null | undefined,
  id: string,
  count = 1,
): boolean {
  const need = Math.max(0, Math.floor(count));
  return need === 0 || fragmentCount(inventory, id) >= need;
}

/** 加碎片；上限 99，未知 id 或非正数不加（返回原记录）。 */
export function addFragments(
  inventory: Readonly<Record<string, number>>,
  id: string,
  count = 1,
): Readonly<Record<string, number>> {
  if (!isFragmentId(id)) return inventory;
  const add = Math.max(0, Math.floor(count));
  if (add <= 0) return inventory;
  const current = fragmentCount(inventory, id);
  const next = Math.min(FRAGMENT_STACK_MAX, current + add);
  if (next === current) return inventory;
  return { ...inventory, [id]: next };
}

/** 扣碎片；扣到 0 时删键（存档里不留 `: 0`）。 */
export function removeFragments(
  inventory: Readonly<Record<string, number>>,
  id: string,
  count = 1,
): Readonly<Record<string, number>> {
  const remove = Math.max(0, Math.floor(count));
  const current = fragmentCount(inventory, id);
  if (remove <= 0 || current <= 0) return inventory;
  const next = Math.max(0, current - remove);
  const out = { ...inventory };
  if (next > 0) out[id] = next;
  else delete out[id];
  return out;
}

/** 库存总折算值（1/5/25/100 累加）。 */
export function totalFragmentValue(inventory: Readonly<Record<string, number>>): number {
  return Object.entries(inventory).reduce(
    (sum, [id, count]) => sum + fragmentValue(id) * clampCount(count),
    0,
  );
}

/** 库存条目（按 56 件表的顺序，只含持有 >0 的）。 */
export interface FragmentStack {
  readonly id: string;
  readonly def: FragmentDef;
  readonly count: number;
}

export function fragmentStacks(inventory: Readonly<Record<string, number>>): FragmentStack[] {
  const out: FragmentStack[] = [];
  for (const def of FRAGMENT_DEFS) {
    const count = fragmentCount(inventory, def.id);
    if (count > 0) out.push({ id: def.id, def, count });
  }
  return out;
}

export type FragmentMergeFailure = 'unknown' | 'top-tier' | 'not-enough' | 'full';

export interface FragmentMergeResult {
  readonly ok: boolean;
  /** 失败原因；成功时为 null。 */
  readonly reason: FragmentMergeFailure | null;
  readonly inventory: Readonly<Record<string, number>>;
  readonly sourceId: string;
  /** 合出的上位 id；未知/顶档时为 null。 */
  readonly targetId: string | null;
  /** 实际合成次数（`times` 可能被库存/上限截断）。 */
  readonly times: number;
  /** 消耗的下位数量。 */
  readonly spent: number;
  /** 得到的上位数量。 */
  readonly gained: number;
}

/**
 * 3 下位 → 1 上位（纯归约，不自动触发）。
 *
 * `times` 是想合成几次；实际次数受「下位库存」与「上位 99 上限」共同截断。
 * 每次合成消耗 3 件下位、得到 1 件上位——折算值是 3 → 5，所以精炼有增值。
 */
export function mergeFragments(
  inventory: Readonly<Record<string, number>>,
  id: string,
  times = 1,
): FragmentMergeResult {
  const def = fragmentDef(id);
  if (!def) {
    return { ok: false, reason: 'unknown', inventory, sourceId: id, targetId: null, times: 0, spent: 0, gained: 0 };
  }
  const nextTier = nextFragmentTier(def.tier);
  if (!nextTier) {
    return { ok: false, reason: 'top-tier', inventory, sourceId: id, targetId: null, times: 0, spent: 0, gained: 0 };
  }
  const targetId = fragmentId(def.family, def.key, nextTier);
  const want = Math.max(0, Math.floor(times));
  const bySource = Math.floor(fragmentCount(inventory, id) / FRAGMENT_MERGE_RATIO);
  const byTarget = Math.max(0, FRAGMENT_STACK_MAX - fragmentCount(inventory, targetId));
  const actual = Math.min(want, bySource, byTarget);
  if (actual <= 0) {
    const reason: FragmentMergeFailure = bySource <= 0 ? 'not-enough' : 'full';
    return { ok: false, reason, inventory, sourceId: id, targetId, times: 0, spent: 0, gained: 0 };
  }
  const spent = actual * FRAGMENT_MERGE_RATIO;
  const removed = removeFragments(inventory, id, spent);
  const next = addFragments(removed, targetId, actual);
  return { ok: true, reason: null, inventory: next, sourceId: id, targetId, times: actual, spent, gained: actual };
}

export function canMergeFragments(
  inventory: Readonly<Record<string, number>>,
  id: string,
  times = 1,
): boolean {
  return mergeFragments(inventory, id, times).ok;
}

/**
 * 存档规范化：只认 56 件表里的 id，数量夹在 0..99，0 不存。
 *
 * 与背包 `sanitizeInventory` 同一口径（白名单 + 范围），坏档不会带进未知物品。
 */
export function sanitizeFragmentInventory(value: unknown): Record<string, number> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, number> = {};
  let count = 0;
  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    if (count >= FRAGMENT_IDS.length) break;
    if (!isFragmentId(id)) continue;
    const amount = clampCount(raw);
    if (amount > 0) {
      out[id] = amount;
      count += 1;
    }
  }
  return out;
}