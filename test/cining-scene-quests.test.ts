import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { newCiningState } from '../src/app/cining-state';
import {
  ciningPuzzleStage,
  openCiningFlowerGate,
  raiseCiningBridge,
  unlockCiningBellGate,
  type CiningPuzzleState,
} from '../src/map/core/cining-puzzle';
import {
  CINING_QUEST_DEFS,
  CINING_QUEST_IDS,
  ciningQuestIdForStage,
  ciningQuestRows,
} from '../src/story/cining-puzzle';
import {
  NO_TRACKING,
  primaryQuestId,
  questView,
  reconcileTracking,
  trackedQuest,
  withManualToggle,
  type QuestView,
} from '../src/story/quests';

function state(): CiningPuzzleState {
  return newCiningState();
}

function unlockEast(s: CiningPuzzleState): void {
  s.hasKey = true;
  unlockCiningBellGate(s);
}

function viewsFor(s: CiningPuzzleState, known: ReadonlySet<string> = new Set()): QuestView[] {
  return ciningQuestRows(s).map((row) =>
    questView(CINING_QUEST_DEFS[row.id], row.status, known.has(row.id) ? { x: 1, y: 2 } : null),
  );
}

describe('慈宁宫目标阶段 · 两院顺序自由', () => {
  it('东院先开（铃门已开、东桥未升）先指东桥，升桥后再引去西线', () => {
    const s = state();
    expect(ciningPuzzleStage(s)).toBe('westDoor');
    unlockEast(s);
    expect(s.eastDoor).toBe(true);
    expect(ciningPuzzleStage(s)).toBe('eastBridge');
    raiseCiningBridge(s, 'east');
    expect(ciningPuzzleStage(s)).toBe('westDoor');
    openCiningFlowerGate(s, true);
    expect(ciningPuzzleStage(s)).toBe('westBridge');
    raiseCiningBridge(s, 'west');
    expect(ciningPuzzleStage(s)).toBe('lions');
  });

  it('只拿了钥匙但没开铃门，仍先指西门（不剧透东门已可开）', () => {
    const s = state();
    s.hasKey = true;
    expect(ciningPuzzleStage(s)).toBe('westDoor');
  });

  it('两扇门都开了但桥都没升：先升东桥，再升西桥，然后四狮', () => {
    const s = state();
    unlockEast(s);
    openCiningFlowerGate(s, true);
    expect(ciningPuzzleStage(s)).toBe('eastBridge');
    raiseCiningBridge(s, 'east');
    expect(ciningPuzzleStage(s)).toBe('westBridge');
    raiseCiningBridge(s, 'west');
    expect(ciningPuzzleStage(s)).toBe('lions');
  });

  it('西线先做：西门→西桥→东门→东桥→四狮→出口→完成，顺序不变', () => {
    const s = state();
    expect(ciningPuzzleStage(s)).toBe('westDoor');
    openCiningFlowerGate(s, true);
    expect(ciningPuzzleStage(s)).toBe('westBridge');
    raiseCiningBridge(s, 'west');
    expect(ciningPuzzleStage(s)).toBe('eastDoor');
    unlockEast(s);
    expect(ciningPuzzleStage(s)).toBe('eastBridge');
    raiseCiningBridge(s, 'east');
    expect(ciningPuzzleStage(s)).toBe('lions');
    s.lions = [1, 2, 3, 0];
    expect(ciningPuzzleStage(s)).toBe('exit');
    s.completed = true;
    expect(ciningPuzzleStage(s)).toBe('done');
  });
});

