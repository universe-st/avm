import {
  ciningPatrolDefSignature,
  type CiningEnemySpec,
} from './cining-enemy-roles';

/**
 * 动态换房（开门 / 升桥 / 双闩 / 北拱门）时的巡逻阵容归约（纯逻辑，无 Phaser）。
 *
 * `ciningRoom(state)` 只改 `ascii` 里门/桥/闩的通行格；巡逻 `path` 的格中心一个都没变。
 * 所以换房**不重建**场上单位：把新 `room` 引用 `rebindRoom` 给现有 `PatrolUnit`，
 * 位置 / 阶段 / 警觉 / 朝向 / 追击目标全部保留（追兵不能靠开一扇门被「洗掉」）。
 *
 * 只有三种情况才动阵容：
 * - `remove`：巡逻从新表里消失（或已被清除）→ 演员销毁、从场上移除；
 * - `rebuild`：同一 id 的巡逻定义变了（路线/速度/视锥/名字）→ 旧演员销毁、按新定义重建；
 * - `add`：新出现的巡逻（未清除）→ 新建单位。
 *
 * `provokedKeep`：重新喊人用的 `provoked` 集合只保留「仍在场且保留原状态」的 id；
 * 被移除/被清/被重建的 id 一律放掉，避免新单位被旧记录永久禁言。
 */
export interface CiningLiveEntryLike {
  readonly spec: CiningEnemySpec;
}

export interface CiningRoomReconcilePlan<T extends CiningLiveEntryLike> {
  /** 保留原单位的条目（只换 room 引用，不重建、不清状态）。 */
  readonly keep: readonly { readonly entry: T; readonly spec: CiningEnemySpec }[];
  /** 定义变了：旧演员销毁，随后按 `add` 里的新规格重建。 */
  readonly rebuild: readonly string[];
  /** 巡逻被移除 / 已清除：旧演员销毁、从场上移除。 */
  readonly remove: readonly string[];
  /** 需要新建单位的规格（含 `rebuild` 的 id 与新出现的巡逻；不含已清除的）。 */
  readonly add: readonly CiningEnemySpec[];
  /** `provoked` 集合里应保留的 id（仍被 `keep` 的才留）。 */
  readonly provokedKeep: readonly string[];
}

export function planCiningRoomReconcile<T extends CiningLiveEntryLike>(
  live: readonly T[],
  nextSpecs: readonly CiningEnemySpec[],
  cleared: readonly string[],
  provoked: ReadonlySet<string>,
): CiningRoomReconcilePlan<T> {
  const byId = new Map<string, CiningEnemySpec>();
  for (const spec of nextSpecs) if (!byId.has(spec.id)) byId.set(spec.id, spec);
  const clearedSet = new Set(cleared);

  const keep: { readonly entry: T; readonly spec: CiningEnemySpec }[] = [];
  const rebuild: string[] = [];
  const remove: string[] = [];
  const liveIds = new Set<string>();
  for (const entry of live) {
    const id = entry.spec.id;
    if (liveIds.has(id)) {
      // 同 id 的重复条目（异常数据）：只保留第一条，多余的移除。
      remove.push(id);
      continue;
    }
    liveIds.add(id);
    const next = byId.get(id);
    if (!next || clearedSet.has(id)) {
      remove.push(id);
      continue;
    }
    if (ciningPatrolDefSignature(entry.spec.def) === ciningPatrolDefSignature(next.def)) {
      keep.push({ entry, spec: next });
    } else {
      rebuild.push(id);
    }
  }

  const keepIds = new Set(keep.map((item) => item.entry.spec.id));
  const add = nextSpecs.filter((spec) => !clearedSet.has(spec.id) && !keepIds.has(spec.id));
  const provokedKeep = [...provoked].filter((id) => keepIds.has(id));
  return { keep, rebuild, remove, add, provokedKeep };
}

/** 归约后场上应有的存活 id（验收/单测用：≠ 场上真实单位，只是阵容真值）。 */
export function ciningLiveIdsAfterReconcile<T extends CiningLiveEntryLike>(
  live: readonly T[],
  plan: CiningRoomReconcilePlan<T>,
): string[] {
  const ids = plan.keep.map((item) => item.spec.id);
  const liveIds = new Set(live.map((entry) => entry.spec.id));
  for (const spec of plan.add) {
    // `add` 包含 rebuild 的 id（它们在旧 live 里也有，但旧单位要被销毁重建）；去重后仍只算一只。
    if (!ids.includes(spec.id)) {
      if (liveIds.has(spec.id) && !plan.rebuild.includes(spec.id)) {
        // 理论上不会走到：既不在 keep 又在 live 里且不是 rebuild → 只能是 remove（已清除/移除），不加。
        continue;
      }
      ids.push(spec.id);
    }
  }
  return ids;
}
