import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CH01_DORM_ROOM } from '../src/map/rooms/ch01-dorm';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import {
  CH01_PHASES,
  type Ch01Phase,
} from '../src/story/ch01-flow';
import {
  CH01_QUEST_IDS,
  DORM_QUESTS,
  dormQuestRows,
} from '../src/story/ch01-dorm';
import {
  KITCHEN_QUESTS,
  KITCHEN_QUEST_IDS,
  KITCHEN_RUNTIME_PHASES,
  kitchenQuestRows,
  type KitchenRuntimePhase,
} from '../src/story/ch01-kitchen';
import { kitchenGuideTarget } from '../src/story/ch01-kitchen-guide';
import {
  NO_TRACKING,
  canTrackQuest,
  nextTrackableQuest,
  primaryQuestId,
  questView,
  questProgress,
  reconcileTracking,
  toggleTracked,
  trackedQuest,
  withManualToggle,
  type QuestId,
  type QuestView,
  type TrackingState,
} from '../src/story/quests';

/**
 * 邮件 uid=255 第 3 条「任务追踪」的纯逻辑护栏。
 *
 * 用户原话：「任务详情界面有追踪按钮……同一时刻只能追踪一个任务。如果当前地图里没有该任务目标点，
 * 或者任务没有明确的目标点（如寻找出口、收集物资等），则无法进入追踪。之前的蓝圈箭头逻辑并入此逻辑。
 * 之前宿舍地图的剧情也如此处理。」
 *
 * 标记画面靠截图验收，但「哪条能追、追谁、换幕之后追哪条、完成之后续追哪条、手动停止算不算数」是规则，
 * 必须在这里守住。
 */

const quest = (
  id: string,
  status: 'active' | 'done' = 'active',
  targetLabel: string | null = '目标',
): QuestView => ({
  id: id as QuestId,
  title: id,
  detail: '',
  status,
  target: targetLabel === null ? null : { x: 1, y: 1 },
  targetLabel,
});

const kitchenState = (
  overrides: Partial<{ hidden: string | null; suspectStarted: boolean }> = {},
) => ({ hidden: null, suspectStarted: false, ...overrides });

const primaryOfKitchen = (phase: KitchenRuntimePhase, state = kitchenState()): QuestId | null => {
  const rows = kitchenQuestRows(phase, state);
  return primaryQuestId(
    rows.map((row) => questView(KITCHEN_QUESTS[row.id], row.status, null)),
  );
};

const kitchenDef = (id: QuestId) => KITCHEN_QUESTS[id as keyof typeof KITCHEN_QUESTS];

