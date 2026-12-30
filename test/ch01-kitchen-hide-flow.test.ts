import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  KITCHEN_HIDE_PROMPTS,
  KITCHEN_HIDE_SCREEN_MARKER,
  KITCHEN_NODES,
  KITCHEN_OBJECTIVES,
} from '../src/story/ch01-kitchen';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { reachableTiles, tileCenter } from '../src/map/core/room';
import { FOLLOW_PATH_TILES, followStopAt } from '../src/story/ch01-kitchen-follow';

/**
 * 御膳房第二幕「躲屏风」与「走到门前」的护栏（2026-12-06 邮件 242）。
 *
 * 用户原话两条：
 * - 「这里他就没有走到门前。这个剧情怎么走的。」→ 传膳门触发区不能隔两三格就响，
 *   门还要在暗幕里被照亮；
 * - 「剧情没有明确提示让他躲哪里去……如果指的是屏风，那在两个大活人面前过去也太离谱了」
 *   → 台词/目标/标记都点名屏风，并且改成「先躲、两人再进来」。
 *
 * 演出（走位、金圈、门轴）只能实机验；这里守的是会悄悄退化的数据与接线。
 */
const scene = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const base = readFileSync('src/explore/explore-scene.ts', 'utf8');
const hideLogic = readFileSync('src/explore/features/kitchen/hide-spot.ts', 'utf8');
const hideRuntime = readFileSync('src/explore/features/kitchen/hide-spot-runtime.ts', 'utf8');
const followFeature = readFileSync('src/explore/features/kitchen/follow-npc.ts', 'utf8');

describe('第二幕 · 躲藏指引必须点名屏风', () => {
  it('目标、提示、金标、台词都写清「屏风」', () => {
    expect(KITCHEN_OBJECTIVES.hide).toContain('屏风');
    expect(KITCHEN_OBJECTIVES.gate).toContain('屏风');
    expect(KITCHEN_HIDE_PROMPTS['hide.screen']).toContain('屏风');
    expect(KITCHEN_HIDE_SCREEN_MARKER).toContain('屏风');
  });

  it('小白的警告同时说明「躲哪」与「为什么」（走廊会被他们占了）', () => {
    const gate = KITCHEN_NODES.gate.lines;
    const warning = gate[gate.length - 1];
    expect(warning, 'gate 节点没有台词').toBeTruthy();
    expect(warning?.speaker).toBe('小白');
    expect(warning?.text).toContain('屏风');
    expect(warning?.text).toContain('别出声');
  });

  it('门开之后的两句旁白承认玩家已经在屏风后（台词与画面同一空间）', () => {
    const lines = KITCHEN_NODES['pair-enter'].lines;
    expect(lines[0]?.text).toContain('屏风');
    const screenLine = lines.find((line) => (line.text ?? '').includes('屏风另一侧'));
    expect(screenLine, '缺少「两人从屏风另一侧走过」的那句').toBeTruthy();
  });
});

describe('第一幕 · 传膳门只由玩家按 E 触发（2026-12-06 邮件 243）', () => {
  /**
   * 用户原话：「无论从哪个方向靠近门都会自动闪过去。不要这样，应该玩家主动操控和门交互才触发。」
   * 旧实现是 `updateTriggers()` 每帧查玩家所在格是否落在 `triggers.gate.rect` 里，命中就 `beginGate()`。
   * 这条路径必须彻底不在：光把 rect 收窄等于「换一种自动触发」，用户还是会撞上。
   */
  it('场景里没有「按格子自动开演」的路径了', () => {
    // 注释里会提到「旧 updateTriggers 已删」，所以只禁真的实现与调用。
    expect(scene).not.toContain('private updateTriggers');
    expect(scene).not.toContain('this.updateTriggers()');
    expect(scene).not.toContain('this.room.triggers');
    // 开演只能从交互入口进来：`beginGate()` 的调用点只剩「预览 phase=gate」与 `handleInteractable`。
    const directCalls = [...scene.matchAll(/this\.beginGate\(\)/g)].length;
    expect(directCalls, 'beginGate() 多了别的调用点（是不是又接回自动触发了）').toBe(2);
  });

  it('门前是交互点：走到门边出「查看传膳门」，按 E 才推门', () => {
    const gate = CH01_KITCHEN_ROOM.interactables.find((item) => item.id === 'gate');
    expect(gate, '传膳门没有交互点').toBeTruthy();
    expect(gate?.at).toEqual([15, 5]);
    // 半径≈2 格：从南/东/西贴到门前那一行都够得着，但不会「走过就演」。
    expect(gate?.radius).toBe(195);
    // 门前格必须可站：按下 E 之后玩家会被落到 (15,4)。
    expect(reachableTiles(CH01_KITCHEN_ROOM).has('15,4')).toBe(true);
    expect(tileCenter(CH01_KITCHEN_ROOM, 15, 4).y).toBe(4.5 * 96);
  });

  it('未开门走 beginGate、已开门走 gate-repeat（同一个交互入口）', () => {
    const handler = scene.slice(
      scene.indexOf('private handleInteractable('),
      scene.indexOf("if (id === 'backdoor')"),
    );
    expect(handler).toContain("if (id === 'gate')");
    expect(handler).toContain("this.startDialogue(KITCHEN_NODES['gate-repeat'].lines)");
    expect(handler).toContain('this.beginGate()');
  });

  it('开门前先落到门前格、把门从暗幕里照出来（按 E 的位置可能离门一格）', () => {
    const beginGate = scene.slice(scene.indexOf('private beginGate()'), scene.indexOf('private openGate()'));
    expect(beginGate).toContain('this.walkToDoor()');
    expect(beginGate).toContain('this.revealAround(15, 3');
    const walkToDoor = scene.slice(scene.indexOf('private walkToDoor()'), scene.indexOf('private openGate()'));
    expect(walkToDoor).toContain('tileCenter(this.room, 15, 4)');
  });

  it('触发框数据保留在地图里（只给 debug 画框），注释写明不再自动触发', () => {
    const trigger = CH01_KITCHEN_ROOM.triggers?.find((item) => item.id === 'gate');
    expect(trigger?.rect).toEqual([14, 4, 17, 4]);
    const roomSource = readFileSync('src/map/rooms/ch01-kitchen.ts', 'utf8');
    const block = roomSource.slice(roomSource.indexOf('传膳门前的参考框'), roomSource.indexOf("triggers: [{ id: 'gate'"));
    expect(block).toContain('不会自动触发');
  });
});

