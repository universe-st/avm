import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KITCHEN_NODES, KITCHEN_OBJECTIVES } from '../src/story/ch01-kitchen';
import { FETCH_FOOD_LINES, FOLLOW_START_LINES } from '../src/story/ch01-kitchen-follow';
import { TRACKING_CHECKPOINTS } from '../src/story/ch01-kitchen-detection';
import type { DialogueLine } from '../src/story/dialogue';

/**
 * 第三幕「跟住他们」与草堆伏击的护栏（2026-12-06 用户拍板）。
 *
 * 这一轮改的是**操作直觉**，症状都出现过：
 * - 跟随判定钉在队首老麦身上 → 玩家得超过老肯往前挤（「大摇大摆走在老肯前头」）；
 * - 老肯先起疑、玩家再跨整个灶房钻草堆（「主动往要被搜的地方钻」）；
 * - 偷袭后老麦根本没走过来，台词却是「边说边踱过来、等他走近」。
 *
 * 纯逻辑与接线都在这里守住；实机观感另行验收。
 */

const source = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));

function block(start: string, end: string): string {
  const from = source.indexOf(start);
  expect(from).toBeGreaterThan(-1);
  const to = source.indexOf(end, from + start.length);
  expect(to).toBeGreaterThan(from);
  return source.slice(from, to);
}

function textOf(lines: readonly DialogueLine[]): string {
  return lines.map((line) => line.text).join('\n');
}

describe('第三幕 · 跟随锚点在队尾', () => {
  it('「跟上来」的判定与标记都挂在老肯（最后一个人）身上', () => {
    const advance = block('private get pairShouldAdvance()', 'private onPairAtStove');
    expect(advance).toContain('this.pairKen ?? this.pairMai');
    expect(advance).toContain('PAIR_FOLLOW_TILES');
    const marker = block('private updatePairWaitMarker()', 'private get pairShouldAdvance()');
    expect(marker).toContain('const ken = this.pairKen');
    expect(marker).toContain('ken.position.x');
    // 不许退回「只测老麦」：那正是 2026-12-06 出戏的根因。
    expect(advance).not.toMatch(/const mai = this\.pairMai;/);
  });

  it('两人固定 2 格间距，不再「落后一个路点」', () => {
    expect(source).toContain('const PAIR_GAP_TILES = 2');
    const advance = block('private advancePair()', 'private trailingBehind');
    expect(advance).toContain('this.trailingBehind(from, target, PAIR_GAP_TILES)');
    expect(advance).not.toContain('this.pairWaypoints[this.pairStep - 1];\n      if (behind)');
  });

  it('超到他们前面会判负，并回到「屏风后」重开点', () => {
    expect(source).toContain("this.fail('ahead', 'pair')");
    const overtake = block('private pairOvertookPlayer', 'private updatePair(');
    expect(overtake).toContain('PAIR_OVERTAKE_TILES');
    expect(overtake).toContain('PAIR_OVERTAKE_GRACE_MS');
    expect(overtake).toContain('const along = relX * dirX + relY * dirY');
    expect(source).toContain("this.retryPhase === 'pair'");
    expect(source).toContain('private beginPairRetry()');
  });

  it('被看见的失败也回 pair 检查点，不再重演门闩 + 9 秒躲藏窗口', () => {
    const spots = block('private pairSpotsPlayer', 'private pairOvertookPlayer');
    // 2026-12-11 邮件 255 第 6 条：被跟踪的老麦/老肯看见你 → 先播发现者台词再判负，
    // 「回哪个点」的唯一真值在 `src/story/ch01-kitchen-detection.ts`。
    expect(spots).toContain('this.failSpotted(trackingSpotterForPair(');
    expect(spots).not.toContain("this.gateOpen ? 'gate' : 'explore'");
    expect(TRACKING_CHECKPOINTS.pair).toBe('pair');
  });
});

