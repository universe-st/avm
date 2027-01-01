import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { backstabEntersBattle, resolveEngagement } from '../src/map/core/stealth';
import { kunningBackstabGivesDisguise } from '../src/map/core/kunning-enemy-rules';

/**
 * 2027-01-01 用户口径「统一吧，金吾卫背刺进战」：
 * 慈宁宫与坤宁宫统一——金吾卫（guard）即使满足背刺条件也进入遭遇战（我方先手）；
 * 太监·幻影等软目标背刺仍直接得手、不进战斗。
 * 唯一真值 `backstabEntersBattle()`，两套攻击策略（single / group）共用。
 */

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), 'utf8');
const FIELD_ENEMIES = read('src/explore/features/enemies/field-enemies.ts');
const CINING_WRAPPER = read('src/world/cining-enemies.ts');
const KUNNING_WRAPPER = read('src/world/kunning-enemies.ts');
const KUNNING_RULES = read('src/map/core/kunning-enemy-rules.ts');

function blockOf(source: string, startPattern: string, endPattern: string): string {
  const start = source.indexOf(startPattern);
  expect(start, `找不到：${startPattern}`).toBeGreaterThanOrEqual(0);
  const end = source.indexOf(endPattern, start + startPattern.length);
  expect(end, `找不到（在 ${startPattern} 之后）：${endPattern}`).toBeGreaterThan(start);
  return source.slice(start, end);
}

describe('金吾卫背刺进战（慈宁宫 / 坤宁宫统一）', () => {
  it('唯一真值 backstabEntersBattle：guard 进战；eunuch 不进战', () => {
    expect(backstabEntersBattle('guard')).toBe(true);
    expect(backstabEntersBattle('eunuch')).toBe(false);
    expect(backstabEntersBattle('phantom')).toBe(false);
    expect(kunningBackstabGivesDisguise('guard')).toBe(false);
    expect(kunningBackstabGivesDisguise('eunuch')).toBe(true);
    // 坤宁宫规则委托同一真值，不再自己写 kind === 'eunuch'
    expect(KUNNING_RULES).toContain("return kind === 'eunuch' && !backstabEntersBattle(kind);");
  });

  it('满足背刺条件的金吾卫仍被 resolveEngagement 判为偷袭（stealth/backstab），由控制器改判我方先手进战', () => {
    const engagement = resolveEngagement({
      enemy: { x: 300, y: 300 },
      enemyFacingRad: 0,
      player: { x: 220, y: 300 },
      alert: 0,
      phase: 'patrol',
      tileSize: 96,
    });
    expect(engagement).toEqual({ mode: 'stealth', initiative: null, reason: 'backstab' });
    const liveBranch = blockOf(FIELD_ENEMIES, '  attack(): void {', '  /**\n   * 主动「恢复」');
    expect(liveBranch).toContain("const backstab = target.engagement.mode === 'stealth';");
    expect(liveBranch).toContain('if (backstab && !backstabEntersBattle(live.spec.kind)) {');
    expect(liveBranch).toContain("initiative: backstab ? 'party' : target.engagement.initiative,");
  });

  it('慈宁宫（single）与坤宁宫（group）两套策略都走同一真值', () => {
    const single = blockOf(FIELD_ENEMIES, '  attack(): void {', '  /**\n   * 主动「恢复」');
    const group = blockOf(FIELD_ENEMIES, '  private attackWithGroupPolicy(', '  /** 背刺太监·幻影得手');
    expect(single).toContain('backstabEntersBattle(live.spec.kind)');
    expect(group).toContain('backstabEntersBattle(live.spec.kind)');
    expect(CINING_WRAPPER).toContain("attackStyle: 'single'");
    expect(KUNNING_WRAPPER).toContain("attackStyle: 'group'");
    expect(KUNNING_WRAPPER).toContain('backstabGivesDisguise: (kind) => kunningBackstabGivesDisguise(kind)');
  });
});
