import type { MapFeatureEntry, MapStoryDef } from '../../explore/types';
import type { SequenceStep, StorySequenceConfig } from '../../story/sequence';
import { BATTLE_ELITE_CHU_ART, CH01_ASSET_KEYS, CH01_KITCHEN_WALK_FRAME_COUNT, KITCHEN_CAST, PALACE_ASSET_KEYS } from '../../assets/keys';
import { PALACE_WALK } from '../../story/ch01-palace';
import { YANGXIN_LINES as lines, YANGXIN_CHOICES as choices } from '../../story/ch01-yangxin';

const { characters: palace, sfx } = PALACE_ASSET_KEYS;
const courtier = { scale: 0.62, foot: 400 / 420, frames: PALACE_WALK.frameCount };
const palaceWalk = (walk: typeof PALACE_WALK.zheng | typeof PALACE_WALK.chu) => ({
  down: walk.down, up: walk.up, left: walk.left, right: walk.right,
  downLeft: walk.down_left, downRight: walk.down_right, upLeft: walk.up_left, upRight: walk.up_right,
});
const guard = { scale: 0.64, foot: 394 / 400, frames: CH01_KITCHEN_WALK_FRAME_COUNT, hidden: true,
  still: KITCHEN_CAST.guard.still, walk: KITCHEN_CAST.guard.walk };
const attendant = { scale: 0.61, foot: 394 / 400, frames: CH01_KITCHEN_WALK_FRAME_COUNT, whisper: true,
  still: KITCHEN_CAST.eunuch.still, walk: KITCHEN_CAST.eunuch.walk };

/** 近景和反打皆以实际玉院走位为准；单独预览 CG 同样保留紧随其后的两句对白。 */
const reveal = [
  { video: { key: 'video.ch01.yangxin', poster: 'img.cg.ch01.yangxin', maxMs: 18000 } },
  { lines: lines.fight, cues: {
    0: { bgm: 'ch01EliteChu', hide: ['chu'], show: ['elite'], fx: 'jolt', target: 'elite',
      sfx: 'audio.sfx.yangxin_saw', gesture: { actor: 'zheng', emotion: 'angry' } },
  } },
] as const satisfies readonly SequenceStep[];
const battle = { form: false, battle: 'chu' };
const peek = { clearFog: true, camera: { point: 'zheng', dy: 1.6, ms: 420 }, fx: 'lattice' } as const;

