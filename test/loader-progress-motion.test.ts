import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * 加载页进度条渐进动效接线护栏：
 * - 状态回调先 observe 动效模型（含静默批次），再按可见性处理；
 * - 逐帧推进只在遮罩亮着且非 reduced 时生效，备用态/错误态不覆盖；
 * - reduced / error 直接显示真实进度；其余走 ProgressMotion.sample；
 * - AssetService 每次完成/失败/就绪都带上下一里程碑与里程碑序号。
 */
describe('加载页进度条渐进接线', () => {
  const loader = readFileSync('src/resource/loader-scene.ts', 'utf8');
  const service = readFileSync('src/resource/asset-service.ts', 'utf8');
  const code = loader.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  it('LoaderScene 引入并持有 ProgressMotion，apply 先 observe 再分流可见性', () => {
    expect(code).toContain("import { ProgressMotion, progressPercent } from './progress-motion';");
    expect(code).toContain('private motion = new ProgressMotion();');
    const apply = code.slice(code.indexOf('private apply(state: LoadState): void {'), code.indexOf('private renderProgress'));
    const observeAt = apply.indexOf('this.motion.observe(now, state)');
    const visibilityAt = apply.indexOf('const visibility = loaderVisibility(state);');
    expect(observeAt).toBeGreaterThanOrEqual(0);
    expect(visibilityAt).toBeGreaterThan(observeAt);
    expect(apply).toContain("state.phase === 'loading' || state.phase === 'ready'");
    expect(apply).toContain('this.latestState = state;');
  });

  it('update 每帧推进进度，reduced 下不跑渐进/星点', () => {
    const update = code.slice(code.indexOf('override update(_time: number, delta: number): void'), code.indexOf('private text('));
    expect(update).toContain('if (!this.overlayVisible || this.reduced) return;');
    expect(update).toContain('this.advanceProgress();');
    const advance = code.slice(code.indexOf('private advanceProgress(): void'), code.indexOf('private maybeShow'));
    expect(advance).toContain('if (this.standby) return;');
    expect(advance).toContain("state.phase !== 'loading' && state.phase !== 'ready'");
    expect(advance).toContain('this.motion.sample(performance.now(), state)');
    expect(advance).toContain('this.paintProgress(');
  });

  it('reduced / error 直显真实进度，其余走 model.sample；条与百分比同源', () => {
    const render = code.slice(code.indexOf('private renderProgress(state: LoadState): void {'), code.indexOf('private advanceProgress'));
    expect(render).toContain("if (this.reduced || state.phase === 'error') {");
    expect(render).toContain('this.paintProgress(state.progress, state);');
    expect(render).toContain('this.motion.sample(performance.now(), state)');
    const paint = render.slice(render.indexOf('private paintProgress'));
    expect(paint).toContain('this.barFill.scaleX = shown;');
    expect(paint).toContain('progressPercent(shown, state.phase)');
  });

  it('备用态只在无真实进度占位时启用，endStandby 恢复', () => {
    const begin = code.slice(code.indexOf('beginStandby(label: string | undefined): void {'), code.indexOf('endStandby(): void {'));
    expect(begin).toContain('this.handoffHold = true;');
    expect(begin.indexOf('this.standby = true;')).toBeGreaterThan(begin.indexOf('if (this.overlayVisible) return;'));
    const end = code.slice(code.indexOf('endStandby(): void {'), code.indexOf('private flushHeldHide'));
    expect(end).toContain('this.standby = false;');
    // 真实 loading/ready 一渲染就接管备用占位，不能整批挡住渐进。
    const renderStart = code.slice(code.indexOf('private renderProgress(state: LoadState): void {'), code.indexOf('const label = state.label.trim();'));
    expect(renderStart).toContain('if (this.standby) {');
    expect(renderStart).toContain('this.standbyPulse?.remove();');
    expect(renderStart).toContain('this.barFill.setAlpha(1);');
  });

  it('AssetService 用 MilestoneQueue 并在完成/失败/就绪时广播里程碑字段', () => {
    expect(service).toContain('new MilestoneQueue(');
    expect(service).toContain('if (!milestones.complete(key)) return;');
    expect(service).toContain('milestones.nextProgress');
    expect(service).toContain('milestones.seq');
    expect(service).toContain('if (milestones.fail(file.key)) {');
    expect(service).toContain('nextProgress: 1,');
    expect(service).toContain('milestoneSeq: milestones.seq');
  });
});
