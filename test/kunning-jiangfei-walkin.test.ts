/**
 * 邮件 uid=296 · 坤宁宫 4-B 蒋妃出场改为「从正殿内门门口一路走到玩家面前」（连续步行，无瞬移）。
 *
 * 用户原话：「这里蒋妃不要突然闪现过来，而是从门口走过来。」
 * 旧实现（`startJiangfeiRunSequence` A 段下台阶 1.8 格 + `advanceJiangfeiRunStageB` 在
 * `cueProgress >= 0.42` 时把 `jiangfeiNpcPos` 直接瞬移到落点上方 2.2 格）已删除；现由纯逻辑
 * `src/world/kunning-jiangfei-walk.ts` 给出可落地的连续动线，场景逐帧采样驱动
 * `KunningJiangfeiBody`（八方向行走素材 + 18 帧步态 + 位移算朝向）。
 *
 * 本文件护栏（独立新文件）：
 *  1) 纯逻辑动线：起点 = `KUNNING_POINTS.innerGate` 格中心（门口）；终点 = `pickJiangfeiMeetPoint()` 落点；
 *     按真实碰撞格（`canStandAt(KITCHEN_PLAYER_FOOT)`）逐点校验折线，绝不穿墙/池/立物；
 *  2) 触发区全部可站玩家格（莲池 10.5 格 / 内门 7 格内）都能规划出可走路径；步速上限受拍时长约束；
 *  3) 按 60fps 采样：相邻帧位移连续（≤ 1 格，实际 ≤ 步行上限 × dt），全程无瞬移；起点停顿、到达停稳；
 *  4) 拍时长：`jiangfeiRun` 的 `holdMs = 起步停顿 + 纯走路时长 + 拍尾余量`，reducedHoldMs 保留 350；
 *  5) 源码级：旧 B 段瞬移方法/`0.42` 进度切镜已删除，正常模式只走 `planJiangfeiWalk`/`sampleJiangfeiWalk`；
 *     reduced 口径 = 直接落位（无 tween、无中途闪现）；`finishJiangfeiRunLanding` 幂等并清空步行动线与残留 tween。
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KITCHEN_PLAYER_FOOT } from '../src/map/player-foot';
import { canStandAt, tileCenter } from '../src/map/core/room';
import { KUNNING_POINTS, kunningRoom } from '../src/map/rooms/ch01-kunning';
import { KUNNING_CUES, KUNNING_SCRIPT } from '../src/story/ch01-kunning';
import {
  buildKunningTimelineSteps,
  KUNNING_CUE_TIMING,
} from '../src/world/kunning-beat-timeline';
import {
  findStandableTilePath,
  JIANGFEI_DOOR_STEP_OFFSET,
  JIANGFEI_MEET_OFFSETS,
  JIANGFEI_WALK_ARRIVAL_BUFFER_MS,
  JIANGFEI_WALK_START_DELAY_MS,
  jiangfeiWalkDurationForHold,
  nearestStandableTile,
  pickJiangfeiMeetPoint,
  planJiangfeiWalk,
  sampleJiangfeiWalk,
  walkSegmentClear,
  type JiangfeiWalkPlan,
} from '../src/world/kunning-jiangfei-walk';
import { characterDepth } from '../src/render/layers';
import type { MapPoint, RoomDef } from '../src/map/types';

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const FOOT = KITCHEN_PLAYER_FOOT;
const TILE = 96;
/** 4-B 开场时正殿内门已开（`door-open` 拍），房间按 aligned 展开为 innerOpen。 */
const ROOM: RoomDef = kunningRoom({ innerOpen: true, yangxinOpen: false });
const GATE_CENTER = tileCenter(ROOM, KUNNING_POINTS.innerGate[0], KUNNING_POINTS.innerGate[1]);
/** 门口台阶起点：内门格中心南移 52px（门槛外沿，旧 A 段同款起点）。 */
const DOOR_START: MapPoint = { x: GATE_CENTER.x, y: GATE_CENTER.y + JIANGFEI_DOOR_STEP_OFFSET };
const POOL_CENTER = tileCenter(ROOM, KUNNING_POINTS.frontPoolCenter[0], KUNNING_POINTS.frontPoolCenter[1]);
const TIMING = KUNNING_CUE_TIMING[KUNNING_CUES.jiangfeiRun];

