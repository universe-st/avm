import type { PatrolDef } from '../types';

/**
 * 慈宁宫敌人的「身份层」（纯逻辑，无 Phaser）。
 *
 * `docs/PLAN-CINING-PALACE.md` §3/§4.1 规定本区只有两种敌人，但**其中两只有唯一性**：
 * - `flower`：掌花太监，花门铜镜认的就是这一只（帽上别着缺右上角一瓣的金花）；
 * - `key`：持钥金吾卫，腰上是双齿铜钥，铃门只认它身上的钥匙。
 *
 * C1 的 `CINING_ROOM.patrols` 只给通用 `PatrolDef`（id/kind/path/vision…），
 * 所以「谁是身份目标、谁带钥匙、头顶叫什么名字」必须有一份唯一判定——就是这个文件。
 * 场景/机关/战斗/重映都不许再手写 `id === 'flower'`（`test/cining-enemy-roles.test.ts` 会拦）。
 */

/** 战斗与素材共用的两类敌人（与 battle 侧 `CiningEnemyKind` 同字面量）。 */
export type CiningEnemyKind = 'eunuch' | 'guard';

/** 掉落表/图鉴用的 codexId（`src/rpg/drops.ts` 的 `ENEMY_DROP_TABLE` 里已有这两行）。 */
export type CiningEnemyCodex = 'eunuch-phantom' | 'guard-forged';

/**
 * 地图上的角色：
 * - `flower`：掌花太监（身份目标，唯一）；
 * - `key`：持钥金吾卫（钥匙来源，唯一）；
 * - `sentry`：其余金吾卫（门卫/哨卫/北院巡逻）；
 * - `patrol`：其余太监·幻影。
 */
export type CiningEnemyRole = 'flower' | 'key' | 'sentry' | 'patrol';

/** 掌花太监的巡逻稳定 id（C1 地图数据必须用这个 id）。 */
export const CINING_FLOWER_ID = 'flower';
/** 持钥金吾卫的巡逻稳定 id（C1 地图数据必须用这个 id）。 */
export const CINING_KEY_ID = 'key';
/** 重映出来的映影 id（不进 `state.cleared`、不算真实敌人）。 */
export const CINING_ECHO_ID = 'echo:flower';

/**
 * 开幕剧情赐予的太监身份 id（邮件 uid=277 第 2 条）：
 * 不是巡逻表里的任何一只怪，只用于开局刺杀太监后 10 秒玩法层善变 + HUD 名牌；
 * 既不带掌花太监的缺角金花标记，也不能通过花门铜镜验身（`disguiseIsFlower` 为 false）。
 */
export const CINING_STORY_EUNUCH_ID = 'story:eunuch';

/** 非巡逻（剧情赐予）身份的 HUD 显示名：绝不把内部 id 显示给玩家。 */
export const CINING_STORY_DISGUISE_LABELS: Readonly<Record<string, string>> = {
  [CINING_STORY_EUNUCH_ID]: '太监',
};

/**
 * 善变 HUD 的显示名：从 `CINING_ROOM.patrols` 的 `label` 取，**绝不把内部 id 给玩家看**。
 *
 * - 重映的映影 id 是 `echo:flower`，它冒充的仍是掌花太监 → 按 flower 查标签；
 * - 剧情赐予的身份（`story:eunuch`）不在巡逻表 → 查 `CINING_STORY_DISGUISE_LABELS`（显示「太监」）；
 * - 找不到巡逻、没有 label 或 label 为空白 → 返回 null（调用方不显示名字，不回落 id）。
 */
