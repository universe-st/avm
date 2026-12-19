import { describe, expect, it } from 'vitest';
import {
  buildCiningEncounter,
  CH01_CINING_BATTLE_ID,
} from '../src/battle/data/cining-encounter';
import {
  CH01_CINING_BATTLE,
  CH01_CINING_BATTLE_ID as STATIC_CINING_ID,
} from '../src/battle/data/ch01-cining';
import {
  CINING_ENEMY_TEMPLATES,
  CINING_GUARD_CODEX_ID,
  CINING_KEY_HOLDER_ID,
} from '../src/battle/data/cining-battle';
import { KITCHEN_ENEMY_TEMPLATES } from '../src/battle/data/kitchen-battle';
import { resolveBattleSetup } from '../src/battle/data/ch01-kitchen';
import { createBattle } from '../src/battle/core/battle';
import { MIDDLE_SEVEN_SLOTS } from '../src/battle/core/slots';
import { dropsForCiningKind, dropsForEncounter, dropsForKitchenKind } from '../src/rpg/drops';

/**
 * 慈宁宫遭遇战的**编制**（2026-12-19 C3）。
 *
 * 这里锁的是三件容易退化的事：
 * - 人数口径 = 同时追击数 × 2、场上上限 4、其余进援军（沿用 `battleGroupFromChasers`）；
 * - 编制里**只允许**太监·幻影与金吾卫（矿工伪造），不许把御膳房的厨子/帮厨/残影带进来；
 * - 金吾卫是**独立身份**：数值与八向沿用禁军，但 codexId/名字/掉落分开（它是矿工品格的首次来源）。
 */

const ALLOWED_CODEX = new Set<string>(['eunuch-phantom', CINING_GUARD_CODEX_ID]);

describe('慈宁宫编制 · 人数口径', () => {
  it('1 只追击 = 场上 2 只，同种、无援军', () => {
    const setup = buildCiningEncounter({ chasers: 1, kinds: ['eunuch'] });
    expect(setup.enemies).toHaveLength(2);
    expect(setup.reserve ?? []).toHaveLength(0);
    expect(setup.enemies.map((enemy) => enemy.codexId)).toEqual(['eunuch-phantom', 'eunuch-phantom']);
    expect(setup.enemies.map((enemy) => enemy.name)).toEqual(['太监·幻影', '太监·幻影']);
    // id 里的 #n 只是第几只，图鉴按 codexId 记（两只太监仍是一条图鉴）。
    expect(setup.enemies.map((enemy) => enemy.id)).toEqual(['eunuch-phantom#1', 'eunuch-phantom#2']);
  });

  it('1 只金吾卫追上来 = 打 2 只金吾卫（不是 1 只禁军 + 1 只别的）', () => {
    const setup = buildCiningEncounter({ chasers: 1, kinds: ['guard'] });
    expect(setup.enemies.map((enemy) => enemy.codexId)).toEqual([
      CINING_GUARD_CODEX_ID,
      CINING_GUARD_CODEX_ID,
    ]);
    expect(setup.enemies.map((enemy) => enemy.art)).toEqual(['guard', 'guard']);
  });

  it('混合来源：每个追击者两只同种，顺序=谁先贴上来', () => {
    const setup = buildCiningEncounter({ chasers: 2, kinds: ['eunuch', 'guard'] });
    expect(setup.enemies).toHaveLength(4);
    expect(setup.enemies.map((enemy) => enemy.codexId)).toEqual([
      'eunuch-phantom',
      'eunuch-phantom',
      CINING_GUARD_CODEX_ID,
      CINING_GUARD_CODEX_ID,
    ]);
    expect(setup.reserve ?? []).toHaveLength(0);
  });

  it('3 只追击 = 6 只：场上 4 + 援军 2', () => {
    const setup = buildCiningEncounter({ chasers: 3, kinds: ['eunuch', 'guard', 'eunuch'] });
    expect(setup.enemies).toHaveLength(4);
    expect(setup.reserve).toHaveLength(2);
    expect([...setup.enemies, ...(setup.reserve ?? [])].map((enemy) => enemy.codexId)).toEqual([
      'eunuch-phantom',
      'eunuch-phantom',
      CINING_GUARD_CODEX_ID,
      CINING_GUARD_CODEX_ID,
      'eunuch-phantom',
      'eunuch-phantom',
    ]);
  });

  it('4 只及以上追击按 4 只计：场上 4 + 援军 4', () => {
    for (const chasers of [4, 9]) {
      const setup = buildCiningEncounter({ chasers });
      expect(setup.enemies).toHaveLength(4);
      expect(setup.reserve).toHaveLength(4);
      expect(setup.enemies.length + (setup.reserve?.length ?? 0)).toBe(8);
    }
  });

  it('同输入同输出（编制纯函数，不掺随机）', () => {
    const once = buildCiningEncounter({ chasers: 2, kinds: ['guard', 'eunuch'] });
    const twice = buildCiningEncounter({ chasers: 2, kinds: ['guard', 'eunuch'] });
    expect(twice.enemies.map((enemy) => enemy.id)).toEqual(once.enemies.map((enemy) => enemy.id));
  });
});

