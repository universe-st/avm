import { describe, expect, it } from 'vitest';
import type { BattleEnemySetup, BattleSetup } from '../src/battle/types';
import {
  BATTLE_LAYOUT,
  BATTLE_RAIL_CHIP_DIAMETER,
  BATTLE_RAIL_HEIGHT,
  BATTLE_RAIL_TUCK,
  MELEE_STRIKE,
  PROMPT_LANE_TEXT_HALF,
  YANGXIN_EMPEROR,
  battleRailHeight,
  meleeStrikePoint,
  planBattleLayout,
  planYangxinEmperor,
  slotHitCircle,
  slotRingSize,
} from '../src/battle/layout';
import { ADJACENT, SLOT_ORDER, adjacentSlots } from '../src/battle/core/slots';
import { placeUnits } from '../src/battle/core/placement';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';

const HEIGHTS = [1100, 1180, 1280, 1440, 1558, 1700] as const;

const UPPER_ROW = ['upperFarLeft', 'upperLeft', 'upperRight', 'upperFarRight'] as const;
const LOWER_ROW = ['lowerFarLeft', 'lowerLeft', 'lowerRight', 'lowerFarRight'] as const;

describe('battle layout (11 points, 4-3-4)', () => {
  it('has 11 slots and puts center on the old monster foot point', () => {
    const layout = planBattleLayout(720, 1280);
    expect(SLOT_ORDER).toHaveLength(11);
    expect(Object.keys(layout.slots)).toHaveLength(11);
    expect(layout.slots.center).toEqual(layout.centerPoint);
    expect(layout.centerPoint.x).toBe(360);
    expect(layout.center).toEqual({ x: 360, y: layout.center.y });
    // 三排：上 4 / 中 3 / 下 4。
    expect(UPPER_ROW.filter((slot) => layout.slots[slot].y < layout.center.y)).toHaveLength(4);
    expect(LOWER_ROW.filter((slot) => layout.slots[slot].y > layout.center.y)).toHaveLength(4);
    expect(layout.spacing).toBe(BATTLE_LAYOUT.maxSpacing);
  });

  it('uses one 64 rail for every monster count', () => {
    expect(battleRailHeight()).toBe(64);

    const two = planBattleLayout(720, 1280);
    expect(two.railHeight).toBe(64);
    expect(two.fieldTop).toBe(192);
    const three = planBattleLayout(720, 1280);
    expect(three.railHeight).toBe(64);
    expect(three.fieldTop).toBe(192);
  });

  /**
   * 行动表必须跟着**页眉实测底边**走（2026-12-05 邮件 uid=237）。
   *
   * 页眉是 Compose 排的，安全区（刘海/状态栏）会把它整体推下来 ~70–90 设计 px；
   * 原生行动表如果还钉在设计坐标上，就会和地点行/目标行/副标题叠字。
   */
  it('puts the rail directly under the measured header bottom, tuck included', () => {
    // 无安全区：页眉底边 128 → rail 顶 118（头 10px 压在页眉 24px 下边距里）、战场 192。
    const plain = planBattleLayout(720, 1558);
    expect(plain.headerBottom).toBe(BATTLE_LAYOUT.headerBlockHeight);
    expect(plain.railTop).toBe(118);
    expect(plain.fieldTop).toBe(192);

    // 页眉被安全区推到 199 → rail 顶 189、战场 263：整段跟着下移 71。
    const notched = planBattleLayout(720, 1558, { headerBottom: 199 });
    expect(notched.headerBottom).toBe(199);
    expect(notched.railTop).toBe(199 - BATTLE_RAIL_TUCK);
    expect(notched.fieldTop).toBe(notched.railTop + BATTLE_RAIL_HEIGHT + BATTLE_LAYOUT.fieldGap);
    expect(notched.fieldTop - plain.fieldTop).toBe(199 - 128);

    // chip 的顶边 = 页眉底边：等于说「页眉和行动表之间永远隔着页眉自己的下边距」。
    expect(notched.railTop + BATTLE_RAIL_TUCK).toBe(199);
    expect(BATTLE_RAIL_HEIGHT - BATTLE_RAIL_CHIP_DIAMETER).toBe(BATTLE_RAIL_TUCK * 2);
  });

  it('never lets a bogus header reading push the rail over the header or off screen', () => {
    // 量歪成 0/NaN/负数 → 回兜底值，仍然 118/192。
    for (const bogus of [0, -40, Number.NaN]) {
      const layout = planBattleLayout(720, 1558, { headerBottom: bogus });
      expect(layout.headerBottom, `headerBottom=${bogus}`).toBe(BATTLE_LAYOUT.headerBlockHeight);
      expect(layout.railTop, `headerBottom=${bogus}`).toBe(118);
    }
    // 离谱的大值被夹到 35% 屏高：战场还有地方站人。
    const tall = planBattleLayout(720, 1558, { headerBottom: 2000 });
    expect(tall.headerBottom).toBe(Math.round(1558 * 0.35));
    expect(tall.fieldBottom).toBeGreaterThan(tall.fieldTop + 240);
    expect(tall.centerPoint.y).toBeGreaterThan(tall.fieldTop);
  });

  it('keeps every header height between 128 and 260 inside the safe field', () => {
    // 安全区只出现在真机上，设计高下限是 MIN_DESIGN_HEIGHT=1309；
    // 1100 是旧下限（只在零安全区时出现过），留给上面那组用例。
    for (const headerBottom of [128, 150, 175, 199, 220, 260]) {
      for (const height of [1309, 1440, 1558, 1700]) {
        const layout = planBattleLayout(720, height, { headerBottom });
        const label = `header=${headerBottom} h=${height}`;
        // 页眉与行动表不相交：chip 顶边 = 页眉底边，rail 顶只压页眉的下边距。
        expect(layout.railTop + BATTLE_RAIL_TUCK, label).toBe(headerBottom);
        expect(layout.railTop, label).toBeGreaterThanOrEqual(
          headerBottom - BATTLE_RAIL_TUCK,
        );
        expect(layout.fieldTop, label).toBe(layout.railTop + 64 + BATTLE_LAYOUT.fieldGap);
        expect(layout.fieldBottom, label).toBeGreaterThan(layout.fieldTop + 240);
        const upperFeet = Math.min(...UPPER_ROW.map((slot) => layout.slots[slot].y));
        expect(upperFeet - 200, `${label} upper enemy head`).toBeGreaterThanOrEqual(
          layout.fieldTop,
        );
      }
    }
  });

  it('keeps the 11 points inside the safe field for every design height', () => {
    for (const height of HEIGHTS) {
      const layout = planBattleLayout(720, height);
      const label = `h=${height}`;

      expect(layout.fieldBottom, label).toBeGreaterThan(layout.fieldTop + 240);
      expect(layout.centerPoint.y, label).toBeLessThanOrEqual(layout.fieldBottom - 16);
      expect(layout.centerPoint.y, label).toBeGreaterThan(layout.fieldTop);

      const upperFeet = Math.min(...UPPER_ROW.map((slot) => layout.slots[slot].y));
      const lowerFeet = Math.max(...LOWER_ROW.map((slot) => layout.slots[slot].y));
      expect(upperFeet - layout.playerHeadOffset, `${label} upper head`).toBeGreaterThanOrEqual(
        layout.fieldTop,
      );
      // 御厨/帮厨约 200 高：上排站位不能顶进行动表。
      expect(upperFeet - 200, `${label} upper enemy head`).toBeGreaterThanOrEqual(
        layout.fieldTop,
      );
      expect(lowerFeet, `${label} lower feet`).toBeLessThanOrEqual(layout.fieldBottom - 8);
      // 四角是横向最外沿，不能被屏幕切掉。
      expect(Math.min(layout.slots.upperFarLeft.x, layout.slots.lowerFarLeft.x), label).toBeGreaterThan(50);
      expect(
        Math.max(layout.slots.upperFarRight.x, layout.slots.lowerFarRight.x),
        label,
      ).toBeLessThan(670);
    }
  });

  it('keeps every point inside the safe area and keeps them apart', () => {
    for (const height of HEIGHTS) {
      const layout = planBattleLayout(720, height);
      const points = Object.values(layout.slots);
      for (const point of points) {
        expect(point.x).toBeGreaterThan(50);
        expect(point.x).toBeLessThan(670);
      }
      for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
          const dx = points[i]!.x - points[j]!.x;
          const dy = points[i]!.y - points[j]!.y;
          expect(Math.hypot(dx, dy), `h=${height} slot ${i}/${j}`).toBeGreaterThan(90);
        }
      }
    }
  });

  it('puts every adjacent pair at the same visual distance (20 edges)', () => {
    for (const height of HEIGHTS) {
      const layout = planBattleLayout(720, height);
      const distances: number[] = [];
      for (const slot of SLOT_ORDER) {
        for (const next of ADJACENT[slot]) {
          if (slot < next) continue;
          const a = layout.slots[slot];
          const b = layout.slots[next];
          distances.push(Math.hypot(a.x - b.x, a.y - b.y));
        }
      }
      expect(distances.length, `h=${height}`).toBe(20);
      const first = distances[0]!;
      for (const distance of distances) {
        expect(Math.abs(distance - first), `h=${height}`).toBeLessThanOrEqual(1.01);
      }
    }
  });

  it('is symmetric around the vertical centre line', () => {
    const layout = planBattleLayout(720, 1280);
    expect(layout.slots.left.y).toBe(layout.slots.right.y);
    expect(layout.slots.upperLeft.y).toBe(layout.slots.upperRight.y);
    expect(layout.slots.lowerLeft.y).toBe(layout.slots.lowerRight.y);
    expect(layout.slots.upperFarLeft.y).toBe(layout.slots.upperFarRight.y);
    expect(layout.slots.left.x + layout.slots.right.x).toBe(720);
    expect(layout.slots.upperLeft.x + layout.slots.upperRight.x).toBe(720);
    expect(layout.slots.upperFarLeft.x + layout.slots.upperFarRight.x).toBe(720);
    expect(layout.slots.lowerFarLeft.x + layout.slots.lowerFarRight.x).toBe(720);
    expect(layout.centerPoint.x).toBe(360);
  });

  it('clamps spacing between minSpacing and maxSpacing as the viewport changes', () => {
    const short = planBattleLayout(720, 1100);
    const tall = planBattleLayout(720, 1558);

    // 172 由横向预算卡死（1.5s ≤ 258），足够高的视口一律封顶。
    expect(planBattleLayout(720, 1280).spacing).toBe(BATTLE_LAYOUT.maxSpacing);
    expect(tall.spacing).toBe(BATTLE_LAYOUT.maxSpacing);
    // 1100 高时由「上排头顶留 8px」压到约 114。
    expect(Math.round(short.spacing)).toBe(114);
    for (const height of HEIGHTS) {
      const spacing = planBattleLayout(720, height).spacing;
      expect(spacing, `h=${height}`).toBeGreaterThanOrEqual(BATTLE_LAYOUT.minSpacing);
      expect(spacing, `h=${height}`).toBeLessThanOrEqual(BATTLE_LAYOUT.maxSpacing);
    }
  });
});

