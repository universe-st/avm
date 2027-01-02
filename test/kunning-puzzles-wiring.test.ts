import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  KUNNING_LION_INITIAL,
  KUNNING_LION_PRESSES,
  KUNNING_LION_TARGET,
  areKunningLionsAligned,
  canRotateKunningLion,
  kunningAutoObjective,
  kunningLionAlignedCount,
  kunningPuzzleStage,
  rotateKunningLion,
} from '../src/map/core/kunning-puzzle';
import { newKunningState } from '../src/app/kunning-state';
import { KUNNING_ACTIONS, KUNNING_NOTICES } from '../src/story/kunning-text';
import { KUNNING_SCRIPT } from '../src/story/ch01-kunning';
import { kunningOverheadChunks, kunningOverheadDepth, kunningOverheadReveal } from '../src/world/kunning-overhead';
import { KUNNING_MAP_OVERHEAD } from '../src/world/kunning-map.gen';

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const scene = read('src/world/kunning-scene-core.ts') + '\n' + read('src/scenes/ch01-kunning-scene.ts');
const puzzles = read('src/world/kunning-puzzles.ts');
const overhead = read('src/world/kunning-overhead.ts');

describe('坤宁宫四狮引泉机关：纯逻辑（手谕门控 / 四狮对齐 / 石渠引泉 / 内门）', () => {
  it('无手谕：四尊都转不动（no-clue），状态不变', () => {
    const state = newKunningState();
    expect(canRotateKunningLion(state)).toBe(false);
    const result = rotateKunningLion(state, 0);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('no-clue');
    expect(result.lions).toEqual(KUNNING_LION_INITIAL);
    expect(result.solved).toBe(false);
    expect(result.doorOpen).toBe(false);
    expect(state.lions).toEqual(KUNNING_LION_INITIAL);
  });

  it('拿到手谕后可转：每尊按 PRESSES 次逐尊对准，四尊全对后心防碎门开', () => {
    const state = newKunningState();
    state.edictClue = true;
    expect(canRotateKunningLion(state)).toBe(true);
    expect(KUNNING_LION_PRESSES).toEqual(
      KUNNING_LION_INITIAL.map((from, i) => ((KUNNING_LION_TARGET[i]! - from) % 4 + 4) % 4),
    );
    let last: ReturnType<typeof rotateKunningLion> | null = null;
    for (let i = 0; i < 4; i += 1) {
      for (let n = 0; n < (KUNNING_LION_PRESSES[i] ?? 0); n += 1) {
        const result = rotateKunningLion(state, i);
        last = result;
        expect(result.ok).toBe(true);
        expect(result.reason).toBe('rotated');
        expect(result.index).toBe(i);
        expect(result.to).toBe((result.from! + 1) % 4);
      }
      for (let j = 0; j <= i; j += 1) {
        expect(state.lions[j]).toBe(KUNNING_LION_TARGET[j]);
      }
      if (i < 3) {
        expect(areKunningLionsAligned(state.lions)).toBe(false);
      }
    }
    expect(last!.ok).toBe(true);
    expect(last!.solved).toBe(true);
    expect(last!.doorOpen).toBe(true);
    expect(last!.aligned).toBe(true);
    expect(last!.lions).toEqual([...KUNNING_LION_TARGET]);
    expect(areKunningLionsAligned(state.lions)).toBe(true);
    expect(kunningLionAlignedCount(state.lions)).toBe(4);
  });

  it('已解后锁定（lions-locked）不可再转；非法索引抛 invalid-lion', () => {
    const state = newKunningState();
    state.edictClue = true;
    state.lions = [...KUNNING_LION_TARGET];
    expect(canRotateKunningLion(state)).toBe(false);
    const locked = rotateKunningLion(state, 2);
    expect(locked.ok).toBe(false);
    expect(locked.reason).toBe('lions-locked');
    expect(state.lions).toEqual([...KUNNING_LION_TARGET]);
    expect(locked.doorOpen).toBe(true);
    const bad = rotateKunningLion(state, 99);
    expect(bad.ok).toBe(false);
    expect(bad.reason).toBe('invalid-lion');
    expect(bad.from).toBeNull();
  });

  it('阶段与目标：找线索 → 废谕 → 引泉 → 心防 → boss → 蒋妃形态 → 偏门 → 完成', () => {
    const state = newKunningState();
    expect(kunningPuzzleStage(state)).toBe('findClue');
    expect(kunningAutoObjective(state)).toContain('养心殿偏门');
    state.eavesdropSeen = true;
    expect(kunningPuzzleStage(state)).toBe('edict');
    state.edictClue = true;
    expect(kunningPuzzleStage(state)).toBe('fountain');
    expect(kunningAutoObjective(state)).toContain('莲池');
    state.lions = [...KUNNING_LION_TARGET];
    expect(kunningPuzzleStage(state)).toBe('barrier');
    state.bossDefeated = true;
    expect(kunningAutoObjective(state)).toContain('蒋妃');
    state.jiangfeiForm = true;
    expect(kunningPuzzleStage(state)).toBe('gate');
    state.completed = true;
    expect(kunningPuzzleStage(state)).toBe('done');
  });
});

