import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CG_HANDOFF_HOLD_MS, CG_SKIP_FADE_MS, planCgExit } from '../src/app/cg-handoff';
import { VIDEO_BACKDROP_FILTER, VIDEO_BACKDROP_SCALE } from '../src/ui/video-surface';

/**
 * WP1 · 开场动画美化护栏（`src/scenes/ch01-opening-scene.ts` + `src/ui/video-surface.ts` + `src/ui/pixel-transition.ts`）。
 *
 * 守四件事：
 * 1. 上下两条画框带是**近墨色**（旧 `brightness(.55)` 读起来是发灰的橄榄色污带）；
 * 2. `pixel-transition` 的过渡层与 `video-surface` **同源**：直接 import 那两个常量，不许另写字面量；
 * 3. 画框线 / 章节字卡 / 进度细线都在，且 `<video>` 仍是 DOM 直显、跳过按钮还在；
 * 4. 起播与收尾的硬约束没碰：`startCgWhenRevealed`、`reveal?.cancel()`、跳过不出马赛克、淡出 ≤160ms、定格 <250ms。
 */
const SCENE = readFileSync('src/scenes/ch01-opening-scene.ts', 'utf8');
/** 去掉注释后的源码（文件头「为什么不用 this.add.video()」那段说明不能算进断言）。 */
const CODE = SCENE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const SURFACE = readFileSync('src/ui/video-surface.ts', 'utf8');
const TRANSITION = readFileSync('src/ui/pixel-transition.ts', 'utf8');

describe('开场动画 · 近墨色画框', () => {
  it('背景层压到近墨色（brightness ≤ 0.2），仍是模糊 + 放大', () => {
    const brightness = Number(/brightness\(\s*([\d.]+)\s*\)/.exec(VIDEO_BACKDROP_FILTER)?.[1]);
    expect(Number.isFinite(brightness)).toBe(true);
    expect(brightness).toBeLessThanOrEqual(0.2);
    expect(brightness).toBeGreaterThan(0);
    expect(VIDEO_BACKDROP_FILTER).toContain('blur(');
    expect(VIDEO_BACKDROP_SCALE).toBeGreaterThan(1);
  });

  it('过渡层与视频层同源：import 常量，不另写字面量', () => {
    expect(TRANSITION).toContain(
      "import { VIDEO_BACKDROP_FILTER, VIDEO_BACKDROP_SCALE } from './video-surface';",
    );
    expect(TRANSITION).not.toMatch(/const VIDEO_BACKDROP_(FILTER|SCALE)\s*=/);
    expect(TRANSITION).not.toMatch(/brightness\(/);
    expect(TRANSITION).toContain('filter:${VIDEO_BACKDROP_FILTER};transform:scale(${VIDEO_BACKDROP_SCALE});');
    expect(SURFACE).toContain('filter:${VIDEO_BACKDROP_FILTER};transform:scale(${VIDEO_BACKDROP_SCALE});');
  });

  it('画面外沿补 1px 鎏金线（drawFrameRule，屏幕层）', () => {
    expect(SCENE).toContain("import { drawFrameRule } from '../ui/stage-frame';");
    expect(SCENE).toContain('drawFrameRule(this, rect, {');
    expect(SCENE).toContain('depth: SCREEN_LAYERS.letterbox');
  });
});

describe('开场动画 · 章节字卡与进度细线', () => {
  it('章节字卡文案取剧情真值，像素字体 36', () => {
    expect(SCENE).toContain("import { CH01_END_CARD } from '../story/ch01-dorm';");
    expect(SCENE).toContain('const title = CH01_END_CARD.kicker;');
    expect(SCENE).toContain('displayFontStyle(CHAPTER_CARD_SIZE, title');
    expect(/const CHAPTER_CARD_SIZE = (\d+);/.exec(SCENE)?.[1]).toBe('36');
    // 字卡只在真的起播之后才走时间线（起播前 alpha 恒为 0）。
    expect(SCENE).toContain('this.chapterShown = true;');
    expect(SCENE).toContain('if (!card || !rule || !this.chapterShown) return;');
  });

  it('字卡与进度线都按视频时间驱动（不挂 tween：tween 的平滑帧时钟会比视频慢半拍）', () => {
    const update = SCENE.slice(SCENE.indexOf('override update(): void'), SCENE.indexOf('视频播放期间预取寝室资源'));
    expect(update).toContain('fill.scaleX =');
    expect(update).toContain('time / duration');
    expect(update).toContain('this.syncChapterCard(time);');
    expect(update).not.toContain('this.add.');
    const card = SCENE.slice(SCENE.indexOf('private syncChapterCard'), SCENE.indexOf('override update(): void'));
    expect(card).toContain('CHAPTER_CARD_IN_START');
    expect(card).toContain('CHAPTER_CARD_OUT_END');
    expect(card).not.toContain('tweens.add');
    expect(SCENE).not.toMatch(/chapterTween|chapterRuleTween/);
  });

  it('reduced：字卡只淡入淡出，金线不展开', () => {
    expect(SCENE).toContain('this.reduced = resolveReducedMotion();');
    expect(SCENE).toContain('rule.setScale(1, 1);');
  });

  it('画框三件套随场景 shutdown 销毁（场景实例会复用）', () => {
    expect(SCENE).toContain('private onShutdown(): void {\n    this.clearFrame();');
  });
});

describe('开场动画 · 既有硬约束', () => {
  it('<video> 仍是 DOM 直显，跳过按钮还在', () => {
    expect(SCENE).toContain('mountVideoSurface({');
    expect(CODE).not.toContain('this.add.video(');
    expect(SCENE).toContain("Button('跳过视频', {");
  });

  it('起播时机与失败兜底没动', () => {
    expect(SCENE).toContain('this.reveal = startCgWhenRevealed({');
    expect(SCENE).toContain('play: () => this.startPlayback(),');
    const errorHandler = SCENE.slice(SCENE.indexOf('private handleVideoError'), SCENE.indexOf('private handlePointer'));
    expect(errorHandler).toContain('this.reveal?.cancel();');
  });

  it('收尾时间线没动：跳过不出马赛克、淡出 ≤160ms、全屏定格 <250ms', () => {
    const skip = planCgExit({ reason: 'skip', frameReady: true });
    expect(skip.mosaic).toBe(false);
    expect(skip.fadeMs).toBe(CG_SKIP_FADE_MS);
    expect(skip.fadeMs).toBeLessThanOrEqual(160);
    expect(skip.holdMs + skip.fadeMs).toBeLessThanOrEqual(200);
    expect(CG_HANDOFF_HOLD_MS).toBeLessThan(250);
    expect(SCENE).toContain("mode: plan.mosaic ? 'mosaic' : 'frame'");
    expect(SCENE).toContain('void runCgHandoff({');
  });
});