describe('battle placement capacity (11 points)', () => {
  const player = CH01_KITCHEN_BATTLE.party[0]!;
  const template = CH01_KITCHEN_BATTLE.enemies[1]!;

  /** 不带点位的怪物（placement 会从空点位里按 seed 抽）。 */
  const spawn = (count: number): BattleEnemySetup[] => {
    const { slot: _slot, ...rest } = template;
    return Array.from({ length: count }, (_, index) => ({ ...rest, id: `spawn-${index}` }));
  };

  const setupWith = (enemies: BattleEnemySetup[]): BattleSetup => ({
    ...CH01_KITCHEN_BATTLE,
    // 容量 11 的用例要走「全部点位」池；默认的 middle-seven 只有 7 个（见 placement 的护栏）。
    enemySpawn: 'any',
    party: [{ ...player, slot: 'left' }],
    enemies,
  });

  it('can place 11 units and rejects the 12th with a clear error', () => {
    const eleven = placeUnits(setupWith(spawn(10)), 5);
    const slots = [...eleven.partySlots, ...eleven.enemySlots];
    expect(slots).toHaveLength(11);
    expect(new Set(slots).size).toBe(11);
    expect(eleven.partySlots[0]).toBe('left');

    expect(() => placeUnits(setupWith(spawn(11)), 5)).toThrow(/点位不足/);
  });

  it('fills default party slots in PARTY_FILL_ORDER (left first)', () => {
    const party = Array.from({ length: 11 }, (_, index) => ({
      ...player,
      id: `party-${index}`,
      slot: undefined,
    }));
    const { partySlots } = placeUnits({ ...CH01_KITCHEN_BATTLE, party, enemies: [] }, 1);
    expect(partySlots[0]).toBe('left');
    expect(new Set(partySlots).size).toBe(11);
    expect(partySlots).toEqual([
      'left',
      'right',
      'lowerLeft',
      'lowerRight',
      'center',
      'upperLeft',
      'upperRight',
      'upperFarLeft',
      'upperFarRight',
      'lowerFarLeft',
      'lowerFarRight',
    ]);
  });

  it('keeps adjacent lists sorted by SLOT_ORDER for deterministic AI picks', () => {
    for (const slot of SLOT_ORDER) {
      const indices = adjacentSlots(slot).map((next) => SLOT_ORDER.indexOf(next));
      expect(indices, slot).toEqual([...indices].sort((a, b) => a - b));
    }
  });

  it('uses a circular slot hit area that never overlaps its neighbours', () => {
    // 圆心在脚底上方 offsetY；直径不超过间距 → 相邻点位点击区不重叠。
    for (const spacing of [BATTLE_LAYOUT.minSpacing, 114, 130, BATTLE_LAYOUT.maxSpacing]) {
      const { radius, offsetY } = slotHitCircle(spacing);
      expect(offsetY, `spacing=${spacing}`).toBeGreaterThanOrEqual(0);
      expect(offsetY, `spacing=${spacing}`).toBeLessThanOrEqual(radius);
      expect(radius * 2, `spacing=${spacing}`).toBeLessThanOrEqual(spacing);
    }
    // 手机 172 间距时到顶（r=84 / 圆心下移 40），短屏 114 收到 r=55 / 24。
    expect(slotHitCircle(172)).toEqual({ radius: 84, offsetY: 40 });
    expect(slotHitCircle(114)).toEqual({ radius: 55, offsetY: 24 });
  });

  it('covers the whole move ring, so tapping the yellow ring always registers', () => {
    // 黄圈 = drawSlotRing 默认椭圆（中心 脚底+4、46×15）；圆内区域必须把它整圈包住，
    // 否则「点黄圈没反应、要往上点」（用户 2026-11-25 实测）。
    for (const spacing of [BATTLE_LAYOUT.minSpacing, 114, 130, BATTLE_LAYOUT.maxSpacing]) {
      const { radius, offsetY } = slotHitCircle(spacing);
      const ring = slotRingSize(spacing);
      const ringPoints: { x: number; y: number }[] = [];
      for (let deg = 0; deg < 360; deg += 15) {
        const rad = (deg * Math.PI) / 180;
        ringPoints.push({
          x: ring.radiusX * Math.cos(rad),
          y: ring.dy + ring.radiusY * Math.sin(rad),
        });
      }
      for (const point of ringPoints) {
        const distance = Math.hypot(point.x, point.y + offsetY);
        expect(distance, `spacing=${spacing} ring(${point.x.toFixed(1)},${point.y.toFixed(1)})`).toBeLessThanOrEqual(
          radius,
        );
      }
      // 角色下半身也要能点：脚底上方至少 55px（手机 172 间距时 ≥120）。
      expect(offsetY + radius, `spacing=${spacing} body`).toBeGreaterThanOrEqual(55);
      if (spacing === BATTLE_LAYOUT.maxSpacing) {
        expect(offsetY + radius).toBeGreaterThanOrEqual(120);
      }
    }
  });
});

