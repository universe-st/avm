import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newCiningState, sanitizeCiningSnapshot, readCiningState, writeCiningState, newCiningSnapshot } from '../src/app/cining-state';
import { FieldBag } from '../src/app/field-bag';
import { starterRun } from '../src/rpg/run-state';
import { ciningRoom, CINING_GATES, CINING_POINTS } from '../src/map/rooms/ch01-cining';
import { canStandAt, isWalkableTile, tileCenter } from '../src/map/core/room';
import { KITCHEN_PLAYER_FOOT } from '../src/map/player-foot';
import {
  CINING_GUIDE_IDS,
  CINING_GUIDE_SCRIPTS,
  CINING_G2_VIEW,
  CINING_OBSERVE_LABEL,
  CINING_OBSERVE_TILES,
  atCiningSunkenBridgeView,
  ciningBridgeRaisePlan,
  ciningObservationSpot,
  ciningRejectedGuidePlan,
  legacyCiningGuideIds,
  nearCiningEchoSpot,
  nextCiningGuide,
  type CiningGuideId,
  type CiningGuideState,
} from '../src/story/ch01-cining-guide';
import { isForbiddenLineStart, speakerLabelForLine, speakerToneForLine, type DialogueLine } from '../src/story/dialogue';
import { paginateText } from '../src/story/dialogue-player';
import { portraitForSpeaker, reducePortraitForLine } from '../src/story/portraits';
import { CINING_PUZZLE_NOTICES, CINING_QUEST_DEFS, CINING_QUEST_IDS } from '../src/story/cining-puzzle';

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), 'utf8');
const SCENE_SRC = read('src/scenes/ch01-cining-scene.ts');
const PUZZLES_SRC = read('src/world/cining-puzzles.ts');
const ENEMIES_SRC = read('src/world/cining-enemies.ts');
const CONTEXT_SRC = read('src/scenes/cining-context.ts');

afterEach(() => vi.unstubAllGlobals());

function memoryLocal() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    map,
  };
}

function block(source: string, start: string, end: string): string {
  const at = source.indexOf(start);
  expect(at, `missing block start: ${start}`).toBeGreaterThanOrEqual(0);
  const stop = source.indexOf(end, at);
  expect(stop, `missing block end: ${end}`).toBeGreaterThan(at);
  return source.slice(at, stop);
}

function fresh(overrides: Partial<CiningGuideState> = {}): CiningGuideState {
  return { ...newCiningState(), ...overrides };
}

const ALL_LINES: readonly { readonly id: string; readonly line: DialogueLine }[] = Object.entries(CINING_GUIDE_SCRIPTS)
  .flatMap(([id, lines]) => (lines as readonly DialogueLine[]).map((line) => ({ id, line })));

const tile = (col: number, row: number) => ({ col, row });

