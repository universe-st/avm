import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kitchenMovement, RUN_STICK_THRESHOLD } from '../src/map/core/kitchen-movement';

/**
 * 御膳房探索「走 / 跑 / 潜行」输入合成（2026-12-13 A02）。
 *
 * 用户要求：`WASD`/方向移动；**按住 R 跑步、松开走**；`Shift` 潜行优先；
 * `R` 单按、方向对消都不产生跑步暴露；摇杆保持「幅度 > 0.88」规则。
 * 这里守纯函数语义与场景接线，实机测速在 `.evidence/docs/screenshots/ui-20261213/A02/`。
 */
describe('御膳房移动输入 kitchenMovement', () => {
  it('按住 R + 键盘方向 = 跑步；松开 R 回到走', () => {
    const run = kitchenMovement(0, -1, true, false);
    expect(run.direction).toEqual({ x: 0, y: -1 });
    expect(run.moving).toBe(true);
    expect(run.running).toBe(true);

    const walk = kitchenMovement(0, -1, false, false);
    expect(walk.direction).toEqual({ x: 0, y: -1 });
    expect(walk.moving).toBe(true);
    expect(walk.running).toBe(false);
  });

  it('R 单按不产生方向、不跑步（松开 R 也没有残留跑步态）', () => {
    const idle = kitchenMovement(0, 0, true, false);
    expect(idle.direction).toEqual({ x: 0, y: 0 });
    expect(idle.moving).toBe(false);
    expect(idle.running).toBe(false);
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
  });

  it('摇杆幅度规则保持：严格 > 0.88 才算跑，R 不修饰摇杆', () => {
    expect(RUN_STICK_THRESHOLD).toBe(0.88);

    const below = kitchenMovement(0, 0, false, false, { x: 0.87, y: 0 });
    expect(below.moving).toBe(true);
    expect(below.running).toBe(false);

    const edge = kitchenMovement(0, 0, false, false, { x: 0.88, y: 0 });
    expect(edge.running).toBe(false);

    const above = kitchenMovement(0, 0, false, false, { x: 0.89, y: 0 });
    expect(above.running).toBe(true);

    // 摇杆本身没到阈值时，按 R 也不会把它变成跑步（R 只修饰键盘方向）。
    const stickWithR = kitchenMovement(0, 0, true, false, { x: 0.5, y: 0 });
    expect(stickWithR.running).toBe(false);
  });

  it('键盘方向 + 小幅度摇杆合成后归一化，跑步只看键盘 R', () => {
    const result = kitchenMovement(1, 0, true, false, { x: 0, y: 0.5 });
    expect(result.moving).toBe(true);
    expect(result.running).toBe(true);
    expect(Math.hypot(result.direction.x, result.direction.y)).toBeCloseTo(1, 6);

    // 同样的合成、摇杆未到 0.88、又不按 R → 走。
    expect(kitchenMovement(1, 0, false, false, { x: 0, y: 0.5 }).running).toBe(false);
    // 摇杆推满（幅度 > 0.88）时不需要 R 也是跑。
    expect(kitchenMovement(1, 0, false, false, { x: 0, y: 1 }).running).toBe(true);
  });

  it('斜向键盘方向归一化（不会比直向快）', () => {
    const diagonal = kitchenMovement(1, -1, false, false);
    expect(Math.hypot(diagonal.direction.x, diagonal.direction.y)).toBeCloseTo(1, 6);
    const straight = kitchenMovement(1, 0, false, false);
    expect(Math.hypot(straight.direction.x, straight.direction.y)).toBeCloseTo(1, 6);
  });

  it('NaN 输入退回静止，不抛错、不误判跑步', () => {
    const result = kitchenMovement(Number.NaN, 0, true, false);
    expect(result.moving).toBe(false);
    expect(result.running).toBe(false);
  });
});

describe('御膳房移动接线（源码级）', () => {
  const scene = readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8');

  it('场景只走 kitchenMovement 合成输入，不再自己写第二套跑步判定', () => {
    expect(scene).toContain("import { kitchenMovement } from '../map/core/kitchen-movement';");
    expect(scene).toContain('kitchenMovement(\n      ix, iy, keys?.R.isDown === true, this.sneak, this.joystick?.vector,');
    expect(scene).not.toContain('this.running = Math.hypot');
    // 速度只有一处映射：潜行 > 跑步 > 走。
    expect(scene).toContain('const speed = this.sneak ? SNEAK_SPEED : this.running ? RUN_SPEED : WALK_SPEED;');
    for (const speed of ['const WALK_SPEED = 250;', 'const RUN_SPEED = 380;', 'const SNEAK_SPEED = 130;']) {
      expect(scene).toContain(speed);
    }
  });

  it('R 和 WASD / 方向键一起注册成移动键（R 只做修饰，不进事件表）', () => {
    expect(scene).toContain("keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,R')");
    expect(scene).toContain('readonly R: Phaser.Input.Keyboard.Key;');
    // E / K / Shift 是事件键，不能混进每帧 reset 的移动键表。
    expect(scene).not.toContain("addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,R,E");
  });

  it('控制锁每帧只 reset 移动键，且失焦/弹窗期间会清 running', () => {
    expect(scene).toContain('if (blocked) {\n      this.running = false;\n      if (this.keys) {\n        for (const key of Object.values(this.keys)) if (key.isDown) key.reset();');
    // 控制锁列表覆盖地图 / 菜单 / 教程 / 选项 / 演出 / 对话等所有暂停源。
    for (const gate of [
      'this.mapOpen',
      "this.menuModal?.open === true",
      "this.answerModal?.open === true",
      "this.flightModal?.open === true",
      "this.tutorial?.open === true",
      'this.dialogue !== null',
      'this.beatLock',
      'this.hidden !== null',
    ]) {
      expect(scene).toContain(gate);
    }
  });

  it('四个 keydown 处理器都拦系统按键重复（按住 Shift 不会来回开关潜行）', () => {
    const handlerStarts = ['private onInteractKey', 'private onBackstabKey', 'private onSneakKey', 'private onAdvanceKey'];
    for (const start of handlerStarts) {
      const from = scene.indexOf(start);
      expect(from, `${start} 未找到`).toBeGreaterThan(0);
      const body = scene.slice(from, from + 520);
      expect(body, `${start} 缺少 event.repeat 闸门`).toContain('if (event.repeat) return;');
    }
    // 重复键闸门不能把 preventDefault 也挡掉：先 preventDefault，再早退。
    const sneakAt = scene.indexOf('private onSneakKey');
    const sneakBody = scene.slice(sneakAt, sneakAt + 520);
    expect(sneakBody.indexOf('event.preventDefault()')).toBeLessThan(sneakBody.indexOf('if (event.repeat) return;'));
  });

  it('调试快照暴露 running，实机测速不靠截图猜', () => {
    expect(scene).toContain('running: this.running,');
  });
});