function standableTileCenters(room: RoomDef): Array<{ col: number; row: number; pos: MapPoint }> {
  const out: Array<{ col: number; row: number; pos: MapPoint }> = [];
  for (let row = 0; row < room.size[1]; row += 1) {
    for (let col = 0; col < room.size[0]; col += 1) {
      const pos = tileCenter(room, col, row);
      if (canStandAt(room, pos, FOOT)) out.push({ col, row, pos });
    }
  }
  return out;
}

/** 触发区：4-B 自动演出要求玩家在莲池 10.5 格或内门 7 格内（`flushStoryTriggers` 同口径）。 */
function isTriggerArea(pos: MapPoint): boolean {
  return Math.hypot(pos.x - POOL_CENTER.x, pos.y - POOL_CENTER.y) <= 10.5 * TILE
    || Math.hypot(pos.x - GATE_CENTER.x, pos.y - GATE_CENTER.y) <= 7 * TILE;
}

function polylinePoints(plan: JiangfeiWalkPlan): MapPoint[] {
  const out: MapPoint[] = [];
  for (let i = 1; i < plan.points.length; i += 1) {
    const a = plan.points[i - 1] as MapPoint;
    const b = plan.points[i] as MapPoint;
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(segLen / 16));
    for (let k = i === 1 ? 0 : 1; k <= steps; k += 1) {
      const t = k / steps;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

describe('4-B 蒋妃步行：纯逻辑动线（真实坤宁宫碰撞）', () => {
  it('起点是正殿内门门口格中心、终点是 computeJiangfeiMeetPoint 同口径落点，全程可站', () => {
    expect(TIMING).toBeDefined();
    const durationMs = jiangfeiWalkDurationForHold(TIMING!.holdMs);
    for (const player of [[32, 44], [29, 38], [35, 50], [29, 52], [32, 37], [23, 49]]) {
      const playerPos = tileCenter(ROOM, player[0]!, player[1]!);
      const meet = pickJiangfeiMeetPoint(ROOM, playerPos, FOOT);
      const plan = planJiangfeiWalk(ROOM, {
        fromTile: KUNNING_POINTS.innerGate,
        from: DOOR_START,
        to: meet,
        foot: FOOT,
        durationMs,
        startDelayMs: JIANGFEI_WALK_START_DELAY_MS,
      });
      expect(plan, `player ${player.join(',')}`).not.toBeNull();
      const p = plan as JiangfeiWalkPlan;
      expect(p.points[0]).toEqual(DOOR_START);
      expect(p.points[p.points.length - 1]).toEqual(meet);
      // 落点距玩家 1.2–2.5 格、本身可站（pickJiangfeiMeetPoint 口径）。
      const distTiles = Math.hypot(meet.x - playerPos.x, meet.y - playerPos.y) / TILE;
      expect(distTiles).toBeGreaterThanOrEqual(1.2);
      expect(distTiles).toBeLessThanOrEqual(2.5);
      expect(canStandAt(ROOM, meet, FOOT)).toBe(true);
      // 折线逐 16px 采样全脚盒可站：不穿墙、不穿池、不穿立物。
      for (const pt of polylinePoints(p)) {
        expect(canStandAt(ROOM, pt, FOOT), `sample ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).toBe(true);
      }
      // 相邻拐点直线段每段都被全脚盒采样校验过。
      for (let i = 1; i < p.points.length; i += 1) {
        expect(walkSegmentClear(ROOM, p.points[i - 1]!, p.points[i]!, FOOT)).toBe(true);
      }
    }
  });

  it('触发区内全部可站玩家格（含四狮旁）都能从门口规划出不穿障碍的路径，且步速有上限', () => {
    const tiles = standableTileCenters(ROOM).filter((t) => isTriggerArea(t.pos));
    expect(tiles.length).toBeGreaterThan(200);
    const durationMs = jiangfeiWalkDurationForHold(TIMING!.holdMs);
    let maxLength = 0;
    let maxSpeed = 0;
    for (const t of tiles) {
      const meet = pickJiangfeiMeetPoint(ROOM, t.pos, FOOT);
      const plan = planJiangfeiWalk(ROOM, {
        fromTile: KUNNING_POINTS.innerGate,
        from: DOOR_START,
        to: meet,
        foot: FOOT,
        durationMs,
        startDelayMs: JIANGFEI_WALK_START_DELAY_MS,
      });
      expect(plan, `player tile ${t.col},${t.row}`).not.toBeNull();
      const p = plan as JiangfeiWalkPlan;
      expect(p.points[0]).toEqual(DOOR_START);
      expect(p.points[p.points.length - 1]).toEqual(meet);
      // 逐点采样（8px 步长）确认整条折线全脚盒可站。
      for (const pt of polylinePoints(p)) {
        if (!canStandAt(ROOM, pt, FOOT)) {
          throw new Error(`player ${t.col},${t.row} 路径压到障碍 @ ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);
        }
      }
      // BFS 原始可站格路径每一步都相邻（4 邻连续）。
      for (let i = 1; i < p.tiles.length; i += 1) {
        const a = p.tiles[i - 1]!;
        const b = p.tiles[i]!;
        expect(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])).toBe(1);
      }
      maxLength = Math.max(maxLength, p.length);
      maxSpeed = Math.max(maxSpeed, p.length / (p.durationMs / 1000));
    }
    // 实际统计：最长约 3264px（34 格），在 4800ms 拍内匀速走完 ≈ 745px/s（< 900 上限）。
    expect(maxLength).toBeGreaterThan(2500);
    expect(maxLength).toBeLessThanOrEqual(3600);
    expect(maxSpeed).toBeLessThanOrEqual(900);
  });

  it('内门关闭时起点吸附到门前可站格（绝不从墙内起步），路径仍全脚盒可站', () => {
    const closed = kunningRoom({ innerOpen: false, yangxinOpen: false });
    const meet = pickJiangfeiMeetPoint(closed, POOL_CENTER, FOOT);
    const plan = planJiangfeiWalk(closed, {
      fromTile: KUNNING_POINTS.innerGate,
      to: meet,
      foot: FOOT,
      durationMs: 1000,
    });
    expect(plan).not.toBeNull();
    const p = plan as JiangfeiWalkPlan;
    const snapped = nearestStandableTile(closed, KUNNING_POINTS.innerGate[0], KUNNING_POINTS.innerGate[1], FOOT);
    expect(p.points[0]).toEqual(tileCenter(closed, snapped[0], snapped[1]));
    expect(canStandAt(closed, p.points[0]!, FOOT)).toBe(true);
    for (const pt of polylinePoints(p)) {
      expect(canStandAt(closed, pt, FOOT)).toBe(true);
    }
  });

  it('门口起点贴门槛但落在门框前方绘制层（拍头对门时不被宫门容器挡没）', () => {
    const mapHeight = ROOM.size[1] * ROOM.tileSize;
    const maxRow = Math.max(...KUNNING_POINTS.innerGateDoor.map(([, r]) => r));
    const gateDepth = characterDepth((maxRow + 1) * ROOM.tileSize, mapHeight);
    expect(JIANGFEI_DOOR_STEP_OFFSET).toBe(52);
    expect(DOOR_START.y).toBeGreaterThan(GATE_CENTER.y);
    expect(canStandAt(ROOM, DOOR_START, FOOT)).toBe(true);
    expect(characterDepth(DOOR_START.y, mapHeight)).toBeGreaterThan(gateDepth);
    // 门格正中心仍在门框层后面（说明起点南移是必要的）。
    expect(characterDepth(GATE_CENTER.y, mapHeight)).toBeLessThan(gateDepth);
  });

  it('pickJiangfeiMeetPoint 保留旧候选偏移与回退到可站格中心的口径', () => {
    expect(JIANGFEI_MEET_OFFSETS[0]).toEqual([0, -1.75]);
    const near = nearestStandableTile(ROOM, 32, 44, FOOT);
    expect(near).toEqual([32, 44]);
    const meet = pickJiangfeiMeetPoint(ROOM, POOL_CENTER, FOOT);
    expect(meet).toEqual(tileCenter(ROOM, 32, 42));
    const path = findStandableTilePath(ROOM, [32, 22], [32, 42], FOOT);
    expect(path?.[0]).toEqual([32, 22]);
    expect(path?.[path.length - 1]).toEqual([32, 42]);
  });
});