describe('第二幕 · 先躲进屏风，两人再进门', () => {
  it('开门那一刻不摆人：躲藏窗口里看不到老麦老肯', () => {
    const openGate = scene.slice(scene.indexOf('private openGate()'), scene.indexOf('private openDoorForPair('));
    expect(openGate).toContain('this.pairMai?.hideNow()');
    expect(openGate).toContain('this.pairKen?.hideNow()');
    expect(openGate).not.toContain('pairMai?.setVisible(true)');
    expect(openGate).not.toContain('pairKen?.setVisible(true)');
  });

  it('躲好之后才走「门开 + 两人进场」的演出，演完才接台词', () => {
    const enterHide = scene.slice(
      scene.indexOf('private enterHide('),
      scene.indexOf('private exitHide('),
    );
    expect(enterHide).toContain('this.openDoorForPair(() => this.beginPairDialogue())');
    const doorBeat = scene.slice(
      scene.indexOf('private openDoorForPair('),
      scene.indexOf('private beginPairDialogue('),
    );
    expect(doorBeat).toContain('this.pairMai?.walk([tileCenter(this.room, 15, 7)]');
    // 2026-12-06 邮件 244：传膳门门卫不再生成（用户原话「禁军突然在这个点出现了，不需要，删除」），
    // 门开这一段只有门 + 两个厨子；别再把人形门卫放回走廊里。
    expect(scene).not.toContain('spawnGateGuard');
    expect(scene).not.toContain('this.guard');
  });

  it('窗口到点也先开门：玩家没躲就是当着门卫的面站在走廊里', () => {
    expect(scene).toContain("this.fail('gate', 'gate')");
    const deadline = scene.slice(
      scene.indexOf("if (this.phase === 'hide' && time > this.hideDeadline)"),
      scene.indexOf('protected content()'),
    );
    expect(deadline).toContain('this.openDoorForPair(');
  });

  it('躲藏格上的标记钉在屏风左边沿、且不会被屏幕右缘裁掉', () => {
    const marker = scene.slice(
      scene.indexOf('private syncHideMarker()'),
      scene.indexOf('private showInteractRing('),
    );
    expect(marker).toContain('KITCHEN_HIDE_SCREEN_MARKER');
    expect(marker).toContain('runtime.anchorFor(at)');
    expect(marker + hideRuntime).toContain('this.hideMarkerRing');
    // 右对齐 + 从躲藏格往西找屏风那一列 `#`，换位置时标记自己跟过去。
    expect(hideLogic).toContain('col * room.tileSize');
    expect(hideRuntime).toContain('.setOrigin(spec.originX, 0.5)');
    expect(marker).toContain('originX: 1');
  });

  it('「已躲藏」不能与「人站在空地上」同时成立：蹲下 + 屏风前的半透明绢面', () => {
    const enterHide = scene.slice(scene.indexOf('private enterHide('), scene.indexOf('private exitHide('));
    expect(enterHide).toContain('runtime.enter(id');
    expect(hideRuntime).toContain('player.setCrouch(true)');
    expect(hideRuntime).toContain('this.showScreenVeil(hide)');
    const exitHide = hideRuntime.slice(hideRuntime.indexOf('  exit(): void {'), hideRuntime.indexOf('  /** 双击兜底'));
    expect(exitHide).toContain('player?.setCrouch(false)');
    expect(exitHide).toContain('this.screenVeil?.setVisible(false)');
    const veil = hideRuntime.slice(hideRuntime.indexOf('showScreenVeil(hide: HideSpotLike): void {'), hideRuntime.indexOf('private tileCenter('));
    // 尺寸必须罩住整个精灵（头不能露在屏风上面——验收打回的就是那一版）。
    expect(hideLogic).toContain('at.y - tile * 2.0');
    expect(hideLogic).toContain('at.x - tile * 0.82');
    expect(veil).toContain('(player.display?.depth ?? 0) + 1');
  });

  it('两人进门是剧本演出：强制可见（玩家躲在屏风后不能转身）', () => {
    expect(scene).toContain('private pairForced = false');
    // 2026-12-09 邮件 254 第 5 条又加了一条「在相机画面内就显示」：
    // 三条是**或**关系，配对/近身/屏幕内任意一条成立就不许淡出。
    expect(scene).toContain('this.pairForced || this.npcSeen(pair.position) || this.inCameraView(pair.position)');
    const doorBeat = scene.slice(
      scene.indexOf('private openDoorForPair('),
      scene.indexOf('private spawnGateGuard('),
    );
    expect(doorBeat).toContain('this.pairForced = true');
  });

  it('剧本幕里巡逻不得把人拽进战斗（门卫在走廊里看你也只是看着）', () => {
    expect(scene).toContain('if (enemy.caught && !this.isScriptedAct) {');
    const act = scene.slice(scene.indexOf('private get isScriptedAct()'), scene.indexOf('private advanceFollow()'));
    for (const phase of ["'hide'", "'pair'", "'follow'", "'flight'"]) {
      expect(act).toContain(phase);
    }
  });

  it('台词收尾自动出藏再跟上，玩家不会卡在屏风后', () => {
    const leave = scene.slice(
      scene.indexOf('private leaveScreenAndFollow()'),
      scene.indexOf('private pairPath()'),
    );
    expect(leave).toContain('if (this.hidden) this.exitHide()');
    expect(leave).toContain('this.startPairWalk()');
    expect(leave).toContain('this.pairForced = false');
    // 进门演出已经把两人带到 (15,7)：路径从这里起步，第一步不会倒带。
    const path = scene.slice(scene.indexOf('private pairPath()'), scene.indexOf('private kenSearchPath()'));
    expect(path).toContain('[15, 7]');
    expect(path).not.toContain('[15, 4]');
  });
});

