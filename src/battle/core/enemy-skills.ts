import type { BattleSetup, BattleUnit, SkillDef } from '../types';
import { resolveSkill } from '../data/skills';
import { KUNNING_ENEMY_TEMPLATES } from '../data/kunning-battle';

/**
 * 敌方单位技能解析的唯一入口（机制化修复，不按召唤物特判）。
 *
 * 解析顺序：
 * 1. `unit.skillIds`（运行时单位自带快照，`makeUnit` 与动态 spawn 时写入）；
 * 2. `setup.enemies` / `setup.reserve` 中按实例 `id` 匹配的静态配置；
 * 3. 按 `codexId` 在同 `setup` 的敌人或坤宁宫公共模板表里匹配（兜底手写夹具/旧实例）。
 */
export function skillIdsForEnemyUnit(
  setup: BattleSetup,
  unit: Pick<BattleUnit, 'id'> & Partial<Pick<BattleUnit, 'codexId' | 'skillIds'>>,
): readonly string[] {
  if (unit.skillIds && unit.skillIds.length > 0) return unit.skillIds;

  const byId = setup.enemies.find((candidate) => candidate.id === unit.id)
    ?? setup.reserve?.find((candidate) => candidate.id === unit.id);
  if (byId && byId.skills.length > 0) return byId.skills;

  const codexId = unit.codexId;
  if (codexId) {
    const byCodex = [...setup.enemies, ...(setup.reserve ?? [])]
      .find((candidate) => (candidate.codexId ?? candidate.id) === codexId);
    if (byCodex && byCodex.skills.length > 0) return byCodex.skills;

    for (const template of Object.values(KUNNING_ENEMY_TEMPLATES)) {
      if (template.type === codexId && template.skills.length > 0) return template.skills;
    }
  }
  return [];
}

/** 解析成 `SkillDef` 列表供 AI 选招。 */
export function skillsForEnemyUnit(
  setup: BattleSetup,
  unit: Pick<BattleUnit, 'id'> & Partial<Pick<BattleUnit, 'codexId' | 'skillIds'>>,
): SkillDef[] {
  return skillIdsForEnemyUnit(setup, unit).map((id) => resolveSkill(id));
}
