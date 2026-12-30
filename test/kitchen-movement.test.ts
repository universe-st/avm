import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  kitchenMovement,
  RUN_SPEED,
  RUN_STICK_EXIT_THRESHOLD,
  RUN_STICK_THRESHOLD,
  SNEAK_SPEED,
  STICK_DEADZONE,
  STICK_FINE_MAX,
  STICK_WALK_MAX,
  WALK_SPEED,
} from '../src/map/core/kitchen-movement';

/**
 * 御膳房探索「走 / 跑 / 潜行 + 摇杆力度分区」输入合成。
 *
 * A02（2026-12-13）：`WASD`/方向移动；按住 R 跑步；`Shift` 潜行优先；
 * R 单按、方向对消都不产生跑步暴露。
 * A06（2026-12-14）：按用户最初力度表加中心死区（0–12%）、小步（12–35%）、
 * 正常走（35–75%）、加速（75–90%）、跑步（90–100%），并给跑步加减速迟滞。
 * 实机测速在 `.evidence/docs/screenshots/ui-20261213/A06/`。
 */
describe('御膳房移动输入 kitchenMovement', () => {
  it('按住 R + 键盘方向 = 跑步；松开 R 回到走', () => {
    const run = kitchenMovement(0, -1, true, false);
    expect(run.direction).toEqual({ x: 0, y: -1 });
    expect(run.moving).toBe(true);
    expect(run.running).toBe(true);
    expect(run.speedScale).toBeCloseTo(RUN_SPEED / WALK_SPEED, 6);

    const walk = kitchenMovement(0, -1, false, false);
    expect(walk.direction).toEqual({ x: 0, y: -1 });
    expect(walk.moving).toBe(true);
    expect(walk.running).toBe(false);
    expect(walk.speedScale).toBe(1);
  });

  it('R 单按不产生方向、不跑步（松开 R 也没有残留跑步态）', () => {
    const idle = kitchenMovement(0, 0, true, false);
    expect(idle.direction).toEqual({ x: 0, y: 0 });
    expect(idle.moving).toBe(false);
    expect(idle.running).toBe(false);
    expect(idle.speedScale).toBe(0);
  });

  it('方向对消：W+S / A+D 即使按住 R 也是静止且不跑步', () => {
    // 场景层把 W/S、A/D 先合成成 0/±1，再交进来；纯函数看到的正是「对消后的 0」。
    const verticalCancel = kitchenMovement(0, -1 + 1, true, false);
    const horizontalCancel = kitchenMovement(-1 + 1, 0, true, false);
    expect(verticalCancel.direction).toEqual({ x: 0, y: 0 });
    expect(horizontalCancel.direction).toEqual({ x: 0, y: 0 });
    expect(verticalCancel.moving).toBe(false);
    expect(horizontalCancel.moving).toBe(false);
    expect(verticalCancel.running).toBe(false);
    expect(horizontalCancel.running).toBe(false);
  });

  it('Shift 潜行优先：按着 R、方向有效也只算走，不算跑步暴露', () => {
    const sneakRun = kitchenMovement(0, -1, true, true);
    expect(sneakRun.moving).toBe(true);
    expect(sneakRun.running).toBe(false);

    // 潜行 + 满摇杆同样不跑。
    const sneakStick = kitchenMovement(0, 0, false, true, { x: 0, y: 1 });
    expect(sneakStick.moving).toBe(true);
    expect(sneakStick.running).toBe(false);
    // 潜行的实际速度由场景固定为 SNEAK_SPEED（130），不被摇杆倍率改。
    expect(SNEAK_SPEED).toBe(130);
  });

  it('A06 死区：0–12% 不产生位移，也不进入任何分区', () => {
    expect(STICK_DEADZONE).toBe(0.12);
    for (const magnitude of [0, 0.05, 0.12]) {
      const result = kitchenMovement(0, 0, false, false, { x: magnitude, y: 0 });
      expect(result.moving, `magnitude ${magnitude}`).toBe(false);
      expect(result.direction).toEqual({ x: 0, y: 0 });
      expect(result.running).toBe(false);
      expect(result.speedScale).toBe(0);
      expect(result.zone).toBe(magnitude === 0 ? 'none' : 'dead');
    }
  });

  it('A06 力度分区：小步 / 走 / 加速 / 跑与速度倍率连续', () => {
    expect(STICK_FINE_MAX).toBe(0.35);
    expect(STICK_WALK_MAX).toBe(0.75);
    expect(RUN_STICK_THRESHOLD).toBe(0.90);

    // 12–35% 小步：方向有效，但倍率小于 1，且随幅度上升。
    const fineLow = kitchenMovement(0, 0, false, false, { x: 0.16, y: 0 });
    const fineHigh = kitchenMovement(0, 0, false, false, { x: 0.3, y: 0 });
    expect(fineLow.zone).toBe('fine');
    expect(fineHigh.zone).toBe('fine');
    expect(fineLow.moving).toBe(true);
    expect(fineLow.running).toBe(false);
    expect(fineLow.speedScale).toBeGreaterThan(0);
    expect(fineLow.speedScale).toBeLessThan(1);
    expect(fineHigh.speedScale).toBeGreaterThan(fineLow.speedScale);
    expect(fineHigh.speedScale).toBeLessThan(1);

    // 35–75% 正常走：倍率恒为 1（与键盘走同速）。
    for (const magnitude of [0.35, 0.5, 0.74]) {
      const walk = kitchenMovement(0, 0, false, false, { x: magnitude, y: 0 });
      expect(walk.zone, `magnitude ${magnitude}`).toBe('walk');
      expect(walk.running).toBe(false);
      expect(walk.speedScale).toBeCloseTo(1, 6);
    }

    // 75–90% 加速：倍率从 1 连续升向跑速，但还没进入跑步。
    const accelLow = kitchenMovement(0, 0, false, false, { x: 0.76, y: 0 });
    const accelHigh = kitchenMovement(0, 0, false, false, { x: 0.89, y: 0 });
    expect(accelLow.zone).toBe('accelerate');
    expect(accelHigh.zone).toBe('accelerate');
    expect(accelLow.running).toBe(false);
    expect(accelHigh.running).toBe(false);
    expect(accelLow.speedScale).toBeGreaterThan(1);
    expect(accelHigh.speedScale).toBeGreaterThan(accelLow.speedScale);
    expect(accelHigh.speedScale).toBeLessThan(RUN_SPEED / WALK_SPEED);

    // 90–100% 是跑步；正好 0.90 也进入跑步（原规划 90–100%）。
    const edge = kitchenMovement(0, 0, false, false, { x: 0.9, y: 0 });
    expect(edge.running).toBe(true);
    expect(edge.zone).toBe('run');
    const run = kitchenMovement(0, 0, false, false, { x: 0.95, y: 0 });
    expect(run.zone).toBe('run');
    expect(run.running).toBe(true);
    expect(run.speedScale).toBeCloseTo(RUN_SPEED / WALK_SPEED, 6);
  });

  it('A06 跑步迟滞：入跑 0.90、出跑 0.84，临界值不来回抖', () => {
    expect(RUN_STICK_EXIT_THRESHOLD).toBe(0.84);
    // 从走进入：0.86 不够，0.91 才跑。
    expect(kitchenMovement(0, 0, false, false, { x: 0.86, y: 0 }, false).running).toBe(false);
    const enter = kitchenMovement(0, 0, false, false, { x: 0.91, y: 0 }, false);
    expect(enter.running).toBe(true);
    expect(enter.stickRunning).toBe(true);

    // 已在跑：0.86 仍保持跑步，掉到 0.84 以下才退出。
    const hold = kitchenMovement(0, 0, false, false, { x: 0.86, y: 0 }, true);
    expect(hold.running).toBe(true);
    expect(hold.speedScale).toBeCloseTo(RUN_SPEED / WALK_SPEED, 6);
    expect(hold.stickRunning).toBe(true);
    const holdEdge = kitchenMovement(0, 0, false, false, { x: 0.84, y: 0 }, true);
    expect(holdEdge.running).toBe(true);
    const exit = kitchenMovement(0, 0, false, false, { x: 0.83, y: 0 }, true);
    expect(exit.running).toBe(false);
    expect(exit.stickRunning).toBe(false);
    expect(exit.speedScale).toBeLessThan(RUN_SPEED / WALK_SPEED);
  });

  it('A06 松手 / 死区会清掉跑步锁存，速度倍率归零', () => {
    const released = kitchenMovement(0, 0, false, false, { x: 0, y: 0 }, true);
    expect(released.moving).toBe(false);
    expect(released.running).toBe(false);
    expect(released.stickRunning).toBe(false);
    expect(released.speedScale).toBe(0);

    const inDeadzone = kitchenMovement(0, 0, false, false, { x: 0.1, y: 0 }, true);
    expect(inDeadzone.moving).toBe(false);
    expect(inDeadzone.stickRunning).toBe(false);
  });

  it('摇杆独立判跑，R 不修饰摇杆；键盘方向不吃摇杆模拟量', () => {
    // 摇杆 0.95：不按 R 也跑；按 R 不会改变摇杆的判定。
    expect(kitchenMovement(0, 0, false, false, { x: 0.95, y: 0 }).running).toBe(true);
    expect(kitchenMovement(0, 0, true, false, { x: 0.95, y: 0 }).running).toBe(true);
    // 摇杆 0.5 + 按 R：R 只修饰键盘方向，摇杆仍按走的倍率。
    const stickWithR = kitchenMovement(0, 0, true, false, { x: 0.5, y: 0 });
    expect(stickWithR.running).toBe(false);
    expect(stickWithR.speedScale).toBe(1);

    // 键盘方向 + 小幅度摇杆：键盘是数字输入，速度仍是完整走路。
    const mixed = kitchenMovement(1, 0, false, false, { x: 0, y: 0.2 });
    expect(mixed.moving).toBe(true);
    expect(mixed.running).toBe(false);
    expect(mixed.speedScale).toBe(1);
    expect(Math.hypot(mixed.direction.x, mixed.direction.y)).toBeCloseTo(1, 6);
  });

  it('键盘按住 R 仍是两档：走 1 / 跑 1.52，不经过摇杆分区', () => {
    expect(kitchenMovement(1, 0, false, false).speedScale).toBe(1);
    expect(kitchenMovement(1, 0, true, false).speedScale).toBeCloseTo(RUN_SPEED / WALK_SPEED, 6);
    // 键盘走路时摇杆在死区里也不会把方向带偏。
    const keyboardWithJitter = kitchenMovement(1, 0, false, false, { x: 0.05, y: 0.08 });
    expect(keyboardWithJitter.direction).toEqual({ x: 1, y: 0 });
  });

  it('斜向摇杆归一化（不会比直向快）', () => {
    const diagonal = kitchenMovement(0, 0, false, false, { x: 0.6, y: -0.6 });
    expect(Math.hypot(diagonal.direction.x, diagonal.direction.y)).toBeCloseTo(1, 6);
    const straight = kitchenMovement(0, 0, false, false, { x: 0.6, y: 0 });
    expect(Math.hypot(straight.direction.x, straight.direction.y)).toBeCloseTo(1, 6);
  });

  it('NaN 输入退回静止，不抛错、不误判跑步', () => {
    const result = kitchenMovement(Number.NaN, 0, true, false);
    expect(result.moving).toBe(false);
    expect(result.running).toBe(false);
    expect(result.speedScale).toBe(0);
    const badStick = kitchenMovement(0, 0, false, false, { x: Number.NaN, y: Number.POSITIVE_INFINITY });
    expect(badStick.moving).toBe(false);
    expect(badStick.running).toBe(false);
  });
});

