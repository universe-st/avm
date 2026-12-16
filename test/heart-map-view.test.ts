import { describe, expect, it } from 'vitest';
import {
  HEART_BRANCH_START_DEG,
  HEART_BRANCH_STEP_DEG,
  HEART_CORE_SIZE,
  HEART_LABEL_BOX,
  HEART_LINK_PAINT,
  HEART_MAP_CANVAS,
  HEART_MAP_CENTER,
  HEART_NODE_HIT_SIZE,
  HEART_STARS,
  HEART_TIER_COUNT,
  HEART_TIER_DIAMETERS,
  HEART_TIER_RADII,
  defaultHeartNodeId,
  heartBranchAngleDeg,
  heartLabelBox,
  heartLinkStyle,
  heartMapLayout,
  heartNodeDiameter,
  heartNodeIconRect,
  heartNodePoint,
  heartNodeSelection,
  heartNodeVisualState,
} from '../src/ui/heart-map-view';
import { heartRows } from '../src/ui/rpg-menu-model';
import { starterRun, type RunStateV1 } from '../src/rpg/run-state';
import { FRAGMENT_TIER_ORDER, VIRTUE_FRAGMENT_KINDS, fragmentId } from '../src/rpg/fragments';
import { heartNodeStatusOf } from '../src/rpg/heart-map';

const ZHOU = 'zhou-quan';
const PADDING = 6;

/** 全部 28 件品格碎片各 2 枚的周目（与 `test/rpg-heart-map.test.ts` 的 `virtueRun` 同构）。 */
function virtueRun(count = 2): RunStateV1 {
  const fragments: Record<string, number> = {};
  for (const kind of VIRTUE_FRAGMENT_KINDS) {
    for (const tier of FRAGMENT_TIER_ORDER) fragments[fragmentId('virtue', kind.key, tier)] = count;
  }
  return { ...starterRun(), fragments };
}

const ROWS = heartRows(virtueRun(), ZHOU);
const LAYOUT = heartMapLayout(ROWS.map((row) => row.virtue));

function everyNode(): { branch: number; tier: number; x: number; y: number; radius: number }[] {
  const out: { branch: number; tier: number; x: number; y: number; radius: number }[] = [];
  for (const branch of LAYOUT) {
    branch.nodes.forEach((point, tier) => {
      out.push({ branch: branch.index, tier, x: point.x, y: point.y, radius: heartNodeDiameter(tier) / 2 });
    });
  }
  return out;
}

describe('心图星盘布局：画布与分支顺序', () => {
  it('画布 616×560、中心在正中、7 条分支从正上方顺时针每 360/7 度', () => {
    expect(HEART_MAP_CANVAS).toEqual({ width: 616, height: 560 });
    expect(HEART_MAP_CENTER).toEqual({ x: 308, y: 280 });
    expect(HEART_MAP_CENTER.x * 2).toBe(HEART_MAP_CANVAS.width);
    expect(HEART_MAP_CENTER.y * 2).toBe(HEART_MAP_CANVAS.height);
    expect(HEART_BRANCH_START_DEG).toBe(-90);
    expect(HEART_BRANCH_STEP_DEG).toBeCloseTo(360 / 7, 10);
    for (let index = 0; index < 7; index += 1) {
      expect(heartBranchAngleDeg(index)).toBeCloseTo(-90 + (360 / 7) * index, 10);
    }
  });

  it('分支顺序与 heartRows 一致（仁义在正上方，其余按设计表顺时针）', () => {
    expect(LAYOUT).toHaveLength(7);
    expect(LAYOUT.map((branch) => branch.virtue)).toEqual(ROWS.map((row) => row.virtue));
    expect(LAYOUT.map((branch) => ROWS[branch.index]!.name)).toEqual([
      '仁义', '勇敢', '忠诚', '谦逊', '理性', '勤奋', '节制',
    ]);
    // 第 0 条（仁义）在正上方：x 与中心相同，y 在中心之上。
    for (const point of LAYOUT[0]!.nodes) {
      expect(point.x).toBeCloseTo(HEART_MAP_CENTER.x, 10);
      expect(point.y).toBeLessThan(HEART_MAP_CENTER.y);
    }
  });

  it('每条分支 4 个节点，沿射线由内向外单调变远', () => {
    for (const branch of LAYOUT) {
      expect(branch.nodes).toHaveLength(HEART_TIER_COUNT);
      const distances = branch.nodes.map(
        (point) => Math.hypot(point.x - HEART_MAP_CENTER.x, point.y - HEART_MAP_CENTER.y),
      );
      expect([...distances].sort((a, b) => a - b)).toEqual(distances);
      distances.forEach((distance, tier) => expect(distance).toBeCloseTo(HEART_TIER_RADII[tier]!, 10));
    }
  });

  it('分支数不是 7、档位越界、分支下标越界都直接抛错（不静默画歪）', () => {
    expect(() => heartMapLayout(['kind', 'brave'])).toThrow(/需要 7 条分支/);
    expect(() => heartNodePoint(0, HEART_TIER_COUNT)).toThrow(/档位越界/);
    expect(() => heartBranchAngleDeg(7)).toThrow(/分支下标越界/);
    expect(() => heartBranchAngleDeg(-1)).toThrow(/分支下标越界/);
  });
});