describe('4-B 蒋妃步行：按时间采样（60fps 逐帧连续、无瞬移）', () => {
  const playerPos = POOL_CENTER;
  const meet = pickJiangfeiMeetPoint(ROOM, playerPos, FOOT);
  const durationMs = jiangfeiWalkDurationForHold(TIMING!.holdMs);
  const plan = planJiangfeiWalk(ROOM, {
    fromTile: KUNNING_POINTS.innerGate,
    from: DOOR_START,
    to: meet,
    foot: FOOT,
    durationMs,
    startDelayMs: JIANGFEI_WALK_START_DELAY_MS,
  }) as JiangfeiWalkPlan;

  it('开场停顿停在门口，随后匀速走完、到站后不再移动', () => {
    expect(sampleJiangfeiWalk(plan, 0).x).toBe(DOOR_START.x);
    expect(sampleJiangfeiWalk(plan, 0).y).toBe(DOOR_START.y);
    expect(sampleJiangfeiWalk(plan, JIANGFEI_WALK_START_DELAY_MS - 1).moving).toBe(false);
    expect(sampleJiangfeiWalk(plan, JIANGFEI_WALK_START_DELAY_MS + 1).moving).toBe(true);
    const end = sampleJiangfeiWalk(plan, JIANGFEI_WALK_START_DELAY_MS + durationMs);
    expect(end).toMatchObject({ x: meet.x, y: meet.y, progress: 1, arrived: true, moving: false });
    const after = sampleJiangfeiWalk(plan, JIANGFEI_WALK_START_DELAY_MS + durationMs + 2000);
    expect(after).toMatchObject({ x: meet.x, y: meet.y, arrived: true, moving: false });
  });

  it('60fps 逐帧位移连续（绝无一次 > 1 格，实际 ≤ 13px/帧），且始终在全脚盒可站位置', () => {
    const dt = 1000 / 60;
    const totalMs = JIANGFEI_WALK_START_DELAY_MS + durationMs + 240;
    let prev = sampleJiangfeiWalk(plan, 0);
    let maxStep = 0;
    let movedFrames = 0;
    const seen = new Set<string>();
    for (let t = dt; t <= totalMs; t += dt) {
      const cur = sampleJiangfeiWalk(plan, t);
      const step = Math.hypot(cur.x - prev.x, cur.y - prev.y);
      maxStep = Math.max(maxStep, step);
      expect(step, `t=${t.toFixed(1)}`).toBeLessThanOrEqual(TILE);
      expect(canStandAt(ROOM, cur, FOOT)).toBe(true);
      if (cur.moving) movedFrames += 1;
      seen.add(`${Math.round(cur.x)},${Math.round(cur.y)}`);
      prev = cur;
    }
    // 步速 = 路程/时长；60fps 单帧位移应远小于一格（此处约 12px/帧）。
    expect(maxStep).toBeLessThanOrEqual(20);
    expect(maxStep).toBeGreaterThan(5);
    expect(movedFrames).toBeGreaterThan(150);
    // 全程至少覆盖从门口到落点的一路多格，不是原地或两段跳。
    expect(plan.length).toBeGreaterThan(TILE * 10);
    expect(seen.size).toBeGreaterThan(50);
  });
});

