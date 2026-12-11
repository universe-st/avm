import { readFileSync } from 'node:fs';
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
  primaryQuestId,
  questBearing,
  questView,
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
 * 场景里那圈盘靠截图验收，但「哪条能追、追谁、换幕之后追哪条、手动停止算不算数」是规则，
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

  it('朝向是真的 atan2（正东 0 / 正南 π/2）', () => {
    expect(questBearing({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(0, 6);
    expect(questBearing({ x: 0, y: 0 }, { x: 0, y: 10 })).toBeCloseTo(Math.PI / 2, 6);
    expect(questBearing({ x: 0, y: 0 }, { x: -10, y: 0 })).toBeCloseTo(Math.PI, 6);
  });

  it('自动追随第一条「进行中且可追踪」的任务', () => {
    expect(primaryQuestId([quest('q.done', 'done'), quest('q.no', 'active', null), quest('q.x')]))
      .toBe('q.x');
    expect(primaryQuestId([quest('q.no', 'active', null)])).toBeNull();
  });

  it('换幕 → 回到自动追踪（哪怕上一幕是手动选的）', () => {
    const quests = [quest('q.a'), quest('q.b')];
    const manual: TrackingState = { phaseKey: 'explore', trackedId: 'q.b', manual: true };
    expect(reconcileTracking(manual, 'gate', quests, 'q.a')).toEqual({
      phaseKey: 'gate',
      trackedId: 'q.a',
      manual: false,
    });
  });

  it('同一幕里手动「停止追踪」不会被下一帧的自动追踪顶回来', () => {
    const quests = [quest('q.a')];
    let state = reconcileTracking(NO_TRACKING, 'explore', quests, 'q.a');
    expect(state.trackedId).toBe('q.a');
    state = withManualToggle(state, quests[0]!);
    expect(state).toEqual({ phaseKey: 'explore', trackedId: null, manual: true });
    expect(reconcileTracking(state, 'explore', quests, 'q.a').trackedId).toBeNull();
  });

  it('已完成后手动选的任务保持追踪；手动追的那条从列表消失则回自动', () => {
    const done = quest('q.done', 'done');
    const manual: TrackingState = { phaseKey: 'prep', trackedId: 'q.done', manual: true };
    expect(reconcileTracking(manual, 'prep', [done, quest('q.next')], 'q.next').trackedId)
      .toBe('q.done');
    expect(reconcileTracking(manual, 'prep', [quest('q.next')], 'q.next')).toEqual({
      phaseKey: 'prep',
      trackedId: 'q.next',
      manual: false,
    });
  });

  it('自动模式下跟着 autoId 走：目标变化就自动收回', () => {
    const state: TrackingState = { phaseKey: 'haystack', trackedId: 'q.hay', manual: false };
    expect(reconcileTracking(state, 'haystack', [], null)).toEqual({
      phaseKey: 'haystack',
      trackedId: null,
      manual: false,
    });
  });

  it('trackedQuest 取不到就是 null', () => {
    const quests = [quest('q.a')];
    expect(trackedQuest(quests, 'q.a')?.id).toBe('q.a');
    expect(trackedQuest(quests, null)).toBeNull();
    expect(trackedQuest(quests, 'q.none' as QuestId)).toBeNull();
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
    // 与房间数据对拍：地图挪了位置，指引盘要自己跟上。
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
  const kitchen = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');
  const dorm = readFileSync('src/scenes/ch01-dorm-scene.ts', 'utf8');
  const hudKit = readFileSync('src/ui/hud-kit.ts', 'utf8');
  const panel = readFileSync('src/ui/quest-panel.ts', 'utf8');

  it('指引盘只认「追踪中的任务」的 target（不再有第二条剧情指路）', () => {
    const from = kitchen.indexOf('private syncGuideDisc()');
    const to = kitchen.indexOf('private syncQuestTracking(', from);
    const body = kitchen.slice(from, to);
    expect(body).toContain('trackedQuest(this.questViews, this.tracking.trackedId)');
    expect(body).toContain('questBearing(player.position, point)');
    expect(body).toContain('this.questPanel?.open === true');
  });

  it('任务面板打开时世界早退（在 update 最前面）', () => {
    const from = kitchen.indexOf('override update(time: number, delta: number): void {');
    const body = kitchen.slice(from, kitchen.indexOf('protected content(): void {', from));
    expect(body).toContain('if (this.questPanel?.open === true)');
    expect(body.indexOf('this.questPanel?.open === true')).toBeLessThan(
      body.indexOf('this.updateMovement(dt)'),
    );
    // 寝室同样：syncQuestGuide 在 update 最前面。
    const dormUpdate = dorm.indexOf('override update(_time: number, delta: number): void {');
    const dormBody = dorm.slice(dormUpdate, dormUpdate + 900);
    expect(dormBody).toContain('this.syncQuestGuide();');
    expect(dormBody).toContain('if (this.questPanel?.open === true)');
  });

  it('寝室与御膳房共用同一个指引盘组件', () => {
    for (const source of [kitchen, dorm]) {
      expect(source).toContain("import { GuideDisc } from '../ui/guide-disc';");
      expect(source).toContain('new GuideDisc(this, this.reduced)');
    }
    expect(kitchen).not.toContain('KitchenGuideDisc');
  });

  it('没有明确目标点的任务不会把盘点亮（面板按钮置灰）', () => {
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

  it('追踪中是天蓝发光，颜色取共享令牌（与脚下盘同一份）', () => {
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