describe('melee strike dash (2026-11-25)', () => {
  it('stops beside the target on the attack line, without overshooting', () => {
    for (const height of HEIGHTS) {
      const layout = planBattleLayout(720, height);
      const gap = Math.max(
        MELEE_STRIKE.minGap,
        Math.min(MELEE_STRIKE.maxGap, layout.spacing * MELEE_STRIKE.gapRatio),
      );
      for (const from of SLOT_ORDER) {
        for (const target of adjacentSlots(from)) {
          const a = layout.slots[from];
          const b = layout.slots[target];
          const strike = meleeStrikePoint(a, b, layout.spacing);
          const label = `h=${height} ${from}->${target}`;
          const toTarget = Math.hypot(strike.x - b.x, strike.y - b.y);
          // 停在目标身前 gap 处（±1px 取整误差）。
          expect(Math.abs(toTarget - gap), label).toBeLessThanOrEqual(1.5);
          // 方向不变：冲刺点到攻击连线的垂直距离 ≤1px（只差取整误差）。
          const cross =
            (b.x - a.x) * (strike.y - a.y) - (b.y - a.y) * (strike.x - a.x);
          const lineDistance = Math.hypot(b.x - a.x, b.y - a.y);
          expect(Math.abs(cross) / lineDistance, label).toBeLessThanOrEqual(1);
          // 只向前冲，不越过目标，且确实缩短了距离。
          expect(Math.hypot(strike.x - a.x, strike.y - a.y), label).toBeLessThan(
            Math.hypot(b.x - a.x, b.y - a.y),
          );
        }
      }
    }
  });

  it('scales the stop distance with spacing and keeps degenerate input safe', () => {
    // 手机 172 → 68 的剩余距离（上限）；短屏 114 → 45.6（下限 42）。
    const phone = planBattleLayout(720, 1280);
    const phoneStrike = meleeStrikePoint(phone.slots.left, phone.slots.center, phone.spacing);
    expect(phone.slots.center.x - phoneStrike.x).toBeCloseTo(68, 0);
    const short = planBattleLayout(720, 1100);
    const shortStrike = meleeStrikePoint(short.slots.left, short.slots.center, short.spacing);
    expect(short.slots.center.x - shortStrike.x).toBeCloseTo(45.6, 0);
    // 同点时回退到目标点，不除零。
    expect(meleeStrikePoint({ x: 10, y: 20 }, { x: 10, y: 20 }, 172)).toEqual({ x: 10, y: 20 });
  });
});