describe('坤宁宫机关场景接线护栏', () => {
  it('KunningPuzzles 真接线：复用慈宁宫石狮/石渠、引泉贯通、光膜、竖向双扇宫门与场景同名', () => {
    expect(scene).toContain('new KunningPuzzles(this.ctx)');
    expect(scene).toContain('this.puzzles?.action()');
    expect(scene).toContain('nearPool');
    expect(puzzles).toContain('rotateKunningLion(this.ctx.state');
    expect(puzzles).toContain('KUNNING_ACTIONS.rotateLion');
    expect(puzzles).toContain('KUNNING_NOTICES.lionsSolved');
    expect(puzzles).toContain('playBarrierBounce');
    expect(puzzles).toContain('playDaggerStrike');
    expect(puzzles).toContain('playWaterConverge');
    expect(puzzles).toContain('shatterBarrier');
    expect(puzzles).toContain('openInnerGate');
    expect(puzzles).toContain('openYangxinGate');
    expect(puzzles).toContain('ctx.changed()');
    // 石狮复用慈宁宫 CiningLionVisual（常态喷水/水流在狮身之上），浅石导水槽替代 CiningWaterways 外圈石钵管网
    expect(puzzles).toContain('CiningLionVisual');
    expect(puzzles).not.toContain('CiningWaterways');
    expect(puzzles).toContain('ensureCiningPuzzleTextures');
    expect(puzzles).toContain('drawFeederWater');
    // 2026-12-30 UX 返工：专用「单扇叶」160×320 竖高宫门纹理 + 两叶拼装（右叶 flipX）+ 绕外门轴容器 scaleX 收拢。
    expect(puzzles).toContain('KUNNING_GATE_LEAF_TEXTURE');
    expect(puzzles).toContain('ensureKunningGateLeafTexture(this.scene)');
    expect(puzzles).toContain('kunningGateLeafPlacement');
    expect(puzzles).toContain('kunningGateKnockerWorld');
    expect(puzzles).toContain('setOrigin(p.originX, p.originY)');
    expect(puzzles).toContain('leaf.container.setScale(scaleX, 1)');
    expect(puzzles).not.toContain('kunningWoodLeafFace');
    expect(puzzles).not.toContain('closedAngle');
    expect(puzzles).toContain('kunningWaterworksLayout');
    expect(puzzles).not.toContain('drawLionBody');
    expect(puzzles).not.toContain('drawLionBase');
    expect(puzzles).not.toContain('kunning-heart');
    // 视觉推进 / 立即落位 / 门同步公开契约
    expect(puzzles).toContain('get lionsSettled(): boolean');
    expect(puzzles).toContain('updateVisual(dtMs: number): void');
    expect(puzzles).toContain('forceSettleLionsToState(): void');
    expect(puzzles).toContain('syncDoorsFromState(instant = true): void');
    expect(puzzles).toContain('openYangxinGate(animate = true');
    // 失败转狮不播泉水铃（石碰声），shatterBarrier 默认不重复播 barrierShatter
    expect(puzzles).toContain('CH01_KITCHEN_ASSET_KEYS.audio.latch');
    expect(puzzles).toContain('if (options.playSound === true)');
    for (const method of [
      'setClueRevealed(true)',
      'setPoolRevealed(true)',
      'playBarrierBounce()',
      'playDaggerStrike()',
      'playWaterConverge()',
      'shatterBarrier(',
      'openInnerGate(',
      'openYangxinGate(',
    ]) {
      expect(scene).toContain(method);
    }
    // 场景已接 updateVisual / forceSettleLionsToState / syncDoorsFromState，且 SFX 单一发声源不叠播
    expect(scene).toContain('this.puzzles?.updateVisual(');
    expect(scene).toContain('this.puzzles?.forceSettleLionsToState()');
    expect(scene).toContain('this.puzzles?.syncDoorsFromState()');
    expect(scene).toMatch(/shatterBarrier\(\{\s*playSound:\s*false\s*\}\)/);
    expect(scene).toMatch(/openInnerGate\(true,\s*\{\s*playSound:\s*true\s*\}\)/);
  });

  it('偷听 → 废谕 → 手谕：知识驱动、任意顺序且不可重复领手谕', () => {
    expect(scene).toMatch(/if\s*\(this\.isInteriorUnlocked\(\) && !state\.eavesdropSeen && !state\.edictClue\)[\s\S]{0,260}this\.startScript\('eavesdrop'/);
    expect(scene).not.toContain('needEavesdropFirst');
    expect(scene).toContain("this.startScript('edictPile'");
    expect(scene).toContain("this.startScript('clueFound'");
    expect(scene).toMatch(/if\s*\(this\.state\.edictClue\)[\s\S]{0,200}return;/);
    expect(scene).toContain('state.edictClue = true');
    expect(scene).toContain('this.puzzles?.setClueRevealed(true)');
    // 手谕特写用资源键（不写魔法 key）
    expect(scene).toContain('KUNNING_ASSET_KEYS.clue');
    expect(scene).toContain("'clue-closeup'");
    expect(scene).toContain("'edict-closeup'");
    expect(scene).toContain("'flashback-warm'");
    expect(scene).toContain("'flashback-shatter'");
  });

  it('4-A 莲池引导：手谕已得 + 未看引导 + 未对齐 + 靠近莲池；播完 lionIntroSeen + 水线显现', () => {
    expect(scene).toMatch(/this\.isInteriorUnlocked\(\)\s*&&\s*state\.edictClue\s*&&\s*!state\.lionIntroSeen\s*&&\s*!aligned\s*&&\s*this\.puzzles\?\.nearPool\(feet\) === true/);
    expect(scene).toContain('state.lionIntroSeen = true');
    expect(scene).toContain("'pool-reveal'");
    expect(scene).toContain("'lion-turn'");
    expect(scene).toContain("'water-converge'");
    expect(scene).toContain('KUNNING_ASSET_KEYS.sfx.waterChime');
    expect(scene).toContain('KUNNING_ASSET_KEYS.sfx.heartForm');
    expect(scene).toContain('KUNNING_ASSET_KEYS.sfx.barrierShatter');
  });

  it('4-B 自动大演出：四狮全解后播一次 fountainSolved（含心形/碎膜/开门/蒋妃现身）→ boss 战', () => {
    expect(scene).toMatch(/this\.isInteriorUnlocked\(\)\s*&&\s*aligned\s*&&\s*!state\.bossDefeated\s*&&\s*!state\.jiangfeiForm\s*&&\s*!state\.completed/);
    expect(scene).toContain("this.startScript('fountainSolved'");
    expect(scene).toMatch(/this\.startScript\('fountainSolved', \(\) => \{[\s\S]{0,420}this\.requestBattle\(\{ mode: 'boss' \}\);/);
    for (const cue of ['water-converge', 'barrier-shatter', 'door-open', 'jiangfei-run', 'jiangfei-freeze', 'guards-rush', 'resolve-grip']) {
      expect(scene).toContain(`'${cue}'`);
    }
    expect(scene).toContain("case 'boss-transform':");
  });

  it('2-B 心防：未对齐靠近内门播 barrier（首次完整/后续短提示），播完记录 barrierSeen；撞膜弹退', () => {
    expect(scene).toMatch(/if\s*\(!state\.barrierSeen\)[\s\S]{0,220}this\.startScript\('barrier'/);
    expect(scene).toContain('state.barrierSeen = true');
    expect(scene).toContain('BARRIER_REPEAT_NOTICE');
    expect(scene).toContain('KUNNING_NOTICES.barrierShort');
    expect(scene).toContain('this.puzzles?.playBarrierBounce()');
    expect(scene).toContain("'barrier-bounce'");
    expect(scene).toContain("'dagger-strike'");
    expect(KUNNING_SCRIPT.barrier.lines.length).toBeGreaterThan(0);
  });

  it('5-C / 6-A 返场：bossFinish 变身、gatePass 完成并落 kunning.done', () => {
    expect(scene).toMatch(/this\.startScript\('bossFinish',[\s\S]{0,420}state\.jiangfeiForm = true;[\s\S]{0,120}state\.hasWitnessedTransformation = true;/);
    expect(scene).toContain("this.startScript('gatePass'");
    expect(scene).toMatch(/this\.startScript\('gatePass', \(\) => this\.completeGatePass\(\)\)/);
    expect(scene).toContain('completeKunningGate(state)');
    const completion = scene.slice(scene.indexOf('private completeGatePass()'), scene.indexOf('private openEndingCard()'));
    expect(completion).toContain('if (this.preview) this.openEndingCard();');
    expect(completion).toContain('else this.enterYangxin();');
    expect(completion).toMatch(/!this\.commitStateNow\(\)\) return;\s+saveProgress\('kunning\.done'/);
    expect(completion).toContain("enterModule(this, 'ch01Yangxin'");
    expect(completion).toContain('if (!result.ok) retry()');
    expect(scene).toContain('openEndingCard()');
    expect(scene).toContain('openKunningEndingCard');
  });

  it('动作名/短反馈取自 kunning-text；石狮不满足条件时走公共文案', () => {
    expect(puzzles).toContain('KUNNING_NOTICES.lionNoClue');
    expect(puzzles).toContain('KUNNING_NOTICES.lionAligned');
    expect(puzzles).toContain('KUNNING_NOTICES.lionMisaligned');
    expect(puzzles).toContain('KUNNING_NOTICES.lionLocked');
    expect(puzzles).toContain('KUNNING_ACTIONS.rotateLion');
    expect(KUNNING_ACTIONS.rotateLion).toBe('转动石狮');
    expect(KUNNING_NOTICES.lionsSolved).toContain('莲池');
  });

  it('overhead 纵深：22 段由 kunningOverheadChunks 切成 ≤4×4 格块，深度走 characterDepth，雾态与 explored 同源', () => {
    expect(KUNNING_MAP_OVERHEAD.length).toBeGreaterThan(0);
    const chunks = kunningOverheadChunks();
    const chunks2 = kunningOverheadChunks();
    expect(chunks.length).toBe(chunks2.length);
    expect(chunks.length).toBeGreaterThanOrEqual(KUNNING_MAP_OVERHEAD.length);
    for (const c of chunks) {
      expect(c.cells.length).toBeGreaterThanOrEqual(1);
      expect(c.cells.length).toBeLessThanOrEqual(16);
      expect(c.w).toBeGreaterThan(0);
      expect(c.h).toBeGreaterThan(0);
      expect(Number.isFinite(c.bottomY)).toBe(true);
    }
    expect(typeof kunningOverheadDepth(chunks[0]!.bottomY)).toBe('number');
    expect(kunningOverheadReveal(['0,0'], new Set(['0,0']), new Set(['0,0']))).toBe('full');
    expect(kunningOverheadReveal(['0,0'], new Set(), new Set(['0,0']))).toBe('explored');
    expect(kunningOverheadReveal(['0,0'], new Set(), new Set())).toBe('hidden');
    expect(overhead).not.toContain('Math.random');
    // 场景把 overhead 容量/深度用于花园
    expect(read('src/world/kunning-garden.ts')).toContain('kunningOverheadChunks()');
    expect(read('src/world/kunning-garden.ts')).toContain('kunningOverheadDepth(');
    expect(read('src/world/kunning-garden.ts')).toContain('kunningOverheadReveal(');
  });
});
