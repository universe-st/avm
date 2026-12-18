import { describe, expect, it } from 'vitest';
import { addItem, markItemSeen, previewRun, starterRun } from '../src/rpg/run-state';
import { menuPlan } from '../src/ui/menu-guide';
import { heartRows, skillRows } from '../src/ui/rpg-menu-model';

const options = { allowItemUse: true, allowSkillUpgrade: true, allowHeartUnlock: true };
const fresh = () => false;
const run = previewRun();
const id = run.party[0]!.id;

describe('菜单按需引导', () => {
  it('由拾取现场指定新品，不能选成默认手机或其它仍有新标记的物品', () => {
    const bag = addItem(addItem(run, 'spicy'), 'flour');
    const request = { ...options, guideItemId: 'flour' as const };
    const plan = menuPlan('root', bag, id, request, fresh);
    expect(plan?.steps.map(s => s.target)).toEqual(['items', 'item:flour']);
    expect(plan?.lesson).toBe('dorm.inspect');
    expect(menuPlan('root', markItemSeen(bag, 'flour'), id, request, fresh)).toBeUndefined();
    expect(menuPlan('root', bag, id, request, () => true)).toBeUndefined();
    expect(menuPlan('root', bag, id, { ...request, showRpg: false }, fresh)).toBeUndefined();
    expect(menuPlan('root', bag, id, options, fresh)).toBeUndefined();
  });

  it('主动查看角色才引导属性及展开规则，已学不再打断', () => {
    expect(menuPlan('root', run, id, options, fresh)).toBeUndefined();
    expect(menuPlan('root', run, id, { ...options, guideCharacter: true }, fresh)?.steps.map(s => s.target))
      .toEqual(['character', `hp:${id}`, 'detail']);
    expect(menuPlan('character', run, id, options, fresh)?.steps.map(s => s.target))
      .toEqual([`hp:${id}`, 'detail']);
    expect(menuPlan('character', run, id, options, () => true)).toBeUndefined();
    expect(menuPlan('character', run, null, options, fresh)).toBeUndefined();
  });

  it.each(['skills', 'heart'])('%s 只读、缺资源、已学时均不打断', page => {
    expect(menuPlan(page, starterRun(), id, options, fresh)).toBeUndefined();
    expect(menuPlan(page, run, id, {}, fresh)).toBeUndefined();
    expect(menuPlan(page, run, id, options, () => true)).toBeUndefined();
  });

  it('养成只读威力、消耗和选星，不会激活升级、点亮按钮', () => {
    const skill = skillRows(run, run.party[0]!).find(row => row.canUpgrade)!;
    const node = heartRows(run, id).flatMap(branch => branch.nodes).find(row => row.canUnlock)!;
    const skills = menuPlan('skills', run, id, options, fresh)!.steps;
    expect(skills.map(s => s.target)).toEqual([`level:${id}:${skill.id}`, `costs:${id}:${skill.id}`]);
    expect(skills.some(s => s.activate)).toBe(false);
    const heart = menuPlan('heart', run, id, options, fresh)!.steps;
    expect(heart.filter(s => s.activate).map(s => s.target)).toEqual([`node:${id}:${node.id}`]);
    expect(heart[1]?.target).toBe(`bonus:${id}`);
  });
});