export function ciningDisguiseDisplayLabel(
  enemyId: string | null | undefined,
  patrols: readonly PatrolDef[],
): string | null {
  if (typeof enemyId !== 'string' || enemyId.length === 0) return null;
  const lookupId = enemyId === CINING_ECHO_ID ? CINING_FLOWER_ID : enemyId;
  const storyLabel = CINING_STORY_DISGUISE_LABELS[lookupId];
  if (storyLabel !== undefined) return storyLabel;
  const label = patrols.find((entry) => entry.id === lookupId)?.label;
  if (typeof label !== 'string') return null;
  const trimmed = label.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export interface CiningEnemySpec {
  /** C1 的 `PatrolDef.id`；重映影子的 id 是 `CINING_ECHO_ID`。 */
  readonly id: string;
  readonly role: CiningEnemyRole;
  readonly kind: CiningEnemyKind;
  readonly codexId: CiningEnemyCodex;
  /** 锁定时显示的名字：`掌花太监` / `持钥金吾卫` / `金吾卫` / `太监·幻影`。 */
  readonly label: string;
  /** 花门铜镜的身份目标（只有 `flower` 为真）。 */
  readonly identityTarget: boolean;
  /** 背刺/战胜后给不给双齿铜钥（只有 `key` 为真）。 */
  readonly keyCarrier: boolean;
  readonly def: PatrolDef;
}

/**
 * 名字的唯一真值。
 *
 * 身份目标与持钥者的名字**不跟随 `def.label`**：可辨认性是设计验收点
 * （「锁定对应敌人时目标名显示掌花太监」「静音时仍能靠目标名持钥金吾卫辨认」），
 * 地图数据里的标签只是给普通巡逻用的。
 */
export const CINING_ROLE_LABELS: Readonly<Record<CiningEnemyRole, string>> = {
  flower: '掌花太监',
  key: '持钥金吾卫',
  sentry: '金吾卫',
  patrol: '太监·幻影',
};

/** 按 `PatrolDef.kind` 分两类；C1 只要不用 `guard` 就一律是太监系。 */
export function ciningKindOf(def: PatrolDef): CiningEnemyKind {
  return def.kind === 'guard' ? 'guard' : 'eunuch';
}

export function ciningCodexOf(kind: CiningEnemyKind): CiningEnemyCodex {
  return kind === 'guard' ? 'guard-forged' : 'eunuch-phantom';
}

/** 稳定 id 优先于 kind：`key` 即使被写成 phantom 也仍是持钥者（数据错也不软锁）。 */
export function ciningRoleOf(def: PatrolDef): CiningEnemyRole {
  if (def.id === CINING_FLOWER_ID) return 'flower';
  if (def.id === CINING_KEY_ID) return 'key';
  return ciningKindOf(def) === 'guard' ? 'sentry' : 'patrol';
}

export function ciningLabelOf(def: PatrolDef): string {
  const role = ciningRoleOf(def);
  if (role === 'flower' || role === 'key') return CINING_ROLE_LABELS[role];
  const custom = def.label?.trim();
  return custom && custom.length > 0 ? custom : CINING_ROLE_LABELS[role];
}

export function ciningSpecFor(def: PatrolDef): CiningEnemySpec {
  const role = ciningRoleOf(def);
  const kind = ciningKindOf(def);
  return {
    id: def.id,
    role,
    kind,
    codexId: ciningCodexOf(kind),
    label: ciningLabelOf(def),
    identityTarget: role === 'flower',
    keyCarrier: role === 'key',
    def,
  };
}

/**
 * 地图巡逻 → 敌人规格表。
 *
 * - 同 id 只保留第一条（C1 万一重复，不能让「一只怪两个状态机」）；
 * - 保留 `PatrolDef` 的原始顺序（预览/调试时和地图数据对得上）。
 */
export function ciningSpecsFrom(
  patrols: readonly PatrolDef[] | undefined,
): CiningEnemySpec[] {
  if (!patrols || patrols.length === 0) return [];
  const seen = new Set<string>();
  const specs: CiningEnemySpec[] = [];
  for (const def of patrols) {
    if (!def || typeof def.id !== 'string' || def.id.length === 0) continue;
    if (seen.has(def.id)) continue;
    seen.add(def.id);
    specs.push(ciningSpecFor(def));
  }
  return specs;
}

export function ciningSpecById(
  specs: readonly CiningEnemySpec[],
  id: string | null | undefined,
): CiningEnemySpec | null {
  if (typeof id !== 'string' || id.length === 0) return null;
  return specs.find((spec) => spec.id === id) ?? null;
}

/** 当前伪装的身份是不是「掌花太监」的唯一判据（C4 的铜镜只读这个）。 */
export function isCiningIdentityId(id: string | null | undefined): boolean {
  return id === CINING_FLOWER_ID;
}

/** 重映射影的规格（复用掌花太监的巡逻路线与视锥参数，但 id 是影子自己的）。 */
export function ciningEchoSpec(flower: CiningEnemySpec): CiningEnemySpec {
  return {
    ...flower,
    id: CINING_ECHO_ID,
    label: CINING_ROLE_LABELS.flower,
  };
}

export interface CiningEnemyCounts {
  readonly total: number;
  readonly eunuch: number;
  readonly guard: number;
  readonly flower: number;
  readonly key: number;
}

/** 数量核对（设计基线：太监 5 + 金吾卫 4 = 9）。 */
export function ciningEnemyCounts(specs: readonly CiningEnemySpec[]): CiningEnemyCounts {
  let eunuch = 0;
  let guard = 0;
  let flower = 0;
  let key = 0;
  for (const spec of specs) {
    if (spec.kind === 'guard') guard += 1;
    else eunuch += 1;
    if (spec.identityTarget) flower += 1;
    if (spec.keyCarrier) key += 1;
  }
  return { total: specs.length, eunuch, guard, flower, key };
}

/**
 * 巡逻定义签名（路线 / 速度 / 停顿 / 扫视 / 视锥 / 名字 / 种类）。
 *
 * 动态换房（开门/升桥只改 ascii）时，用它判断「这只巡逻的定义是否真的变了」：
 * 定义没变 → 现有 `PatrolUnit.rebindRoom(newRoom)` 保留位置/阶段/警觉/朝向；
 * 定义变了才销毁重建（见 `cining-enemy-reconcile.ts`）。
 */
export function ciningPatrolDefSignature(def: PatrolDef): string {
  return [
    def.id,
    def.kind,
    def.label ?? '',
    def.speed,
    def.chaseSpeed ?? '',
    def.pauseMs,
    def.scanDeg,
    def.vision.fovDeg,
    def.vision.rangeTiles,
    def.path.map(([col, row]) => `${col}.${row}`).join('|'),
  ].join(':');
}
