import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CH01_ASSET_KEYS } from '../src/assets/keys';
import { canStandAt, interactableCenter, isWalkableAt, tileCenter } from '../src/map/core/room';
import { CH01_DORM_ROOM } from '../src/map/rooms/ch01-dorm';
import { PLAYER_FOOT } from '../src/map/player-foot';
import { Ch01Flow } from '../src/story/ch01-flow';
import {
  CH01_INTERACTABLE_PROMPTS,
  CH01_PREP_PROMPT,
  CH01_PREP_ZHENG_LINES,
  CH01_PREP_ZHENG_PROMPT,
} from '../src/story/ch01-dorm';
import {
  CH01_SIT_TILE,
  CH01_STAND_HEAD_CENTER_OFFSET,
  prepXiaobaiSpot,
} from '../src/story/ch01-performance';
import { DIALOGUE_CUE_KINDS, stateCuesOfLine } from '../src/story/dialogue';

/**
 * 准备阶段走到郑卿床边的短句（2026-12-03 邮件 uid=232）。
 *
 * 用户报「这里走到郑卿身边没法交互」：prep 只认床/桌与小白，站在沉睡的郑卿旁边按交互没反应。
 * 这条补充交互必须满足三件事，任何一件返祖都要红：
 * 1. 只在 prep 生效；探索阶段的「叫醒郑卿」节点还是必须节点（不能被改成可重复/不推进目标）；
 * 2. 是**可重复看的短句**，看完控制权还回来，且不推进流程；
 * 3. 交互优先级不能吃掉床/桌与小白。
 */

const SCENE = 'src/scenes/ch01-dorm-scene.ts';

function source(file: string): string {
  return readFileSync(file, 'utf8');
}

/** 取出方法体（签名后第一个位于行尾的 `{` 到配对的 `}`），与 `ch01-prep-layout.test.ts` 同一套。 */
function bodyOf(text: string, signature: string): string {
  const start = text.indexOf(signature);
  expect(start, `没找到 ${signature}`).toBeGreaterThanOrEqual(0);
  let open = -1;
  for (let cursor = text.indexOf('{', start); cursor >= 0; cursor = text.indexOf('{', cursor + 1)) {
    if (text[cursor + 1] === '\n' || text[cursor + 1] === '\r') {
      open = cursor;
      break;
    }
  }
  expect(open, `${signature} 没有方法体`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let cursor = open; cursor < text.length; cursor += 1) {
    const char = text[cursor];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, cursor + 1);
    }
  }
  throw new Error(`${signature} 的花括号没有闭合`);
}

describe('prep 郑卿床边短句：克制、可重复、不借郑卿的嘴说话', () => {
  it('2–4 句，只让旁白与周全开口（郑卿还在沉睡，不能说完整句子）', () => {
    expect(CH01_PREP_ZHENG_LINES.length).toBeGreaterThanOrEqual(2);
    expect(CH01_PREP_ZHENG_LINES.length).toBeLessThanOrEqual(4);
    const speakers = new Set(CH01_PREP_ZHENG_LINES.map((line) => line.speaker));
    for (const speaker of speakers) {
      expect(['旁白', '周全']).toContain(speaker);
    }
    for (const line of CH01_PREP_ZHENG_LINES) {
      expect(line.text.trim().length).toBeGreaterThan(0);
      expect(line.speaker).not.toBe('郑卿');
      expect(line.role).toBeUndefined();
    }
  });

  it('没有状态型 cue：不切曲、不改目标，所以站着能反复看', () => {
    for (const line of CH01_PREP_ZHENG_LINES) {
      expect(stateCuesOfLine(line)).toEqual({});
      // 鼾声只能是表现型的一发（跳过不补播），不能变成循环音或状态。
      if (line.sfx !== undefined) {
        expect(DIALOGUE_CUE_KINDS.sfx).toBe('expressive');
        expect(line.sfx).toBe(CH01_ASSET_KEYS.audio.snore);
      }
    }
    expect(CH01_PREP_ZHENG_LINES.filter((line) => line.sfx !== undefined)).toHaveLength(1);
  });

  it('提示文案独立于探索阶段的可交互物表，免得被当成流程节点', () => {
    expect(CH01_PREP_ZHENG_PROMPT.length).toBeGreaterThan(0);
    expect(CH01_PREP_ZHENG_PROMPT).not.toBe(CH01_PREP_PROMPT);
    expect(Object.values(CH01_INTERACTABLE_PROMPTS)).not.toContain(CH01_PREP_ZHENG_PROMPT);
  });
});