describe('慈宁宫编制 · 只出两类敌人', () => {
  it('任何追击数/来源组合都不会带出厨子、帮厨、残影', () => {
    const combos: readonly (readonly ('eunuch' | 'guard')[])[] = [
      ['eunuch'],
      ['guard'],
      ['eunuch', 'guard'],
      ['guard', 'eunuch', 'guard', 'eunuch'],
    ];
    for (const kinds of combos) {
      for (const chasers of [1, 2, 3, 4, 8]) {
        const setup = buildCiningEncounter({ chasers, kinds });
        const all = [...setup.enemies, ...(setup.reserve ?? [])];
        for (const enemy of all) {
          expect(ALLOWED_CODEX.has(enemy.codexId ?? '')).toBe(true);
          expect(['eunuch', 'guard']).toContain(enemy.art);
        }
        for (const banned of ['cook-phantom', 'helper-phantom', 'shade-phantom', 'guard-phantom']) {
          expect(all.map((enemy) => enemy.codexId)).not.toContain(banned);
        }
      }
    }
  });

  it('开场卡只留目标且同名去重（两只太监只写一次）', () => {
    const setup = buildCiningEncounter({ chasers: 2, kinds: ['eunuch', 'guard'] });
    expect(setup.intro.target).toBe('太监·幻影 / 金吾卫（矿工伪造）');
    expect(setup.intro.lines).toEqual([]);
    expect(setup.intro.ruleText).toBe('');
    expect(setup.intro.badge).toBe('ENCOUNTER / DREAM');
  });

  it('arena 是 cining，id/title 是慈宁宫那一场（不是御膳房）', () => {
    const setup = buildCiningEncounter({ chasers: 1 });
    expect(setup.id).toBe(CH01_CINING_BATTLE_ID);
    expect(setup.arena).toBe('cining');
    expect(setup.title).toBe('慈宁宫 · 惊动');
    expect(setup.enemySpawn).toBe('middle-seven');
  });
});

describe('金吾卫（矿工伪造）· 数值沿用禁军、身份独立', () => {
  it('八向/数值/招式与禁军模板一致（沿用原数值，不另起平衡）', () => {
    const guard = CINING_ENEMY_TEMPLATES.guard;
    const base = KITCHEN_ENEMY_TEMPLATES.guard;
    expect(guard.art).toBe('guard');
    expect(guard.behavior).toBe(base.behavior);
    for (const key of ['hp', 'level', 'crit', 'atk', 'spd', 'defense', 'dodge'] as const) {
      expect(guard[key]).toBe(base[key]);
    }
    expect([...guard.skills]).toEqual([...base.skills]);
  });

  it('身份独立：codexId 与名字都不并进 guard-phantom', () => {
    const guard = CINING_ENEMY_TEMPLATES.guard;
    expect(guard.type).toBe('guard-forged');
    expect(guard.type).not.toBe(KITCHEN_ENEMY_TEMPLATES.guard.type);
    expect(guard.name).toBe('金吾卫（矿工伪造）');
    expect(guard.name).not.toBe(KITCHEN_ENEMY_TEMPLATES.guard.name);
  });

  it('太监沿用御膳房那一条（同一个敌人，图鉴与掉落不该分叉）', () => {
    expect(CINING_ENEMY_TEMPLATES.eunuch).toEqual(KITCHEN_ENEMY_TEMPLATES.eunuch);
  });
});

