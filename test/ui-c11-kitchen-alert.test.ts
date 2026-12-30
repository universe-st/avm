import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chasePointer, SEARCH_ICON } from '../src/ui/kitchen-alert';
import { exposureStage } from '../src/map/core/exposure';

const scene = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const enemy = readFileSync('src/actors/kitchen-enemy.ts', 'utf8');
const alertBar = readFileSync('src/ui/explore-alert-bar.ts', 'utf8');
const alertBarPlan = readFileSync('src/ui/explore-alert-bar-plan.ts', 'utf8');

describe('C11 御膳房分层警戒', () => {
  it('地图边缘的玩家偏离屏幕中心时，仍然指向玩家左下的追兵', () => {
    const hint = chasePointer({ x: 150, y: 500 }, { x: 50, y: 600 }, 720, 1200);
    expect(hint?.x).toBeCloseTo(36, 8);
    expect(hint?.y).toBeCloseTo(614, 8);
    expect(hint?.angle).toBeCloseTo(3 * Math.PI / 4, 8);
    expect(chasePointer({ x: 2, y: 3 }, { x: 2, y: 3 }, 720, 1200)).toBeNull();
  });

  it('八方向都避开刘海、页眉、操作键与底边', () => {
    const safe = { top: 80, bottom: 60, left: 20, right: 24 };
    for (const height of [1100, 1280, 1558, 1600]) {
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        const p = { x: 360, y: height / 2 };
        const hint = chasePointer(p, { x: p.x + 900 * Math.cos(angle), y: p.y + 900 * Math.sin(angle) }, 720, height, safe)!;
        expect(hint.x).toBeGreaterThanOrEqual(56);
        expect(hint.x).toBeLessThanOrEqual(660);
        expect(hint.y).toBeGreaterThanOrEqual(338);
        expect(hint.y).toBeLessThanOrEqual(height - 440);
        expect(Math.cos(hint.angle - angle)).toBeCloseTo(1);
      }
    }
  });

  it('搜索优先于残留警觉，返回时不保留疑问气泡', () => {
    expect(SEARCH_ICON.shapes).toHaveLength(3);
    expect(enemy).toContain("this.unit.phase === 'search' ? 'search'");
    expect(enemy).toContain("this.unit.phase === 'patrol' && this.unit.alert > 0.1");
    expect(enemy).toContain("want === 'search' ? { icon: SEARCH_ICON }");
  });

  it('整队发现只响一次，不在喊人、被抓时重播或红闪', () => {
    expect(scene.match(/CH01_KITCHEN_ASSET_KEYS\.audio\.alert\b/g)).toHaveLength(1);
    expect(scene).toContain('!this.wasChasing && chasing && !this.encountering && !this.alarm?.isPlaying');
    expect(scene.slice(scene.indexOf('private beginEncounter('), scene.indexOf('private buildBattlePayload('))).not.toContain('.flash(');
    expect(scene.slice(scene.indexOf('protected override destroyMapModules('))).toContain('this.alarm?.destroy()');
  });

  it('四档沿用地图值，危急只在探索警示，辅助和减弱保持静态', () => {
    expect([24, 25, 55, 80].map(value => exposureStage({ value, unseenMs: 0 })))
      .toEqual(['calm', 'nervous', 'alert', 'critical']);
    // 分档判定/警告文案/辅助色静态化在公共组件 `ExploreAlertBar`（两地图共用，邮件 uid=286）。
    expect(scene).toContain('warning: explore && stage === \'critical\'');
    expect(alertBarPlan).toContain('即将被梦域驱逐');
    expect(alertBarPlan).toContain("if (colorAssist || reduced || stage !== 'critical') return 1;");
    expect(alertBar).toContain('reduced || assist ? 1');
    expect(scene).toContain('this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncAlerts, this)');
  });
});
