import type { CharacterStats } from './attributes';
import { statsForLevel } from './level';

/**
 * 角色模板：当前只有周全，但结构按「多角色数组」设计。
 *
 * `skillIds` 是剧情解锁的技能；普通攻击由战斗构建器统一附加，不占存档字段。
 * 第一场剧情战会显式清空技能（见 battle 场景），所以这里保留解离突刺不会破坏教程。
 */

export interface CharacterTemplate {
  readonly id: string;
  readonly name: string;
  readonly skillIds: readonly string[];
}

export const ZHOU_QUAN: CharacterTemplate = {
  id: 'zhou-quan',
  name: '周全',
  skillIds: ['player.basic', 'player.jielitusi'],
};

export const CHARACTER_TEMPLATES: Readonly<Record<string, CharacterTemplate>> = {
  [ZHOU_QUAN.id]: ZHOU_QUAN,
};

export function templateFor(id: string): CharacterTemplate | null {
  return CHARACTER_TEMPLATES[id] ?? null;
}

export function statsForCharacter(id: string, level: number): CharacterStats | null {
  return templateFor(id) ? statsForLevel(level) : null;
}