describe('心图星盘布局：28 个节点不出界、不重叠', () => {
  it('28 个节点圆全部落在画布内（扣掉半径与边距）', () => {
    const nodes = everyNode();
    expect(nodes).toHaveLength(28);
    for (const node of nodes) {
      expect(node.x - node.radius).toBeGreaterThanOrEqual(PADDING);
      expect(node.x + node.radius).toBeLessThanOrEqual(HEART_MAP_CANVAS.width - PADDING);
      expect(node.y - node.radius).toBeGreaterThanOrEqual(PADDING);
      expect(node.y + node.radius).toBeLessThanOrEqual(HEART_MAP_CANVAS.height - PADDING);
    }
  });

  it('任意两个节点的圆心距都大于两者半径和（视觉上不叠）', () => {
    const nodes = everyNode();
    const clashes: string[] = [];
    for (let a = 0; a < nodes.length; a += 1) {
      for (let b = a + 1; b < nodes.length; b += 1) {
        const left = nodes[a]!;
        const right = nodes[b]!;
        const distance = Math.hypot(left.x - right.x, left.y - right.y);
        const minimum = left.radius + right.radius;
        if (distance <= minimum) {
          clashes.push(`${left.branch}.${left.tier} ↔ ${right.branch}.${right.tier}: ${distance.toFixed(1)} ≤ ${minimum}`);
        }
      }
    }
    expect(clashes).toEqual([]);
  });

  it('节点不压「本心」徽记：最近的一档与中心的距离大于徽记半径', () => {
    const coreRadius = HEART_CORE_SIZE / 2;
    for (const point of LAYOUT[0]!.nodes.slice(0, 1)) {
      const inner = Math.hypot(point.x - HEART_MAP_CENTER.x, point.y - HEART_MAP_CENTER.y);
      expect(inner - heartNodeDiameter(0) / 2).toBeGreaterThan(coreRadius);
    }
  });

  it('档位越大节点越大，瑰宝档落在 48–52；触控热区 ≥ 56 且盖住视觉圆', () => {
    expect([...HEART_TIER_DIAMETERS].sort((a, b) => a - b)).toEqual([...HEART_TIER_DIAMETERS]);
    expect(HEART_TIER_DIAMETERS[HEART_TIER_COUNT - 1]).toBeGreaterThanOrEqual(48);
    expect(HEART_TIER_DIAMETERS[HEART_TIER_COUNT - 1]).toBeLessThanOrEqual(52);
    expect(HEART_NODE_HIT_SIZE).toBeGreaterThanOrEqual(56);
    for (const diameter of HEART_TIER_DIAMETERS) expect(diameter).toBeLessThanOrEqual(HEART_NODE_HIT_SIZE);
    // 徽记必须留在圆里（不能盖住金环）。
    for (let tier = 0; tier < HEART_TIER_COUNT; tier += 1) {
      const rect = heartNodeIconRect({ x: 100, y: 100 }, tier);
      expect(rect.size).toBeLessThan(heartNodeDiameter(tier));
      expect(rect.left + rect.size / 2).toBeCloseTo(100, 10);
      expect(rect.top + rect.size / 2).toBeCloseTo(100, 10);
    }
  });
});