describe('4-B 蒋妃步行：时间线拍时长与台词顺序护栏', () => {
  it('jiangfeiRun 拍时长 = 起步停顿 + 纯走路时长 + 拍尾余量；reducedHoldMs 保留 350', () => {
    expect(TIMING).toEqual({ holdMs: 4800, reducedHoldMs: 350 });
    const durationMs = jiangfeiWalkDurationForHold(TIMING!.holdMs);
    expect(durationMs).toBe(TIMING!.holdMs - JIANGFEI_WALK_START_DELAY_MS - JIANGFEI_WALK_ARRIVAL_BUFFER_MS);
    // 纯走路时长足以覆盖触发区最长路径（3264px → ≈745px/s ≤ 900px/s 上限）。
    expect(durationMs).toBeGreaterThanOrEqual(4000);
    expect(jiangfeiWalkDurationForHold(1000)).toBeGreaterThan(0);
  });

  it('fountainSolved 仍按 water-converge → barrier-shatter → door-open → 台词1 → jiangfei-run → jiangfei-freeze → 台词2… 顺序播放', () => {
    const steps = buildKunningTimelineSteps(KUNNING_SCRIPT.fountainSolved);
    const cueLists = steps.filter((s) => s.kind === 'cue-group').map((s) => (s.kind === 'cue-group' ? s.cues : []));
    expect(cueLists[0]).toEqual(['water-converge']);
    expect(cueLists[1]).toEqual(['barrier-shatter']);
    expect(cueLists[2]).toEqual(['door-open']);
    const runIdx = steps.findIndex((s) => s.kind === 'cue-group' && s.cues.includes('jiangfei-run' as never));
    const freezeIdx = steps.findIndex((s) => s.kind === 'cue-group' && s.cues.includes('jiangfei-freeze' as never));
    expect(runIdx).toBeGreaterThan(2);
    expect(freezeIdx).toBe(runIdx + 1);
    const secondLine = steps.findIndex(
      (s) => s.kind === 'lines' && s.lines.some((l) => l.text.includes('陛下，您终于——……不对，你不是陛下。')),
    );
    expect(secondLine).toBe(freezeIdx + 1);
    // run 拍与 freeze 拍不并行（保留因果先后：走完停稳后才定身/出第 2 句台词）。
    expect(cueLists.some((c) => c.includes('jiangfei-run' as never) && c.includes('jiangfei-freeze' as never))).toBe(false);
  });
});

