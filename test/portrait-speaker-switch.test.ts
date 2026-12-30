import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PORTRAIT_ASSET_KEYS } from '../src/assets/keys';
import { reducePortraitForLine, portraitForSpeaker } from '../src/story/portraits';
import { KUNNING_SCRIPT } from '../src/story/ch01-kunning';
import type { DialogueLine } from '../src/story/dialogue';

const layerMock = vi.hoisted(() => {
  class FakePortraitLayer {
    currentKey: string | null = null;
    readonly calls: Array<{ method: string; key?: string; side?: string; options?: unknown; ms?: number }> = [];
    static instances: FakePortraitLayer[] = [];
    constructor() {
      FakePortraitLayer.instances.push(this);
    }
    show(key: string, side: string, options?: unknown): void {
      this.currentKey = key;
      this.calls.push({ method: 'show', key, side, options });
    }
    hide(ms?: number): void {
      // 与真实 PortraitLayer.hide 一致：立即清空 layer 内缓存 key、保留 image 对象淡出。
      this.currentKey = null;
      this.calls.push({ method: 'hide', ms });
    }
    destroy(): void {
      this.currentKey = null;
      this.calls.push({ method: 'destroy' });
    }
  }
  return { FakePortraitLayer };
});

vi.mock('phaser', () => ({ default: {} }));
vi.mock('../src/ui/portrait-layer', () => ({ PortraitLayer: layerMock.FakePortraitLayer }));

import { DialoguePortrait } from '../src/ui/dialogue-portrait';

function makeScene() {
  return {
    textures: { exists: () => true },
    time: {
      delayedCall: (ms: number, cb: () => void) => {
        const id = setTimeout(cb, ms);
        return { destroy: () => clearTimeout(id) };
      },
    },
  } as never;
}

const EUNUCH = PORTRAIT_ASSET_KEYS.eunuch;
const SHIWEI = PORTRAIT_ASSET_KEYS.shiwei;
const JIANGFEI = PORTRAIT_ASSET_KEYS.jiangfei;