describe('心图星盘布局：分支标签不压边、不压节点、彼此不重叠', () => {
  it('7 个标签框全部落在画布内（扣掉边距）', () => {
    for (const branch of LAYOUT) {
      const box = heartLabelBox(branch.label);
      expect(box.left).toBeGreaterThanOrEqual(PADDING);
      expect(box.right).toBeLessThanOrEqual(HEART_MAP_CANVAS.width - PADDING);
      expect(box.top).toBeGreaterThanOrEqual(PADDING);
      expect(box.bottom).toBeLessThanOrEqual(HEART_MAP_CANVAS.height - PADDING);
    }
  });

  it('标签框不与任何节点圆相交（留 4px 呼吸）', () => {
    const clashes: string[] = [];
    for (const branch of LAYOUT) {
      const box = heartLabelBox(branch.label);
      for (const node of everyNode()) {
        // 圆-矩形最近点距离。
        const nearestX = Math.max(box.left, Math.min(node.x, box.right));
        const nearestY = Math.max(box.top, Math.min(node.y, box.bottom));
        const distance = Math.hypot(node.x - nearestX, node.y - nearestY);
        if (distance < node.radius + 4) {
          clashes.push(`标签 ${branch.index} ↔ 节点 ${node.branch}.${node.tier}: ${distance.toFixed(1)}`);
        }
      }
    }
    expect(clashes).toEqual([]);
  });

  it('7 个标签框互不重叠', () => {
    const boxes = LAYOUT.map((branch) => heartLabelBox(branch.label));
    const clashes: string[] = [];
    for (let a = 0; a < boxes.length; a += 1) {
      for (let b = a + 1; b < boxes.length; b += 1) {
        const left = boxes[a]!;
        const right = boxes[b]!;
        if (left.left < right.right && right.left < left.right && left.top < right.bottom && right.top < left.bottom) {
          clashes.push(`${a} ↔ ${b}`);
        }
      }
    }
    expect(clashes).toEqual([]);
  });

  it('标签框是 122×48，框中心就是锚点', () => {
    for (const branch of LAYOUT) {
      const box = heartLabelBox(branch.label);
      expect(box.right - box.left).toBe(HEART_LABEL_BOX.width);
      expect(box.bottom - box.top).toBe(HEART_LABEL_BOX.height);
      expect((box.left + box.right) / 2).toBeCloseTo(branch.label.x, 10);
      expect((box.top + box.bottom) / 2).toBeCloseTo(branch.label.y, 10);
    }
  });
});

describe('心图星盘布局：装饰星点', () => {
  it('40 颗星点全在画布内，且不在「本心」徽记上', () => {
    expect(HEART_STARS).toHaveLength(40);
    const coreRadius = HEART_CORE_SIZE / 2;
    for (const star of HEART_STARS) {
      expect(star.x - star.radius).toBeGreaterThan(0);
      expect(star.x + star.radius).toBeLessThan(HEART_MAP_CANVAS.width);
      expect(star.y - star.radius).toBeGreaterThan(0);
      expect(star.y + star.radius).toBeLessThan(HEART_MAP_CANVAS.height);
      expect(Math.hypot(star.x - HEART_MAP_CENTER.x, star.y - HEART_MAP_CENTER.y)).toBeGreaterThan(coreRadius);
      expect(star.radius).toBeGreaterThan(0.4);
      expect(star.radius).toBeLessThan(2.5);
      expect(star.alpha).toBeGreaterThan(0);
      expect(star.alpha).toBeLessThanOrEqual(0.2);
    }
  });

  it('星点是确定性生成（不用 Math.random，同一份表每次都一样）', () => {
    // 固定种子 20261216 的前两颗：换种子 / 换成 Math.random() 都会红。
    expect(HEART_STARS[0]!.x).toBeCloseTo(92.555, 2);
    expect(HEART_STARS[0]!.y).toBeCloseTo(253.463, 2);
    expect(HEART_STARS[39]!.x).toBeCloseTo(308.76, 2);
    expect(HEART_STARS[39]!.y).toBeCloseTo(444.962, 2);
  });
});

