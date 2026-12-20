import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROLOGUE_CUES } from '../src/story/prologue';

/**
 * WP1 · 开幕美化护栏（`src/scenes/prologue-scene.ts` + `src/ui/cinematic.ts`）。
 *
 * 守三件事：
 * 1. **剧情文案一字不动**：文案与手工断行仍只在 `src/story/prologue.ts`（`test/prologue-script.test.ts`
 *    逐字对拍），场景里不出现任何一句台词；`ProloguePlayer` 的接线没换。
 * 2. 表现层：主文字 40–42、「点击继续」28、底部渐隐衬底 + 上下遮幅（屏幕层）、右上角图标带底衬。
 * 3. `addCinematicScrim` 不再把下半屏压到 0.86–0.97（夜空那张的城市剪影几乎看不见），
 *    白字可读性交给衬底带。
 */
const SCENE = readFileSync('src/scenes/prologue-scene.ts', 'utf8');
const CINEMATIC = readFileSync('src/ui/cinematic.ts', 'utf8');

const EXPECTED_SPOKEN =
  '你，曾做过梦吗？梦，不可捉摸，虚无缥缈。它根植于人的内心，人却从未真正了解过它。' +
  '那天，当它成为一场席卷地球的灾难，人类被迫参加了一场未曾准备的战争。' +
  '而大多数人都不知道，这场战争，早就已经开始了。我们的故事，从一所学校开始。' +
  '20x5年9月7日。明山县·群英高级中学。';

function constNumber(source: string, name: string): number {
  const match = new RegExp(`const ${name} = (\\d+(?:\\.\\d+)?);`).exec(source);
  expect(match, `没找到常量 ${name}`).not.toBeNull();
  return Number(match?.[1]);
}

describe('开幕 · 剧情文案与状态机', () => {
  it('文案与手工断行仍是 story 的那份，场景里不硬编码台词', () => {
    expect(PROLOGUE_CUES.flatMap((cue) => cue.lines).join('')).toBe(EXPECTED_SPOKEN);
    for (const cue of PROLOGUE_CUES) {
      for (const line of cue.lines) {
        expect(SCENE, `场景里出现了台词：${line}`).not.toContain(line);
      }
    }
    expect(SCENE).toContain('const text = event.done ? cueText(cue) : event.text;');
  });

  it('ProloguePlayer 的接线没换（最后一张卡仍然等点击）', () => {
    expect(SCENE).toContain('new ProloguePlayer(PROLOGUE_CUES, {');
    expect(SCENE).toContain('this.handleEvents(this.player.tick(clamped));');
    expect(SCENE).toContain('this.handleEvents(this.player.requestAdvance());');
    expect(SCENE).toContain('this.player?.setAuto(next);');
    expect(SCENE).toContain("case 'await-continue':");
    expect(SCENE).toContain("case 'complete':");
  });
});

describe('开幕 · 表现层', () => {
  it('主文字 40–42（默认 38 → 42），cue 显式给的字号不动', () => {
    const size = constNumber(SCENE, 'MAIN_TEXT_SIZE');
    expect(size).toBeGreaterThanOrEqual(40);
    expect(size).toBeLessThanOrEqual(42);
    expect(SCENE).toContain('const size = cue.size ?? MAIN_TEXT_SIZE;');
    expect(SCENE).toContain('text.setFontSize(size);');
    expect(SCENE).not.toMatch(/cue\.size \?\? 3[0-9]/);
  });

  it('「点击继续」28px，保留呼吸；reduced 下静态', () => {
    expect(constNumber(SCENE, 'HINT_SIZE')).toBe(28);
    expect(SCENE).toContain('duration: MOTION_TOKENS.breathMs');
    expect(SCENE).toContain('if (this.reduced) {');
  });

  it('底部渐隐衬底 + 上下遮幅（屏幕层 SCREEN_LAYERS.letterbox）', () => {
    expect(SCENE).toContain('addTextBacking(this, {');
    expect(SCENE).toContain('addLetterbox(this, {');
    expect(CINEMATIC).toContain('options.depth ?? SCREEN_LAYERS.letterbox');
    expect(CINEMATIC).toContain('.setScrollFactor(0)');
    // 文字 / 日期卡 / 「点击继续」抬到遮幅之上（SCREEN_LAYERS.stamp）。
    expect(SCENE.match(/depth: SCREEN_LAYERS\.stamp/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it('右上角两个图标按钮带底衬（secondary），自动开启时仍是鎏金底', () => {
    expect(SCENE).toContain("variant: () => (this.autoMode.value ? 'primary' : 'secondary')");
    expect(SCENE).toContain("label: '跳过剧情',\n          variant: 'secondary'");
    expect(SCENE).not.toContain("variant: 'ghost'");
  });

  it('日期卡带副标题（可选；寝室 / 御膳房的章节卡不传，行为不变）', () => {
    expect(SCENE).toContain('subtitle: CH01_END_CARD.kicker');
    expect(CINEMATIC).toContain("this.subtitleText = options.subtitle ?? '';");
    expect(CINEMATIC).toContain("if (this.subtitleText !== '') {");
  });

  it('动效偏好走 resolveReducedMotion()', () => {
    expect(SCENE).toContain("import { resolveReducedMotion, settings, textSpeedFactor } from '../app/settings';");
    expect(SCENE).toContain('private get reduced(): boolean {');
    expect(SCENE).toContain('return resolveReducedMotion();');
    expect(SCENE).not.toContain('private readonly reduced = resolveReducedMotion();');
    expect(SCENE).not.toContain('prefersReducedMotion()');
  });
});

describe('开幕 · 压暗不再吃掉画面', () => {
  it('addCinematicScrim 的纵向色标：下半屏最深处 ≤ 0.4（旧实现底部 0.86–0.97）', () => {
    const block = CINEMATIC.slice(
      CINEMATIC.indexOf('const SCRIM_STOPS'),
      CINEMATIC.indexOf('const VIGNETTE_STOPS'),
    );
    const stops = [...block.matchAll(/\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\]/g)].map((match) => ({
      at: Number(match[1]),
      alpha: Number(match[2]),
    }));
    expect(stops.length).toBeGreaterThanOrEqual(4);
    const lower = stops.filter((stop) => stop.at >= 0.5);
    expect(lower.length).toBeGreaterThanOrEqual(2);
    for (const stop of lower) expect(stop.alpha, `at=${stop.at}`).toBeLessThanOrEqual(0.4);
    // 中段（文字带上方）几乎不压。
    expect(stops.find((stop) => stop.at === 0.5)?.alpha).toBe(0);
    expect(CINEMATIC).not.toContain('rgba(5, 6, 10, 0.97)');
    expect(CINEMATIC).not.toContain('rgba(5, 6, 10, 0.86)');
  });
});