describe('任务追踪 · 纯规则', () => {
  it('没有明确目标点的任务不能追踪（targetLabel 为 null）', () => {
    expect(canTrackQuest(quest('q.a', 'active', '御膳房·传膳门'))).toBe(true);
    expect(canTrackQuest(quest('q.b', 'active', null))).toBe(false);
  });

  it('同一时刻只能追一条：点别的就换过去，再点自己就是熄灭', () => {
    const a = quest('q.a');
    const b = quest('q.b');
    expect(toggleTracked(null, a)).toBe('q.a');
    expect(toggleTracked('q.a', a)).toBeNull();
    expect(toggleTracked('q.a', b)).toBe('q.b');
  });

  it('不可追踪的任务点了也不改变现状', () => {
    const blocked = quest('q.b', 'active', null);
    expect(toggleTracked(null, blocked)).toBeNull();
    expect(toggleTracked('q.a', blocked)).toBe('q.a');
  });

  it('自动追随第一条「进行中且可追踪」的任务', () => {
    expect(primaryQuestId([quest('q.done', 'done'), quest('q.no', 'active', null), quest('q.x')]))
      .toBe('q.x');
    expect(primaryQuestId([quest('q.no', 'active', null)])).toBeNull();
  });

  it('换幕 → 回到自动追踪（哪怕上一幕是手动选的）', () => {
    const quests = [quest('q.a'), quest('q.b')];
    const manual: TrackingState = {
      phaseKey: 'explore',
      trackedId: 'q.b',
      manual: true,
      trackedActive: true,
    };
    expect(reconcileTracking(manual, 'gate', quests, 'q.a')).toEqual({
      phaseKey: 'gate',
      trackedId: 'q.a',
      manual: false,
      trackedActive: true,
    });
  });

  it('同一幕里手动「停止追踪」不会被下一帧的自动追踪顶回来', () => {
    const quests = [quest('q.a')];
    let state = reconcileTracking(NO_TRACKING, 'explore', quests, 'q.a');
    expect(state.trackedId).toBe('q.a');
    state = withManualToggle(state, quests[0]!);
    expect(state).toEqual({
      phaseKey: 'explore',
      trackedId: null,
      manual: true,
      trackedActive: false,
    });
    expect(reconcileTracking(state, 'explore', quests, 'q.a').trackedId).toBeNull();
  });

  it('已完成后手动选的任务保持追踪；手动追的那条从列表消失则回自动', () => {
    const done = quest('q.done', 'done');
    // 手动点开一条**已完成**的任务 = 回看：trackedActive 为 false，不会被「自动续追」顶走。
    const manual: TrackingState = {
      phaseKey: 'prep',
      trackedId: 'q.done',
      manual: true,
      trackedActive: false,
    };
    expect(reconcileTracking(manual, 'prep', [done, quest('q.next')], 'q.next').trackedId)
      .toBe('q.done');
    expect(reconcileTracking(manual, 'prep', [quest('q.next')], 'q.next')).toEqual({
      phaseKey: 'prep',
      trackedId: 'q.next',
      manual: false,
      trackedActive: true,
    });
  });

  it('自动模式下跟着 autoId 走：目标变化就自动收回', () => {
    const state: TrackingState = {
      phaseKey: 'haystack',
      trackedId: 'q.hay',
      manual: false,
      trackedActive: true,
    };
    expect(reconcileTracking(state, 'haystack', [], null)).toEqual({
      phaseKey: 'haystack',
      trackedId: null,
      manual: false,
      trackedActive: false,
    });
  });

  it('trackedQuest 取不到就是 null', () => {
    const quests = [quest('q.a')];
    expect(trackedQuest(quests, 'q.a')?.id).toBe('q.a');
    expect(trackedQuest(quests, null)).toBeNull();
    expect(trackedQuest(quests, 'q.none' as QuestId)).toBeNull();
  });
});

/**
 * 2026-12-12 邮件 uid=256 第 3 条：「一个任务完成后，如果追踪处于启用状态，自动追踪下一个任务。」
 *
 * 三种必须分清的语义：
 * - 追踪中的任务**刚刚完成**（`trackedActive`）→ 续追下一条，手动追踪也算；
 * - 没有下一条 → 收起来（`null`），不再点亮；
 * - 玩家**手动停止追踪**（`trackedId === null`）→ 不会被自动追踪悄悄点回来。
 */