describe('心图节点状态 → 视觉档 / 连线 / 默认选中', () => {
  it('四态映射：已点亮 > 前置未满足 > 碎片不足 > 可点亮', () => {
    expect(heartNodeVisualState({ unlocked: true, available: true, canUnlock: true })).toBe('unlocked');
    expect(heartNodeVisualState({ unlocked: false, available: false, canUnlock: false })).toBe('locked');
    expect(heartNodeVisualState({ unlocked: false, available: true, canUnlock: false })).toBe('short');
    expect(heartNodeVisualState({ unlocked: false, available: true, canUnlock: true })).toBe('unlockable');
  });

  it('连线：子节点已点亮=亮金实线，可点亮=虚线，父节点没亮=暗线', () => {
    expect(heartLinkStyle(true, 'unlocked')).toBe('lit');
    expect(heartLinkStyle(true, 'unlockable')).toBe('ready');
    expect(heartLinkStyle(true, 'short')).toBe('faint');
    expect(heartLinkStyle(false, 'unlockable')).toBe('locked');
    expect(heartLinkStyle(false, 'unlocked')).toBe('lit');
    // 点亮段最粗最亮，未解锁段最细最暗。
    expect(HEART_LINK_PAINT.lit.width).toBeGreaterThan(HEART_LINK_PAINT.locked.width);
    expect(HEART_LINK_PAINT.lit.alpha).toBeGreaterThan(HEART_LINK_PAINT.ready.alpha);
    expect(HEART_LINK_PAINT.lit.glow).toBe(true);
    expect(HEART_LINK_PAINT.locked.glow).toBe(false);
  });

  it('默认选中第一个可点亮节点；一个都点不了时退回第一条分支首节点', () => {
    expect(defaultHeartNodeId(ROWS)).toBe('heart.kind.shard');

    const empty = heartRows(starterRun(), ZHOU);
    expect(defaultHeartNodeId(empty)).toBe('heart.kind.shard');

    // 点满仁义之后，默认选中跳到下一个能点的（勇敢残片）。
    const run = virtueRun();
    const unlocked = {
      ...run,
      party: [{ ...run.party[0]!, heartNodes: ['heart.kind.shard'] }],
    };
    expect(defaultHeartNodeId(heartRows(unlocked, ZHOU))).toBe('heart.kind.crystal');
    expect(defaultHeartNodeId([])).toBeNull();
  });

  it('选中项带分支与「分支 · 档位」标题，未知 id 返回 null', () => {
    const selection = heartNodeSelection(ROWS, 'heart.brave.treasure');
    expect(selection?.title).toBe('勇敢 · 瑰宝');
    expect(selection?.branch.virtue).toBe('brave');
    expect(selection?.node.grantSkillName).toBe('破釜突刺');
    expect(heartNodeSelection(ROWS, 'heart.nope.shard')).toBeNull();
    expect(heartNodeSelection(ROWS, null)).toBeNull();
  });

  it('布局行与节点行一一对应：第 i 条分支的第 t 个点就是该分支第 t 档', () => {
    for (const branch of ROWS) {
      const layout = LAYOUT.find((entry) => entry.virtue === branch.virtue)!;
      branch.nodes.forEach((node, tier) => {
        const expected = heartNodeStatusOf(virtueRun(), ZHOU, node.id);
        expect(expected.bonus).toBeGreaterThan(0);
        expect(heartNodeDiameter(tier)).toBeGreaterThan(0);
        expect(layout.nodes[tier]).toBeDefined();
      });
    }
  });
});