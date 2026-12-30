import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const sceneSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/world/kunning-scene-core.ts'), 'utf8') + '\n' + fs.readFileSync(path.resolve(process.cwd(), 'src/scenes/ch01-kunning-scene.ts'), 'utf8');

describe('坤宁宫自动剧情触发门控护栏', () => {
  it('被巡逻追击/搜捕（enemies.underWatch）时不自动触发偷听/心防/偏门/池边剧情', () => {
    const m = sceneSrc.match(/private canTriggerStory\(\): boolean \{[\s\S]*?\n  \}/);
    expect(m).not.toBeNull();
    expect(m?.[0]).toContain('this.enemies?.underWatch !== true');
    expect(m?.[0]).toContain('this.enemies?.busy !== true');
    expect(m?.[0]).toContain('!this.scriptPlaying');
    expect(m?.[0]).toContain('this.mvvm.modal.top === null');
  });

  it('非对话探索态 Enter/Space 不自动触发交互（防推进对话余波误触返回慈宁宫）', () => {
    const m = sceneSrc.match(/private kunningAdvanceKey\(event: KeyboardEvent\): void \{[\s\S]*?\n  \}/);
    expect(m).not.toBeNull();
    // 非对话分支不应含 this.interact() 直接调用
    expect(m?.[0]).not.toContain('this.interact();');
    // 走时间线快进/推进
    expect(m?.[0]).toContain('this.advanceDialogue()');
  });

  it('runCue 表现函数体零状态写入（规则 17：状态由收尾幂等给出）', () => {
    const start = sceneSrc.indexOf('private runCue(cue: KunningCue');
    expect(start).toBeGreaterThanOrEqual(0);
    const end = sceneSrc.indexOf('\n  private ', start + 10);
    const body = sceneSrc.slice(start, end > start ? end : undefined);
    expect(body).not.toContain('this.state.');
  });

  it('跨 cue 分组后情书卡仍按全局行号 globalIndex 判定（不读组内局部 event.index）', async () => {
    expect(sceneSrc).toContain('const globalIndex = this.currentLineOffset + event.index;');
    expect(sceneSrc).toContain('if (globalIndex === 1) this.showLetterCard(\'ink\');');
    expect(sceneSrc).toContain('else if (globalIndex === 2) this.showLetterCard(\'strike\');');
    const { KUNNING_SCRIPT } = await import('../src/story/ch01-kunning');
    const { buildKunningTimelineSteps } = await import('../src/world/kunning-beat-timeline');
    const steps = buildKunningTimelineSteps(KUNNING_SCRIPT.edictPile);
    const lineSteps = steps.filter((s) => s.kind === 'lines');
    // edictPile 中间夹 cue 拍会拆成多个 lines 组，各组 firstScriptLineIndex + 组内 index 必须无缝拼成 0..N-1
    const reconstructed = lineSteps.flatMap((g) => g.lines.map((_, i) => g.firstScriptLineIndex + i));
    expect(reconstructed).toEqual(Array.from({ length: KUNNING_SCRIPT.edictPile.lines.length }, (_, i) => i));
    expect(lineSteps.length).toBeGreaterThan(1);
  });
});
