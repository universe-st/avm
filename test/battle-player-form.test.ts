import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DAGGER_SKILL_ID,
  playerBattleForm,
  playerHasDagger,
  playerStrikeTrack,
} from '../src/battle/core/player-form';
import {
  PLAYER_SKILL_BASIC,
  PLAYER_SKILL_JIELITUSI,
  SKILLS,
} from '../src/battle/data/skills';
import { CH01_FIRST_BATTLE } from '../src/battle/data/ch01-first';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import { buildPartyFromRun, defaultParty, firstBattleParty } from '../src/battle/data/party';
import { starterRun } from '../src/rpg/run-state';
import {
  BATTLE_ASSET_KEYS,
  BATTLE_PLAYER_DAGGER_KEYS,
  BATTLE_PLAYER_FORMS,
  BATTLE_PLAYER_STRIKES,
} from '../src/assets/keys';
import { collectAssets } from '../src/assets/bundles';
import type { BundleId } from '../src/assets/types';

/**
 * 战斗形态（空手 / 匕首）与出招轨道的**纯逻辑**护栏。
 *
 * 三件事必须永远成立（2026-12-07 邮件 247）：
 * 1. 有没有「解」只看玩家单位的技能表，不看场景名/关卡名；
 * 2. 金殿第一场（无技能）→ 空手素材，御膳房（有解离突刺）→ 匕首素材；
 * 3. 普通攻击与解离突刺走**两条不同的**帧动画，空手形态永远只有那条拳/突刺。
 */

const ROOT = process.cwd();