describe('慈宁宫任务表 · 只列已知步骤、不剧透雾外', () => {
  it('初始只有「照镜开西侧花门」一条进行中，后续机关/敌人一条都不列', () => {
    const rows = ciningQuestRows(state());
    expect(rows).toEqual([{ id: CINING_QUEST_IDS.westDoor, status: 'active' }]);
  });

  it('东院先开时任务顺序：铃门完成 → 东桥进行中 → 再引去西线', () => {
    const s = state();
    unlockEast(s);
    expect(ciningQuestRows(s)).toEqual([
      { id: CINING_QUEST_IDS.eastDoor, status: 'done' },
      { id: CINING_QUEST_IDS.eastBridge, status: 'active' },
    ]);
    raiseCiningBridge(s, 'east');
    expect(ciningQuestRows(s)).toEqual([
      { id: CINING_QUEST_IDS.eastDoor, status: 'done' },
      { id: CINING_QUEST_IDS.eastBridge, status: 'done' },
      { id: CINING_QUEST_IDS.westDoor, status: 'active' },
    ]);
    openCiningFlowerGate(s, true);
    const rows = ciningQuestRows(s);
    expect(rows.filter((row) => row.status === 'active')).toEqual([{ id: CINING_QUEST_IDS.westBridge, status: 'active' }]);
    expect(rows.find((row) => row.id === CINING_QUEST_IDS.westDoor)?.status).toBe('done');
    expect(rows.find((row) => row.id === CINING_QUEST_IDS.eastDoor)?.status).toBe('done');
    expect(rows.find((row) => row.id === CINING_QUEST_IDS.eastBridge)?.status).toBe('done');
  });

  it('西线先做：逐条完成、只追加当前一条', () => {
    const s = state();
    openCiningFlowerGate(s, true);
    expect(ciningQuestRows(s)).toEqual([
      { id: CINING_QUEST_IDS.westDoor, status: 'done' },
      { id: CINING_QUEST_IDS.westBridge, status: 'active' },
    ]);
    raiseCiningBridge(s, 'west');
    expect(ciningQuestRows(s).at(-1)).toEqual({ id: CINING_QUEST_IDS.eastDoor, status: 'active' });
  });

  it('四狮对齐后出口成为当前条；完成状态追加无目标的 done 条', () => {
    const s = state();
    unlockEast(s);
    raiseCiningBridge(s, 'east');
    openCiningFlowerGate(s, true);
    raiseCiningBridge(s, 'west');
    s.lions = [1, 2, 3, 0];
    expect(ciningQuestRows(s).at(-1)).toEqual({ id: CINING_QUEST_IDS.exit, status: 'active' });
    expect(ciningQuestRows(s).find((row) => row.id === CINING_QUEST_IDS.lions)?.status).toBe('done');
    s.completed = true;
    const done = ciningQuestRows(s);
    expect(done).toHaveLength(7);
    expect(done.at(-1)).toEqual({ id: CINING_QUEST_IDS.done, status: 'active' });
    expect(done.filter((row) => row.status === 'done')).toHaveLength(6);
  });

  it('任务文案不点名未发现的敌人；只有完成条不可追踪', () => {
    const defs = Object.values(CINING_QUEST_DEFS);
    for (const def of defs) {
      expect(def.detail).not.toMatch(/掌花太监|持钥金吾卫|金吾卫|太监|幻影/);
      expect(def.title).not.toMatch(/掌花太监|持钥金吾卫|金吾卫|太监|幻影/);
    }
    expect(CINING_QUEST_DEFS[CINING_QUEST_IDS.done].targetLabel).toBeNull();
    for (const def of defs) {
      if (def.id !== CINING_QUEST_IDS.done) expect(def.targetRef).toBeTruthy();
    }
    expect(ciningQuestIdForStage('eastBridge')).toBe(CINING_QUEST_IDS.eastBridge);
    expect(ciningQuestIdForStage('done')).toBe(CINING_QUEST_IDS.done);
  });
});

