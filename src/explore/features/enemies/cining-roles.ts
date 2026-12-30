/**
 * 慈宁宫敌人角色 / 换房归约纯规则的统一入口（无 Phaser）。
 *
 * `FieldEnemies` 与两份薄包装都从这里取 `ciningSpecFor / ciningSpecsFrom` 与
 * `planCiningRoomReconcile`，保证测试直接 import 的旧路径
 * `src/map/core/cining-enemy-*.ts` 导出签名不变。
 */
export {
  CINING_ECHO_ID,
  CINING_FLOWER_ID,
  CINING_KEY_ID,
  CINING_ROLE_LABELS,
  CINING_STORY_DISGUISE_LABELS,
  CINING_STORY_EUNUCH_ID,
  ciningCodexOf,
  ciningDisguiseDisplayLabel,
  ciningEchoSpec,
  ciningEnemyCounts,
  ciningKindOf,
  ciningLabelOf,
  ciningPatrolDefSignature,
  ciningRoleOf,
  ciningSpecById,
  ciningSpecFor,
  ciningSpecsFrom,
  isCiningIdentityId,
  type CiningEnemyCodex,
  type CiningEnemyCounts,
  type CiningEnemyKind,
  type CiningEnemyRole,
  type CiningEnemySpec,
} from '../../../map/core/cining-enemy-roles';
export {
  ciningLiveIdsAfterReconcile,
  planCiningRoomReconcile,
  type CiningLiveEntryLike,
  type CiningRoomReconcilePlan,
} from '../../../map/core/cining-enemy-reconcile';