describe('慈宁宫后续解谜引导 · 剧本文案（对齐 docs/CH01-CINING-PUZZLE-SCRIPT.md 定稿）', () => {
  it('节点 id 齐全且唯一；各段台词非空、总计 76 句', () => {
    expect(new Set(CINING_GUIDE_IDS).size).toBe(CINING_GUIDE_IDS.length);
    expect(CINING_GUIDE_IDS).toEqual([
      'g1', 'g2', 'g3w', 'g3wr', 'g4w', 'g3e', 'g3eKey', 'g4e', 'g5', 'g6', 'g7', 'g8',
    ]);
    expect(CINING_GUIDE_SCRIPTS.g1).toHaveLength(3);
    expect(CINING_GUIDE_SCRIPTS.g2).toHaveLength(9);
    expect(CINING_GUIDE_SCRIPTS.g3w).toHaveLength(6);
    expect(CINING_GUIDE_SCRIPTS.g3wr).toHaveLength(4);
    expect(CINING_GUIDE_SCRIPTS.g4wFirst).toHaveLength(5);
    expect(CINING_GUIDE_SCRIPTS.g4wSecond).toHaveLength(1);
    expect(CINING_GUIDE_SCRIPTS.g3e).toHaveLength(6);
    expect(CINING_GUIDE_SCRIPTS.g3eKey).toHaveLength(4);
    expect(CINING_GUIDE_SCRIPTS.g4eFirst).toHaveLength(5);
    expect(CINING_GUIDE_SCRIPTS.g4eSecond).toHaveLength(1);
    expect(CINING_GUIDE_SCRIPTS.g5).toHaveLength(4);
    expect(CINING_GUIDE_SCRIPTS.g6).toHaveLength(7);
    expect(CINING_GUIDE_SCRIPTS.g7).toHaveLength(5);
    expect(CINING_GUIDE_SCRIPTS.g8).toHaveLength(11);
    expect(CINING_GUIDE_SCRIPTS.observe).toHaveLength(5);
    expect(ALL_LINES).toHaveLength(76);
    for (const { line } of ALL_LINES) {
      expect(line.text.length).toBeGreaterThan(0);
    }
  });

  it('G1 全段是 systemNote 黄色系统行：无角色立绘、无名字、不含「白雾 / 暗幕」等视野表现当剧情', () => {
    for (const line of CINING_GUIDE_SCRIPTS.g1) {
      expect(line.systemNote).toBe(true);
      expect(speakerToneForLine(line)).toBe('system');
      expect(speakerLabelForLine(line)).toBe('');
      // 已有立绘在场时系统行把它收掉；当前本来没立绘时保持「keep」不出图。
      expect(reducePortraitForLine(line, { key: 'img.char.portrait.zhou' })).toEqual({ action: 'hide' });
      expect(reducePortraitForLine(line, null)).toEqual({ action: 'keep' });
      expect(portraitForSpeaker(line.speaker, line.role, line.portraitEmotion)).toBeNull();
      expect(line.text).not.toContain('白雾');
      expect(line.text).not.toContain('雾气');
      expect(line.text).not.toContain('暗幕');
    }
    expect(CINING_GUIDE_SCRIPTS.g1[0]?.text).toContain('扇形视野');
    expect(CINING_GUIDE_SCRIPTS.g1[1]?.text).toContain('贴近墙体潜行');
    expect(CINING_GUIDE_SCRIPTS.g1[2]?.text).toContain('潜行键只在墙边或潜行中显示');
  });

  it('G8 末句是 systemNote；G8 第 5–10 句是 2026-12-25 定稿（大安宫 / 唐太宗 / 梦域核心=权力 / 不知道）', () => {
    const g8 = CINING_GUIDE_SCRIPTS.g8;
    const last = g8[g8.length - 1]!;
    expect(last.systemNote).toBe(true);
    expect(speakerToneForLine(last)).toBe('system');
    expect(last.text).toBe('坤宁宫暂未开放。慈宁宫已探索完成，你仍可在宫苑中自由折返，或从南门洞返回御膳房。');
    expect(g8[4]?.text).toContain('大安宫');
    expect(g8[4]?.text).toContain('唐太宗');
    expect(g8[4]?.text.length).toBeLessThanOrEqual(68);
    expect(g8[8]?.text).toContain('权力');
    expect(g8[9]?.text).toBe('不知道。');
  });

  it('G4-V 桥上观景 5 句润色稿逐字快照', () => {
    expect(CINING_GUIDE_SCRIPTS.observe.map((line) => line.text)).toEqual([
      '瞧这池里的鱼，游来游去，多快活啊。',
      '否定。无论在梦域还是现实，你都无法共享鱼的主观体验，因此不能判定鱼是否具备「快乐」的情感。建议：专注于任务，不要偷懒。',
      '喂……我就摸会儿鱼，你至于吗？再说了，你又不是我，你怎么知道我不知道？',
      '地球历史与哲学资料库中，对此问题有标准回答。',
      '算了……不跟这家伙计较。',
    ]);
    expect(CINING_OBSERVE_LABEL).toBe('观景');
  });

  it('排版：普通 68 / 大字 44 逐页合法（翻页不丢字、新页首不出现禁则标点、单页 ≤68）', () => {
    for (const pageChars of [68, 44]) {
      for (const { id, line } of ALL_LINES) {
        const pages = paginateText(line.text, pageChars);
        expect(pages.join(''), `${id} 拼回原文`).toBe(line.text);
        pages.forEach((page, index) => {
          if (index > 0) {
            expect(isForbiddenLineStart(Array.from(page)[0]), `${id} ${pageChars}: ${page}`).toBe(false);
          }
        });
        if (pageChars === 68) {
          expect(pages.every((page) => Array.from(page).length <= 68)).toBe(true);
        }
      }
    }
  });

  it('世界观禁用词不进入正文；旁白全为第二人称「你」', () => {
    const banned = ['锚点', '时空裂缝', '存档', '读档', '高维', '胶片'];
    for (const { id, line } of ALL_LINES) {
      for (const word of banned) expect(line.text, `${id}: ${word}`).not.toContain(word);
      if (line.text.includes('白雾')) expect(id, '白雾只能是系统/口径，不进剧本').toHaveLength(0);
    }
    const narrations = ALL_LINES.filter((entry) => entry.line.speaker === '旁白');
    expect(narrations.length).toBeGreaterThan(10);
    for (const { line } of narrations) {
      expect(line.text).not.toContain('周全');
    }
  });

  it('立绘对位：周全/小白有脸、旁白与系统收脸；表情差分都在既有登记表内', () => {
    for (const { id, line } of ALL_LINES) {
      if (line.speaker === '周全') {
        expect(portraitForSpeaker(line.speaker, line.role, line.portraitEmotion)?.key, id).toContain('zhou');
      } else if (line.speaker === '小白') {
        expect(line.role).toBe('xiaobai');
        expect(portraitForSpeaker(line.speaker, line.role, line.portraitEmotion)?.key, id).toContain('xiaobai');
      } else if (line.speaker === '旁白' || line.systemNote === true) {
        // 旁白返回 undefined（保持/收脸），系统行显式 null；reducePortraitForLine 两者都收脸。
        expect(portraitForSpeaker(line.speaker, line.role, line.portraitEmotion) ?? null, id).toBeNull();
        expect(reducePortraitForLine(line, { key: 'img.char.portrait.zhou' }), id).toEqual({ action: 'hide' });
      } else {
        throw new Error(`unexpected speaker in ${id}: ${line.speaker ?? ''}`);
      }
      if (line.portraitEmotion !== undefined) {
        expect(['neutral', 'frown', 'shocked', 'happy', 'awkward', 'thinking']).toContain(line.portraitEmotion);
        expect(line.speaker === '小白' ? ['thinking', 'neutral'] : ['frown', 'shocked', 'happy', 'awkward', 'neutral'])
          .toContain(line.portraitEmotion);
      }
    }
  });

  it('已删的旧文案：cining-puzzle.ts 不再出现「池中花影合成整树」', () => {
    const story = read('src/story/cining-puzzle.ts');
    expect(story).not.toContain('花影');
    expect(story).not.toContain('整树');
    expect(CINING_PUZZLE_NOTICES.lionsSolved).toBe('四段水路首尾相接，北拱门机括松开。');
    expect(CINING_QUEST_DEFS[CINING_QUEST_IDS.lions].detail).toContain('北拱门的机括就会松开');
  });
});

