import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CINING_ROOM } from '../src/map/rooms/ch01-cining';
import {
  CINING_ECHO_ID,
  CINING_FLOWER_ID,
  CINING_KEY_ID,
  CINING_STORY_EUNUCH_ID,
  ciningDisguiseDisplayLabel,
} from '../src/map/core/cining-enemy-roles';
import type { PatrolDef } from '../src/map/types';

const PATROLS: readonly PatrolDef[] = CINING_ROOM.patrols ?? [];

function labelOf(id: string): string | undefined {
  return PATROLS.find((p) => p.id === id)?.label;
}

describe('慈宁宫善变 HUD 显示名：读 CINING_ROOM.patrols.label，不显示内部 id', () => {
  it('掌花太监 / 持钥金吾卫显示巡逻表的名字，而不是 flower / key', () => {
    expect(PATROLS.length).toBeGreaterThan(0);
    expect(ciningDisguiseDisplayLabel(CINING_FLOWER_ID, PATROLS)).toBe('掌花太监');
    expect(ciningDisguiseDisplayLabel(CINING_KEY_ID, PATROLS)).toBe('持钥金吾卫');
    expect(ciningDisguiseDisplayLabel('flower', PATROLS)).not.toBe('flower');
    expect(ciningDisguiseDisplayLabel('key', PATROLS)).not.toBe('key');
    expect(labelOf('flower')).toBe('掌花太监');
    expect(labelOf('key')).toBe('持钥金吾卫');
  });

  it('重映（echo:flower）按掌花太监查标签；不会露出 echo:flower / flower', () => {
    expect(CINING_ECHO_ID).toBe('echo:flower');
    const label = ciningDisguiseDisplayLabel(CINING_ECHO_ID, PATROLS);
    expect(label).toBe('掌花太监');
    expect(label).toBe(ciningDisguiseDisplayLabel(CINING_FLOWER_ID, PATROLS));
    expect(label).not.toMatch(/echo|flower|:/);
  });

  it('邮件 277 第 2 条：剧情赐予的太监身份（story:eunuch）显示「太监」，不在巡逻表也能取名', () => {
    expect(CINING_STORY_EUNUCH_ID).toBe('story:eunuch');
    expect(ciningDisguiseDisplayLabel(CINING_STORY_EUNUCH_ID, PATROLS)).toBe('太监');
    expect(ciningDisguiseDisplayLabel(CINING_STORY_EUNUCH_ID, [])).toBe('太监');
    expect(ciningDisguiseDisplayLabel(CINING_STORY_EUNUCH_ID, PATROLS)).not.toMatch(/story|eunuch|:/);
    // 它不在巡逻表里（不是掌花太监），不能被当成 flower 身份。
    expect(PATROLS.some((p) => p.id === CINING_STORY_EUNUCH_ID)).toBe(false);
  });

  it('所有巡逻都按表里的 label 返回，任何返回都不是内部 id', () => {
    for (const patrol of PATROLS) {
      const label = ciningDisguiseDisplayLabel(patrol.id, PATROLS);
      expect(label).toBe(patrol.label);
      expect(label).not.toBe(patrol.id);
      expect(label).not.toContain(patrol.id);
    }
  });

  it('没有标签 / 找不到巡逻 / 空 id 一律返回 null（不回落内部 id）', () => {
    expect(ciningDisguiseDisplayLabel(null, PATROLS)).toBeNull();
    expect(ciningDisguiseDisplayLabel(undefined, PATROLS)).toBeNull();
    expect(ciningDisguiseDisplayLabel('', PATROLS)).toBeNull();
    expect(ciningDisguiseDisplayLabel('nobody', PATROLS)).toBeNull();
    expect(ciningDisguiseDisplayLabel('flower', [])).toBeNull();
    const noLabel: PatrolDef[] = [{ ...PATROLS[0]!, id: 'mystery', label: undefined }];
    expect(ciningDisguiseDisplayLabel('mystery', noLabel)).toBeNull();
    const blank: PatrolDef[] = [{ ...PATROLS[0]!, id: 'blank', label: '   ' }];
    expect(ciningDisguiseDisplayLabel('blank', blank)).toBeNull();
    const another: PatrolDef[] = [{ ...PATROLS[0]!, id: 'other', label: '掌花太监' }];
    expect(ciningDisguiseDisplayLabel('flower', another)).toBeNull();
  });
});

describe('慈宁宫善变 HUD 接线 · 源码护栏', () => {
  const ROOT = process.cwd();
  const ENEMIES = readFileSync(resolve(ROOT, 'src/world/cining-enemies.ts'), 'utf8');
  const FIELD_ENEMIES = readFileSync(resolve(ROOT, 'src/explore/features/enemies/field-enemies.ts'), 'utf8');
  const SCENE = `${readFileSync(resolve(ROOT, 'src/scenes/ch01-cining-scene.ts'), 'utf8')}\n${readFileSync(resolve(ROOT, 'src/explore/explore-scene.ts'), 'utf8')}`;
  const HUD = readFileSync(resolve(ROOT, 'src/ui/explore-hud.ts'), 'utf8');

  it('enemies 的 disguiseLabel 从 CINING_ROOM.patrols 查 label（含重映映射）', () => {
    expect(ENEMIES).toMatch(/import \{ CINING_ROOM \} from '\.\.\/map\/rooms\/ch01-cining'/);
    expect(ENEMIES).toMatch(/get disguiseLabel\(\): string \| null \{\s*return ciningDisguiseDisplayLabel\(this\.disguiseId, CINING_ROOM\.patrols \?\? \[\]\);/);
    // 内部 id getter 只给逻辑判定，注释说明不显示给玩家
    expect(FIELD_ENEMIES).toMatch(/get disguiseId\(\): string \| null/);
  });

  it('场景 HUD 名牌只用 disguiseLabel；没有标签时为空，绝不写 disguiseId', () => {
    const hud = SCENE.slice(SCENE.indexOf('  protected syncHud(): void {'), SCENE.indexOf('  private syncControl(): void {'));
    expect(hud).toMatch(/this\.disguiseName\.value = enemies\.disguiseLabel \?\? '';/);
    expect(hud).not.toMatch(/this\.disguiseName\.value = id \?\? ''/);
    expect(hud).not.toMatch(/this\.disguiseName\.value = enemies\.disguiseId/);
    expect(SCENE).toMatch(/disguiseLabel: this\.enemies\?\.disguiseLabel \?\? null/);
  });

  it('HUD 只显示「善变」+ disguiseName + 倒计时，不接触 disguiseId', () => {
    const block = HUD.slice(HUD.indexOf('// 善变 HUD'), HUD.indexOf('Spacer({ grow: 1 });'));
    expect(block).toContain("Text(model.disguiseTag ?? '善变'");
    expect(block).toContain('model.disguiseName.value');
    expect(block).toContain('model.disguiseClock.value');
    expect(block).not.toContain('disguiseId');
  });
});