describe('任务完成后自动续追（邮件 256 第 3 条）', () => {
  const ladder = (statuses: ('active' | 'done')[]): QuestView[] =>
    statuses.map((status, index) => quest(`q.${index + 1}`, status));

  it('同一幕里当前任务完成 → 自动追下一条（自动模式）', () => {
    const before = ladder(['active', 'active', 'active']);
    const state = reconcileTracking(NO_TRACKING, 'explore', before, 'q.1');
    expect(state.trackedId).toBe('q.1');
    const after = ladder(['done', 'active', 'active']);
    expect(reconcileTracking(state, 'explore', after, 'q.2')).toEqual({
      phaseKey: 'explore',
      trackedId: 'q.2',
      manual: false,
      trackedActive: true,
    });
  });

  it('手动追踪的那条完成 → 也续追下一条（「含手动追踪」）', () => {
    const before = ladder(['active', 'active', 'active']);
    let state = reconcileTracking(NO_TRACKING, 'explore', before, 'q.1');
    // 玩家手动换追第二条，然后它完成。
    state = withManualToggle(state, before[1]!);
    expect(state.trackedId).toBe('q.2');
    const after = ladder(['active', 'done', 'active']);
    const next = reconcileTracking(state, 'explore', after, 'q.1');
    expect(next.trackedId).toBe('q.3');
    expect(next.manual).toBe(true);
    expect(next.trackedActive).toBe(true);
  });

  it('完成后没有下一条 → trackedId 变 null（不会回头点亮前面的）', () => {
    const before = ladder(['done', 'active']);
    const state = reconcileTracking(NO_TRACKING, 'haystack', before, 'q.2');
    expect(state.trackedId).toBe('q.2');
    const after = ladder(['done', 'done']);
    expect(reconcileTracking(state, 'haystack', after, null)).toEqual({
      phaseKey: 'haystack',
      trackedId: null,
      manual: false,
      trackedActive: false,
    });
  });

  it('玩家手动停止追踪之后，任务表再出现 active 也不会自动点亮', () => {
    const before = ladder(['active', 'active']);
    let state = reconcileTracking(NO_TRACKING, 'explore', before, 'q.1');
    state = withManualToggle(state, before[0]!); // 点一下 → 停止追踪
    expect(state.trackedId).toBeNull();
    const after = ladder(['done', 'active']);
    expect(reconcileTracking(state, 'explore', after, 'q.2').trackedId).toBeNull();
  });

  it('手动点开一条已完成的任务回看 → 不会被自动续追顶走', () => {
    const done = quest('q.done', 'done');
    const manual: TrackingState = {
      phaseKey: 'prep',
      trackedId: 'q.done',
      manual: true,
      trackedActive: false,
    };
    const quests = [done, quest('q.next')];
    expect(reconcileTracking(manual, 'prep', quests, 'q.next').trackedId).toBe('q.done');
  });

  it('换幕那一帧同时完成 → 换幕优先，追新幕的自动目标（不把旧幕的下一条带过去）', () => {
    const before = ladder(['active', 'active']);
    const state = reconcileTracking(NO_TRACKING, 'explore', before, 'q.1');
    const after = ladder(['done', 'active']);
    expect(reconcileTracking(state, 'prep', after, 'q.2')).toEqual({
      phaseKey: 'prep',
      trackedId: 'q.2',
      manual: false,
      trackedActive: true,
    });
  });

  it('nextTrackableQuest 跳过已完成 / 不可追踪的，且只看后面', () => {
    const quests = [
      quest('q.1', 'done'),
      quest('q.2', 'active', null), // 不可追踪
      quest('q.3', 'active'),
      quest('q.4', 'active'),
    ];
    expect(nextTrackableQuest(quests, 'q.1')).toBe('q.3');
    expect(nextTrackableQuest(quests, 'q.3')).toBe('q.4');
    expect(nextTrackableQuest(quests, 'q.4')).toBeNull();
    expect(nextTrackableQuest(quests, 'q.none' as QuestId)).toBeNull();
  });
});

