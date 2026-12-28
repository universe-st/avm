import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 2026-12-28 晚「全面美化三个矿工的攻击动作和特效」护栏：
 * 1) 6 条技能都有 AI 帧条 + 命中帧的世界层叠加特效；信息优势用独立施法特效；
 * 2) 表现层不加全屏闪白（命中瞬间会整屏泛黄）、不用 Math.random、全部有 reduced 降级；
 * 3) AI 帧条的 scale 倍率只在 playStrike 出招时乘到 baseScale，收势回到站姿倍率。
 */

const ROOT = process.cwd();
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const code = (text: string): string =>
  text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const SCENE = code(read('src/scenes/battle-ch01-scene.ts'));
const FX = code(read('src/ui/miner-strike-fx.ts'));
const ACTOR = code(read('src/actors/battle-actor.ts'));

describe('矿工技能表现层叠加特效', () => {
  it('清除三招 + 巡逻侦查 + 守卫铁拳各有命中分支，信息优势走独立施法入口', () => {
    for (const skill of ['miner.sweep', 'miner.thrust', 'miner.quake', 'miner.patrol.scout', 'miner.guard.fist']) {
      expect(FX, skill).toContain(`case '${skill}':`);
    }
    expect(FX).toContain('export function playMinerInfoCastFx');
    expect(FX).toContain('linkBeam(');
    expect(FX).toContain('shockCone(');
    expect(FX).toContain('groundCracks(');
    expect(FX).toContain('bladeTrail(');
    expect(FX).toContain('speedLines(');
    expect(FX).toContain('slashArc(');
    expect(FX).toContain('sparkBurst(');
    expect(FX).toContain('shardBurst(');
  });

  it('不使用全屏闪白与 Math.random；所有震屏/图形都接 reduced 降级', () => {
    expect(FX).not.toContain('cameras.main.flash');
    expect(FX).not.toContain('Math.random');
    expect(FX.match(/screenRumble\(scene, \{[^}]*reduced \}\)/g)?.length).toBeGreaterThanOrEqual(6);
    // impactRing / sparkBurst / shardBurst / slashArc / bladeTrail / speedLines 全部透传 reduced。
    for (const token of ['reduced, depth', 'reduced, speed', 'ms: 330, reduced', 'reduced, seed', 'reduced,']) {
      expect(FX, token).toContain(token);
    }
    // 颜色集中在 MINER_FX_COLORS 常量表：三单位各有主色，场景里不再写十六进制魔法色。
    expect(FX).toContain('export const MINER_FX_COLORS = {');
    for (const token of ['clearGold: 0xffc45a', 'patrolYellow: 0xffe066', 'guardGold: 0xffd166', 'guardSteel: 0xbfc7cf']) {
      expect(FX, token).toContain(token);
    }
  });

  it('场景接线：命中回调里「未闪避」才叠命中特效；信息优势播放施法条前加雷达环+连线', () => {
    const hitAt = SCENE.indexOf('this.resolveEnemyHit(event, targetPoint);');
    const fxAt = SCENE.indexOf('playMinerSkillImpactFx(this, {');
    const dodgeGuardAt = SCENE.indexOf('if (!event.dodged) {', hitAt);
    const actorCallAt = SCENE.indexOf('actor.playStrike(', hitAt - 12000);
    expect(actorCallAt).toBeGreaterThanOrEqual(0);
    expect(fxAt).toBeGreaterThan(hitAt);
    expect(dodgeGuardAt).toBeGreaterThan(hitAt);
    expect(dodgeGuardAt).toBeLessThan(fxAt);
    expect(SCENE).toContain('if (!event.dodged) {');
    expect(SCENE).toContain("skillId: event.skillId,\n                from: point,\n                target: targetPoint,");

    const infoAt = SCENE.indexOf("event.skillId === 'miner.patrol.info'");
    const castAt = SCENE.indexOf('playMinerInfoCastFx(this, {', infoAt);
    const infoPlayAt = SCENE.indexOf('caster.playStrike(', infoAt);
    expect(castAt).toBeGreaterThan(infoAt);
    expect(infoPlayAt).toBeGreaterThan(castAt);
    expect(SCENE).toContain('caster: caster.headPoint,');
    expect(SCENE).toContain('target: targetHead,');
    // 命中特效与施法特效都传 reduced / actionSpeed / 确定性 seed。
    expect(SCENE).toContain('speed: this.actionSpeed,\n        seed: this.seed + this.state.seq,');
  });

  it('AI 帧条 scale 只在 playStrike 出招期间乘到 baseScale，收势后恢复', () => {
    expect(ACTOR).toContain('this.sprite.setScale(this.baseScale * (strip.scale ?? 1));');
    const finishAt = ACTOR.indexOf('private finishAttack(): void {');
    const finishEnd = ACTOR.indexOf('private stopAttackTimer()', finishAt);
    expect(ACTOR.slice(finishAt, finishEnd)).toContain('this.sprite.setScale(this.baseScale);');
    // 不能在 setFacing / setPose 里误用 strip.scale。
    const facingAt = ACTOR.indexOf('setFacing(facing: Facing8): void {');
    const facingEnd = ACTOR.indexOf('setPose(pose:', facingAt);
    expect(ACTOR.slice(facingAt, facingEnd)).not.toContain('strip.scale');
  });
});
