import { describe, expect, it } from 'vitest';
import {
  ALARM_CALL_RADIUS_PX,
  BATTLE_FIELD_CAP,
  BATTLE_MAX_COUNTED_CHASERS,
  battleGroupFromChasers,
  findAlarmTargets,
  type AlarmMember,
} from '../src/map/core/alarm';

const member = (id: string, x: number, y: number): AlarmMember => ({ id, position: { x, y } });

describe('喊人', () => {
  it('只叫半径内的同伴，不含自己，结果确定', () => {
    const members = [
      member('caller', 0, 0),
      member('near-a', 300, 0),
      member('near-b', 0, -ALARM_CALL_RADIUS_PX),
      member('far', ALARM_CALL_RADIUS_PX + 1, 0),
    ];
    expect(findAlarmTargets(members, 'caller', { x: 0, y: 0 })).toEqual(['near-a', 'near-b']);
    expect(findAlarmTargets(members, 'caller', { x: 0, y: 0 })).toEqual(
      findAlarmTargets([...members].reverse(), 'caller', { x: 0, y: 0 }),
    );
  });

  it('半径外的人不会被叫醒（跨半张地图的怪不该凭空追你）', () => {
    const members = [member('caller', 0, 0), member('far', 2000, 0)];
    expect(findAlarmTargets(members, 'caller', { x: 0, y: 0 })).toEqual([]);
  });
});

describe('战斗编制：同时追你的怪 × 2', () => {
  it('1 追 → 2 只全在场上', () => {
    expect(battleGroupFromChasers(1)).toEqual({ counted: 1, total: 2, field: 2, reserve: 0 });
  });

  it('2 追 → 4 只全在场上', () => {
    expect(battleGroupFromChasers(2)).toEqual({ counted: 2, total: 4, field: 4, reserve: 0 });
  });

  it('3 追 → 6 只：场上 4 只 + 援军 2 只', () => {
    expect(battleGroupFromChasers(3)).toEqual({ counted: 3, total: 6, field: BATTLE_FIELD_CAP, reserve: 2 });
  });

  it('4 追及以上截断，不会打成二十只', () => {
    expect(battleGroupFromChasers(4)).toEqual({ counted: 4, total: 8, field: 4, reserve: 4 });
    expect(battleGroupFromChasers(9)).toEqual({
      counted: BATTLE_MAX_COUNTED_CHASERS,
      total: 8,
      field: 4,
      reserve: 4,
    });
  });

  it('0 追兜底按 1 追算（至少打一场）', () => {
    expect(battleGroupFromChasers(0).total).toBe(2);
  });
});