describe('寝室任务表', () => {
  const flags = (talkedZheng: boolean, phoneFound: boolean) => ({ talkedZheng, phoneFound });

  it('探索幕按进度只列「走过的 + 当前这条」', () => {
    expect(dormQuestRows('explore', flags(false, false))).toEqual([
      { id: CH01_QUEST_IDS.wake, status: 'active' },
    ]);
    expect(dormQuestRows('explore', flags(true, false))).toEqual([
      { id: CH01_QUEST_IDS.wake, status: 'done' },
      { id: CH01_QUEST_IDS.findPhone, status: 'active' },
    ]);
    expect(dormQuestRows('explore', flags(true, true)).map((row) => row.id)).toEqual([
      CH01_QUEST_IDS.wake,
      CH01_QUEST_IDS.findPhone,
      CH01_QUEST_IDS.listen,
    ]);
  });

  it('战后 / 准备 / 完成各多一条', () => {
    expect(dormQuestRows('after', flags(true, true)).at(-1)).toEqual({
      id: CH01_QUEST_IDS.after,
      status: 'active',
    });
    expect(dormQuestRows('after', flags(true, true)).map((row) => row.status)).toEqual([
      'done',
      'done',
      'done',
      'done',
      'active',
    ]);
    expect(dormQuestRows('prep', flags(true, true)).at(-1)).toEqual({
      id: CH01_QUEST_IDS.prepare,
      status: 'active',
    });
    expect(dormQuestRows('complete', flags(true, true)).at(-1)).toEqual({
      id: CH01_QUEST_IDS.complete,
      status: 'active',
    });
  });

  it('每一幕的列表都只含寝室任务表里的 id（没有写错前缀）', () => {
    for (const phase of CH01_PHASES) {
      for (const row of dormQuestRows(phase as Ch01Phase, flags(true, true))) {
        expect(DORM_QUESTS[row.id], `${phase} / ${row.id}`).toBeDefined();
      }
    }
  });

  it('目标点与房间数据同源：郑卿的床 (21,14)、书桌手机 (14,10)、小白是动态目标', () => {
    expect(DORM_QUESTS[CH01_QUEST_IDS.wake].targetTile).toEqual([21, 14]);
    expect(DORM_QUESTS[CH01_QUEST_IDS.findPhone].targetTile).toEqual([14, 10]);
    expect(DORM_QUESTS[CH01_QUEST_IDS.listen].targetActor).toBe('xiaobai');
    expect(DORM_QUESTS[CH01_QUEST_IDS.after].targetActor).toBe('xiaobai');
    expect(DORM_QUESTS[CH01_QUEST_IDS.prepare].targetActor).toBe('xiaobai');
    // 战斗与「本节完」没有可去的位置 → 追踪按钮置灰。
    expect(DORM_QUESTS[CH01_QUEST_IDS.survive].targetLabel).toBeNull();
    expect(DORM_QUESTS[CH01_QUEST_IDS.complete].targetLabel).toBeNull();
    const zheng = CH01_DORM_ROOM.interactables.find((item) => item.id === 'zheng');
    const phone = CH01_DORM_ROOM.interactables.find((item) => item.id === 'phone');
    expect(DORM_QUESTS[CH01_QUEST_IDS.wake].targetTile).toEqual(zheng?.at);
    expect(DORM_QUESTS[CH01_QUEST_IDS.findPhone].targetTile).toEqual(phone?.at);
  });
});

