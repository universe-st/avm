import { describe, expect, it } from 'vitest';
import { BACKSTAB_RANGE_TILES, type AmbushInput } from '../src/map/core/ambush';
import {
  ATTACK_RANGE_TILES,
  STEALTH_CRITICAL_MS,
  STEALTH_DISGUISE_MS,
  attackRangePx,
  formatStealthCountdown,
  isWithinAttackRange,
  resolveEngagement,
  stealthCastFor,
  stealthCountdownCritical,
} from '../src/map/core/stealth';

/**
 * 御膳房探索规则 v2（2026-12-11 邮件 uid=255 第 5 条）的纯逻辑护栏。
 *
 * 守的是「按状态攻击」的四条结算：
 * - 背后 + 未警觉 → stealth（不进战斗）；
 * - 「?」→ 战斗 + 我方先手；
 * - 「!」→ 战斗 + 按速度跑条（`initiative: null`）；
 * - 其余（正面/侧面的主动攻击）→ 战斗 + 我方先手。
 * 以及 10 秒变身的倒计时显示与 cast 回落。
 */
const TILE = 96;
const enemy = { x: 200, y: 200 };

const input = (patch: Partial<AmbushInput> = {}): AmbushInput => ({
  enemy,
  enemyFacingRad: 0, // 朝右
  player: { x: 150, y: 200 }, // 在敌人背后
  alert: 0.2,
  phase: 'patrol',
  tileSize: TILE,
  ...patch,
});

describe('攻击结算 resolveEngagement（唯一真值）', () => {
  it('背后 + 未警觉 → stealth，不进战斗也不给先手', () => {
    expect(resolveEngagement(input())).toEqual({
      mode: 'stealth',
      initiative: null,
      reason: 'backstab',
    });
  });

  it('头顶「?」时攻击 → 战斗 + 我方先手', () => {
    expect(
      resolveEngagement(input({ phase: 'suspicious', player: { x: 250, y: 200 } })),
    ).toEqual({ mode: 'battle', initiative: 'party', reason: 'suspicious' });
    // 背后但已经警觉到 0.6 以上：不再是 stealth，落到「?」的规则。
    expect(
      resolveEngagement(input({ phase: 'suspicious', alert: 0.8 })),
    ).toEqual({ mode: 'battle', initiative: 'party', reason: 'suspicious' });
  });

  it('头顶「!」追击中攻击 → 战斗 + 按速度（initiative 为 null）', () => {
    expect(
      resolveEngagement(input({ phase: 'chase', player: { x: 250, y: 200 } })),
    ).toEqual({ mode: 'battle', initiative: null, reason: 'chase' });
  });

  it('正面/侧面主动打一个还没发现你的 → 战斗 + 我方先手', () => {
    expect(resolveEngagement(input({ player: { x: 250, y: 200 } }))).toEqual({
      mode: 'battle',
      initiative: 'party',
      reason: 'proactive',
    });
    expect(resolveEngagement(input({ player: { x: 200, y: 135 } }))).toEqual({
      mode: 'battle',
      initiative: 'party',
      reason: 'proactive',
    });
  });

  it('背后但超出背刺距离 → 不算 stealth，按「主动出手」我方先手', () => {
    const farBehind = 200 - (BACKSTAB_RANGE_TILES * TILE + 12);
    expect(resolveEngagement(input({ player: { x: farBehind, y: 200 } }))).toEqual({
      mode: 'battle',
      initiative: 'party',
      reason: 'proactive',
    });
  });
});

describe('攻击距离与 10 秒变身', () => {
  it('攻击范围比背刺宽，且是纯格数换算', () => {
    expect(ATTACK_RANGE_TILES).toBeGreaterThan(BACKSTAB_RANGE_TILES);
    expect(attackRangePx(TILE)).toBeCloseTo(ATTACK_RANGE_TILES * TILE, 6);
    expect(isWithinAttackRange({ x: 0, y: 0 }, { x: TILE * 2.1, y: 0 }, TILE)).toBe(true);
    expect(isWithinAttackRange({ x: 0, y: 0 }, { x: TILE * 2.3, y: 0 }, TILE)).toBe(false);
  });

  it('倒计时 10 → 0：整数秒、两位、向上取整', () => {
    expect(STEALTH_DISGUISE_MS).toBe(10_000);
    expect(formatStealthCountdown(STEALTH_DISGUISE_MS)).toBe('10');
    expect(formatStealthCountdown(9_001)).toBe('10');
    expect(formatStealthCountdown(9_000)).toBe('09');
    expect(formatStealthCountdown(1)).toBe('01');
    expect(formatStealthCountdown(0)).toBe('00');
    expect(formatStealthCountdown(-50)).toBe('00');
  });

  it('最后 3 秒才是琥珀色（0 不闪）', () => {
    expect(stealthCountdownCritical(STEALTH_CRITICAL_MS + 1)).toBe(false);
    expect(stealthCountdownCritical(STEALTH_CRITICAL_MS)).toBe(true);
    expect(stealthCountdownCritical(1)).toBe(true);
    expect(stealthCountdownCritical(0)).toBe(false);
  });

  it('帮厨没有独立 cast，回落御厨；其它种类各用各的', () => {
    expect(stealthCastFor('cook')).toBe('cook');
    expect(stealthCastFor('eunuch')).toBe('eunuch');
    expect(stealthCastFor('guard')).toBe('guard');
    expect(stealthCastFor('helper')).toBe('cook');
  });
});