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
const scene = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');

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

describe('第一幕 · 传膳门必须真的走到门前', () => {
  const trigger = CH01_KITCHEN_ROOM.triggers?.find((item) => item.id === 'gate');

  it('触发区只认门前那一行，不是 4×4 的大方块', () => {
    expect(trigger).toBeTruthy();
    const rect = trigger!.rect;
    expect(rect[1]).toBe(4);
    expect(rect[3]).toBe(4);
    // 门前格必须可站：玩家会被落到 (15,4)。
    expect(reachableTiles(CH01_KITCHEN_ROOM).has('15,4')).toBe(true);
    expect(tileCenter(CH01_KITCHEN_ROOM, 15, 4).y).toBe(4.5 * 96);
  });

  it('开门前先落到门前格、把门从暗幕里照出来', () => {
    const beginGate = scene.slice(scene.indexOf('private beginGate()'), scene.indexOf('private openGate()'));
    expect(beginGate).toContain('this.walkToDoor()');
    expect(beginGate).toContain('this.revealAround(15, 3');
    const walkToDoor = scene.slice(scene.indexOf('private walkToDoor()'), scene.indexOf('private openGate()'));
    expect(walkToDoor).toContain('tileCenter(this.room, 15, 4)');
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
      scene.indexOf('private spawnGateGuard('),
    );
    expect(doorBeat).toContain('this.spawnGateGuard()');
    expect(doorBeat).toContain('this.pairMai?.walk([tileCenter(this.room, 15, 7)]');
    expect(doorBeat).toContain('this.pairEntered = true');
  });

  it('窗口到点也先开门：玩家没躲就是当着门卫的面站在走廊里', () => {
    expect(scene).toContain("this.fail('门卫的红光扫到了你。', 'gate')");
    const deadline = scene.slice(
      scene.indexOf("if (this.phase === 'hide' && time > this.hideDeadline)"),
      scene.indexOf('protected content()'),
    );
    expect(deadline).toContain('this.openDoorForPair(');
  });

  it('躲藏格上的标记钉在屏风左边沿、且不会被屏幕右缘裁掉', () => {
    const marker = scene.slice(
      scene.indexOf('private syncHideMarker()'),
      scene.indexOf('private showPrompt('),
    );
    expect(marker).toContain('KITCHEN_HIDE_SCREEN_MARKER');
    expect(marker).toContain('this.hideMarkerAnchor(at)');
    expect(marker).toContain('this.hideMarkerRing');
    // 右对齐 + 从躲藏格往西找屏风那一列 `#`，换位置时标记自己跟过去。
    expect(marker).toContain('col * this.room.tileSize');
    expect(scene).toContain('.setOrigin(1, 0.5)');
  });

  it('「已躲藏」不能与「人站在空地上」同时成立：蹲下 + 屏风前的半透明绢面', () => {
    const enterHide = scene.slice(scene.indexOf('private enterHide('), scene.indexOf('private exitHide('));
    expect(enterHide).toContain('player.setCrouch(true)');
    expect(enterHide).toContain('this.showScreenVeil(hide)');
    const exitHide = scene.slice(scene.indexOf('private exitHide('), scene.indexOf('private showScreenVeil('));
    expect(exitHide).toContain('this.player?.setCrouch(false)');
    expect(exitHide).toContain('this.screenVeil?.setVisible(false)');
    const veil = scene.slice(scene.indexOf('private showScreenVeil('), scene.indexOf('private onBackstab('));
    // 尺寸必须罩住整个精灵（头不能露在屏风上面——验收打回的就是那一版）。
    expect(veil).toContain('at.y - tile * 2.0');
    expect(veil).toContain('at.x - tile * 0.82');
    expect(veil).toContain('(player.display?.depth ?? 0) + 1');
  });

  it('两人进门是剧本演出：强制可见（玩家躲在屏风后不能转身）', () => {
    expect(scene).toContain('private pairForced = false');
    expect(scene).toContain('pair.setVisionVisible(this.pairForced || this.npcSeen(pair.position))');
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
    const plan = scene.slice(scene.indexOf('private buildFollowPlan()'), scene.indexOf('private tickDisguise('));
    expect(plan).toContain("stops.set('15,4', 'gate')");
    expect(plan).not.toContain("stops.set('15,5', 'gate')");
    const last = plan.slice(plan.lastIndexOf('[15, 8]'));
    expect(last).toContain('[15, 4]');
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
    expect(scene).toContain('this.followStop === \'gate\' ? 3 : 4.5');
    expect(scene).toContain('this.room.tileSize * this.followWaitTiles');
  });

  it('疑心满提前进场也走「数落到门前」那一步，不再半路开念', () => {
    expect(scene).toContain('this.pairMai?.walk([tileCenter(this.room, 15, 4)], PAIR_SPEED, () => {');
  });
});

describe('对话 · 推进键不能顺手点掉 HUD 按钮', () => {
  it('对话一开就收掉 Compose 焦点（否则 Enter 会激活顶栏「菜单」）', () => {
    const start = scene.slice(scene.indexOf('private startDialogue('), scene.indexOf('private handleDialogueEvents('));
    expect(start).toContain('this.releaseUiFocus()');
    const release = scene.slice(scene.indexOf('private releaseUiFocus()'), scene.indexOf('private scheduleAutoAdvance('));
    expect(release).toContain('this.mvvm.focus.focusedWidget');
    expect(release).toContain('this.mvvm.focus.blur(focused)');
  });
});