describe('御膳房任务表', () => {
  it('每一幕的列表都只含御膳房任务表里的 id', () => {
    for (const phase of KITCHEN_RUNTIME_PHASES) {
      for (const row of kitchenQuestRows(phase, kitchenState())) {
        expect(KITCHEN_QUESTS[row.id], `${phase} / ${row.id}`).toBeDefined();
      }
    }
  });

  it('按幕推进：探索 → 门 → 屏风 → 跟随 → 草堆 → 端菜 → 跟老麦 → 飞机', () => {
    expect(primaryOfKitchen('explore')).toBe(KITCHEN_QUEST_IDS.explore);
    expect(primaryOfKitchen('gate')).toBe(KITCHEN_QUEST_IDS.gate);
    expect(primaryOfKitchen('hide')).toBe(KITCHEN_QUEST_IDS.hide);
    expect(primaryOfKitchen('pair')).toBe(KITCHEN_QUEST_IDS.follow);
    expect(primaryOfKitchen('haystack')).toBe(KITCHEN_QUEST_IDS.hay);
    expect(primaryOfKitchen('return')).toBe(KITCHEN_QUEST_IDS.return);
    expect(primaryOfKitchen('follow')).toBe(KITCHEN_QUEST_IDS.followMai);
    expect(primaryOfKitchen('flight')).toBe(KITCHEN_QUEST_IDS.flight);
  });

  it('跟随段自动追的是队尾老肯，不是队首老麦（AGENTS §44）', () => {
    expect(kitchenDef(KITCHEN_QUEST_IDS.follow).targetActor).toBe('ken');
    expect(primaryOfKitchen('pair')).not.toBe(KITCHEN_QUEST_IDS.followMai);
  });

  it('躲进草堆 / 老肯起疑之后，「去干草堆」这条就算走完，不再自动指路', () => {
    expect(primaryOfKitchen('haystack', kitchenState({ hidden: 'hide.hay' }))).toBeNull();
    expect(primaryOfKitchen('haystack', kitchenState({ suspectStarted: true }))).toBeNull();
  });

  it('目标点：传膳门 (15,5)、案台 (11,40)、门前 (15,4)，屏风/草堆走地图 id', () => {
    expect(KITCHEN_QUESTS[KITCHEN_QUEST_IDS.explore].targetTile).toEqual([15, 5]);
    expect(KITCHEN_QUESTS[KITCHEN_QUEST_IDS.return].targetTile).toEqual([11, 40]);
    expect(KITCHEN_QUESTS[KITCHEN_QUEST_IDS.flight].targetTile).toEqual([15, 4]);
    expect(KITCHEN_QUESTS[KITCHEN_QUEST_IDS.hide].targetRef).toBe('hide.screen');
    expect(KITCHEN_QUESTS[KITCHEN_QUEST_IDS.gate].targetRef).toBe('hide.screen');
    expect(KITCHEN_QUESTS[KITCHEN_QUEST_IDS.hay].targetRef).toBe('hide.hay');
    // 与房间数据对拍：地图挪了位置，星标要自己跟上。
    const gate = CH01_KITCHEN_ROOM.interactables.find((item) => item.id === 'gate');
    const tray = CH01_KITCHEN_ROOM.interactables.find((item) => item.id === 'stove.tray');
    expect(KITCHEN_QUESTS[KITCHEN_QUEST_IDS.explore].targetTile).toEqual(gate?.at);
    expect(KITCHEN_QUESTS[KITCHEN_QUEST_IDS.return].targetTile).toEqual(tray?.at);
    expect(CH01_KITCHEN_ROOM.hides?.some((item) => item.id === 'hide.screen')).toBe(true);
    expect(CH01_KITCHEN_ROOM.hides?.some((item) => item.id === 'hide.hay')).toBe(true);
  });

  it('「被吐出梦域」「第二节 · 完」没有目标点', () => {
    expect(KITCHEN_QUESTS[KITCHEN_QUEST_IDS.expelled].targetLabel).toBeNull();
    expect(KITCHEN_QUESTS[KITCHEN_QUEST_IDS.done].targetLabel).toBeNull();
    expect(primaryOfKitchen('expelled')).toBeNull();
    expect(primaryOfKitchen('done')).toBeNull();
  });

  it('「剧情自动指路」与任务表在追踪幕给出同一答案', () => {
    // `pair` 幕不可能躲着（屏风后那一段是 `hide`）；`hidden/suspect` 只对草堆幕有意义。
    const cases = [
      { phase: 'pair' as const, hidden: null, suspectStarted: false },
      { phase: 'haystack' as const, hidden: null, suspectStarted: false },
      { phase: 'haystack' as const, hidden: 'hide.hay', suspectStarted: false },
      { phase: 'haystack' as const, hidden: null, suspectStarted: true },
    ];
    for (const { phase, hidden, suspectStarted } of cases) {
      const story = kitchenGuideTarget({ phase, hidden, suspectStarted, disguised: false });
      const expected =
        story === 'ken'
          ? KITCHEN_QUEST_IDS.follow
          : story === 'hay'
            ? KITCHEN_QUEST_IDS.hay
            : null;
      const rows = kitchenQuestRows(phase, { hidden, suspectStarted });
      const auto = primaryQuestId(
        rows.map((row) => questView(KITCHEN_QUESTS[row.id], row.status, null)),
      );
      expect(auto, `${phase} hidden=${String(hidden)} suspect=${suspectStarted}`).toBe(expected);
    }
  });
});

