import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BATTLE_ASSET_KEYS } from '../src/assets/keys';
import { BUNDLES } from '../src/assets/bundles';
import { battleSfxChain, pickBattleSfx } from '../src/ui/battle-audio';
import {
  HOLD_GHOST_ALPHA,
  PENDING_HIGHLIGHT_DEPTH,
  SLOT_HIGHLIGHT_DEPTH,
  slotHighlightDepth,
} from '../src/ui/battle-highlight-plan';
import { LAYERS, characterDepth } from '../src/render/layers';

const scene = readFileSync('src/scenes/battle-ch01-scene.ts', 'utf8');
const fx = readFileSync('src/ui/battle-fx.ts', 'utf8');

describe('战斗音效候选链（2026-12-24 战斗反馈精修）', () => {
  it('敌方挥击 / 转身 / 震地在缺失时兜到同包内最接近的音效', () => {
    expect(battleSfxChain(BATTLE_ASSET_KEYS.sfx.sweep)).toEqual([
      BATTLE_ASSET_KEYS.sfx.sweep,
      BATTLE_ASSET_KEYS.sfx.slash,
    ]);
    expect(battleSfxChain(BATTLE_ASSET_KEYS.sfx.turn)).toEqual([
      BATTLE_ASSET_KEYS.sfx.turn,
      BATTLE_ASSET_KEYS.sfx.blink,
    ]);
    expect(battleSfxChain(BATTLE_ASSET_KEYS.sfx.quake)).toEqual([
      BATTLE_ASSET_KEYS.sfx.quake,
      BATTLE_ASSET_KEYS.sfx.hit,
    ]);
  });
  it('首选 key 永远排第一；没有登记兜底的 key 保持单元素链', () => {
    for (const key of [BATTLE_ASSET_KEYS.sfx.slash, BATTLE_ASSET_KEYS.sfx.dodge, BATTLE_ASSET_KEYS.sfx.guard]) {
      expect(battleSfxChain(key)).toEqual([key]);
    }
  });
  it('pickBattleSfx 先选已加载的首选，缺失才落到兜底，全缺返回 null', () => {
    const sweep = BATTLE_ASSET_KEYS.sfx.sweep;
    const slash = BATTLE_ASSET_KEYS.sfx.slash;
    expect(pickBattleSfx(sweep, key => key === sweep || key === slash)).toBe(sweep);
    expect(pickBattleSfx(sweep, key => key === slash)).toBe(slash);
    expect(pickBattleSfx(sweep, () => false)).toBeNull();
    expect(pickBattleSfx(BATTLE_ASSET_KEYS.sfx.dodge, key => key === slash)).toBeNull();
  });
  it('敌方转向 / 横扫 / 震地三个通用音登记在 battle.common，三场战斗 + 沙盒都拿得到且不重复登记', () => {
    const common = BUNDLES['battle.common'].assets.map((asset) => asset.key);
    const hall = BUNDLES['battle.ch01'].assets.map((asset) => asset.key);
    for (const key of [BATTLE_ASSET_KEYS.sfx.turn, BATTLE_ASSET_KEYS.sfx.sweep, BATTLE_ASSET_KEYS.sfx.quake]) {
      expect(common, `battle.common 缺 ${key}`).toContain(key);
      expect(hall, `${key} 不该在金殿包重复登记`).not.toContain(key);
    }
  });
});

describe('落点选择层与借势立绘参数', () => {
  it('平时点位圈在地面层（角色带之下）', () => {
    expect(SLOT_HIGHLIGHT_DEPTH).toBeLessThan(LAYERS.characters);
    expect(slotHighlightDepth(false)).toBe(SLOT_HIGHLIGHT_DEPTH);
  });
  it('等落点时的圈层高于所有角色（characterDepth 上限 1900）且低于伤害数字', () => {
    expect(PENDING_HIGHLIGHT_DEPTH).toBeGreaterThan(characterDepth(100000, 1000));
    expect(PENDING_HIGHLIGHT_DEPTH).toBeGreaterThan(LAYERS.characters + 900);
    expect(PENDING_HIGHLIGHT_DEPTH).toBeLessThan(LAYERS.effects);
    expect(PENDING_HIGHLIGHT_DEPTH).toBeLessThan(LAYERS.effects + 55);
    expect(slotHighlightDepth(true)).toBe(PENDING_HIGHLIGHT_DEPTH);
  });
  it('借势立绘是可见的半透明（不是隐身也不是全实）', () => {
    expect(HOLD_GHOST_ALPHA).toBeGreaterThanOrEqual(0.25);
    expect(HOLD_GHOST_ALPHA).toBeLessThanOrEqual(0.6);
  });
});

describe('战斗场景接线护栏', () => {
  it('playSfx 走候选链，不再对缺失 key 直接静默 return', () => {
    expect(scene).toContain('pickBattleSfx(key, candidate => this.cache.audio.exists(candidate))');
    expect(scene).not.toContain('if (!this.cache.audio.exists(key)) return;');
  });
  it('playerAction 在播事件前就同步底栏 HUD', () => {
    const start = scene.indexOf('private playerAction(');
    const end = scene.indexOf('private afterAction(');
    const body = scene.slice(start, end);
    expect(body).toContain('this.syncHud();');
    expect(body.indexOf('this.syncHud();')).toBeLessThan(body.indexOf('this.playSteps(result.events'));
  });
  it('busy 时提示切到「行动中……」，不再挂着选目标提示', () => {
    expect(scene).toContain("'行动中……'");
    expect(scene).toContain("'等待它行动……'");
    expect(scene).toContain('.setVisible(prompt !== null && !this.ended && !this.busy);');
  });
  it('行动演出中目标血条不提前跳到结算后的新血量（宽度留给 animateTargetHp）', () => {
    expect(scene).toContain('fill.setPosition(x + 1, y + barHeight / 2).setVisible(true);');
    const start = scene.indexOf('private drawTargetInfo(');
    const body = scene.slice(start, scene.indexOf('private animateTargetHp('));
    const fillBlock = body.slice(body.indexOf('const fill = this.targetHpFill;'));
    expect(fillBlock.indexOf('if (this.busy) {')).toBeGreaterThanOrEqual(0);
    expect(fillBlock.indexOf('if (this.busy) {')).toBeLessThan(fillBlock.indexOf('this.targetHpFillTween?.stop();'));
  });
  it('等落点期间：落点圈抬层 + 玩家借势半透明，并在离开时恢复', () => {
    expect(scene).toContain('graphics.clear().setDepth(slotHighlightDepth(pending !== null));');
    expect(scene).toContain('this.setHoldGhost(true);');
    expect((scene.match(/this\.setHoldGhost\(false\)/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(fx).toContain("from './battle-highlight-plan'");
  });
});