describe('4-B 蒋妃步行：场景接线源码护栏', () => {
  const scene = read('src/world/kunning-scene-core.ts');
  const actor = read('src/actors/kunning-jiangfei.ts');

  it('旧「B 段瞬移落点上方 2.2 格 + cueProgress 0.42 切镜」已彻底删除', () => {
    expect(scene).not.toContain('advanceJiangfeiRunStageB');
    expect(scene).not.toContain('tileSize * 2.2');
    expect(scene).not.toContain('>= 0.42');
    // 不再对 jiangfeiNpcPos 挂位移 tween（走路完全由逐帧采样驱动，跳过时无残留 tween 可留）。
    expect(scene).not.toContain('targets: this.jiangfeiNpcPos');
  });

  it('startJiangfeiRunSequence 用纯逻辑动线从内门起点规划；updateCueAnimations 逐帧采样推进', () => {
    const startFn = scene.slice(scene.indexOf('private startJiangfeiRunSequence'), scene.indexOf('private updateJiangfeiWalk'));
    expect(startFn).toContain('KUNNING_CUE_TIMING[KUNNING_CUES.jiangfeiRun]');
    expect(startFn).toContain('planJiangfeiWalk(this.room');
    expect(startFn).toContain('fromTile: startTile');
    expect(startFn).toContain('from: doorStep');
    expect(startFn).toContain('JIANGFEI_DOOR_STEP_OFFSET');
    expect(startFn).toContain('to: meet');
    expect(startFn).toContain('foot: KITCHEN_PLAYER_FOOT');
    expect(startFn).toContain('jiangfeiWalkDurationForHold(timing.holdMs)');
    expect(startFn).toContain('this.jiangfeiWalk = plan');
    // 拍头先瞬时切镜对门（她在屏内站定停顿后再迈步），起步停顿由 plan.startDelayMs 控制。
    expect(startFn).toContain('this.panCameraTo(start.x, start.y + 24, 1)');
    expect(startFn).toContain('startDelayMs: JIANGFEI_WALK_START_DELAY_MS');
    const updateFn = scene.slice(scene.indexOf('private updateJiangfeiWalk'), scene.indexOf('private applyJiangfeiWalkCamera'));
    expect(updateFn).toContain('sampleJiangfeiWalk(plan, this.jiangfeiWalkElapsed)');
    expect(updateFn).toContain('this.jiangfeiNpc.update(dtMs, this.jiangfeiNpcPos)');
    expect(updateFn).toContain('this.applyJiangfeiWalkCamera(plan, sample.progress)');
    expect(updateFn).toContain('this.finishJiangfeiRunLanding()');
    const cueFn = scene.slice(scene.indexOf('private updateCueAnimations'), scene.indexOf('private spawnJiangfeiNpc'));
    expect(cueFn).toContain('this.updateJiangfeiWalk(dtMs)');
    expect(cueFn).not.toContain('cueProgress()');
  });

  it('镜头跟拍：门口定格 → 跟住蒋妃 → 尾段同框玩家与落点（沿用 panCameraTo）', () => {
    const camFn = scene.slice(scene.indexOf('private applyJiangfeiWalkCamera'), scene.indexOf('private jiangfeiRunEndFrame'));
    expect(camFn).toContain('doorFrame');
    expect(camFn).toContain('followFrame');
    expect(camFn).toContain('this.jiangfeiRunEndFrame(meet)');
    expect(camFn).toContain('this.panCameraTo(x, y, 0)');
    const endFn = scene.slice(scene.indexOf('private jiangfeiRunEndFrame'), scene.indexOf('private finishJiangfeiRunLanding'));
    expect(endFn).toContain('(this.player.position.x + meet.x) / 2');
    expect(endFn).toContain('(this.player.position.y + meet.y) / 2 - 20');
  });

  it('reduced 口径 = 直接落位（无 tween、无中途闪现）；正常模式绝不直接落位', () => {
    const startFn = scene.slice(scene.indexOf('private startJiangfeiRunSequence'), scene.indexOf('private updateJiangfeiWalk'));
    const reducedIdx = startFn.indexOf('if (this.reduced)');
    const normalPlanIdx = startFn.indexOf('const plan = planJiangfeiWalk');
    expect(reducedIdx).toBeGreaterThanOrEqual(0);
    expect(normalPlanIdx).toBeGreaterThan(reducedIdx);
    const reducedBlock = startFn.slice(reducedIdx, normalPlanIdx);
    expect(reducedBlock).toContain('this.spawnJiangfeiNpc(meet)');
    expect(reducedBlock).toContain('this.finishJiangfeiRunLanding()');
    expect(reducedBlock).not.toContain('tweens.add');
    expect(reducedBlock).not.toContain('planJiangfeiWalk');
    // 正常路径只有「无路可走兜底」才直接落位（plan 为空时）。
    const normalBlock = startFn.slice(normalPlanIdx);
    const finishCalls = normalBlock.split('this.finishJiangfeiRunLanding()').length - 1;
    expect(finishCalls).toBe(1);
    expect(normalBlock).toContain('if (!plan || plan.length <= 0.0001)');
  });

  it('finishJiangfeiRunLanding 幂等：kill 残留 tween、清空步行动线、到落点并面向玩家', () => {
    const fn = scene.slice(scene.indexOf('private finishJiangfeiRunLanding'), scene.indexOf('private faceJiangfeiNpcTowardPlayer'));
    expect(fn).toContain('if (!this.jiangfeiNpc || !this.jiangfeiNpcPos) return;');
    expect(fn).toContain('this.tweens.killTweensOf(this.jiangfeiNpcPos)');
    expect(fn).toContain('this.jiangfeiRunStaged = true');
    expect(fn).toContain('this.jiangfeiWalk = null');
    expect(fn).toContain('this.jiangfeiWalkElapsed = 0');
    expect(fn).toContain('this.jiangfeiNpcPos.x = meet.x');
    expect(fn).toContain('this.jiangfeiNpcPos.y = meet.y');
    expect(fn).toContain('this.faceJiangfeiNpcTowardPlayer()');
    // 清理与入口重置也归零步行动线，重进 4-B 不会沿用上次进度。
    const clearFn = scene.slice(scene.indexOf('private clearCueArtifacts'), scene.indexOf('// ------', scene.indexOf('private clearCueArtifacts')));
    expect(clearFn).toContain('this.jiangfeiWalk = null');
    expect(clearFn).toContain('this.jiangfeiWalkElapsed = 0');
    const resetFn = scene.slice(scene.indexOf('protected override resetMapEntryState'), scene.indexOf('protected override disposeOpeningObjects'));
    expect(resetFn).toContain('this.jiangfeiWalk = null');
    expect(resetFn).toContain('this.jiangfeiWalkElapsed = 0');
  });

  it('蒋妃仍用八方向行走素材 + KunningJiangfeiBody 位移算朝向/gait 步态（18 帧）', () => {
    expect(actor).toContain("from '../assets/keys'");
    expect(actor).toContain('KUNNING_WALK_FRAME');
    expect(actor).toContain('facingFromVector(\n        position.x - this.lastX');
    expect(actor).toContain('const frame = gaitFrame(this.walkDistance, frameCount)');
    expect(actor).toContain('this.pose.apply(key, frame, kunningJiangfeiScale())');
    // 到达停稳后场景调用 faceJiangfeiNpcTowardPlayer → face(facingFromVector(玩家-蒋妃))。
    const faceFn = scene.slice(scene.indexOf('private faceJiangfeiNpcTowardPlayer'), scene.indexOf('private computeJiangfeiMeetPoint'));
    expect(faceFn).toContain('facingFromVector(this.player.position.x - this.jiangfeiNpcPos.x');
    expect(faceFn).toContain('this.jiangfeiNpc.face(f)');
  });
});