describe('任务系统 · 场景接线（源码级）', () => {
  const kitchen = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
  const kitchenAll = `${kitchen}\n${readFileSync('src/explore/explore-scene.ts', 'utf8')}`;
  const dorm = readFileSync('src/scenes/ch01-dorm-scene.ts', 'utf8');
  const hudKit = readFileSync('src/ui/hud-kit.ts', 'utf8');
  const panel = readFileSync('src/ui/quest-panel.ts', 'utf8');

  it('追踪标记只认「追踪中的任务」的 target（不再有第二条剧情指路）', () => {
    const from = kitchen.indexOf('private syncQuestMarkers()');
    const to = kitchen.indexOf('private syncQuestTracking(', from);
    const body = kitchen.slice(from, to);
    expect(body).toContain('trackedQuest(this.questViews, this.tracking.trackedId)');
    // 星标锚点由场景按「动态角色头顶 / 静态点上方」抬高，两态判定在纯函数里。
    expect(body).toContain('anchor: this.questStarAnchor(quest, point)');
    expect(body).toContain('markers.sync({');
    expect(body).toContain('this.questPanel?.open === true');
  });

  it('任务面板打开时世界早退（在 update 最前面）', () => {
    // 御膳房已迁到 ExploreScene：任务面板打开 → 基类 hardPaused()（含 questPanel），世界推进整体早退。
    const base = readFileSync('src/explore/explore-scene.ts', 'utf8');
    const hard = base.slice(base.indexOf('protected hardPaused(): boolean'), base.indexOf('private setSneak('));
    expect(hard).toContain('|| this.questPanel?.open === true');
    const update = base.slice(base.indexOf('override update(_time: number, delta: number): void {'), base.indexOf('// ------------------------------------------------------------------ 上下文回调'));
    expect(update.indexOf('if (this.hardPaused()) {')).toBeGreaterThan(-1);
    expect(update.indexOf('if (this.hardPaused()) {')).toBeLessThan(update.indexOf('this.updateMovement('));
    // 寝室同样：syncQuestMarkers 在 update 最前面。
    const dormUpdate = dorm.indexOf('override update(_time: number, delta: number): void {');
    const dormBody = dorm.slice(dormUpdate, dormUpdate + 900);
    expect(dormBody).toContain('this.syncQuestMarkers();');
    expect(dormBody).toContain('if (this.questPanel?.open === true)');
  });

  it('寝室与御膳房共用同一个追踪标记组件（屏内星标 + 屏外箭头）', () => {
    for (const source of [kitchenAll, dorm]) {
      expect(source).toContain('QuestMarkers');
      expect(source).toContain('new QuestMarkers(this, this.reduced)');
      // 两态标记由同一个组件画：星标世界层、箭头屏幕层。
      expect(source).not.toContain('GuideDisc');
      expect(source).not.toContain('guideDisc');
    }
  });

  it('脚下圆盘已整个退场：文件、字段、深度常量都不在了', () => {
    expect(existsSync('src/ui/guide-disc.ts')).toBe(false);
    for (const source of [kitchen, dorm]) {
      expect(source).not.toContain('LAYERS.guide');
    }
    const layers = readFileSync('src/render/layers.ts', 'utf8');
    expect(layers).not.toMatch(/^\s*guide:/m);
    // 新语义的两档：星标盖过迷雾、箭头是屏幕层。
    const marker = readFileSync('src/ui/quest-marker.ts', 'utf8');
    expect(marker).toContain('LAYERS.questMarker');
    expect(marker).toContain('SCREEN_LAYERS.questArrow');
    expect(marker).toContain('.setScrollFactor(0)');
  });

  it('星标是 Graphics 画的五角星，不新增图片素材', () => {
    const marker = readFileSync('src/ui/quest-marker.ts', 'utf8');
    expect(marker).toContain('function starPath(');
    expect(marker).toContain('AVM_THEME.colors.focusRing');
    expect(marker).toContain('AVM_THEME.colors.primary');
    expect(marker).not.toContain('add.image(');
    expect(marker).not.toContain('this.load.');
  });

  it('没有明确目标点的任务不会把标记点亮（面板按钮置灰）', () => {
    expect(panel).toContain('canTrackQuest(quest)');
    expect(panel).toContain('disabled: !canTrack');
    expect(panel).toContain('这条任务没有明确的目标点，不能追踪。');
  });

  it('面板动效走框架的 modal 转场（reduced-motion 自动静态），不手写 tween', () => {
    expect(panel).toContain('mvvm.modal.open(');
    expect(panel).not.toContain('tweens.add(');
    expect(panel).toContain('dismissible: true');
    // 御膳房相机会滚：弹窗必须钉在屏幕上。
    expect(panel).toContain('modal.widget.setScrollFactor(0)');
  });

  it('追踪中是天蓝发光，颜色取共享令牌（与出屏箭头同一份）', () => {
    expect(panel).toContain("from '../theme/track-colors'");
    expect(panel).toContain('glowColor: TRACK_SKY');
    expect(panel).toContain('Divider({ color: GOLD_LINE');
    // 金色分隔线只从主题取，不手写十六进制。
    expect(panel).toContain('AVM_THEME.colors.primary');
  });

  it('左上角目标区只有传了 onObjective 的场景才可点（金殿/战斗不传）', () => {
    expect(hudKit).toContain('model.onObjective');
    expect(hudKit).toContain("label: '任务'");
    expect(hudKit).toContain('objectiveClickable');
    for (const file of ['src/ui/palace-hud.ts', 'src/ui/battle-hud.ts']) {
      expect(readFileSync(file, 'utf8')).not.toContain('onObjective');
    }
  });

  it('任务状态不写存档：存档 schema 与保存字段里都没有 task/quest', () => {
    expect(readFileSync('src/app/save/schema.ts', 'utf8')).not.toMatch(/quest|task/i);
    const save = kitchen.slice(
      kitchen.indexOf('private saveToSlot('),
      kitchen.indexOf('private saveToSlot(') + 1200,
    );
    expect(save).not.toMatch(/quest/i);
  });
});