describe('御膳房移动接线（源码级）', () => {
  const scene = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
  const base = readFileSync('src/explore/explore-scene.ts', 'utf8');
  const all = `${scene}\n${base}`;

  it('场景只走 kitchenMovement 合成输入，不再自己写第二套跑步判定', () => {
    expect(scene).toContain('} from \'../map/core/kitchen-movement\';');
    expect(scene).toContain('kitchenMovement(');
    // 摇杆向量/锁存由基类 updateMovement 传进 sampleMovement（场景只合成输入）。
    expect(base).toContain('this.joystick?.vector ?? { x: 0, y: 0 },');
    expect(base).toContain('this.stickRunning,');
    expect(scene).not.toContain('this.running = Math.hypot');
    // 速度只有一处映射：潜行 > 跑步 > 走 × 摇杆力度倍率（数值与常量同源，基类唯一一处）。
    expect(base).toContain(
      'const speed = this.sneak ? 130 : running ? 380 : 250 * speedScale;',
    );
    expect(scene).not.toContain('const speed = this.sneak');
    // 三档常量来自移动纯函数（唯一真值），场景不再手写第二份。
    expect(scene).not.toContain('const WALK_SPEED = 250;');
    expect(WALK_SPEED).toBe(250);
    expect(RUN_SPEED).toBe(380);
    expect(SNEAK_SPEED).toBe(130);
  });

  it('场景把跑步 / 潜行反馈收敛到摇杆（A06）', () => {
    expect(base).toContain("this.joystick?.setMode(this.sneak ? 'sneak' : running ? 'run' : 'walk');");
    expect(all).toContain('this.stickRunning = stickRunning;');
    expect(scene).toContain('this.stickZone = zone;');
  });

  it('R 和 WASD / 方向键一起注册成移动键（R 只做修饰，不进事件表）', () => {
    expect(base).toContain("keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,R')");
    expect(base).toContain('readonly R: Phaser.Input.Keyboard.Key;');
    // E / K / Shift 是事件键，不能混进每帧 reset 的移动键表。
    expect(base).not.toContain("addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,R,E");
  });

  it('控制锁每帧只 reset 移动键，且失焦/弹窗期间会清 running', () => {
    expect(scene).toMatch(/if \(blocked\) \{\s*this\.running = false;\s*this\.moveSpeed = 0;/);
    expect(scene).toContain('for (const key of Object.values(this.keys)) if (key.isDown) key.reset();');
    // 控制锁列表覆盖地图 / 菜单 / 教程 / 选项 / 演出 / 对话等所有暂停源（基类 hardPaused + 子类 hardPaused/worldBusy）。
    for (const gate of [
      'this.mapOpen',
      "this.menuModal?.open === true",
      "this.tutorial?.active === true",
      'this.dialogue !== null',
      'this.beatLock',
      'this.hidden !== null',
      'this.timedResponse.isOpen()',
    ]) {
      expect(all).toContain(gate);
    }
  });

  it('四个 keydown 处理器都拦系统按键重复（按住 Shift 不会来回开关潜行）', () => {
    const handlerStarts = ['private onInteractKey', 'private onAttackKey', 'private onSneakKey', 'private onAdvanceKey'];
    for (const start of handlerStarts) {
      const from = base.indexOf(start);
      expect(from, `${start} 未找到`).toBeGreaterThan(0);
      const body = base.slice(from, from + 520);
      expect(body, `${start} 缺少 event.repeat 闸门`).toContain('if (event.repeat) return;');
    }
    // 重复键早退发生在动作调用之前（按住 Shift 不会来回开关潜行）；preventDefault 仍在动作之前。
    const sneakAt = base.indexOf('private onSneakKey');
    const sneakBody = base.slice(sneakAt, sneakAt + 520);
    expect(sneakBody.indexOf('if (event.repeat) return;')).toBeLessThan(sneakBody.indexOf('this.toggleSneak()'));
    expect(sneakBody.indexOf('event.preventDefault()')).toBeLessThan(sneakBody.indexOf('this.toggleSneak()'));
  });

  it('调试快照暴露 running / 摇杆分区 / 实际速度，实机测速不靠截图猜', () => {
    expect(scene).toContain('running: this.running,');
    expect(scene).toContain('stickZone: this.stickZone,');
    expect(scene).toContain('stickRunning: this.stickRunning,');
    expect(scene).toContain('moveSpeed: Math.round(this.moveSpeed * 10) / 10,');
  });
});