describe('慈宁宫后续解谜引导 · 纯逻辑触发与去重', () => {
  it('G1：row 70 不触发，走到 row 66 首次触发，看过不再触发', () => {
    const state = fresh();
    expect(nextCiningGuide(state, tile(24, 70), null)).toBeNull();
    const plan = nextCiningGuide(state, tile(24, 66), null);
    expect(plan?.id).toBe('g1');
    expect(plan?.marks).toEqual(['g1']);
    expect(plan?.lines.every((line) => line.systemNote === true)).toBe(true);
    expect(nextCiningGuide(fresh({ guidesSeen: ['g1'] }), tile(24, 66), null)).toBeNull();
  });

  it('G2（邮件 277 第 1 条）：刚进南岸不触发，走到能看见沉桥的石堤位置（约 [24,45]）才触发；两桥已全升不补播', () => {
    const base = fresh({ guidesSeen: ['g1'] });
    // 南岸三岔（rows 48–57）与石堤最南端：屏幕里还没看到沉桥 → 不播。
    expect(nextCiningGuide(base, tile(24, 53), null)).toBeNull();
    expect(nextCiningGuide(base, tile(24, 57), null)).toBeNull();
    expect(nextCiningGuide(base, tile(24, 48), null)).toBeNull();
    expect(nextCiningGuide(base, tile(24, 47), null)).toBeNull();
    expect(atCiningSunkenBridgeView(tile(24, 53))).toBe(false);
    // 截图站位 [24,45] 与沉桥可见区（cols 16–32 × rows 42–46）触发。
    expect(atCiningSunkenBridgeView(tile(24, 45))).toBe(true);
    expect(atCiningSunkenBridgeView(tile(24, 46))).toBe(true);
    expect(atCiningSunkenBridgeView(tile(24, 42))).toBe(true);
    expect(atCiningSunkenBridgeView(tile(16, 43))).toBe(true);
    expect(atCiningSunkenBridgeView(tile(32, 43))).toBe(true);
    expect(atCiningSunkenBridgeView(tile(15, 43))).toBe(false);
    expect(atCiningSunkenBridgeView(tile(33, 43))).toBe(false);
    expect(CINING_G2_VIEW).toEqual({ colMin: 16, colMax: 32, rowMin: 42, rowMax: 46 });
    expect(nextCiningGuide(base, tile(24, 45), null)?.id).toBe('g2');
    expect(nextCiningGuide(base, tile(24, 43), null)?.id).toBe('g2');
    expect(nextCiningGuide(base, tile(24, 66), null)).toBeNull();
    const bothUp = fresh({ guidesSeen: ['g1'], westDoor: true, westBridge: true, eastDoor: true, eastBridge: true });
    expect(nextCiningGuide(bothUp, tile(24, 45), null)).not.toMatchObject({ id: 'g2' });
    // 播过一次即写入 guidesSeen，之后不再触发。
    expect(nextCiningGuide(fresh({ guidesSeen: ['g1', 'g2'] }), tile(24, 45), null)).toBeNull();
  });

  it('G3-W 照镜被拒 / G3-E 无钥开锁：只看瞬时事件，已播 / 门已开返回 null', () => {
    const base = fresh({ guidesSeen: ['g1', 'g2'] });
    expect(ciningRejectedGuidePlan('mirror-rejected', base)?.id).toBe('g3w');
    expect(ciningRejectedGuidePlan('mirror-rejected', fresh({ guidesSeen: ['g3w'] }))).toBeNull();
    expect(ciningRejectedGuidePlan('mirror-rejected', fresh({ westDoor: true }))).toBeNull();
    expect(ciningRejectedGuidePlan('lock-rejected', base)?.id).toBe('g3e');
    expect(ciningRejectedGuidePlan('lock-rejected', fresh({ guidesSeen: ['g3e'] }))).toBeNull();
    expect(ciningRejectedGuidePlan('lock-rejected', fresh({ eastDoor: true, hasKey: true }))).toBeNull();
  });

  it('G3-W-R 补救：掌花太监已清除 + 花门未开 + 未伪装 + 靠近漏窗/铜镜才触发', () => {
    const base = fresh({ guidesSeen: ['g1', 'g2', 'g3w'], cleared: ['flower'] });
    expect(nearCiningEchoSpot(tile(...CINING_POINTS.echo))).toBe(true);
    expect(nearCiningEchoSpot(tile(...CINING_POINTS.mirror))).toBe(true);
    expect(nearCiningEchoSpot(tile(24, 53))).toBe(false);
    expect(nextCiningGuide(base, tile(...CINING_POINTS.echo), null)?.id).toBe('g3wr');
    expect(nextCiningGuide(base, tile(...CINING_POINTS.mirror), null)?.id).toBe('g3wr');
    expect(nextCiningGuide(base, tile(...CINING_POINTS.echo), 'flower')).toBeNull();
    expect(nextCiningGuide({ ...base, westDoor: true }, tile(...CINING_POINTS.mirror), null)).not.toMatchObject({ id: 'g3wr' });
    expect(nextCiningGuide(fresh({ guidesSeen: ['g1', 'g2', 'g3w', 'g3wr'], cleared: ['flower'] }), tile(...CINING_POINTS.echo), null)).toBeNull();
  });

  it('G4-W / G4-E 先完成变体；后完成变体紧接 G5；两侧各只播一次', () => {
    const westFirst = fresh({ guidesSeen: ['g1', 'g2'], westDoor: true, westBridge: true });
    const w = ciningBridgeRaisePlan('west', westFirst);
    expect(w?.id).toBe('g4w');
    expect(w?.marks).toEqual(['g4w']);
    expect(w?.lines).toHaveLength(5);
    expect(w?.lines[0]?.text).toContain('石雕莲花应声下沉半寸');

    const eastThenWest = fresh({
      guidesSeen: ['g1', 'g2', 'g4e'],
      westDoor: true,
      westBridge: true,
      eastDoor: true,
      eastBridge: true,
      northOpen: true,
    });
    const w2 = ciningBridgeRaisePlan('west', eastThenWest);
    expect(w2?.id).toBe('g4w');
    expect(w2?.marks).toEqual(['g4w', 'g5']);
    expect(w2?.lines).toHaveLength(5);
    expect(w2?.lines[0]?.text).toContain('西侧石桥破水而出');
    expect(w2?.lines[1]?.text).toContain('两声厚重的门闩滑响');
    expect(ciningBridgeRaisePlan('east', eastThenWest)).toBeNull();

    const bothUnseen = fresh({ westDoor: true, westBridge: true, eastDoor: true, eastBridge: true, northOpen: true, guidesSeen: ['g1', 'g2'] });
    const first = nextCiningGuide(bothUnseen, tile(24, 43), null);
    expect(first?.marks).toEqual(['g4w', 'g5']);
    const afterFirst = fresh({ ...bothUnseen, guidesSeen: ['g1', 'g2', 'g4w', 'g5'] });
    const second = nextCiningGuide(afterFirst, tile(24, 43), null);
    expect(second?.id).toBe('g4e');
    expect(second?.marks).toEqual(['g4e']);
    expect(second?.lines).toHaveLength(1);
    expect(second?.lines[0]?.text).toContain('浑厚的钟声掠过水面');
  });

  it('G3-E 分支 B：先拿到双齿铜钥（背面拾取或正面战胜同一个 hasKey）播兜底短段并同时记 g3e', () => {
    const state = fresh({ guidesSeen: ['g1', 'g2'], hasKey: true });
    const plan = nextCiningGuide(state, tile(24, 53), null);
    expect(plan?.id).toBe('g3eKey');
    expect(plan?.marks).toEqual(['g3e', 'g3eKey']);
    expect(plan?.lines).toHaveLength(4);
    expect(plan?.lines[1]?.text).toContain('双齿铜钥');
    const after = fresh({ ...state, guidesSeen: ['g1', 'g2', 'g3e', 'g3eKey'] });
    expect(nextCiningGuide(after, tile(24, 53), null)).toBeNull();
    // 已经无钥开锁播过 G3-E（g3e 已看）之后再拿钥匙不再播分支 B。
    expect(nextCiningGuide(fresh({ guidesSeen: ['g1', 'g2', 'g3e'], hasKey: true }), tile(24, 53), null)).toBeNull();
  });

  it('G6 四狮水庭：双闩已开且四狮未解、进入内庭才触发；G7 四狮全对齐且转向动画落位后才触发', () => {
    const northOpen = {
      guidesSeen: ['g1', 'g2', 'g4w', 'g4e', 'g5'] as CiningGuideId[],
      westDoor: true, westBridge: true, eastDoor: true, eastBridge: true, northOpen: true,
    };
    expect(nextCiningGuide(fresh(northOpen), tile(24, 32), null)).toBeNull();
    expect(nextCiningGuide(fresh(northOpen), tile(24, 23), null)?.id).toBe('g6');
    expect(nextCiningGuide(fresh(northOpen), tile(24, 14), null)).toBeNull();
    const solved = { ...northOpen, guidesSeen: [...northOpen.guidesSeen, 'g6'] as CiningGuideId[], lions: [1, 2, 3, 0] };
    const plan = nextCiningGuide(fresh(solved), tile(24, 23), null);
    expect(plan?.id).toBe('g7');
    expect(plan?.marks).toEqual(['g7']);
    expect(plan?.lines).toHaveLength(5);
    // 邮件 277 第 4 条：逻辑已对齐但石狮转向动画还在转（lionsSettled=false）→ 不播 G7；落位后才播。
    expect(nextCiningGuide(fresh(solved), tile(24, 23), null, { lionsSettled: false })).toBeNull();
    expect(nextCiningGuide(fresh(solved), tile(24, 23), null, { lionsSettled: true })?.id).toBe('g7');
    // 读档/无动画（缺省）口径保持可立即触发，不会永远卡住。
    expect(nextCiningGuide(fresh(solved), tile(24, 23), null, {})?.id).toBe('g7');
  });

  it('G8：首次 completed 触发（末句 systemNote），看过之后只走原短通知', () => {
    const state = fresh({ guidesSeen: ['g1', 'g2', 'g3w', 'g4w', 'g3e', 'g4e', 'g5', 'g6', 'g7'], completed: true });
    const plan = nextCiningGuide(state, tile(28, 5), null);
    expect(plan?.id).toBe('g8');
    expect(plan?.marks).toEqual(['g8']);
    expect(plan?.lines).toHaveLength(11);
    expect(plan?.lines.at(-1)?.systemNote).toBe(true);
    expect(nextCiningGuide(fresh({ ...state, guidesSeen: [...state.guidesSeen, 'g8'] }), tile(28, 5), null)).toBeNull();
  });
});