describe('慈宁宫任务追踪 · 默认追踪 / 可停追 / 可续追 / 完成自动续追', () => {
  it('已知目标默认追踪：进入场景自动追当前进行中的那条，目标坐标只在已知时给出', () => {
    const s = state();
    const rows = viewsFor(s);
    const autoId = primaryQuestId(rows);
    expect(autoId).toBe(CINING_QUEST_IDS.westDoor);
    const tracking = reconcileTracking(NO_TRACKING, 'cining', rows, autoId);
    expect(tracking.trackedId).toBe(CINING_QUEST_IDS.westDoor);
    expect(tracking.manual).toBe(false);
    // 目标未知（雾外）→ quest.target 为 null，星标不画、坐标不外泄
    expect(trackedQuest(rows, tracking.trackedId)?.target).toBeNull();
    const known = viewsFor(s, new Set([CINING_QUEST_IDS.westDoor]));
    expect(trackedQuest(known, tracking.trackedId)?.target).toEqual({ x: 1, y: 2 });
  });

  it('东院先开时默认追踪东桥；东桥升完自动续追西线（不退回已完成项）', () => {
    const s = state();
    unlockEast(s);
    let rows = viewsFor(s);
    let tracking = reconcileTracking(NO_TRACKING, 'cining', rows, primaryQuestId(rows));
    expect(tracking.trackedId).toBe(CINING_QUEST_IDS.eastBridge);
    raiseCiningBridge(s, 'east');
    rows = viewsFor(s);
    tracking = reconcileTracking(tracking, 'cining', rows, primaryQuestId(rows));
    expect(tracking.trackedId).toBe(CINING_QUEST_IDS.westDoor);
    expect(tracking.manual).toBe(false);
  });

  it('停止追踪一直生效（自动追踪不会把它重新点亮）；再点一次恢复追踪', () => {
    const s = state();
    const rows = viewsFor(s);
    let tracking = reconcileTracking(NO_TRACKING, 'cining', rows, primaryQuestId(rows));
    const westDoor = rows.find((row) => row.id === CINING_QUEST_IDS.westDoor)!;
    tracking = withManualToggle(tracking, westDoor);
    expect(tracking.trackedId).toBeNull();
    expect(tracking.manual).toBe(true);
    // 多帧 / 状态推进后仍保持停止
    for (let i = 0; i < 3; i += 1) {
      tracking = reconcileTracking(tracking, 'cining', viewsFor(s), primaryQuestId(viewsFor(s)));
      expect(tracking.trackedId).toBeNull();
    }
    // 再点亮：恢复追踪同一条
    tracking = withManualToggle(tracking, westDoor);
    expect(tracking.trackedId).toBe(CINING_QUEST_IDS.westDoor);
    expect(tracking.manual).toBe(true);
    expect(trackedQuest(rows, tracking.trackedId)?.id).toBe(CINING_QUEST_IDS.westDoor);
  });

  it('手动追踪的那条完成后仍自动续追下一条', () => {
    const s = state();
    unlockEast(s);
    let rows = viewsFor(s);
    let tracking = reconcileTracking(NO_TRACKING, 'cining', rows, primaryQuestId(rows));
    const eastBridge = rows.find((row) => row.id === CINING_QUEST_IDS.eastBridge)!;
    // 手动停止再手动点亮东桥
    tracking = withManualToggle(tracking, eastBridge);
    tracking = withManualToggle(tracking, eastBridge);
    expect(tracking.manual).toBe(true);
    expect(tracking.trackedId).toBe(CINING_QUEST_IDS.eastBridge);
    raiseCiningBridge(s, 'east');
    rows = viewsFor(s);
    tracking = reconcileTracking(tracking, 'cining', rows, primaryQuestId(rows));
    expect(tracking.trackedId).toBe(CINING_QUEST_IDS.westDoor);
  });

  it('重进场景（重新从 NO_TRACKING 收敛）恢复默认追踪', () => {
    const rows = viewsFor(state());
    const tracking = reconcileTracking(NO_TRACKING, 'cining', rows, primaryQuestId(rows));
    expect(tracking.trackedId).toBe(CINING_QUEST_IDS.westDoor);
    expect(tracking.manual).toBe(false);
  });
});