describe('yangxin backdrop emperor vs prompt lane (2027-01-03 F1)', () => {
  /** 与 battle-ch01-scene.ts promptLaneY() 同式：回合横幅/选目标红字/技能名共用的空带。 */
  function promptLane(layout: ReturnType<typeof planBattleLayout>): number {
    const upperFeet = Math.min(
      layout.slots.upperFarLeft.y,
      layout.slots.upperLeft.y,
      layout.slots.upperRight.y,
      layout.slots.upperFarRight.y,
    );
    const top = layout.fieldTop + 22;
    const bottom = upperFeet - BATTLE_LAYOUT.enemyHeight - 14;
    return bottom <= top ? top : Math.round((top + bottom) / 2);
  }

  it('places Zheng below the prompt text band and above the center enemy head', () => {
    for (const height of [1309, 1480, 1558, 1688]) {
      for (const headerBottom of [undefined, 200]) {
        const layout = planBattleLayout(720, height, { headerBottom });
        const lane = promptLane(layout);
        const emperor = planYangxinEmperor(layout, lane);
        const label = `h=${height} header=${headerBottom ?? 'auto'} lane=${lane}`;
        // 立绘顶边必须在文字带下沿之下（文字带 = lane ± (16 + 3 描边)）。
        expect(emperor.top, label).toBeGreaterThanOrEqual(lane + PROMPT_LANE_TEXT_HALF);
        // 底边不压中排最高怪头顶（elite 在 center）。
        expect(emperor.y, label).toBeLessThanOrEqual(
          layout.slots.center.y - BATTLE_LAYOUT.enemyHeight - 8,
        );
        expect(emperor.height, label).toBeGreaterThanOrEqual(YANGXIN_EMPEROR.minHeight);
        expect(emperor.height, label).toBeLessThanOrEqual(YANGXIN_EMPEROR.height);
        expect(emperor.top, label).toBe(emperor.y - emperor.height);
      }
    }
  });

  it('keeps the 390x844 layout numbers that used to overlap (lane 308, old bottom 399)', () => {
    // 390×844@2.75 的实测页眉底边 135 → fieldTop 199 / promptLane 308（审查轮读到的布局数）。
    const layout = planBattleLayout(720, 1558, { headerBottom: 135 });
    expect(layout.fieldTop).toBe(199);
    const lane = promptLane(layout);
    expect(lane).toBe(308);
    const emperor = planYangxinEmperor(layout, lane);
    // 旧落点 y=399（顶 293）盖住 308；新落点整幅在文字带以下。
    expect(emperor.y).toBeGreaterThan(399);
    expect(emperor.top).toBeGreaterThan(lane + 19);
    expect(emperor.height).toBe(YANGXIN_EMPEROR.height);
  });
});