describe('第四、五幕 · 老麦真的走到门前才开口', () => {
  it('跟随路点最后一个是门前 (15,4)，不是 (15,5)', () => {
    // 2026-12-11 邮件 255：路点与停点合并到 `src/story/ch01-kitchen-follow.ts`，
    // 场景只做 tileCenter 映射；这里验数据与接线两层。
    const plan = followFeature.slice(followFeature.indexOf('export function buildFollowPlan('), followFeature.indexOf('/** 停点等玩家要多近'));
    expect(plan).toContain('path.map');
    expect(plan).toContain('followStopAt(col, row)');
    expect(scene).toContain('buildFollowPlan(this.room)');
    expect(FOLLOW_PATH_TILES[FOLLOW_PATH_TILES.length - 1]).toEqual([15, 4]);
    expect(followStopAt(15, 4)).toBe('gate');
    expect(followStopAt(15, 5)).toBe('none');
  });

  it('门前不再瞬移：还没走到就让他走过去，走完才开台词', () => {
    const arrival = scene.slice(
      scene.indexOf('private startFlightArrival()'),
      scene.indexOf('private openFlightPrompt('),
    );
    expect(arrival).toContain('tileCenter(this.room, 15, 4)');
    expect(arrival).toContain('this.pairMai?.walk([door], PAIR_SPEED');
    expect(arrival).not.toContain('setPosition(tileCenter(this.room, 15, 5))');
    expect(arrival).toContain('this.openFlightArrivalDialogue()');
  });

  it('门前这一停要玩家跟到 3 格内才开口（其它停点仍是 4.5 格）', () => {
    expect(followFeature).toContain("return stop === 'gate' ? FOLLOW_GATE_WAIT_TILES : FOLLOW_WAIT_TILES;");
    expect(followFeature).toContain('export const FOLLOW_GATE_WAIT_TILES = 3;');
    expect(followFeature).toContain('export const FOLLOW_WAIT_TILES = 4.5;');
    expect(scene).toContain('withinFollowTiles(mai.position, player.position, this.room.tileSize, this.followWaitTiles)');
  });

  it('疑心满提前进场也走「数落到门前」那一步，不再半路开念', () => {
    expect(scene).toContain('this.pairMai?.walk([tileCenter(this.room, 15, 4)], PAIR_SPEED, () => {');
  });
});

describe('对话 · 推进键不能顺手点掉 HUD 按钮', () => {
  it('对话一开就收掉 Compose 焦点（否则 Enter 会激活顶栏「菜单」）', () => {
    const start = base.slice(base.indexOf('protected startDialogue('), base.indexOf('protected override handleDialogueEvents('));
    expect(start).toContain('this.releaseUiFocus()');
    const release = base.slice(base.indexOf('protected releaseUiFocus()'), base.indexOf('protected cancelAutoAdvance('));
    expect(release).toContain('this.mvvm.focus.focusedWidget');
    expect(release).toContain('this.mvvm.focus.blur(focused)');
  });
});