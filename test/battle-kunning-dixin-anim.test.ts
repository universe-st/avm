import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DIXIN_INTERCEPT,
  planDixinRedirectAnimation,
} from '../src/battle/dixin-anim';
import { meleeStrikePoint, planBattleLayout, type BattlePoint } from '../src/battle/layout';

/**
 * 邮件 uid=293 · 帝心所钟代承动画：玩家仍朝蒋妃出招、挡刀友方移到攻击线上拦刀。
 * 纯几何（planDixinRedirectAnimation）+ 场景源码接线护栏。
 */

const root = process.cwd();
const scene = readFileSync(join(root, 'src/scenes/battle-ch01-scene.ts'), 'utf8');

function distanceToLine(point: BattlePoint, a: BattlePoint, b: BattlePoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 1e-9) return Math.hypot(point.x - a.x, point.y - a.y);
  return Math.abs(dy * point.x - dx * point.y + b.x * a.y - b.y * a.x) / length;
}

function distance(a: BattlePoint, b: BattlePoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

describe('帝心所钟代承动画几何（纯函数）', () => {
  const layout = planBattleLayout(720, 1558);
  const from = layout.slots.left;
  const intended = layout.slots.right;
  const blocker = layout.slots.upperRight;

  it('玩家冲刺落点沿用「玩家 → 蒋妃」的近身落位，不再朝挡刀友方槽位', () => {
    const plan = planDixinRedirectAnimation({ from, intended, spacing: layout.spacing });
    expect(plan).not.toBeNull();
    if (!plan) return;
    expect(plan.playerStrike).toEqual(meleeStrikePoint(from, intended, layout.spacing));
    // 玩家冲刺落点仍落在玩家→蒋妃连线上，且贴近蒋妃（而不是挡刀友方的 upperRight 槽位）。
    expect(distanceToLine(plan.playerStrike, from, intended)).toBeLessThan(1);
    expect(distance(plan.playerStrike, intended)).toBeLessThan(distance(plan.playerStrike, from));
    expect(distance(plan.playerStrike, blocker)).toBeGreaterThan(distance(plan.playerStrike, intended));
    // 朝右（蒋妃在右）出招。
    expect(plan.facesRight).toBe(true);
  });

  it('拦截点严格落在「玩家 → 蒋妃」攻击线上、蒋妃与玩家刀位之间，距离蒋妃脚底有下限', () => {
    for (const [w, h] of [[720, 1558], [720, 1309]] as const) {
      const l = planBattleLayout(w, h);
      const plan = planDixinRedirectAnimation({
        from: l.slots.left,
        intended: l.slots.right,
        spacing: l.spacing,
      });
      expect(plan).not.toBeNull();
      if (!plan) continue;
      const jf = l.slots.right;
      const strike = plan.playerStrike;
      const gap = distance(strike, jf);
      // 在线上（设计 px 误差不多于 1px）：验收读数的目标就是 0。
      expect(distanceToLine(plan.intercept, l.slots.left, jf)).toBeLessThan(1);
      expect(distanceToLine(plan.intercept, jf, strike)).toBeLessThan(1);
      // 严格介于蒋妃脚下与玩家刀位之间。
      const toJf = distance(plan.intercept, jf);
      expect(toJf).toBeGreaterThan(0);
      expect(toJf).toBeGreaterThanOrEqual(DIXIN_INTERCEPT.minOffset - 1);
      expect(toJf).toBeLessThan(gap);
      // 离蒋妃比离玩家刀位更近（贴蒋妃身前挡，不把刀位顶开）。
      expect(toJf).toBeLessThanOrEqual(distance(plan.intercept, strike));
    }
  });

  it('斜向 / 蒋妃在左：朝向按蒋妃位置判断，拦截点仍在线', () => {
    const leftJf = layout.slots.left;
    const rightPlayer = layout.slots.right;
    const plan = planDixinRedirectAnimation({
      from: rightPlayer,
      intended: leftJf,
      spacing: layout.spacing,
    });
    expect(plan).not.toBeNull();
    if (!plan) return;
    expect(plan.facesRight).toBe(false);
    expect(distanceToLine(plan.intercept, rightPlayer, leftJf)).toBeLessThan(1);
    // 斜线（upperRight → right）：拦截点仍在两者连线、贴近蒋妃。
    const diagonal = planDixinRedirectAnimation({
      from: layout.slots.upperRight,
      intended: layout.slots.right,
      spacing: layout.spacing,
    });
    expect(diagonal).not.toBeNull();
    if (!diagonal) return;
    expect(distanceToLine(diagonal.intercept, layout.slots.upperRight, layout.slots.right)).toBeLessThan(1);
    expect(distance(diagonal.intercept, layout.slots.right)).toBeGreaterThanOrEqual(
      DIXIN_INTERCEPT.minOffset - 1,
    );
    expect(distance(diagonal.intercept, layout.slots.right)).toBeLessThan(
      distance(diagonal.playerStrike, layout.slots.right),
    );
  });

  it('同点 / 非法坐标退化时返回 null（调用方回退既有行为）', () => {
    expect(planDixinRedirectAnimation({ from, intended: from, spacing: 172 })).toBeNull();
    expect(
      planDixinRedirectAnimation({
        from: { x: Number.NaN, y: 10 },
        intended,
        spacing: 172,
      }),
    ).toBeNull();
    expect(
      planDixinRedirectAnimation({
        from,
        intended: { x: Number.POSITIVE_INFINITY, y: 0 },
        spacing: 172,
      }),
    ).toBeNull();
  });
});

describe('帝心所钟代承动画 · 场景接线护栏', () => {
  const attackStart = scene.indexOf('private animateAttack(');
  const attack = scene.slice(attackStart, scene.indexOf('private playDixinGuardFx('));
  const itemStart = scene.indexOf('private animateItemAttack(');
  const item = scene.slice(itemStart, scene.indexOf('private animateEnemyFace('));

  it('animateAttack：用原目标（蒋妃）槽位算冲刺/朝向，不再无条件朝 event.targetSlot 冲', () => {
    expect(attack).toContain("this.unitById(event.redirectedFrom)?.slot ?? null");
    expect(attack).toContain('planDixinRedirectAnimation({');
    expect(attack).toContain('!event.dodged && intendedPoint !== null');
    // 冲刺目标：代承时传入 intendedSlot（蒋妃），仅非代承才落回 event.targetSlot。
    expect(attack).toContain(
      'this.lungeToStrike(actor, redirectPlan && intendedSlot !== null ? intendedSlot : event.targetSlot, swing, {',
    );
    expect(attack).not.toContain('this.lungeToStrike(actor, event.targetSlot');
    // 刀刃起点也取朝蒋妃的冲刺落点，朝向按蒋妃位置（intendedPoint）判断。
    expect(attack).toContain('redirectPlan\n      ? redirectPlan.playerStrike\n      : meleeStrikePoint(');
    expect(attack).toContain(
      'const facesRight = (redirectPlan && intendedPoint !== null ? intendedPoint : targetPoint).x >= fromPoint.x;',
    );
  });

  it('animateAttack：挡刀友方先/同步移到拦截点，命中落点改取拦刀后的头顶，收势回原槽位', () => {
    // 挡刀移动在 lungeToStrike 之前发起（先创建 tween、先落位），reduced 下不移动。
    const moveIndex = attack.indexOf('if (redirectPlan && blockerActor && !this.reduced) {');
    const lungeIndex = attack.lastIndexOf("this.lungeToStrike(actor, redirectPlan && intendedSlot !== null ? intendedSlot : event.targetSlot, swing, {");
    expect(moveIndex).toBeGreaterThan(-1);
    expect(lungeIndex).toBeGreaterThan(moveIndex);
    expect(attack.slice(moveIndex, lungeIndex)).toContain('redirectPlan.intercept');
    expect(attack.slice(moveIndex, lungeIndex)).toContain("'Quad.easeOut'");
    // 命中帧：代承时先把 targetPoint 刷新为挡刀友方此刻的 headPoint，护持光链/光爆/飘字/破绽都跟它走。
    expect(attack).toContain('if (redirectPlan) targetPoint = targetActor?.headPoint ?? targetPoint;');
    expect(attack.indexOf('if (redirectPlan) targetPoint = targetActor?.headPoint ?? targetPoint;')).toBeLessThan(
      attack.indexOf('this.playDixinGuardFx(sourcePoint, targetPoint);'),
    );
    // 护持链仍从原目标（蒋妃）连到挡刀友方（现已移到拦截位）。
    expect(attack).toContain('if (sourcePoint) this.playDixinGuardFx(sourcePoint, targetPoint);');
    // 血条下降落在挡刀友方（临时血条由它的 headPoint 决定），选中目标（蒋妃）的血条不被挪走。
    expect(attack).toContain('this.animateRedirectTargetHp(targetActor, hpBefore, event.targetHp, hpMax);');
    expect(attack).toContain('this.animateTargetHp(event.targetId, hpBefore, event.targetHp, hpMax);');
    // 收势：挡刀友方回 event.targetSlot，与玩家回位/留位一起汇合后才 next() 一次。
    expect(attack).toContain('tasks.push((done) => this.returnToSlot(actor, event.from, done));');
    expect(attack).toContain('tasks.push((done) => this.returnToSlot(targetActor, event.targetSlot, done));');
    expect(attack).toContain('let remaining = tasks.length;');
    expect(attack).toContain('if (remaining === 0) next();');
    expect(attack).toContain('for (const task of tasks) task(finishOne);');
    // 解离突刺落点留位时仍只留玩家、挡刀友方照常回位。
    expect(attack).toContain('this.playerStrikeHold = { homeSlot: event.from };');
  });

  it('animateItemAttack：道具代承同样移到攻击线上拦下、命中后回位；reduced 与缺计划回退', () => {
    expect(item).toContain("this.unitById(event.redirectedFrom)?.slot ?? null");
    expect(item).toContain('planDixinRedirectAnimation({');
    expect(item).toContain("from: this.layout.slots[this.playerUnit().slot],");
    expect(item).toContain('if (redirectPlan && targetActor && !this.reduced) {');
    expect(item).toContain('redirectPlan.intercept');
    expect(item).toContain('this.returnToSlot(targetActor, event.targetSlot, next);');
    expect(item).toContain('this.animateRedirectTargetHp(targetActor, hpBefore, event.targetHp, hpMax);');
    // 旧护栏仍保留的代承提示行。
    expect(item).toContain('if (sourcePoint) this.playDixinGuardFx(sourcePoint, point);');
    expect(scene).toContain('private animateRedirectTargetHp(');
  });

  it('animateRedirectTargetHp：临时血条按承伤者头顶定位/滚血，自动销毁（reduced 静态短显）', () => {
    const helperStart = scene.indexOf('private animateRedirectTargetHp(');
    const helper = scene.slice(helperStart, scene.indexOf('/** 玩家受击时头顶临时血条', helperStart));
    expect(helper).toContain('const head = actor.headPoint;');
    expect(helper).toContain("this.add.graphics().setDepth(LAYERS.effects + 19)");
    expect(helper).toContain('.setDepth(LAYERS.effects + 20)');
    expect(helper).toContain('if (this.reduced) {');
    expect(helper).toContain('bg.destroy();');
    expect(helper).toContain('fill.destroy();');
  });
});