describe('reducePortraitForLine · 同立绘 key 换说话人/站位不再 keep（坤宁宫偷听与门禁）', () => {
  it('太监甲 → 太监乙：show soft:true 移到右侧；再回 太监甲 移回左侧', () => {
    const first = reducePortraitForLine({ speaker: '太监甲' }, null);
    expect(first).toEqual({ action: 'show', key: EUNUCH, side: 'left' });
    const afterFirst = { key: EUNUCH, side: 'left' as const, speaker: '太监甲' };
    const toYi = reducePortraitForLine({ speaker: '太监乙' }, afterFirst);
    expect(toYi).toEqual({ action: 'show', key: EUNUCH, side: 'right', soft: true });
    const toJia = reducePortraitForLine(
      { speaker: '太监甲' },
      { key: EUNUCH, side: 'right', speaker: '太监乙' },
    );
    expect(toJia).toEqual({ action: 'show', key: EUNUCH, side: 'left', soft: true });
  });

  it('金吾卫甲 → 金吾卫乙（同 key 同右侧）也返回 show soft:true 提示换人', () => {
    expect(
      reducePortraitForLine(
        { speaker: '金吾卫乙' },
        { key: SHIWEI, side: 'right', speaker: '金吾卫甲' },
      ),
    ).toEqual({ action: 'show', key: SHIWEI, side: 'right', soft: true });
  });

  it('同一太监甲连续两句保持 keep；只传旧式 { key } 调用也兼容保持 keep', () => {
    expect(
      reducePortraitForLine(
        { speaker: '太监甲' },
        { key: EUNUCH, side: 'left', speaker: '太监甲' },
      ),
    ).toEqual({ action: 'keep' });
    expect(reducePortraitForLine({ speaker: '太监甲' }, { key: EUNUCH })).toEqual({
      action: 'keep',
    });
    // speaker 规范化（trim）后相同仍算同一人。
    expect(
      reducePortraitForLine(
        { speaker: ' 太监甲 ' },
        { key: EUNUCH, side: 'left', speaker: '太监甲' },
      ),
    ).toEqual({ action: 'keep' });
  });

  it('current.side 与 entry.side 不同（如站位曾被覆盖）时修正回 entry.side（soft）', () => {
    expect(
      reducePortraitForLine({ speaker: '太监甲' }, { key: EUNUCH, side: 'right' }),
    ).toEqual({ action: 'show', key: EUNUCH, side: 'left', soft: true });
  });

  it('蒋妃本人四档情绪差分切图正确；换情绪与回默认脸都 soft:true', () => {
    expect(portraitForSpeaker('蒋妃', undefined, 'shocked')?.key).toBe('img.char.portrait.jiangfei_shocked');
    expect(portraitForSpeaker('蒋妃', undefined, 'frown')?.key).toBe('img.char.portrait.jiangfei_frown');
    expect(portraitForSpeaker('蒋妃', undefined, 'awkward')?.key).toBe('img.char.portrait.jiangfei_awkward');
    expect(portraitForSpeaker('蒋妃', undefined, 'happy')?.key).toBe('img.char.portrait.jiangfei_happy');

    expect(
      reducePortraitForLine(
        { speaker: '蒋妃', portraitEmotion: 'frown' },
        { key: PORTRAIT_ASSET_KEYS.jiangfei },
      ),
    ).toEqual({
      action: 'show',
      key: PORTRAIT_ASSET_KEYS.jiangfeiFrown,
      side: 'right',
      soft: true,
    });
    // 从皱眉差分回到默认脸（neutral 或未写 portraitEmotion）也是 soft 原地切回。
    expect(
      reducePortraitForLine(
        { speaker: '蒋妃', portraitEmotion: 'neutral' },
        { key: PORTRAIT_ASSET_KEYS.jiangfeiFrown, side: 'right', speaker: '蒋妃' },
      ),
    ).toEqual({ action: 'show', key: JIANGFEI, side: 'right', soft: true });
    expect(
      reducePortraitForLine(
        { speaker: '蒋妃' },
        { key: PORTRAIT_ASSET_KEYS.jiangfeiFrown, side: 'right', speaker: '蒋妃' },
      ),
    ).toEqual({ action: 'show', key: JIANGFEI, side: 'right', soft: true });
  });

  it('蒋妃 ↔ 周全（蒋妃形态）同基础 key 但 speaker 不同：刷新且周全（蒋妃形态）不挂羞恼差分', () => {
    expect(
      reducePortraitForLine(
        { speaker: '周全（蒋妃形态）' },
        { key: JIANGFEI, side: 'right', speaker: '蒋妃' },
      ),
    ).toEqual({ action: 'show', key: JIANGFEI, side: 'right', soft: true });
    expect(
      reducePortraitForLine(
        { speaker: '蒋妃', portraitEmotion: 'awkward' },
        { key: JIANGFEI, side: 'right', speaker: '周全（蒋妃形态）' },
      ),
    ).toEqual({
      action: 'show',
      key: PORTRAIT_ASSET_KEYS.jiangfeiAwkward,
      side: 'right',
      soft: true,
    });
    expect(portraitForSpeaker('周全（蒋妃形态）', undefined, 'awkward')?.key).toBe(JIANGFEI);
  });

  it('旁白收脸、CG 行收脸、明确无立绘收脸规则不变', () => {
    const cur = { key: EUNUCH, side: 'left' as const, speaker: '太监甲' };
    expect(reducePortraitForLine({ speaker: '旁白' }, cur)).toEqual({ action: 'hide' });
    expect(reducePortraitForLine({}, cur)).toEqual({ action: 'hide' });
    expect(reducePortraitForLine({ speaker: '太监乙', cg: 'img.cg.x' }, cur)).toEqual({ action: 'hide' });
    expect(reducePortraitForLine({ speaker: '男主持' }, cur)).toEqual({ action: 'hide' });
    expect(reducePortraitForLine({ speaker: '旁白' }, null)).toEqual({ action: 'keep' });
  });

  it('真实坤宁宫 eavesdrop / gatePass 剧本逐行走归约：相邻太监甲乙、金吾卫切换都不是 keep', () => {
    let current: { key: string; side?: 'left' | 'right'; speaker?: string } | null = null;
    const observed: Array<{ speaker: string | undefined; action: string; side?: string; soft?: boolean }> = [];
    const run = (lines: readonly DialogueLine[]) => {
      for (const line of lines) {
        const step = reducePortraitForLine(line, current);
        observed.push({
          speaker: line.speaker,
          action: step.action,
          ...(step.action === 'show' ? { side: step.side, soft: step.soft } : {}),
        });
        if (step.action === 'show') {
          current = { key: step.key, side: step.side, speaker: line.speaker };
        } else if (step.action === 'hide') {
          current = null;
        }
      }
    };
    run(KUNNING_SCRIPT.eavesdrop.lines);
    for (let i = 1; i < observed.length; i += 1) {
      if (observed[i - 1]?.speaker === '太监甲' && observed[i]?.speaker === '太监乙') {
        expect(observed[i]?.action).toBe('show');
        expect(observed[i]?.side).toBe('right');
        expect(observed[i]?.soft).toBe(true);
      }
      if (observed[i - 1]?.speaker === '太监乙' && observed[i]?.speaker === '太监甲') {
        expect(observed[i]?.action).toBe('show');
        expect(observed[i]?.side).toBe('left');
        expect(observed[i]?.soft).toBe(true);
      }
    }
    observed.length = 0;
    current = null;
    run(KUNNING_SCRIPT.gatePass.lines);
    expect(
      observed.some(
        (entry, i) =>
          i > 0 &&
          observed[i - 1]?.speaker === '金吾卫甲' &&
          entry.speaker === '金吾卫乙' &&
          entry.action === 'show' &&
          entry.soft === true,
      ),
    ).toBe(true);
  });
});