describe('C04 卷宗只消费已知进展', () => {
  const start = [quest('q.1')];
  const finish = [quest('q.1', 'done')];
  const next = [...finish, quest('q.2')];

  it('启动占位、演出和限时选项前的等待期不建立进展基线', () => {
    const scene = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
    const gate = scene.slice(scene.indexOf('private kitchenCanOpenQuests():'), scene.indexOf('protected override openQuests(): void {'));
    for (const flag of ["this.phase !== 'intro'", '!this.promptPending', '!this.beatLock', '!this.doorOpening']) {
      expect(gate).toContain(flag);
    }
    expect(scene).toContain('this.questFeedback?.sync(rows, ready,');
  });

  it('开场、读档、同幕角色移动、重进与失败不报完成', () => {
    expect(questProgress([], next)).toBeNull();
    expect(questProgress(start, [{ ...start[0]!, target: { x: 18, y: 99 } }])).toBeNull();
    expect(questProgress(next, start)).toBeNull();
    expect(questProgress(finish, start)).toBeNull();
    expect(questProgress(start, [quest('q.other')])).toBeNull();
    expect(kitchenQuestRows('failed', kitchenState())).toEqual([]);
  });

  it('完成、稍后更新、同步续接和剧情连跳分别只报本次变化', () => {
    expect(questProgress(start, finish)).toEqual({ completed: 'q.1' });
    expect(questProgress(finish, next)).toEqual({ current: 'q.2' });
    expect(questProgress(start, next)).toEqual({ completed: 'q.1', current: 'q.2' });
    expect(questProgress(start, [...finish, quest('q.2', 'done'), quest('q.3')]))
      .toEqual({ completed: 'q.1', current: 'q.3' });
  });

  it('主动停追换幕不点亮，手选新目标后恢复自动续追', () => {
    const initial = reconcileTracking(NO_TRACKING, 'explore', start, 'q.1');
    const off = withManualToggle(initial, start[0]!);
    const moved = reconcileTracking(off, 'gate', next, 'q.2');
    expect(moved.trackedId).toBeNull();
    const on = withManualToggle(moved, next[1]!);
    expect(reconcileTracking(on, 'hide', [...finish, quest('q.2', 'done'), quest('q.3')], 'q.3').trackedId)
      .toBe('q.3');
  });

  it('手选目标完成且暂时没有下一步，后续新目标出现仍续追', () => {
    const manual = withManualToggle(NO_TRACKING, start[0]!);
    const paused = reconcileTracking(manual, '', finish, null);
    expect(paused.trackedId).toBeNull();
    expect(reconcileTracking(paused, '', next, 'q.2').trackedId).toBe('q.2');
  });
});