describe('草堆伏击 · 先躲后起疑（原著顺序）', () => {
  it('先有「趁他们看火，躲进干草堆」，才有老肯起疑', () => {
    expect(KITCHEN_OBJECTIVES.hideHay).toContain('干草堆');
    expect(KITCHEN_OBJECTIVES.ambush).toContain('草堆');
    const arrive = KITCHEN_NODES['stove-arrive'].lines;
    expect(textOf(arrive)).toContain('干草');
    // 起疑的那一段（锅/草）不许再出现在「先躲」之前的那组台词里。
    expect(textOf(arrive)).not.toContain('这锅有人动过');
    expect(textOf(KITCHEN_NODES.stove.lines)).toContain('这锅有人动过吧');
  });

  it('删掉「我要等的，恰恰是被发现」这句自我解释', () => {
    const stove = textOf(KITCHEN_NODES.stove.lines);
    expect(stove).not.toContain('恰恰是');
    expect(stove).not.toContain('我要等的');
    // 换成「他一个人走过来」的机会判断。
    expect(stove).toContain('就是现在');
  });

  it('躲进草堆才触发老肯起疑；迟迟不躲有兜底，不会软锁', () => {
    expect(source).toContain('private beginStoveSuspect()');
    expect(source).toContain('HAYSTACK_HIDE_FALLBACK_MS');
    const enterHide = block('private enterHide(', 'private exitHide(');
    expect(enterHide).toContain("this.phase === 'haystack' && hide.kind === 'hay'");
    expect(enterHide).toContain('this.beginStoveSuspect()');
    const fallback = block('private beginHaystackHide()', 'private beginStoveSuspect()');
    expect(fallback).toContain('HAYSTACK_HIDE_FALLBACK_MS');
    expect(fallback).toContain('this.stoveFallback');
  });

  it('草堆幕失败回「灶台前」重开点', () => {
    const atHay = block('private onKenAtHaystack()', 'private beginPairRetry()');
    expect(atHay).toContain("'stove'");
    expect(source).toContain('private beginStoveRetry()');
    expect(source).toContain("this.retryPhase === 'stove'");
  });

  it('草堆被标出来：目标点名 + 场景金标（不然玩家只看见一片黑）', () => {
    expect(source).toContain('KITCHEN_HIDE_HAY_MARKER');
    const marker = block('private syncHideMarker(): void {', 'private showInteractRing(');
    expect(marker).toContain("this.phase === 'haystack'");
    expect(marker).toContain("item.kind === 'hay'");
  });
});

describe('偷袭之后 · 老麦真的走过来、回灶台端菜', () => {
  it('得手 → 老麦走到草堆边 → 才说「老肯，找啥呢」', () => {
    const takedown = block('private doTakedown()', 'private walkMaiToHay()');
    expect(takedown).toContain('this.walkMaiToHay()');
    const walk = block('private walkMaiToHay()', 'private beginReturnToStove()');
    expect(walk).toContain('this.pairMai?.walk(');
    expect(walk).toContain("KITCHEN_NODES['takedown-talk'].lines");
    expect(textOf(KITCHEN_NODES['takedown-talk'].lines)).toContain('老肯，找啥呢？');
  });

  it('「端上你的鸡」挪到走回灶台之后，且要玩家按 [E] 端起鸡（2026-12-11 邮件 255）', () => {
    const ret = block('private beginReturnToStove()', 'private takeFetchFood()');
    expect(ret).toContain('KITCHEN_OBJECTIVES.fetchFood');
    expect(ret).toContain('tileCenter(this.room, 15, 40)');
    // 目标行点名「端起黄金脆皮鸡」，不是「跟老麦回灶台端菜」。
    expect(KITCHEN_OBJECTIVES.fetchFood).toContain('端起黄金脆皮鸡');
    // 催促那句挪到交互台词里（端盘之前），不然玩家手里已经有鸡了还在被催。
    expect(textOf(FETCH_FOOD_LINES)).toContain('端上你的鸡');
    expect(textOf(FOLLOW_START_LINES)).not.toContain('端上你的鸡');
    // 计时只在 startFollow（端完 + 跟上之后）开始。
    const start = block('private startFollow()', 'private ensureDisguiseBody(');
    expect(start).toContain('this.disguiseRemainingMs = FOLLOW_DISGUISE_MS');
  });

  it('回灶台这段挂「跟上来」，端菜之前绝不自动进第四幕', () => {
    const update = block('private updateReturnToStove()', 'private takeFetchFood()');
    expect(update).toContain("'跟上来'");
    expect(update).toContain('this.startFollow()');
    // 关键：没端起鸡之前直接 return，不许 auto startFollow。
    const gate = update.slice(update.indexOf('if (!this.foodTaken)'), update.indexOf('if (mai.walking)'));
    expect(gate).toContain('return');
    expect(gate).not.toContain('startFollow');
  });
});

