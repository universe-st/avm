import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CINING_KITCHEN_DOOR_TILE,
  CINING_KITCHEN_RETURN_RADIUS_TILES,
  KITCHEN_FROM_CINING_FACING,
  KITCHEN_FROM_CINING_TILE,
  KITCHEN_POSTGAME_CHECKPOINT,
  KITCHEN_POSTGAME_FLAG,
  ciningKitchenDoorReachable,
  isKitchenPostgameFlags,
  isKitchenReturnPayload,
} from '../src/map/core/cining-kitchen-door';
import {
  CINING_CHESTS,
  CINING_POINTS,
  CINING_ROOM,
  CINING_ROOM_ASCII,
} from '../src/map/rooms/ch01-cining';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { isWalkableTile, tileCenter } from '../src/map/core/room';
import { CINING_RETURN_KITCHEN_LABEL, KITCHEN_RETURN_CINING_LABEL } from '../src/story/cining-kitchen-return';
import { KITCHEN_INTERACTABLE_PROMPTS, KITCHEN_OBJECTIVES } from '../src/story/ch01-kitchen';
import { CINING_PUZZLE_ACTION_LABELS } from '../src/story/cining-puzzle';
import { continueDestination } from '../src/app/progress';
import {
  SAVE_SCENES,
  createSaveData,
  parseSave,
  serializeSave,
} from '../src/app/save/schema';
import { evaluateSaveAvailability } from '../src/app/save/save-availability';
import { starterRun } from '../src/rpg/run-state';

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), 'utf8');
const ciningScene = `${read('src/scenes/ch01-cining-scene.ts')}\n${read('src/explore/explore-scene.ts')}`;
const kitchenScene = (read('src/scenes/ch01-kitchen-scene.ts') + '\n' + read('src/explore/features/kitchen/kitchen-core.ts').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const tutorialSteps = read('src/explore/features/kitchen/tutorial-steps.ts');

/** 取一段源码（从 start 到 end 第一次出现）。 */
function block(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  expect(from, `找不到起点：${start}`).toBeGreaterThanOrEqual(0);
  const to = source.indexOf(end, from + start.length);
  expect(to, `找不到终点：${end}`).toBeGreaterThan(from);
  return source.slice(from, to);
}

describe('邮件 uid=266 · 慈宁宫南门洞真值（截图定位 [24,70]）', () => {
  it('门洞中央格 = CINING_ROOM.spawn = CINING_POINTS.kitchenReturn = ASCII 唯一的 P', () => {
    expect(CINING_KITCHEN_DOOR_TILE).toEqual([24, 70]);
    expect(CINING_ROOM.spawn).toEqual({ at: [24, 70], facing: 'up' });
    expect(CINING_POINTS.kitchenReturn).toEqual([24, 70]);
    expect(CINING_ROOM_ASCII[70]![24]).toBe('P');
    expect(CINING_ROOM_ASCII.join('').replace(/[^P]/g, '')).toHaveLength(1);
    // 门洞是南墙上的三格开口（cols 23–25 × row 70），row 71 是南墙。
    expect(CINING_ROOM_ASCII[70]!.slice(23, 26)).toBe('.P.');
    expect(CINING_ROOM_ASCII[71]![24]).toBe('#');
    expect(CINING_ROOM_ASCII[69]!.slice(23, 26)).toBe('...');
    expect(isWalkableTile(CINING_ROOM, 24, 70)).toBe(true);
    // 旧出生点 [24,66] 仍是可走石面（只是不再是 P）。
    expect(CINING_ROOM_ASCII[66]![24]).toBe('.');
  });

  it('进入慈宁宫的全部「无存档落点」入口都落到 room.spawn：御膳房正式完成 / 继续游戏 / 预览无 spot', () => {
    // 御膳房正式完成 → ch01Cining { resume: 'explore' }；两个检查点继续也进同一个模块。
    expect(continueDestination('kitchen.done')).toEqual({ module: 'ch01Cining', data: { resume: 'explore' } });
    expect(continueDestination('cining.explore')).toEqual({ module: 'ch01Cining', data: { resume: 'explore' } });
    // 慈宁宫场景：新进/继续（无 restore、无 returnData、预览无 spot）都读 room.spawn.at。
    const spawnTile = block(ciningScene, 'protected spawnTile(): readonly [number, number] {', '  /** 从 (col,row) 出发 BFS');
    expect(spawnTile).toContain('return this.room.spawn.at;');
    const entry = block(ciningScene, 'protected override applyEntryPosition(): void {', 'protected override resolvePreviewSpot(');
    expect(entry).toContain('else if (this.preview && this.previewSpot)');
    expect(entry).toContain('const spawnPos = tileCenter(this.room, this.room.spawn.at[0], this.room.spawn.at[1]);');
    // 被梦域吐出去回到「本次进入落点」（邮件 uid=286：不再固定 room.spawn，读档/返场落点不同）。
    const expel = block(ciningScene, 'protected handleExpel(): void {', '// ------------------------------------------------------------------ 引导对话');
    expect(expel).toContain('const anchor = this.entryAnchor');
    expect(expel).toContain('exploreEntryAnchorTarget(anchor)');
    expect(expel).toContain('回到进入此地时的位置。');
    expect(ciningScene).toContain('this.entryAnchor = captureExploreEntryAnchor(');
    // 读档（restore）与战斗返场（returnData 的遇敌点）仍按各自保存的坐标落点，不被新出生点覆盖。
    expect(entry).toContain('const plan = resolvePlayerRestore(this.room, KITCHEN_PLAYER_FOOT, this.restore.player);');
    expect(entry).toContain('const point = ret.point;');
  });

  it('「返回御膳房」半径 1.5 格：门洞六格可交互，再远一格不行，坏坐标拒绝', () => {
    const door = tileCenter(CINING_ROOM, 24, 70);
    const tileSize = CINING_ROOM.tileSize;
    expect(CINING_KITCHEN_RETURN_RADIUS_TILES).toBe(1.5);
    for (const [c, r] of [[23, 69], [24, 69], [25, 69], [23, 70], [24, 70], [25, 70]] as const) {
      expect(isWalkableTile(CINING_ROOM, c, r), `${c},${r} 可站`).toBe(true);
      expect(ciningKitchenDoorReachable(tileCenter(CINING_ROOM, c, r), door, tileSize), `${c},${r} 在半径内`).toBe(true);
    }
    // 再远一格（离门洞中心 2 格）就够不着。
    for (const [c, r] of [[24, 68], [22, 70], [26, 70], [24, 69 - 2]] as const) {
      expect(ciningKitchenDoorReachable(tileCenter(CINING_ROOM, c, r), door, tileSize), `${c},${r} 在半径外`).toBe(false);
    }
    expect(ciningKitchenDoorReachable({ x: Number.NaN, y: door.y }, door, tileSize)).toBe(false);
    expect(ciningKitchenDoorReachable(door, door, 0)).toBe(false);
  });

  it('返回门不与任何机关 / 宝箱 / 狮座 / 坤宁宫出口争同一格或同一交互半径', () => {
    const door = tileCenter(CINING_ROOM, 24, 70);
    const reach = CINING_ROOM.tileSize * CINING_KITCHEN_RETURN_RADIUS_TILES;
    // 坤宁宫出口逻辑原样保留：exit = [28,5]、动作名仍是「查看去向」。
    expect(CINING_POINTS.exit).toEqual([28, 5]);
    expect(CINING_PUZZLE_ACTION_LABELS.exit).toBe('查看去向');
    for (const key of ['mirror', 'echo', 'lock', 'westBridge', 'eastBridge', 'northGate', 'exit', 'keyFallback'] as const) {
      const [c, r] = CINING_POINTS[key];
      expect(ciningKitchenDoorReachable(tileCenter(CINING_ROOM, c, r), door, CINING_ROOM.tileSize), `${key} 不与返程门重叠`).toBe(false);
    }
    for (const chest of CINING_CHESTS) {
      expect(ciningKitchenDoorReachable(tileCenter(CINING_ROOM, chest.at[0], chest.at[1]), door, CINING_ROOM.tileSize), `${chest.id} 不与返程门重叠`).toBe(false);
    }
    for (const [c, r] of CINING_POINTS.lions) {
      expect(Math.hypot(tileCenter(CINING_ROOM, c, r).x - door.x, tileCenter(CINING_ROOM, c, r).y - door.y)).toBeGreaterThan(reach);
    }
  });

  it('文案唯一真值：两个动作名都是 5 字，御膳房完成态目标与慈宁宫同一句式', () => {
    expect(CINING_RETURN_KITCHEN_LABEL).toBe('返回御膳房');
    expect(KITCHEN_RETURN_CINING_LABEL).toBe('前往慈宁宫');
    expect(CINING_RETURN_KITCHEN_LABEL).toHaveLength(5);
    expect(KITCHEN_RETURN_CINING_LABEL).toHaveLength(5);
    // 不覆盖原提示：普通御膳房探索仍是「查看传膳门」。
    expect(KITCHEN_INTERACTABLE_PROMPTS.gate).toBe('查看传膳门');
    expect(KITCHEN_OBJECTIVES.postgame).toBe('御膳房已探索完成，仍可回走');
    expect(KITCHEN_OBJECTIVES.explore).toBe('摸清御膳房，找到通往前殿的路');
  });
});

describe('邮件 uid=266 · 慈宁宫场景交互接线', () => {
  it('pickAction 按契约顺序把返程门排在最后，并转调唯一真值 ciningKitchenDoorReachable', () => {
    const pick = block(ciningScene, 'protected override pickAction()', 'protected updateNear(): void {');
    const puzzle = pick.indexOf("this.puzzles?.action()");
    const pickup = pick.indexOf("this.enemies?.pickup()");
    const chest = pick.indexOf("this.chests?.action()");
    const door = pick.indexOf('const kitchenReturn = this.kitchenReturnAction();');
    expect(puzzle).toBeGreaterThanOrEqual(0);
    expect(pickup).toBeGreaterThan(puzzle);
    expect(chest).toBeGreaterThan(pickup);
    expect(door).toBeGreaterThan(chest);
    expect(pick).toContain("if (kitchenReturn) return { action: kitchenReturn, source: 'return' };");

    const action = block(ciningScene, 'private kitchenReturnAction()', 'protected override pickAction()');
    expect(action).toContain('const [col, row] = CINING_POINTS.kitchenReturn;');
    expect(action).toContain('ciningKitchenDoorReachable(this.player.position, door, this.room.tileSize)');
    expect(action).toContain('label: CINING_RETURN_KITCHEN_LABEL');
    expect(action).toContain('run: () => this.leaveToKitchen()');
  });

  it('leaveToKitchen：先落盘本区状态，再走 enterModule；预览带 preview:true 不写盘', () => {
    const leave = block(ciningScene, 'private leaveToKitchen(): void {', 'protected updateNear(): void {');
    expect(leave).toContain('this.commitStateNow();');
    expect(leave).toContain("const payload = this.preview ? { fromCining: true, preview: true } : { fromCining: true };");
    expect(leave).toContain("void enterModule(this, 'ch01Kitchen', payload)");
    // 转场期间用 expelling 冻结世界，失败恢复。
    expect(leave).toContain('this.expelling = true;');
    expect(leave).toContain('this.expelling = false;');
  });

  it('底部交互按钮文案走 interactHint（桌面 [E] / 触屏只动作名），HUD 金圈挂在门洞锚点', () => {
    const near = block(ciningScene, 'protected updateNear(): void {', 'protected interact(): void {');
    expect(near).toContain("this.interactLabel.value = interactHint(this.currentAction.label);");
    expect(near).toContain('this.interactAvailable.value = true;');
    const markers = block(ciningScene, 'protected syncMarkersAndBar(', 'protected syncExposureBar(): void {');
    expect(markers).toContain('this.highlightRing.setPosition(action.at.x, action.at.y).setVisible(true);');
  });

  it('调试快照暴露门洞格与是否可交互（验收只读）', () => {
    expect(ciningScene).toContain('kitchenReturn: {');
    expect(ciningScene).toContain('reachable: player !== null && kitchenDoor !== null');
  });
});

describe('邮件 uid=266 · 御膳房通关回传膳门态（形式/预览/存档）', () => {
  it('御膳房落点 [15,6] 朝下：可站，且在传膳门交互半径内（推门即「前往慈宁宫」）', () => {
    expect(KITCHEN_FROM_CINING_TILE).toEqual([15, 6]);
    expect(KITCHEN_FROM_CINING_FACING).toBe('down');
    expect(isWalkableTile(CH01_KITCHEN_ROOM, 15, 6)).toBe(true);
    const gate = CH01_KITCHEN_ROOM.interactables.find((item) => item.id === 'gate');
    expect(gate?.at).toEqual([15, 5]);
    const gatePos = tileCenter(CH01_KITCHEN_ROOM, 15, 5);
    const land = tileCenter(CH01_KITCHEN_ROOM, 15, 6);
    expect(Math.hypot(land.x - gatePos.x, land.y - gatePos.y)).toBeLessThanOrEqual(gate?.radius ?? 0);
  });

  it('载荷与存档标记守卫（纯函数）', () => {
    expect(isKitchenReturnPayload({ fromCining: true })).toBe(true);
    expect(isKitchenReturnPayload({ fromCining: true, preview: true })).toBe(true);
    expect(isKitchenReturnPayload({ fromCining: false })).toBe(false);
    expect(isKitchenReturnPayload({ resume: 'explore' })).toBe(false);
    expect(isKitchenReturnPayload(null)).toBe(false);
    expect(isKitchenPostgameFlags({ [KITCHEN_POSTGAME_FLAG]: true })).toBe(true);
    expect(isKitchenPostgameFlags({ 'kitchen.cleared': 'patrol.west' })).toBe(false);
    expect(isKitchenPostgameFlags({})).toBe(false);
    expect(isKitchenPostgameFlags(undefined)).toBe(false);
  });

  it('御膳房场景：init 认 fromCining 与通关态存档；resetState 不清 postgame', () => {
    const init = block(kitchenScene, 'override init(data: unknown): void {', 'protected override get mapId()');
    expect(init).toContain('this.postgame = false;');
    expect(init).toContain('if (isKitchenReturnPayload(data)) {');
    expect(init).toContain('this.postgame = true;');
    expect(init).toContain('if (data.preview === true) this.preview = true;');
    expect(init).toContain('if (this.restore && isKitchenPostgameFlags(this.restore.flags)) this.postgame = true;');
    // 通关态下的战斗返场 / 重开：retry payload 也认 postgame。
    expect(init).toContain('if (data.postgame === true) this.postgame = true;');
    // 通关态读档不复活旧清怪记录（全员在场，不变成无敌人）。
    expect(init).toContain("const carried = this.postgame ? undefined : this.restore?.flags['kitchen.cleared'];");
    // resetState 不碰 postgame（init 独有，见 AGENTS §27）。
    const reset = block(kitchenScene, 'private resetState(): void {', 'protected override createWorldModules(): void {');
    expect(reset).not.toContain('this.postgame =');
    // 通关后返回不清厨房探索记忆。
    expect(init).toContain('if (!this.retried && !this.restore && !this.postgame) clearFogMemory(CH01_KITCHEN_ROOM.id);');
  });

  it('通关态修正：巡逻/站桩敌人照常生成、返场宽限、落点 [15,6]、不写 saveProgress、无教学/任务、躲藏照常可用', () => {
    const world = block(kitchenScene, 'protected override createWorldModules(): void {', 'private resolveSpawnAt()');
    // 用户修正：返回后巡逻敌人要刷新——不再按 postgame 清空敌人，按正常探索态配置生成。
    expect(world).toContain('this.enemies = this.room.patrols');
    expect(world).toContain('.filter((def) => !this.clearedEnemies.has(def.id))');
    expect(world).not.toContain('this.postgame || !this.room.patrols');
    const spawnAt = block(kitchenScene, 'private resolveSpawnAt()', 'private beginHidePreview()');
    expect(spawnAt).toContain('if (this.postgame) return KITCHEN_FROM_CINING_TILE;');
    const start = block(kitchenScene, 'private startFromPhase(): void {', 'private beginIntro(): void {');
    expect(start.indexOf('if (this.postgame) {')).toBeGreaterThanOrEqual(0);
    expect(start.indexOf('if (this.postgame) {')).toBeLessThan(start.indexOf('if (this.restore) {'));
    expect(start.indexOf('if (this.postgame) {')).toBeLessThan(start.indexOf('if (this.preview) {'));
    // 通关态的战斗返场继续留在 postgame（保留 cleared、回遇敌点、不落普通探索分支）。
    expect(start).toContain('if (this.retried) {');
    const begin = block(kitchenScene, 'private beginPostgame(): void {', 'private returnToCining(): void {');
    expect(begin).not.toContain('saveProgress');
    expect(begin).toContain("this.phase = 'explore';");
    expect(begin).toContain('this.objective.value = KITCHEN_OBJECTIVES.postgame;');
    expect(begin).toContain('this.gateOpen = true;');
    // 返场宽限（与战斗返回同一套 2.5s 不涨警觉）。
    expect(begin).toContain('this.gazeGraceUntil = this.time.now + REENTRY_GRACE_MS;');
    expect(begin).toContain('this.exposure = initialExposure();');
    expect(begin).toContain('this.revealAround(KITCHEN_FROM_CINING_TILE[0], KITCHEN_FROM_CINING_TILE[1], 3);');
    expect(begin).toContain('this.updateCones(100);');
    // 教学 / 任务面板 / 指路星标在通关态全部关闭。
    // 教学选择已抽到 tutorial-steps 能力：同一组闸门（提示开关 / postgame / 非 explore 一律不弹）。
    expect(tutorialSteps).toContain('!this.edges.hintsEnabled()');
    expect(tutorialSteps).toContain('this.edges.postgame()');
    expect(tutorialSteps).toContain("this.edges.phase() !== 'explore'");
    expect(kitchenScene).toContain('hintsEnabled: () => settings.dormHints');
    expect(kitchenScene).toContain('postgame: () => this.postgame');
    expect(kitchenScene).toContain('if (this.postgame) return [];');
    const canOpen = block(kitchenScene, 'private kitchenCanOpenQuests(): boolean {', 'protected override openQuests(): void {');
    expect(canOpen).toContain('!this.postgame &&');
    // 躲藏点恢复为正常探索逻辑（不再被 postgame 关掉）。
    const near = block(kitchenScene, 'protected override updateNear(): void {', 'private syncHideMarker(');
    expect(near).toContain("const hide = this.phase === 'return' ? null : this.findNearHide();");
    expect(near).not.toContain("return' || this.postgame");
    const interact = block(kitchenScene, 'protected override interact(): void {', 'private findNearChest()');
    expect(interact).toContain("const hide = this.phase === 'return' ? null : this.findNearHide();");
    expect(interact).not.toContain("return' || this.postgame");
    // 潜行/偷袭/被追进战等恢复正常探索玩法：攻击目标选择/背刺结算/进战入口均未被 postgame 拦截。
    const attackTarget = block(kitchenScene, 'private findAttackTarget(): KitchenEnemy | null {', 'private kitchenSaveAvailability(): SaveAvailability {');
    expect(attackTarget).toContain("if (this.phase !== 'explore') return null;");
    expect(attackTarget).not.toContain('this.postgame');
    const onAttack = block(kitchenScene, 'private onAttack(): void {', 'private removeClearedEnemy(');
    expect(onAttack).not.toContain('this.postgame');
    expect(onAttack).toContain('this.beginEncounter({');
  });

  it('通关态战斗往返：进战载荷带 postgame（预览另带 allowReturn），战斗不写 kitchen.explore，返场仍回 postgame', () => {
    const payload = block(kitchenScene, 'private buildBattlePayload(', 'protected override createBattleLaunch(');
    expect(payload).toContain('...(this.postgame ? { postgame: true, ...(this.preview ? { allowReturn: true } : {}) } : {}),');
    const battle = read('src/scenes/battle-ch01-scene.ts');
    expect(battle).toContain('readonly postgame?: boolean;');
    expect(battle).toContain('this.launchPostgame = launch?.postgame === true;');
    // 结算不覆盖检查点（通关态故事进度仍在慈宁宫）。
    expect(battle).toContain("if (!this.launchPostgame) saveProgress('kitchen.explore', { preview: this.preview, kitchenRecap: this.kitchenRecap });");
    // 返场载荷把 postgame 带回御膳房。
    const ret = block(battle, "if (this.launchReturnTo === 'kitchen' || this.isKitchen) {", 'void enterModule(this, \'ch01Dorm\'');
    expect(ret).toContain('...(this.launchPostgame ? { postgame: true } : {}),');
    // 失败重开也保留 postgame。
    const fail = block(kitchenScene, 'private fail(cause: KitchenFailure, checkpoint: KitchenCheckpoint): void {', 'private clearActionHud(): void {');
    expect(fail).toContain('...(this.postgame ? { postgame: true } : {}),');
  });

  it('通关态被逐出再回来：目标仍是通关目标（不退回普通探索目标）', () => {
    const reenter = block(kitchenScene, 'private reenter(): void {', 'private beginExpelPreview(): void {');
    expect(reenter).toContain('this.objective.value = this.postgame ? KITCHEN_OBJECTIVES.postgame : KITCHEN_OBJECTIVES.explore;');
    expect(reenter).not.toContain('saveProgress');
    // 逐出返场仍给宽限、复位敌人单位、回地图入口（与普通探索同一套逻辑）。
    expect(reenter).toContain('this.gazeGraceUntil = this.time.now + REENTRY_GRACE_MS;');
    expect(reenter).toContain('for (const enemy of this.enemies) enemy.unit.reset();');
  });

  it('御膳房传膳门在通关态变成「前往慈宁宫」，交互走 returnToCining 且预览带 preview:true', () => {
    const near = block(kitchenScene, 'protected override updateNear(): void {', 'private syncHideMarker(');
    expect(near).toContain("this.postgame && item.id === 'gate'");
    expect(near).toContain('? KITCHEN_RETURN_CINING_LABEL');
    const handle = block(kitchenScene, 'private handleInteractable(id: string): void {', 'private enterHide(id: string): void {');
    const gate = handle.indexOf("if (id === 'gate') {");
    const postgame = handle.indexOf('if (this.postgame) {');
    const gateOpen = handle.indexOf('if (this.gateOpen)');
    expect(gate).toBeGreaterThanOrEqual(0);
    expect(postgame).toBeGreaterThan(gate);
    expect(postgame).toBeLessThan(gateOpen);
    expect(handle).toContain('this.returnToCining();');
    const ret = block(kitchenScene, 'private returnToCining(): void {', 'private applyPreviewKnobs()');
    expect(ret).toContain("const payload = this.preview ? { resume: 'explore', preview: true } : { resume: 'explore' };");
    expect(ret).toContain("void enterModule(this, 'ch01Cining', payload)");
    expect(ret).not.toContain('saveProgress');
  });

  it('通关态存档：flags 记 kitchen.postgame、检查点保持 cining.explore（不回退 kitchen.explore），读档往返不丢', () => {
    const saveToSlot = block(kitchenScene, 'protected override writeSaveSlot(', 'protected override openExitConfirmModal(');
    expect(saveToSlot).toContain('[KITCHEN_POSTGAME_FLAG]: true');
    expect(saveToSlot).toContain('checkpoint: KITCHEN_POSTGAME_CHECKPOINT');
    // 通关态存档不写清怪记录：读档按正常巡逻配置全员在场（不变成无敌人）。
    expect(saveToSlot).toContain("!this.postgame && this.clearedEnemies.size > 0 ? { 'kitchen.cleared'");
    expect(KITCHEN_POSTGAME_CHECKPOINT).toBe('cining.explore');
    // 普通御膳房存档检查点不变。
    expect(SAVE_SCENES.ch01Kitchen.checkpoint).toBe('kitchen.explore');

    const postgame = createSaveData({
      slot: 1,
      module: 'ch01Kitchen',
      objective: KITCHEN_OBJECTIVES.postgame,
      bgmId: null,
      player: { x: 1488, y: 624, facing: KITCHEN_FROM_CINING_FACING },
      dorm: { talkedZheng: true, phoneFound: true },
      flags: { [KITCHEN_POSTGAME_FLAG]: true },
      checkpoint: KITCHEN_POSTGAME_CHECKPOINT,
      run: starterRun(),
      now: 1_700_000_000_000,
    });
    const parsed = parseSave(serializeSave(postgame), 1);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.save.module).toBe('ch01Kitchen');
    expect(parsed.save.checkpoint).toBe('cining.explore');
    expect(parsed.save.objective).toBe(KITCHEN_OBJECTIVES.postgame);
    expect(parsed.save.flags[KITCHEN_POSTGAME_FLAG]).toBe(true);
    expect(isKitchenPostgameFlags(parsed.save.flags)).toBe(true);
    expect(parsed.save.player).toEqual({ x: 1488, y: 624, facing: 'down' });

    // 普通探索存档不带通关标记；SAVE_SCENES 的默认检查点仍是 kitchen.explore。
    const normal = createSaveData({
      slot: 2,
      module: 'ch01Kitchen',
      objective: KITCHEN_OBJECTIVES.explore,
      bgmId: null,
      player: { x: 600, y: 5300, facing: 'up' },
      dorm: { talkedZheng: true, phoneFound: true },
      flags: {},
      run: starterRun(),
      now: 1_700_000_000_000,
    });
    expect(normal.checkpoint).toBe('kitchen.explore');
    expect(isKitchenPostgameFlags(normal.flags)).toBe(false);
  });

  it('预览模式不写盘：通关态探索可存档但 preview 一律拦截；正式自由活动才允许存档', () => {
    const base = {
      module: 'ch01Kitchen' as const,
      phase: 'explore',
      dialogue: false,
      performance: false,
      transition: false,
      cutscene: false,
      card: false,
      ended: false,
      modalOpen: false,
    };
    expect(evaluateSaveAvailability({ ...base, preview: true })).toMatchObject({ allowed: false, reason: 'preview' });
    expect(evaluateSaveAvailability({ ...base, preview: false })).toMatchObject({ allowed: true });
    // 结束卡/失败态（ended）仍不可存档——通关态探索不是 ended。
    expect(evaluateSaveAvailability({ ...base, preview: false, ended: true })).toMatchObject({ allowed: false, reason: 'ended' });
  });

  it('御膳房正常探索态配置：巡逻/站桩与躲藏点齐全（postgame 重建与恢复共用同一份房间数据）', () => {
    const patrols = CH01_KITCHEN_ROOM.patrols ?? [];
    expect(patrols.map((def) => def.id)).toEqual(expect.arrayContaining([
      'patrol.west', 'patrol.east', 'patrol.pantry', 'cook.tutorial', 'patrol.south',
      'patrol.woodshed', 'guard.larder', 'patrol.pantry2', 'patrol.pantry3',
    ]));
    expect(patrols.length).toBeGreaterThanOrEqual(9);
    const hides = CH01_KITCHEN_ROOM.hides ?? [];
    expect(hides.map((hide) => hide.id)).toEqual(expect.arrayContaining(['hide.hay', 'hide.cabinet', 'hide.screen']));
    // 返程落点 [15,6] 不在任何巡逻/站桩初始位置 4.5 格视距内（重置后落地不会被立刻盯上）。
    const land = tileCenter(CH01_KITCHEN_ROOM, 15, 6);
    for (const def of patrols) {
      const [c, r] = def.path[0]!;
      const start = tileCenter(CH01_KITCHEN_ROOM, c, r);
      const distTiles = Math.hypot(start.x - land.x, start.y - land.y) / CH01_KITCHEN_ROOM.tileSize;
      expect(distTiles, `${def.id} 初始位置离返程落点`).toBeGreaterThan(def.vision.rangeTiles);
    }
  });
});