describe('慈宁宫 G4-V · 桥上观景交互点', () => {
  it('两处锚点都在各自半桥中段的可行走安全带（row 43）上，且离桥座 ≥4 格', () => {
    const state = fresh({ westDoor: true, westBridge: true, eastDoor: true, eastBridge: true });
    const room = ciningRoom(state);
    expect(CINING_GATES.westBridge).toContainEqual([...CINING_OBSERVE_TILES.west]);
    expect(CINING_GATES.eastBridge).toContainEqual([...CINING_OBSERVE_TILES.east]);
    for (const side of ['west', 'east'] as const) {
      const pt = CINING_OBSERVE_TILES[side];
      expect(pt[1]).toBe(43);
      const at = tileCenter(room, pt[0], pt[1]);
      expect(canStandAt(room, at, KITCHEN_PLAYER_FOOT), `${side} observe anchor standable`).toBe(true);
      expect(isWalkableTile(room, pt[0], pt[1])).toBe(true);
    }
    expect(Math.hypot(CINING_OBSERVE_TILES.west[0] - CINING_POINTS.westBridge[0], 0)).toBeGreaterThanOrEqual(4);
    expect(Math.hypot(CINING_OBSERVE_TILES.east[0] - CINING_POINTS.eastBridge[0], 0)).toBeGreaterThanOrEqual(4);
  });

  it('桥升起且门开时，站在桥面中段 1.2 格内出现「观景」；未升起或远离为 null', () => {
    const origin = { x: 0, y: 0 };
    const atWest = { x: (19 + 0.5) * 96, y: (43 + 0.5) * 96 };
    const atEast = { x: (29 + 0.5) * 96, y: (43 + 0.5) * 96 };
    const bothUp = { westDoor: true, westBridge: true, eastDoor: true, eastBridge: true };
    const west = ciningObservationSpot(atWest, 96, origin, bothUp);
    expect(west?.side).toBe('west');
    expect(west?.at).toEqual(atWest);
    expect(ciningObservationSpot(atEast, 96, origin, bothUp)?.side).toBe('east');
    expect(ciningObservationSpot(atWest, 96, origin, { ...bothUp, westBridge: false })).toBeNull();
    expect(ciningObservationSpot(atWest, 96, origin, { ...bothUp, westDoor: false })).toBeNull();
    // 离开中段超过 1.2 格就没有交互（走到池心台 / 桥座不误触）。
    expect(ciningObservationSpot({ x: atWest.x, y: atWest.y + 130 }, 96, origin, bothUp)).toBeNull();
    expect(ciningObservationSpot({ x: atWest.x + 110, y: atWest.y }, 96, origin, bothUp)?.side).toBe('west');
    expect(ciningObservationSpot({ x: atWest.x + 130, y: atWest.y }, 96, origin, bothUp)).toBeNull();
  });
});

