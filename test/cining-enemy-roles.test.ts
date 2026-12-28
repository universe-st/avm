import { describe, expect, it } from 'vitest';
import type { PatrolDef, RoomDef } from '../src/map/types';
import {
  CINING_ECHO_ID,
  CINING_FLOWER_ID,
  CINING_KEY_ID,
  CINING_ROLE_LABELS,
  ciningCodexOf,
  ciningEchoSpec,
  ciningEnemyCounts,
  ciningKindOf,
  ciningLabelOf,
  ciningRoleOf,
  ciningSpecById,
  ciningSpecFor,
  ciningSpecsFrom,
  isCiningIdentityId,
} from '../src/map/core/cining-enemy-roles';

function patrol(over: Partial<PatrolDef> & { id: string; kind: PatrolDef['kind'] }): PatrolDef {
  return {
    path: [[2, 2], [2, 4]],
    speed: 90,
    pauseMs: 600,
    scanDeg: 0,
    vision: { fovDeg: 90, rangeTiles: 4 },
    ...over,
  };
}

describe('慈宁宫敌人身份层（C3 角色表）', () => {
  it('只有两种敌人：guard → 金吾卫，其余 → 太监·幻影', () => {
    expect(ciningKindOf(patrol({ id: 'a', kind: 'guard' }))).toBe('guard');
    expect(ciningKindOf(patrol({ id: 'b', kind: 'phantom' }))).toBe('eunuch');
    expect(ciningCodexOf('eunuch')).toBe('eunuch-phantom');
    // 金吾卫是独立图鉴 codexId（guard-cining），不并进 guard-phantom。
    expect(ciningCodexOf('guard')).toBe('guard-cining');
  });

  it('掌花太监 / 持钥金吾卫按稳定 id 认，不靠 kind 或 label', () => {
    const flower = ciningSpecFor(patrol({ id: CINING_FLOWER_ID, kind: 'phantom', label: '太监' }));
    expect(flower.role).toBe('flower');
    expect(flower.identityTarget).toBe(true);
    expect(flower.keyCarrier).toBe(false);
    expect(flower.kind).toBe('eunuch');
    expect(flower.label).toBe('掌花太监');

    // 即使数据把 key 写成 phantom，它仍是持钥者（不因 kind 写错软锁）。
    const key = ciningSpecFor(patrol({ id: CINING_KEY_ID, kind: 'phantom', label: '门卫' }));
    expect(key.role).toBe('key');
    expect(key.keyCarrier).toBe(true);
    expect(key.identityTarget).toBe(false);
    expect(key.label).toBe('持钥金吾卫');
  });

  it('普通金吾卫与普通太监不会冒充身份/钥匙目标', () => {
    const sentry = ciningSpecFor(patrol({ id: 'gate-guard', kind: 'guard' }));
    expect(sentry.role).toBe('sentry');
    expect(sentry.identityTarget).toBe(false);
    expect(sentry.keyCarrier).toBe(false);
    expect(sentry.label).toBe('金吾卫');

    const eunuch = ciningSpecFor(patrol({ id: 'south-patrol', kind: 'phantom' }));
    expect(eunuch.role).toBe('patrol');
    expect(eunuch.label).toBe('太监·幻影');
    // 自定义 label 的普通怪保留自己的名字。
    expect(ciningLabelOf(patrol({ id: 'cook1', kind: 'phantom', label: '帮厨' }))).toBe('帮厨');
    // 空 label 退回默认。
    expect(ciningLabelOf(patrol({ id: 'x', kind: 'phantom', label: '  ' }))).toBe('太监·幻影');
  });

  it('名字表覆盖全部角色，身份目标与持钥者名字唯一', () => {
    expect(CINING_ROLE_LABELS.flower).toBe('掌花太监');
    expect(CINING_ROLE_LABELS.key).toBe('持钥金吾卫');
    expect(new Set(Object.values(CINING_ROLE_LABELS)).size).toBe(4);
  });

  it('ciningSpecsFrom：跳过坏数据、按 id 去重、保持地图顺序', () => {
    const specs = ciningSpecsFrom([
      patrol({ id: 'e1', kind: 'phantom' }),
      patrol({ id: CINING_FLOWER_ID, kind: 'phantom' }),
      patrol({ id: 'e1', kind: 'phantom' }),
      patrol({ id: CINING_KEY_ID, kind: 'guard' }),
      patrol({ id: '', kind: 'guard' }),
    ]);
    expect(specs.map((s) => s.id)).toEqual(['e1', CINING_FLOWER_ID, CINING_KEY_ID]);
    expect(ciningSpecById(specs, CINING_KEY_ID)?.keyCarrier).toBe(true);
    expect(ciningSpecById(specs, 'nope')).toBeNull();
    expect(ciningSpecById(specs, undefined)).toBeNull();
    expect(ciningSpecsFrom(undefined)).toEqual([]);
  });

  it('计数：9 只基线（5 太监 + 4 金吾卫，1 掌花 + 1 持钥）', () => {
    const specs = ciningSpecsFrom([
      patrol({ id: 'south-1', kind: 'phantom' }),
      patrol({ id: CINING_FLOWER_ID, kind: 'phantom' }),
      patrol({ id: 'west-1', kind: 'phantom' }),
      patrol({ id: 'gate-guard', kind: 'guard' }),
      patrol({ id: 'east-1', kind: 'phantom' }),
      patrol({ id: CINING_KEY_ID, kind: 'guard' }),
      patrol({ id: 'bell-sentry', kind: 'guard' }),
      patrol({ id: 'north-1', kind: 'phantom' }),
      patrol({ id: 'court-guard', kind: 'guard' }),
    ]);
    expect(ciningEnemyCounts(specs)).toEqual({
      total: 9,
      eunuch: 5,
      guard: 4,
      flower: 1,
      key: 1,
    });
  });

  it('铜镜身份判定只认 flower 这个 id', () => {
    expect(isCiningIdentityId(CINING_FLOWER_ID)).toBe(true);
    expect(isCiningIdentityId('east-1')).toBe(false);
    expect(isCiningIdentityId(CINING_KEY_ID)).toBe(false);
    // 邮件 277 第 2 条：开幕剧情赐予的太监身份也不是花身份。
    expect(isCiningIdentityId('story:eunuch')).toBe(false);
    expect(isCiningIdentityId(null)).toBe(false);
  });

  it('重映射影规格：复用掌花太监的巡逻路线与视锥，但 id 归影子自己', () => {
    const flower = ciningSpecFor(patrol({ id: CINING_FLOWER_ID, kind: 'phantom' }));
    const echo = ciningEchoSpec(flower);
    expect(echo.id).toBe(CINING_ECHO_ID);
    expect(echo.id).not.toBe(CINING_FLOWER_ID);
    expect(echo.def).toBe(flower.def);
    expect(echo.identityTarget).toBe(true);
    expect(echo.label).toBe(CINING_ROLE_LABELS.flower);
  });

  it('ciningRoleOf 与 ciningSpecFor 一致（同一份判定）', () => {
    const defs = [
      patrol({ id: CINING_FLOWER_ID, kind: 'phantom' }),
      patrol({ id: CINING_KEY_ID, kind: 'guard' }),
      patrol({ id: 'g', kind: 'guard' }),
      patrol({ id: 'p', kind: 'phantom' }),
    ] as const;
    for (const def of defs) expect(ciningSpecFor(def).role).toBe(ciningRoleOf(def));
  });
});

describe('地图数据尚未落地时不崩', () => {
  it('没有 patrols 的房间 → 空规格表', () => {
    const room = { patrols: undefined } as unknown as RoomDef;
    expect(ciningSpecsFrom(room.patrols)).toEqual([]);
  });
});
