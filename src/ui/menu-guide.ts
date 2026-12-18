import type { Widget } from '@phaser-mvvm/phaser';
import type { GameMenuOptions } from './game-menu';
import { isNewItem, type RunStateV1 } from '../rpg/run-state';
import type { ItemId } from '../rpg/items';
import { MENU_GUIDE as copy } from '../story/menu-guide';
import { heartRows, skillRows } from './rpg-menu-model';

type Lesson = 'dorm.inspect' | 'menu.character' | 'menu.skills' | 'menu.heart';
type Target = 'character' | 'items' | `item:${ItemId}` | 'detail' | `${'hp' | 'level' | 'costs' | 'node' | 'bonus'}:${string}`;
export type MenuAnchors = Map<Target, Widget>;
interface Step { target: Target; text: string; activate?: boolean }
interface Plan { lesson: Lesson; steps: Step[] }

/** 只对实际打开的页面制订步骤。升级、点亮、使用和兑换按钮不注册为目标。 */
export function menuPlan(
  page: string, run: RunStateV1 | null, characterId: string | null,
  options: Pick<GameMenuOptions, 'guideCharacter' | 'guideItemId' | 'allowItemUse' | 'allowSkillUpgrade' | 'allowHeartUnlock' | 'showRpg'>,
  seen: (id: Lesson) => boolean,
): Plan | undefined {
  if (!run || options.showRpg === false) return;
  const id = options.guideItemId;
  if (page === 'root' && options.allowItemUse && id && isNewItem(run, id) && !seen('dorm.inspect')) {
    return { lesson: 'dorm.inspect', steps: [
      { target: 'items', text: copy.items, activate: true },
      { target: `item:${id}`, text: copy.pick(id), activate: true },
    ] };
  }
  const character = run.party.find(entry => entry.id === characterId);
  if (!character) return;
  if ((page === 'character' || (page === 'root' && options.guideCharacter)) && !seen('menu.character')) {
    const steps: Step[] = [
      { target: `hp:${character.id}`, text: copy.hp, activate: true },
      { target: 'detail', text: copy.detail, activate: true },
    ];
    if (page === 'root') steps.unshift({ target: 'character', text: copy.character, activate: true });
    return { lesson: 'menu.character', steps };
  }
  if (page === 'skills' && options.allowSkillUpgrade && !seen('menu.skills')) {
    const skill = skillRows(run, character).find(row => row.canUpgrade);
    if (skill) return { lesson: 'menu.skills', steps: [
      { target: `level:${character.id}:${skill.id}`, text: copy.level(skill.name) },
      { target: `costs:${character.id}:${skill.id}`, text: copy.costs },
    ] };
  }
  if (page === 'heart' && options.allowHeartUnlock && !seen('menu.heart')) {
    const node = heartRows(run, character.id).flatMap(branch => branch.nodes).find(row => row.canUnlock);
    if (node) return { lesson: 'menu.heart', steps: [
      { target: `node:${character.id}:${node.id}`, text: copy.node, activate: true },
      { target: `bonus:${character.id}`, text: copy.bonus },
    ] };
  }
}
