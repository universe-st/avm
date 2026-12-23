import type { BattleEnemySetup } from '../types';

/**
 * 敌人「数值模板」→ `BattleEnemySetup` 的公共字段映射。
 *
 * 御膳房/慈宁宫的静态舞台配置与动态编制共四处调用都在抄同一组字段；
 * 新增模板或 Setup 字段时只改这里，避免某一路静默漏透传。
 */
export interface EnemyTemplateShape {
  readonly type: string;
  readonly name: string;
  readonly hp: number;
  readonly level: number;
  readonly crit: number;
  readonly atk: number;
  readonly spd: number;
  readonly defense?: number;
  readonly dodge?: number;
  readonly skills: readonly string[];
  readonly art: BattleEnemySetup['art'];
  readonly behavior: BattleEnemySetup['behavior'];
}

export function enemySetupFromTemplate(template: EnemyTemplateShape, id: string): BattleEnemySetup {
  return {
    id,
    codexId: template.type,
    name: template.name,
    hp: template.hp,
    level: template.level,
    crit: template.crit,
    atk: template.atk,
    spd: template.spd,
    ...(template.defense === undefined ? {} : { defense: template.defense }),
    ...(template.dodge === undefined ? {} : { dodge: template.dodge }),
    skills: template.skills,
    art: template.art,
    behavior: template.behavior,
  };
}