describe('慈宁宫后续解谜引导 · 存档白名单 / 旧档 / 携带', () => {
  it('新周目 guidesSeen=[]；快照往返与 carry 保留', () => {
    expect(newCiningState().guidesSeen).toEqual([]);
    expect(newCiningSnapshot().guidesSeen).toEqual([]);
    const state = { ...newCiningState(), guidesSeen: ['g1', 'g2'] as CiningGuideId[] };
    const run = writeCiningState(starterRun(), state);
    expect(readCiningState(run).guidesSeen).toEqual(['g1', 'g2']);
    const json = JSON.parse(JSON.stringify(run));
    expect(readCiningState(json).guidesSeen).toEqual(['g1', 'g2']);
  });

  it('白名单：未知 id 丢弃、重复去重、非数组当作缺省（旧档推断）', () => {
    expect(sanitizeCiningSnapshot({ guidesSeen: ['g1', 'evil', 42, 'g1', 'g3w'] }).guidesSeen).toEqual(['g1', 'g3w']);
    // 没有任何进度 + 非数组：空数组（不会跳过 G1）
    expect(sanitizeCiningSnapshot({ guidesSeen: 'nope' }).guidesSeen).toEqual([]);
  });

  it('旧档（无 guidesSeen 字段）按已有进度推断，不回头补播已走过的段', () => {
    const legacy = sanitizeCiningSnapshot({
      openingSeen: true,
      westDoor: true,
      westBridge: true,
      eastDoor: true,
      eastBridge: true,
      hasKey: true,
      northOpen: true,
      completed: true,
      explored: ['24,70'],
      lions: [1, 2, 3, 0],
    });
    expect(legacy.guidesSeen).toEqual([...CINING_GUIDE_IDS]);
    const mid = sanitizeCiningSnapshot({ explored: ['24,70'], westDoor: true });
    expect(mid.guidesSeen).toEqual(['g1', 'g2', 'g3w', 'g3wr']);
    expect(legacyCiningGuideIds({
      explored: true, westDoor: true, eastDoor: false, westBridge: false, eastBridge: false,
      northOpen: false, completed: false, hasKey: false, aligned: false,
    })).toEqual(['g1', 'g2', 'g3w', 'g3wr']);
    expect(legacyCiningGuideIds({
      explored: false, westDoor: false, eastDoor: false, westBridge: false, eastBridge: false,
      northOpen: false, completed: false, hasKey: false, aligned: false,
    })).toEqual([]);
  });

  it('FieldBag：保存/读取保留 guidesSeen；预览只写内存、不碰 localStorage', () => {
    const storage = memoryLocal();
    vi.stubGlobal('localStorage', storage);
    const bag = new FieldBag(false);
    const state = { ...newCiningState(), guidesSeen: ['g1'] as CiningGuideId[] };
    expect(bag.saveCining(state)).toBe(true);
    expect(bag.cining().guidesSeen).toEqual(['g1']);
    const before = storage.getItem('avm.run.v1');
    const pbag = new FieldBag(true);
    expect(pbag.saveCining({ ...state, guidesSeen: ['g1', 'g2'] })).toBe(true);
    expect(pbag.cining().guidesSeen).toEqual(['g1', 'g2']);
    expect(storage.getItem('avm.run.v1')).toBe(before);
  });
});