describe('慈宁宫掉落 · 矿工品格首次来源', () => {
  it('金吾卫掉低档品格残片 + 2 枚碎屑（不是矿工本体的结晶）', () => {
    expect(dropsForCiningKind('guard')).toEqual({
      fragments: { 'virtue.diligent.shard': 1 },
      items: { chip: 2 },
    });
    // 与禁军幻影（忧虑残片）不是同一条：同一场里打金吾卫不会掉成禁军的东西。
    expect(dropsForCiningKind('guard')).not.toEqual(dropsForKitchenKind('guard'));
  });

  it('太监沿用愤怒残片（与御膳房同一张表）', () => {
    expect(dropsForCiningKind('eunuch')).toEqual(dropsForKitchenKind('eunuch'));
    expect(dropsForCiningKind('eunuch')).toEqual({
      fragments: { 'emo.angry.shard': 1 },
      items: { chip: 1 },
    });
  });

  it('混合编制的胜利掉落逐只累加（2 太监 + 2 金吾卫）', () => {
    const setup = buildCiningEncounter({ chasers: 2, kinds: ['eunuch', 'guard'] });
    const all = [...setup.enemies, ...(setup.reserve ?? [])];
    expect(dropsForEncounter(all)).toEqual({
      fragments: { 'emo.angry.shard': 2, 'virtue.diligent.shard': 2 },
      items: { chip: 6 },
    });
  });
});

describe('慈宁宫遭遇 · 先手/追击与站位', () => {
  it('先手与 chase 原样进入 BattleSetup（先手判定不在这里重算）', () => {
    const party = buildCiningEncounter({ chasers: 1, initiative: 'party' });
    expect(party.initiative).toBe('party');
    expect(party.chase).toBeUndefined();
    const chase = buildCiningEncounter({ chasers: 1, initiative: 'enemy', chase: true });
    expect(chase.initiative).toBe('enemy');
    expect(chase.chase).toBe(true);
  });

  it('开局站位只在中间七个点位、彼此不重叠、同 seed 复现', () => {
    const setup = buildCiningEncounter({ chasers: 2, kinds: ['eunuch', 'guard'] });
    const state = createBattle(setup, 7);
    const slots = state.enemies.map((enemy) => enemy.slot);
    for (const slot of slots) expect(MIDDLE_SEVEN_SLOTS).toContain(slot);
    expect(new Set(slots).size).toBe(slots.length);
    expect(slots).not.toContain(state.party[0]!.slot);
    expect(createBattle(setup, 7).enemies.map((enemy) => enemy.slot)).toEqual(slots);
  });

  it('持钥巡逻 id 是 C1 的稳定 id `key`', () => {
    expect(CINING_KEY_HOLDER_ID).toBe('key');
  });
});

describe('慈宁宫静态舞台（预览/单测）', () => {
  it('resolveBattleSetup 认得 battle.ch01.cining，且是太监 + 金吾卫各一只', () => {
    expect(STATIC_CINING_ID).toBe(CH01_CINING_BATTLE_ID);
    const setup = resolveBattleSetup(CH01_CINING_BATTLE_ID);
    expect(setup).toBe(CH01_CINING_BATTLE);
    expect(setup.arena).toBe('cining');
    expect(setup.enemies.map((enemy) => enemy.codexId)).toEqual([
      'eunuch-phantom',
      CINING_GUARD_CODEX_ID,
    ]);
    expect(setup.enemies.map((enemy) => enemy.art)).toEqual(['eunuch', 'guard']);
  });
});