describe('battle player form', () => {
  it('keys the rule on the unit skills and nothing else', () => {
    expect(DAGGER_SKILL_ID).toBe(PLAYER_SKILL_JIELITUSI);
    // 技能表里真的有这条（防改名后规则静默失效）
    expect(SKILLS[PLAYER_SKILL_JIELITUSI]).toBeDefined();

    expect(playerHasDagger({ skills: [PLAYER_SKILL_BASIC, PLAYER_SKILL_JIELITUSI] })).toBe(true);
    expect(playerHasDagger({ skills: [PLAYER_SKILL_BASIC] })).toBe(false);
    expect(playerHasDagger({ skills: [] })).toBe(false);
    expect(playerHasDagger({})).toBe(false);
    expect(playerHasDagger(null)).toBe(false);
    expect(playerHasDagger(undefined)).toBe(false);

    expect(playerBattleForm({ skills: [PLAYER_SKILL_JIELITUSI] })).toBe('dagger');
    expect(playerBattleForm({ skills: [] })).toBe('bare');
  });

  it('gives the palace fight (no skills) the bare form', () => {
    // 金殿配置原样：玩家单位没有技能
    expect(CH01_FIRST_BATTLE.party[0]!.skills).toEqual([]);
    expect(playerBattleForm(CH01_FIRST_BATTLE.party[0])).toBe('bare');
    expect(playerBattleForm(firstBattleParty()[0])).toBe('bare');
  });

  it('gives the kitchen fight (jielitusi unlocked) the dagger form', () => {
    expect(CH01_KITCHEN_BATTLE.party[0]!.skills).toContain(PLAYER_SKILL_JIELITUSI);
    expect(playerBattleForm(CH01_KITCHEN_BATTLE.party[0])).toBe('dagger');
    expect(playerBattleForm(defaultParty()[0])).toBe('dagger');
    // 真正从 RunState 走一遍：新周目就有「解」，所以御膳房那条路是匕首
    expect(playerBattleForm(buildPartyFromRun(starterRun())[0])).toBe('dagger');
  });

  it('reads the same answer from the scene setup the scene actually builds', () => {
    // 场景 init() 会把金殿的队伍改写为「技能清空」，这里复刻那一步，确认判定跟着数据走。
    const stripped = buildPartyFromRun(starterRun()).map((unit) => ({ ...unit, skills: [] }));
    expect(playerBattleForm(stripped[0])).toBe('bare');
  });

  it('splits basic attack and jielitusi onto different tracks in dagger form', () => {
    expect(playerStrikeTrack('dagger', PLAYER_SKILL_BASIC)).toBe('dagger-jab');
    expect(playerStrikeTrack('dagger', PLAYER_SKILL_JIELITUSI)).toBe('dagger-dissolve');
    // 未知技能（数据漏项 / 攻击道具）按基础攻击，不许蹭解离突刺
    expect(playerStrikeTrack('dagger', 'item.flour')).toBe('dagger-jab');
    expect(playerStrikeTrack('dagger', undefined)).toBe('dagger-jab');
    // 两条轨道的素材必须不同
    expect(BATTLE_PLAYER_STRIKES['dagger-jab'].key).not.toBe(
      BATTLE_PLAYER_STRIKES['dagger-dissolve'].key,
    );
    // 解离突刺更长：帧数、总时长都要大于普通攻击
    expect(BATTLE_PLAYER_STRIKES['dagger-dissolve'].frameCount).toBeGreaterThan(
      BATTLE_PLAYER_STRIKES['dagger-jab'].frameCount,
    );
    expect(
      BATTLE_PLAYER_STRIKES['dagger-dissolve'].frameCount *
        BATTLE_PLAYER_STRIKES['dagger-dissolve'].frameMs,
    ).toBeGreaterThan(
      BATTLE_PLAYER_STRIKES['dagger-jab'].frameCount *
        BATTLE_PLAYER_STRIKES['dagger-jab'].frameMs,
    );
  });

  it('never lets the bare form reach a dagger strip', () => {
    for (const skillId of [PLAYER_SKILL_BASIC, PLAYER_SKILL_JIELITUSI, 'item.flour', undefined]) {
      expect(playerStrikeTrack('bare', skillId)).toBe('bare-thrust');
    }
    // 空手轨道 = 现有那条 12 帧条；匕首两条都不指向它
    expect(BATTLE_PLAYER_STRIKES['bare-thrust'].key).toBe(BATTLE_ASSET_KEYS.player.attackRight);
    expect(BATTLE_PLAYER_STRIKES['dagger-jab'].key).not.toBe(BATTLE_ASSET_KEYS.player.attackRight);
    expect(BATTLE_PLAYER_STRIKES['dagger-dissolve'].key).not.toBe(
      BATTLE_ASSET_KEYS.player.attackRight,
    );
  });

  it('maps forms to the right idle/guard textures', () => {
    expect(BATTLE_PLAYER_FORMS.bare.idleKey).toBe(BATTLE_ASSET_KEYS.player.idleRight);
    expect(BATTLE_PLAYER_FORMS.bare.guardKey).toBe(BATTLE_ASSET_KEYS.player.guardRight);
    expect(BATTLE_PLAYER_FORMS.dagger.idleKey).toBe(BATTLE_PLAYER_DAGGER_KEYS.idleRight);
    expect(BATTLE_PLAYER_FORMS.dagger.guardKey).toBe(BATTLE_PLAYER_DAGGER_KEYS.guardRight);
    // 两套素材不能撞 key
    expect(BATTLE_PLAYER_FORMS.dagger.idleKey).not.toBe(BATTLE_PLAYER_FORMS.bare.idleKey);
    expect(BATTLE_PLAYER_FORMS.dagger.guardKey).not.toBe(BATTLE_PLAYER_FORMS.bare.guardKey);
  });

  it('keeps every dagger texture inside the kitchen closure only', () => {
    const daggerKeys = [
      BATTLE_PLAYER_DAGGER_KEYS.idleRight,
      BATTLE_PLAYER_DAGGER_KEYS.guardRight,
      BATTLE_PLAYER_DAGGER_KEYS.basicRight,
      BATTLE_PLAYER_DAGGER_KEYS.jielitusiRight,
    ];
    const kitchen: BundleId[] = ['battle.kitchen'];
    const first: BundleId[] = ['battle.ch01'];
    const common: BundleId[] = ['battle.common'];
    const inKitchen = collectAssets(kitchen).map((asset) => asset.key);
    const inFirst = collectAssets(first).map((asset) => asset.key);
    const inCommon = collectAssets(common).map((asset) => asset.key);
    for (const key of daggerKeys) {
      expect(inKitchen, `${key} 应该在 battle.kitchen`).toContain(key);
      // 金殿第一场绝不能背上匕首素材（也绝不显示匕首）
      expect(inFirst, `${key} 不该进 battle.ch01`).not.toContain(key);
      expect(inCommon, `${key} 不该进 battle.common`).not.toContain(key);
    }
  });

  it('has the scene consume the pure rule instead of watching the stage id', () => {
    const source = readFileSync(join(ROOT, 'src/scenes/battle-ch01-scene.ts'), 'utf-8');
    expect(source).toContain("from '../battle/core/player-form'");
    expect(source).toContain('playerBattleForm(');
    expect(source).toContain('playerStrikeTrack(');
    // 形态不许在场景里按场景名/关卡号二次判断
    const formMethod = source.slice(
      source.indexOf('private playerForm(): PlayerBattleForm {'),
      source.indexOf('private playerArt(): BattleActorArt {'),
    );
    expect(formMethod.length).toBeGreaterThan(0);
    expect(formMethod).not.toContain('isFirstBattle');
    expect(formMethod).not.toContain('isKitchen');
    expect(formMethod).not.toContain('CH01_FIRST_BATTLE_ID');
  });
});