describe('DialoguePortrait · current.speaker 同步与 PortraitLayer 同 key 软切表现', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    layerMock.FakePortraitLayer.instances.length = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function lastLayer() {
    const all = layerMock.FakePortraitLayer.instances;
    return all[all.length - 1]!;
  }

  it('太监甲 → 太监乙：layer 同 key 也触发 soft 刷新，推进计时器后落在右侧并记录 speaker', () => {
    const portrait = new DialoguePortrait(makeScene(), false);
    const layer = lastLayer();
    portrait.alignForLine({ speaker: '太监甲' });
    expect(portrait.currentKey).toBe(EUNUCH);
    expect(portrait.currentSide).toBe('left');
    expect(layer.calls.at(-1)).toEqual({
      method: 'show',
      key: EUNUCH,
      side: 'left',
      options: { soft: false },
    });

    layer.calls.length = 0;
    portrait.alignForLine({ speaker: '太监乙' });
    // 先调 hide 清掉 layer 缓存 key（80ms 淡出），尚未立刻跳坐标。
    expect(layer.calls).toEqual([{ method: 'hide', ms: 80 }]);
    vi.advanceTimersByTime(90);
    expect(layer.calls.at(-1)).toEqual({
      method: 'show',
      key: EUNUCH,
      side: 'right',
      options: { soft: true },
    });
    expect(portrait.currentSide).toBe('right');

    // 再回 太监甲：用内部已记 current.speaker 归约，回到 left。
    portrait.alignForLine({ speaker: '太监甲' });
    vi.advanceTimersByTime(90);
    expect(layer.calls.at(-1)).toEqual({
      method: 'show',
      key: EUNUCH,
      side: 'left',
      options: { soft: true },
    });
    expect(portrait.currentSide).toBe('left');
  });

  it('快速连点取消未完成的 soft 刷新；旁白收脸会取消待定软切，不会把立绘又拉出来', () => {
    const portrait = new DialoguePortrait(makeScene(), false);
    const layer = lastLayer();
    portrait.alignForLine({ speaker: '金吾卫甲' });
    layer.calls.length = 0;

    // 金吾卫甲 → 金吾卫乙（同 key 同侧）pending 期间立刻来旁白：hide 后不得再 show。
    portrait.alignForLine({ speaker: '金吾卫乙' });
    portrait.alignForLine({ speaker: '旁白' });
    vi.advanceTimersByTime(500);
    expect(layer.calls.some(c => c.method === 'show')).toBe(false);
    expect(portrait.currentKey).toBeNull();

    // 快速切回 金吾卫甲 → 金吾卫乙 → 金吾卫甲：中间未完成的旧 timer 被取消，只执行最后一次软切。
    portrait.alignForLine({ speaker: '金吾卫甲' });
    portrait.alignForLine({ speaker: '金吾卫乙' });
    portrait.alignForLine({ speaker: '金吾卫甲' });
    vi.advanceTimersByTime(500);
    const shows = layer.calls.filter(c => c.method === 'show');
    // 只有 1 次立即可见 show（金吾卫甲从收脸恢复）+ 1 次最后的 soft 淡回，旧 timer 未多发 show。
    expect(shows).toHaveLength(2);
    expect(shows[shows.length - 1]?.side).toBe('right');
    expect(shows[shows.length - 1]?.options).toEqual({ soft: true });
    expect(portrait.currentKey).toBe(SHIWEI);
  });

  it('reduced 模式下同 key 软切同步完成，不排延迟计时器', () => {
    const portrait = new DialoguePortrait(makeScene(), true);
    const layer = lastLayer();
    portrait.alignForLine({ speaker: '太监甲' });
    layer.calls.length = 0;
    portrait.alignForLine({ speaker: '太监乙' });
    expect(layer.calls).toEqual([
      { method: 'hide', ms: 0 },
      { method: 'show', key: EUNUCH, side: 'right', options: { soft: true } },
    ]);
    vi.advanceTimersByTime(500);
    expect(layer.calls).toHaveLength(2);
  });

  it('源码护栏：alignForLine 把带 speaker 的 this.current 传给归约并回写 speaker', () => {
    const source = readFileSync('src/ui/dialogue-portrait.ts', 'utf8');
    expect(source).toContain('reducePortraitForLine(line, this.current)');
    expect(source).toContain('speaker: line.speaker ?? undefined');
    expect(source).not.toMatch(/speaker\s*===/);
  });
});