describe('善变 · 世界里的脸也换', () => {
  it('得手切老肯皮、第五幕切老麦皮，且不再只染绿光', () => {
    expect(source).toContain("this.ensureDisguiseBody('ken')");
    expect(source).toContain("this.ensureDisguiseBody('mai')");
    expect(source).not.toContain('display?.setTint(0x9be7c8)');
    const body = block('private ensureDisguiseBody(', 'private syncDisguiseBody(');
    expect(body).toContain('setPuppetMode(true)');
    expect(body).toContain('player.display?.setVisible(false)');
  });

  it('替身每帧钉在玩家脚底；躲进掩体时不画身体', () => {
    const sync = block('private syncDisguiseBody(', 'private buildFollowPlan()');
    expect(sync).toContain('body.poseAt(player.position, player.facing, moving)');
    expect(sync).toContain('this.hidden !== null');
    expect(sync).toContain('body.hideNow()');
  });

  it('PairActor 的木偶模式：不走路、不淡出、不挂名字', () => {
    const actor = readFileSync('src/actors/pair-actor.ts', 'utf8');
    expect(actor).toContain('setPuppetMode(');
    expect(actor).toContain('poseAt(');
    expect(actor).toContain('this.label.setVisible(!on)');
  });
});
/**
 * 2026-12-09 邮件 254 第 1 / 5 条：
 * ①跟踪段要画出老麦老肯的视野锥，且与判定同源；
 * ②他们在屏幕内就显示，不因为玩家没看向他们而淡出。
 */
describe('邮件 254 · 老麦老肯的视锥与「屏幕内就显示」', () => {
  it('锥的 fov/range 与判定共用同一份常量（不许各写一套数字）', () => {
    expect(source).toContain('const PAIR_VISION_FOV_DEG = 100;');
    expect(source).toContain('const PAIR_VISION_RANGE_TILES = 2.5;');
    const spots = block('private pairSpotsPlayer(dt: number)', 'private pairOvertookPlayer(');
    expect(spots).toContain('this.room.tileSize * PAIR_VISION_RANGE_TILES');
    expect(spots).toContain('PAIR_VISION_FOV_DEG / 2');
    // 判定侧不许再有裸数字（2.5 格 / 50° 是邮件 254 之前的写法）。
    expect(spots).not.toContain('tileSize * 2.5');
    expect(spots).not.toContain('DegToRad(50)');
    const cones = block('private drawPairCones(', 'private questStarAnchor(');
    expect(cones).toContain('castVisionPolygon(');
    expect(cones).toContain('fovDeg: PAIR_VISION_FOV_DEG');
    expect(cones).toContain('range: PAIR_VISION_RANGE_TILES * this.room.tileSize');
  });

  it('只在第三幕跟随 / 草堆 / 回灶台 / 第四幕画锥，且跳过看不见的人', () => {
    expect(source).toContain("'pair',\n  'haystack',\n  'return',\n  'follow',");
    const cones = block('private drawPairCones(', 'private questStarAnchor(');
    expect(cones).toContain('PAIR_CONE_PHASES.has(this.phase)');
    expect(cones).toContain('pair.shown');
    // 锥跟着敌人锥一起在 updateCones 里重画（同一套暂停语义）。
    const update = block('private updateCones(dt: number)', 'private drawPairCones(');
    expect(update).toContain('this.drawPairCones(graphics)');
  });

  it('屏幕内就显示：可见性多一条相机可视范围，敌人规则不动', () => {
    const loop = block('for (const pair of [this.pairMai, this.pairKen])', '地图级警觉度只在自由探索里累积');
    expect(loop).toContain('this.npcSeen(pair.position)');
    expect(loop).toContain('this.inCameraView(pair.position)');
    expect(source).toContain('private inCameraView(at: MapPoint, marginPx = 120): boolean');
    // 敌人仍只按视线/脚下格子判可见。
    expect(source).toContain('enemy.setBodyVisible(this.npcSeen(enemy.position));');
  });

  it('屏幕判定用相机 worldView，不读 window.innerWidth', () => {
    const view = block('private inCameraView(', 'private revealAround(');
    expect(view).toContain('cam.worldView');
    expect(view).toContain('view.width');
    expect(view).not.toContain('window.');
  });
});