describe('慈宁宫后续解谜引导 · 场景/机关接线护栏', () => {
  it('CiningContext 暴露 guideEvent；机关模块在照镜被拒/无钥开锁时上报事件', () => {
    expect(CONTEXT_SRC).toContain('guideEvent?(event: CiningGuideEvent): void');
    expect(PUZZLES_SRC).toContain("this.ctx.guideEvent?.('mirror-rejected')");
    expect(PUZZLES_SRC).toContain("this.ctx.guideEvent?.('lock-rejected')");
    expect(SCENE_SRC).toContain('guideEvent: (event: CiningGuideEvent) => this.handleGuideEvent(event)');
  });

  it('hardPaused 包含引导对话；update 在 hardPaused 早退之前推进引导；末尾 flushGuideTriggers', () => {
    const hard = block(SCENE_SRC, '  private hardPaused(): boolean {', '  // ------------------------------------------------------------------ 移动 / 视野');
    expect(hard).toContain('|| this.dialogue !== null');
    const update = block(SCENE_SRC, '  override update(_time: number, delta: number): void {', '  // ------------------------------------------------------------------ 上下文回调');
    expect(update).toContain('if (this.openingActive) {');
    expect(update).toContain('if (this.dialogue) {');
    expect(update).toContain('this.updateGuideDialogue(Math.min(100, Math.max(0, delta)));');
    expect(update).toContain('this.flushGuideTriggers();');
    expect(update.indexOf('this.flushGuideTriggers();')).toBeLessThan(update.indexOf('this.updateNear();\n    this.syncMarkersAndBar(false);'));
  });

  it('引导对话自然播完/跳过走同一个 onDone 写 guidesSeen；skipOpening 兼容非开幕对话', () => {
    const start = block(SCENE_SRC, '  private startGuideDialogue(', '  /** G4-V · 桥上观景');
    expect(start).toContain('this.startDialogue(lines, () => {');
    expect(start).toContain('this.state.guidesSeen.push(mark);');
    expect(start).toContain('if (dirty) this.commitStateNow();');
    expect(start).toContain('}, false);');
    const skip = block(SCENE_SRC, '  private skipOpening(): void {', '  private cancelAutoAdvance(): void {');
    expect(skip).toContain('this.finishDialogue();');
    expect(skip).toContain("this.finishOpening('skip');");
    expect(SCENE_SRC).toContain('this.story.request(this.mvvm, () => this.skipOpening(), () => this.scheduleAutoAdvance());');
  });

  it('安全态让位：追击/起疑/伪装/出招时延后；瞬时被拒事件在善变期间放行；underWatch 读 PatrolUnit.phase', () => {
    expect(ENEMIES_SRC).toContain('get underWatch(): boolean {');
    expect(ENEMIES_SRC).toContain("phase === 'suspicious' || phase === 'chase' || phase === 'search'");
    const can = block(SCENE_SRC, '  private canPlayGuide(', '  /**\n   * 引导触发收敛');
    expect(can).toContain('enemies.busy || enemies.underWatch');
    expect(can).toContain('if (!allowDisguise && enemies && enemies.disguiseId !== null) return false;');
    // 不要因为「附近有可攻击目标」（例如花门旁的金吾卫门卫）就卡住引导：只让位给起疑/追击、出招、伪装。
    expect(can).not.toContain('attackState');
    // 邮件 277 第 3 条：flushGuideTriggers 先以 allowDisguise=true 消费被拒事件（照镜被拒 → G3-W），
    // 常驻触发仍要求 canPlayGuide()（伪装期延后）；并把四狮动画落位信号传给 nextCiningGuide。
    const flush = block(SCENE_SRC, '  private flushGuideTriggers(): void {', '  /**\n   * 播一段引导对话');
    expect(flush).toContain('if (this.canPlayGuide(true)) {');
    expect(flush).toContain('this.startGuideDialogue(plan.id, plan.marks, plan.lines, true);');
    expect(flush).toContain('if (!this.canPlayGuide()) return;');
    expect(flush).toContain('lionsSettled: this.puzzles?.lionsSettled ?? true');
    const startGuide = block(SCENE_SRC, '  private startGuideDialogue(', '  /** G4-V · 桥上观景');
    expect(startGuide).toContain('allowDisguise = false,');
    expect(startGuide).toContain('if (!this.canPlayGuide(allowDisguise)) return;');
  });

  it('pickAction 契约：机关 > 地面拾取 > 宝箱 > 南门洞返程 > 桥上观景；观景不写 guidesSeen', () => {
    const pick = block(SCENE_SRC, '  private pickAction()', '  private updateNear(): void {');
    const puzzle = pick.indexOf('this.puzzles?.action()');
    const pickup = pick.indexOf('this.enemies?.pickup()');
    const chest = pick.indexOf('this.chests?.action()');
    const door = pick.indexOf('const kitchenReturn = this.kitchenReturnAction();');
    const observe = pick.indexOf('const observe = this.observationAction();');
    expect(puzzle).toBeGreaterThanOrEqual(0);
    expect(pickup).toBeGreaterThan(puzzle);
    expect(chest).toBeGreaterThan(pickup);
    expect(door).toBeGreaterThan(chest);
    expect(observe).toBeGreaterThan(door);
    expect(pick).toContain("if (observe) return { action: observe, source: 'observe' };");
    const observeMethod = block(SCENE_SRC, '  private observationAction()', '  /** 交互动作选择');
    expect(observeMethod).toContain('ciningObservationSpot(this.player.position, this.room.tileSize, this.room.origin, this.state)');
    expect(observeMethod).toContain('label: CINING_OBSERVE_LABEL');
    expect(observeMethod).toContain('run: () => this.playObservation()');
    const play = block(SCENE_SRC, '  private playObservation(): void {', '  // ------------------------------------------------------------------ 对话面板');
    expect(play).toContain("this.startGuideDialogue('observe', [], CINING_GUIDE_SCRIPTS.observe);");
    expect(play).not.toContain('guidesSeen');
    expect(SCENE_SRC).toContain('observeReachable:');
  });

  it('调试快照暴露 guides（seen / activeId / log / pending）', () => {
    const snap = block(SCENE_SRC, '  private debugSnapshot(): unknown {', '      battleId: CINING_BATTLE_ID,');
    expect(snap).toContain('guides: {');
    expect(snap).toContain('seen: this.state ? [...this.state.guidesSeen] : []');
    expect(snap).toContain('activeId: this.activeGuideId');
    expect(snap).toContain('pending: { ...this.guidePending }');
  });
});