export const YANGXIN_SEQUENCE_CONFIG = {
  actors: [
    { id: 'eunuchA', point: 'eunuchA', ...attendant, facing: 'right', pace: 0.35 },
    { id: 'eunuchB', point: 'eunuchB', ...attendant, facing: 'left' },
    { id: 'zheng', point: 'zheng', ...courtier, facing: 'left', pace: 1.45,
      still: { down: palace.zhengDown, left: palace.zhengLeft, right: palace.zhengRight, up: palace.zhengUp },
      walk: palaceWalk(PALACE_WALK.zheng) },
    { id: 'chu', point: 'chu', ...courtier, facing: 'up', hidden: true,
      still: { down: palace.chuDown, left: palace.chuLeft, right: palace.chuRight, up: palace.chuUp },
      walk: palaceWalk(PALACE_WALK.chu) },
    { id: 'guardWest', point: 'innerGate', ...guard },
    { id: 'guardEast', point: 'innerGate', ...guard },
    { id: 'elite', point: 'zheng', scale: 0.96, foot: 394 / 400, hidden: true, still: { down: BATTLE_ELITE_CHU_ART.dirs.down } },
    { id: 'helper', point: 'zheng', scale: 0.95, foot: 0.5, hidden: true, still: { down: CH01_ASSET_KEYS.characters.xiaobai } },
  ],
  sequences: [
    { id: 'cg', start: { preview: 'cg' }, finish: battle, steps: [
      { cue: { form: false, bgm: null, clearFog: true, camera: { point: 'zheng', dy: 4, ms: 0 }, move: [
        { actor: 'player', point: 'zheng', dx: -1.35, dy: 3.5, face: 'right' },
        { actor: 'zheng', point: 'zheng', dx: 0.4, dy: 1, face: 'down' },
        { actor: 'elite', point: 'zheng', dx: 1.55, dy: 3.4, face: 'down' },
      ] }, waitMs: 0 }, ...reveal,
    ] },
    { id: 'opening', start: { first: true }, seen: 'openingSeen', once: true, steps: [
      { lines: lines.opening, cues: { 0: { camera: { point: 'safe', ms: 900 }, fx: 'flash', sfx: sfx.cloth } } },
    ] },
    { id: 'scrutiny', start: { signal: 'scrutiny' }, finish: { teleport: 'safe' }, steps: [
      { lines: lines.scrutiny, cues: { 0: { fx: 'jolt', sfx: sfx.stamp } } },
      { lines: lines.escaped, cues: { 0: { teleport: 'safe', fx: 'flash', sfx: sfx.whoosh } } },
    ] },
    { id: 'eavesdrop', start: { point: 'eavesdrop', radius: 139 }, seen: 'eavesdropSeen', once: true, steps: [
      { lines: lines.eavesdrop, cues: {
        0: { clearFog: true, camera: { point: 'eavesdrop', dy: -0.45, ms: 440 } },
      } },
    ] },
    { id: 'menu', start: { point: 'menu', radius: 147, label: '查看催单木牌' }, seen: 'menuSeen',
      steps: [{ lines: lines.menu, cues: { 0: { camera: { point: 'menu', dy: 1 }, sfx: sfx.knock } } }] },
    { id: 'peek', start: { point: 'peek', radius: 147, label: '透过漏窗张望' }, seen: 'peekSeen',
      steps: [{ lines: lines.peek, cues: { 0: peek } }], revisit: [{ lines: lines.peekAgain, cues: { 0: peek } }] },
    { id: 'box', start: { point: 'box', radius: 147, label: '翻看海棠匣' }, seen: 'boxSeen',
      steps: [{ lines: lines.box, cues: { 0: { camera: { point: 'box', dy: 1 }, sfx: sfx.cloth } } }] },
    { id: 'courtyard', start: { rect: [8, 6, 31, 19] }, seen: 'courtyardDone', finish: battle, steps: [
      { lines: lines.meet, cues: {
        0: { bgm: 'ch01Palace', clearFog: true, camera: { point: 'zheng', dy: 2, ms: 680 },
          move: [{ actor: 'player', point: 'zheng', dx: -0.4, dy: 3.85, ms: 710, face: 'up' }] },
        1: { move: [{ actor: 'player', point: 'zheng', dx: -1.2, dy: 3, ms: 760, face: 'upRight' }] },
        2: { camera: { point: 'zheng', dy: 3.3 }, move: [{ actor: 'zheng', point: 'zheng', dx: 0.75, ms: 360, face: 'down' }],
          fx: 'glint', target: 'zheng', gesture: { actor: 'zheng', emotion: 'surprised' }, sfx: sfx.gasp },
        3: { fx: 'smoke', target: 'zheng', tint: { actor: 'zheng', color: 0xffb3ad } },
        4: { gesture: { actor: 'zheng', emotion: 'confused' }, sfx: sfx.cloth },
        7: { show: ['helper'], move: [{ actor: 'helper', point: 'zheng', dx: -2.5, dy: 0.45, face: 'down' }] },
      } },
      { cue: { move: [{ actor: 'player', point: 'zheng', dx: -0.85, dy: 1.75, ms: 550, face: 'upRight' }] }, waitMs: 560 },
      { choice: { ...choices.tease, branches: {
        grievance: { lines: lines.grievance, cues: { 1: { gesture: { actor: 'zheng', emotion: 'surprised' } } } },
        letter: { lines: lines.letter, cues: { 1: { fx: 'smoke', target: 'zheng', sfx: sfx.gasp } } },
      } } },
      { lines: lines.promise, cues: {
        1: { gesture: { actor: 'helper', emotion: 'annoyed' } },
        3: { move: [{ actor: 'zheng', point: 'zheng', dx: 0.35, dy: 1.5, ms: 460, face: 'left' },
          { actor: 'player', point: 'zheng', dx: -0.85, dy: 1.75, face: 'right' }], sfx: sfx.step },
        7: { gesture: { actor: 'zheng', emotion: 'happy' } },
      } },
      { choice: choices.oath },
      { lines: lines.chicken, cues: { 1: { gesture: { actor: 'zheng', emotion: 'surprised' }, sfx: sfx.stamp },
        3: { fx: 'smoke', target: 'zheng' } } },
      { lines: lines.blade, cues: { 0: { fx: 'glint', target: 'helper', sfx: sfx.led }, 1: { fx: 'blade', sfx: sfx.heartbeat } } },
      { choice: choices.blade },
      { cue: { bgm: null, sfx: sfx.step, show: ['chu', 'guardWest', 'guardEast'],
        camera: { point: 'zheng', dy: 4.3, ms: 340 }, move: [
          { actor: 'chu', point: 'zheng', dx: 1.45, dy: 3.25, ms: 720, face: 'left' },
          { actor: 'guardWest', point: 'zheng', dx: -2.25, dy: 4.95, ms: 930, face: 'up' },
          { actor: 'guardEast', point: 'zheng', dx: 2.25, dy: 4.95, ms: 930, face: 'up' },
        ] }, waitMs: 540 },
      { lines: lines.interruption, cues: {
        0: { gesture: { actor: 'chu', emotion: 'angry' }, sfx: sfx.stamp },
        1: { move: [{ actor: 'chu', point: 'zheng', dx: 0.6, dy: 2.8, ms: 370, face: 'left' }] },
        2: { move: [{ actor: 'zheng', point: 'zheng', dx: -0.2, dy: 2.45, ms: 240, face: 'right' }],
          tint: { actor: 'zheng', color: 0xffffff }, fx: 'jolt', sfx: sfx.knock },
        3: { fx: 'shade', sfx: sfx.rumble },
        4: { tint: { actor: 'zheng', color: 0x949bb3 }, gesture: { actor: 'zheng', emotion: 'sad' }, sfx: sfx.heartbeat },
      } },
      { lines: lines.warning, cues: {
        0: { fx: 'alarm', target: 'helper', sfx: sfx.led },
        2: { fx: 'blade', sfx: sfx.blade, move: [{ actor: 'player', point: 'zheng', dx: -0.5, dy: 3.2, ms: 270, face: 'right' }] },
        3: { fx: 'jolt', sfx: 'audio.sfx.yangxin_parry', move: [
          { actor: 'player', point: 'zheng', dx: -1.45, dy: 3.65, ms: 280, face: 'right' },
          { actor: 'zheng', point: 'zheng', dx: 0.4, dy: 1, ms: 360, face: 'down' },
          { actor: 'chu', point: 'zheng', dx: 1.55, dy: 3.4, ms: 360, face: 'left' },
          { actor: 'elite', point: 'zheng', dx: 1.55, dy: 3.4, face: 'down' },
        ] },
        4: { form: false, fx: 'shatter', tint: { actor: 'zheng', color: 0xffb8a4 },
          gesture: { actor: 'zheng', emotion: 'angry' }, sfx: 'audio.sfx.yangxin_shatter' },
      } },
      ...reveal,
    ] },
  ],
} as const satisfies StorySequenceConfig;

export const YANGXIN_SEQUENCE: MapFeatureEntry = { feature: 'story-sequence', config: YANGXIN_SEQUENCE_CONFIG };
/** 同源对白登记供剧本检查、立绘遍历。触发和完成动作由 story-sequence 串行执行。 */
export const YANGXIN_STORY: MapStoryDef = {
  scripts: Object.fromEntries(Object.entries(lines).map(([key, section]) => {
    const id = key.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);
    return [id, {
    id, beats: section.map((line, i) => ({ id: `${id}.${i}`, line })),
  }]; })),
  triggers: [],
};