describe('prep 郑卿床边判定：站点可达，且不会被床/桌/小白抢走', () => {
  const zheng = CH01_DORM_ROOM.interactables.find((item) => item.id === 'zheng')!;
  const at = interactableCenter(CH01_DORM_ROOM, zheng);
  // 用户截图里站的位置：书桌与郑卿的床之间（仍在上排床之间的通道里）。
  const stand = tileCenter(CH01_DORM_ROOM, 18, 14);

  it('郑卿是房间里的既有交互物，判定点在枕头左侧床沿', () => {
    expect(zheng).toBeDefined();
    expect(zheng.radius).toBeGreaterThan(0);
  });

  it('站在通道里够得到郑卿，而且脚下是能站住的可走格', () => {
    expect(isWalkableAt(CH01_DORM_ROOM, stand)).toBe(true);
    expect(canStandAt(CH01_DORM_ROOM, stand, PLAYER_FOOT)).toBe(true);
    expect(Math.hypot(stand.x - at.x, stand.y - at.y)).toBeLessThanOrEqual(zheng.radius!);
  });

  it('同一站点不在床/桌的翻找圈里，也不在小白身边——提示只能是「看看郑卿」', () => {
    for (const id of ['bed', 'desk'] as const) {
      const item = CH01_DORM_ROOM.interactables.find((entry) => entry.id === id)!;
      const center = interactableCenter(CH01_DORM_ROOM, item);
      expect(Math.hypot(stand.x - center.x, stand.y - center.y)).toBeGreaterThan(item.radius!);
    }
    // 与 `isNearXiaobai()` 的 124 判定同源：锚点是剧情点，不是玩家当前位置。
    const anchor = tileCenter(CH01_DORM_ROOM, CH01_SIT_TILE[0], CH01_SIT_TILE[1]);
    const xiaobai = prepXiaobaiSpot(anchor, CH01_DORM_ROOM.tileSize);
    const floorY = xiaobai.y + CH01_STAND_HEAD_CENTER_OFFSET;
    expect(Math.hypot(stand.x - xiaobai.x, stand.y - floorY)).toBeGreaterThan(124);
  });
});

describe('prep 流程语义：郑卿不是节点，小白仍是唯一出口', () => {
  it('prep 里跟郑卿交互不产出事件：不推进目标、不进节点', () => {
    const flow = new Ch01Flow({ resume: 'afterBattle' });
    flow.start();
    flow.beginPrep();
    expect(flow.state.phase).toBe('prep');

    expect(flow.interact('zheng')).toEqual([]);
    const state = flow.state;
    expect(state.phase).toBe('prep');
    expect(state.currentNode).toBeNull();
    expect(state.objective).toBe('准备好后，跟小白对话');

    // 跟小白开口不直接完成：先走出发前枢纽，ready 段播完才由场景显式 finishPrep()。
    expect(flow.interact('xiaobai')).toEqual([]);
    expect(flow.state.phase).toBe('prep');
    expect(flow.finishPrep()).toEqual([{ type: 'complete' }]);
    expect(flow.state.phase).toBe('complete');
  });

  it('探索阶段的「叫醒郑卿」节点不受影响：第一次进必须节点，第二次才 repeat', () => {
    const flow = new Ch01Flow({ previewPhase: 'explore' });
    flow.start();
    expect(flow.state.phase).toBe('explore');

    const first = flow.interact('zheng');
    expect(first[0]).toEqual({ type: 'objective', text: '找到手机，叫救护车' });
    expect(first.some((event) => event.type === 'dialogue' && event.nodeId === 'zheng')).toBe(true);

    flow.nodeCompleted();
    const again = flow.interact('zheng');
    expect(again.some((event) => event.type === 'dialogue' && event.nodeId === 'zheng-repeat')).toBe(
      true,
    );
  });
});

describe('场景接线护栏：prep 分派包含郑卿，且只借普通对话（不动进度/不加循环音）', () => {
  const text = source(SCENE);

  it('updateNearPrep 里郑卿排在床/桌与小白之后', () => {
    const body = bodyOf(text, 'private updateNearPrep(): void');
    expect(body).toContain('findPrepZheng');
    expect(body).toMatch(/!loot && !nearXiaobai/);
    // 优先级：翻找在最前，其后才是小白与郑卿。
    expect(body.indexOf('findPrepLoot')).toBeLessThan(body.indexOf('findPrepZheng'));
    expect(body.indexOf('isNearXiaobai')).toBeLessThan(body.indexOf('findPrepZheng'));
    expect(body).toContain('nearZheng');
    expect(body).toContain('interactAvailable.value');
  });

  it('prep 的 interact 分派在小白之后接郑卿，且不会掉进探索分支', () => {
    const body = bodyOf(text, 'private interact(): void');
    const prepStart = body.indexOf("this.flow.state.phase === 'prep'");
    const prep = body.slice(prepStart, body.indexOf("this.flow.state.phase !== 'explore'"));
    expect(prep).toContain('this.nearPrepZheng');
    expect(prep).toContain('this.startPrepZheng()');
    expect(prep.indexOf('this.nearXiaobai')).toBeLessThan(prep.indexOf('this.startPrepZheng()'));
    // 2026-12-03 邮件 uid=233 起，跟小白开口不再直接 `finishPrep()`：先播「出发前」剧本
    // （开场句 → 三选项），只有选到出发那一项、播完出发句才走白闪 + `finishPrep()`。
    // 本文件只守 232 的床边短句与优先级；出发流程的护栏在 `ch01-prep-hub.test.ts`。
    expect(prep).toContain('this.startPrepHub()');
    expect(prep).not.toContain('this.finishPrep()');
  });

  it('startPrepZheng 只开普通对话：不推进流程、不发战利品、不起循环呼噜', () => {
    const body = bodyOf(text, 'private startPrepZheng(): void');
    expect(body).toContain('startDialogue([...CH01_PREP_ZHENG_LINES], false)');
    for (const forbidden of [
      'flow.interact',
      'finishPrep',
      'grantPrepLoot',
      'saveProgress',
      'startSnore',
      'playLoop',
      'setEnabled(false)',
    ]) {
      expect(body, `startPrepZheng 不该出现 ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('findPrepZheng 只认房间数据里的 zheng', () => {
    expect(bodyOf(text, 'private prepZhengInteractable()')).toContain("item.id === 'zheng'");
    const body = bodyOf(text, 'private findPrepZheng(');
    expect(body).toContain('prepZhengInteractable');
    expect(body).toContain('radius');
  });
});