describe('慈宁宫任务接线 · 源码护栏', () => {
  const SCENE_ONLY = readFileSync(resolve(process.cwd(), 'src/scenes/ch01-cining-scene.ts'), 'utf8');
  const BASE = readFileSync(resolve(process.cwd(), 'src/explore/explore-scene.ts'), 'utf8');
  const SCENE = `${SCENE_ONLY}\n${BASE}`;
  const HUD = readFileSync(resolve(process.cwd(), 'src/ui/explore-hud.ts'), 'utf8');
  const PUZZLES = readFileSync(resolve(process.cwd(), 'src/world/cining-puzzles.ts'), 'utf8');

  it('顶部目标区可点开任务面板（onObjective / questSummary / objectiveClickable）', () => {
    expect(HUD).toContain('onObjective: model.onQuests');
    expect(HUD).toContain('questSummary: model.questSummary');
    expect(HUD).toContain('objectiveClickable: model.questsAvailable');
    expect(SCENE).toMatch(/onQuests: \(\) => this\.openQuests\(\)/);
    expect(SCENE).toMatch(/openQuestPanel\(this\.mvvm, \{/);
  });

  it('面板追踪切换走 withManualToggle，每帧 reconcileTracking + primaryQuestId 默认追踪', () => {
    expect(SCENE).toMatch(/this\.tracking = reconcileTracking\(this\.tracking, this\.mapId, views, autoId\)/);
    expect(SCENE_ONLY).toContain("return 'cining';");
    expect(SCENE).toMatch(/const autoId = primaryQuestId\(views\)/);
    const open = SCENE.slice(SCENE.indexOf('  protected openQuests(): void {'), SCENE.indexOf('  // ------------------------------------------------------------------ 输入安装'));
    expect(open).toMatch(/onToggleTrack: \(id\) => \{/);
    expect(open).toMatch(/this\.tracking = withManualToggle\(this\.tracking, quest\)/);
    expect(open).toMatch(/questPanel = null/);
  });

  it('星标只指向追踪中的已知目标（quest.target 为 null 时隐藏）', () => {
    const markers = SCENE.slice(SCENE.indexOf('  protected syncMarkersAndBar('), SCENE.indexOf('  protected syncExposureBar(): void {'));
    expect(markers).toMatch(/const marker = trackedQuest\(this\.questViews, this\.tracking\.trackedId\)\?\.target \?\? null/);
    expect(markers).toMatch(/else \{\s*this\.questMarkers\?\.hide\(\);/);
    // 不再用临时断言读旧 marker 方法
    expect(SCENE).not.toMatch(/puzzles as unknown as \{ marker/);
  });

  it('每帧只构建一次任务视图：顶部 syncQuests 后，两处 syncMarkersAndBar 复用同一份', () => {
    const update = SCENE.slice(
      SCENE.indexOf('  override update(_time: number, delta: number): void {'),
      SCENE.indexOf('  // ------------------------------------------------------------------ 上下文回调'),
    );
    expect(update.match(/this\.syncQuests\(\)/g) ?? []).toHaveLength(1);
    expect(update.match(/this\.syncMarkersAndBar\(false\)/g) ?? []).toHaveLength(2);
    expect(update).not.toContain('this.syncMarkersAndBar();');
    const markers = SCENE.slice(
      SCENE.indexOf('  protected syncMarkersAndBar('),
      SCENE.indexOf('  protected syncExposureBar(): void {'),
    );
    expect(markers).toContain('if (syncQuests) this.syncQuests();');
  });

  it('任务面板打开期间世界/控件冻结且不可重复打开；SHUTDOWN 关面板', () => {
    const hard = SCENE.slice(SCENE.indexOf('  protected hardPaused(): boolean {'), SCENE.indexOf('  // ------------------------------------------------------------------ 移动 / 视野'));
    expect(hard).toMatch(/this\.questPanel\?\.open === true/);
    expect(SCENE).toMatch(/this\.questPanel\?\.close\('scene'\)/);
    const open = SCENE.slice(SCENE.indexOf('  protected openQuests(): void {'), SCENE.indexOf('  // ------------------------------------------------------------------ 输入安装'));
    expect(open).toMatch(/if \(!this\.canOpenQuests\(\)\) return;/);
  });

  it('目标可见性：questTarget 只在目标格已知（自身或四邻）时返回坐标；不读雾外', () => {
    expect(PUZZLES).toMatch(/questTarget\(id: CiningQuestId\): MapPoint \| null/);
    expect(PUZZLES).toMatch(/if \(!tile \|\| !this\.isTargetKnown\(tile\)\) return null;/);
    expect(PUZZLES).toMatch(/neighbors\.some\(\(entry\) => this\.isTileKnown\(entry\)\)/);
    expect(PUZZLES).toMatch(/questView\(CINING_QUEST_DEFS\[row\.id\], row\.status, this\.questTarget\(row\.id\)\)/);
  });

  it('C1 数据强类型直连：无 mapData as unknown / readTile / 旧缩略图兜底', () => {
    expect(SCENE).not.toMatch(/CiningMapData/);
    expect(SCENE).not.toMatch(/readTile\(/);
    expect(SCENE).toMatch(/ciningPuzzleLayoutFromPoints\(CINING_POINTS, CINING_GATES, CINING_WATERWORKS\)/);
    expect(SCENE_ONLY).toMatch(/return ciningRoom\(this\.state\)/);
    const saveModel = readFileSync(resolve(process.cwd(), 'src/ui/save-slot-model.ts'), 'utf8');
    expect(saveModel).not.toMatch(/saveThumbKey|ch01Kitchen/);
    const openMap = SCENE.slice(SCENE.indexOf('  private openMap(): void {'), SCENE.indexOf('  protected override openMapForDebug(): void {'));
    expect(openMap).not.toMatch(/chests\?\.action\(\) !== undefined/);
    expect(openMap).toMatch(/if \(this\.mapOpen \|\| this\.hardPaused\(\) \|\| this\.enemies\?\.busy === true\) return;/);
  });
});
