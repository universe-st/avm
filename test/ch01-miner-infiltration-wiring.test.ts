import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  BATTLE_HEAD_FOR_ART,
  BATTLE_HEAD_KEYS,
  BATTLE_MINER_ART,
  BATTLE_MINER_ATTACKS,
  BATTLE_MINER_GUARD_ART,
  BATTLE_MINER_GUARD_ATTACKS,
  BATTLE_MINER_PATROL_ART,
  BATTLE_MINER_PATROL_ATTACKS,
  BATTLE_PLAYER_ART,
  enemyAttackStripFor,
} from '../src/assets/keys';
import { MINER_INFILTRATION_BEATS } from '../src/story/ch01-miner-infiltration';

const SCENE = readFileSync('src/scenes/battle-ch01-scene.ts', 'utf8');
const KEYS = readFileSync('src/assets/keys.ts', 'utf8');
const SETTINGS = readFileSync('src/app/settings.ts', 'utf8');

describe('矿工蚀变：首次对话与场景接线', () => {
  it('首次变化四句对话逐字来自用户原文', () => {
    expect(MINER_INFILTRATION_BEATS.map((beat) => (beat.kind === 'line' ? beat.line.text : ''))).toEqual([
      '小心，矿工会侵蚀并伪装成梦域幻影的相貌。',
      '这就有些棘手了……这些矿工伪造的幻影难道你认不出来？',
      '否认。但是非必要我并不会提醒你。你早晚要面对矿工，和他们的战斗能令你积累更多经验。',
      '好吧……',
    ]);
    expect(
      MINER_INFILTRATION_BEATS.map((beat) => (beat.kind === 'line' ? beat.line.speaker : '')),
    ).toEqual(['白色小精灵', '周全', '白色小精灵', '周全']);
  });

  it('设备级只播一次标记：跨周目不重复；预览只写内存（由 hasSeenTutorial 统一处理）', () => {
    expect(SETTINGS).toContain("'battle.minerInfiltration'");
    expect(SCENE).toContain("hasSeenTutorial('battle.minerInfiltration', this.preview)");
    expect(SCENE).toContain("markTutorialSeen('battle.minerInfiltration', { preview: this.preview })");
  });

  it('开战蚀变只在遭遇战接线，开场卡先显示原幻影；关卡后播完特效再进首回合', () => {
    expect(SCENE).toContain('applyMinerInfiltration(');
    expect(SCENE).toContain("stageParam(context, 'infiltrate')");
    expect(SCENE).toContain('this.playOpeningInfiltrations(() => this.beginTurn());');
    expect(SCENE).toContain('rememberBattle(this.preview, \'opening\');');
    expect(SCENE).toContain('shouldPlayOpeningInfiltrations');
    // 开场卡头像用变化前 art；变化后再换贴图。
    expect(SCENE).toContain('(original?.fromArt ?? enemy.art)');
    expect(SCENE).toContain('this.replaceEnemyActor(entry.enemyId)');
    // 正式开局期间台上先用原幻影 art。
    expect(SCENE).toContain('this.enemyArtFor(original?.fromArt ?? enemy.art, enemy.facing');
  });

  it('战斗事件回放新增 status-apply 与 guard-swap', () => {
    expect(SCENE).toContain("case 'status-apply':");
    expect(SCENE).toContain("case 'guard-swap':");
    expect(SCENE).toContain('private animateStatusApply(');
    expect(SCENE).toContain('private animateGuardSwap(');
    expect(SCENE).toContain('this.floatLabel(');
  });

  it('新矿工 art 与帧条在 keys 与场景中均有表态', () => {
    expect(BATTLE_HEAD_FOR_ART['miner-patrol']).toBe(BATTLE_HEAD_KEYS.minerPatrol);
    expect(BATTLE_HEAD_FOR_ART['miner-guard']).toBe(BATTLE_HEAD_KEYS.minerGuard);
    expect(BATTLE_MINER_PATROL_ART.dirs.down).toContain('miner_patrol_down');
    expect(BATTLE_MINER_GUARD_ART.dirs.down).toContain('miner_guard_down');
    expect(enemyAttackStripFor('miner-patrol', 'miner.patrol.scout')).toBe(
      BATTLE_MINER_PATROL_ATTACKS['miner.patrol.scout'],
    );
    expect(enemyAttackStripFor('miner-guard', 'miner.guard.fist')).toBe(
      BATTLE_MINER_GUARD_ATTACKS['miner.guard.fist'],
    );
    expect(enemyAttackStripFor('miner', 'miner.sweep')).toBe(BATTLE_MINER_ATTACKS['miner.sweep']);
    expect(enemyAttackStripFor('miner-patrol', 'miner.patrol.info')).toBe(
      BATTLE_MINER_PATROL_ATTACKS['miner.patrol.info'],
    );
    expect(SCENE).toContain("art === 'miner-patrol' || art === 'miner-guard'");
    expect(KEYS).toContain("'miner-patrol'");
    expect(KEYS).toContain("'miner-guard'");
  });

  it('普通矿工屏显高与周全同档（371 × 0.458 ≈ 170，不再用 0.7/260 撑大）', () => {
    for (const art of [BATTLE_MINER_ART, BATTLE_MINER_PATROL_ART, BATTLE_MINER_GUARD_ART]) {
      expect(art.displayScale).toBeCloseTo(0.458, 3);
      expect(Math.round(art.figureHeight * art.displayScale)).toBe(170);
    }
    expect(BATTLE_MINER_ART.displayScale).toBeCloseTo(BATTLE_PLAYER_ART.displayScale, 3);
    // 阴影/柔光池随体型一起收，不再按 0.7 时代的 150+ 宽画。
    expect(SCENE).toContain("shadowWidth: art === 'miner-guard' ? 104 : 76");
    expect(SCENE).not.toContain('shadowWidth: 156');
    expect(SCENE).not.toContain('shadowWidth: 168');
  });

  it('三种矿工 assets 已登记进战斗资源包（battle.common 承载矿工，battle.kitchen 承载新矿工）', () => {
    const bundles = readFileSync('src/assets/bundles.ts', 'utf8');
    for (const key of [
      BATTLE_HEAD_KEYS.miner,
      BATTLE_HEAD_KEYS.minerPatrol,
      BATTLE_HEAD_KEYS.minerGuard,
    ]) {
      expect(bundles).toContain(`key: '${key}'`);
    }
    for (const key of [
      BATTLE_MINER_PATROL_ART.dirs.down,
      BATTLE_MINER_GUARD_ART.dirs.down,
      BATTLE_MINER_PATROL_ATTACKS['miner.patrol.scout']!.key,
      BATTLE_MINER_GUARD_ATTACKS['miner.guard.fist']!.key,
    ]) {
      expect(bundles).toContain(`key: '${key}'`);
    }
  });

  it('Q 版三头身重生成清单：8 向统一 371/394、帧宽 320/272/448，6 条 AI 动作帧条与 keys 逐项一致', () => {
    const manifest = JSON.parse(
      readFileSync('assets-src/character/battle/miner-chibi-manifest.json', 'utf8'),
    ) as {
      display: { displayScale: number; figureHeight: number };
      units: Record<
        string,
        {
          frameWidth: number;
          files: Array<{ size: number[]; figureH: number; bottom: number }>;
          measured: { figureHMin: number; figureHMax: number; bottomMin: number; bottomMax: number };
        }
      >;
      animations: Array<{
        skill: string;
        frameWidth: number;
        hitFrame: number;
        originX: number;
        scale: number;
        firstFrameHeight: number;
        effectiveFirstFrameHeight: number;
        touchEdges: string[];
      }>;
    };
    expect(manifest.display.displayScale).toBeCloseTo(0.458, 3);
    expect(manifest.display.figureHeight).toBe(371);
    expect(Object.keys(manifest.units)).toEqual(['clear', 'patrol', 'guard']);
    expect(manifest.units.clear!.frameWidth).toBe(320);
    expect(manifest.units.patrol!.frameWidth).toBe(272);
    expect(manifest.units.guard!.frameWidth).toBe(448);
    for (const unit of Object.values(manifest.units)) {
      expect(unit.files).toHaveLength(8);
      expect(unit.files.every((f) => f.figureH === 371 && f.bottom === 394)).toBe(true);
      expect(unit.measured).toMatchObject({ figureHMin: 371, figureHMax: 371, bottomMin: 394, bottomMax: 394 });
    }
    const anims = new Map(manifest.animations.map((a) => [a.skill, a]));
    expect(anims.size).toBe(6);
    for (const table of [BATTLE_MINER_ATTACKS, BATTLE_MINER_PATROL_ATTACKS, BATTLE_MINER_GUARD_ATTACKS]) {
      for (const [skill, meta] of Object.entries(table)) {
        const entry = anims.get(skill);
        expect(entry, skill).toBeDefined();
        expect(entry!.frameWidth, skill).toBe(meta.frameWidth);
        expect(entry!.hitFrame, skill).toBe(meta.hitFrame);
        expect(meta.originX, skill).toBeDefined();
        expect(entry!.originX, skill).toBeCloseTo(meta.originX!, 5);
        expect(meta.scale, skill).toBeDefined();
        expect(entry!.scale, skill).toBeCloseTo(meta.scale!, 4);
        expect(entry!.effectiveFirstFrameHeight, skill).toBeCloseTo(371, 1);
        expect(entry!.touchEdges, skill).toEqual([]);
      }
    }
  });
});
