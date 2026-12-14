import { describe, expect, it } from 'vitest';
import { applyBattleAction, createBattle, previewPlayerAttack, startNextTurn } from '../src/battle/core/battle';
import { BATTLE_LAYOUT, enemyTargetSize, slotHitCircle, slotMarkerSize } from '../src/battle/layout';
import { attackHint, flourHint } from '../src/ui/battle-target';
import { pinnedKitchenBattle } from './helpers/battle-fixtures';

const setup = { ...pinnedKitchenBattle(), items: { flour: 1 } };
const active = startNextTurn(createBattle(setup), setup).state;

describe('B04 选敌提示和结算', () => {
  it.each([
    ['player.basic', 'left', '留在原地'],
    ['player.basic', 'right', '背袭 · 留在原地'],
    ['player.jielitusi', 'left', '命中后可选落点'],
    ['player.jielitusi', 'right', '背袭穿半防 · 留在原地'],
  ] as const)('%s 从 %s 出手', (skillId, slot, text) => {
    const state = {
      ...active,
      party: active.party.map(unit => ({ ...unit, slot, crit: 0 })),
      enemies: active.enemies.map(unit => ({ ...unit, dodge: 0 })),
    };
    const target = state.enemies[0]!;
    const preview = previewPlayerAttack(state, setup, skillId, target.id)!;
    const result = applyBattleAction(state, { kind: 'attack', skillId, targetId: target.id }, setup);
    expect(attackHint(state, target, preview, false)).toBe(`${target.name} · ${text}`);
    expect(Boolean(result.state.pendingMove)).toBe(text.includes('选落点'));
    expect(attackHint(state, target, preview, true)).toContain(`预计 ${target.hp - result.state.enemies[0]!.hp} 伤害`);
  });

  it.each([0, 1, 3, 10])('粉包只显示实际扣除的暴击点，初始 %i', crit => {
    const target = { ...active.enemies[0]!, crit, guarding: true };
    const state = { ...active, enemies: [target, ...active.enemies.slice(1)] };
    const action = { kind: 'attack-item', itemId: 'flour', targetId: target.id } as const;
    const after = applyBattleAction(state, action, setup).state.enemies[0]!;
    const unknown = flourHint(state.party[0]!, target, false);
    expect(unknown).not.toMatch(/约|伤害|预计|背袭|落点/);
    expect(unknown).toContain(crit ? `暴击点 −${crit - after.crit}` : '暴击点已为 0');
    expect(flourHint(state.party[0]!, target, true)).toBe(`${unknown} · 预计 ${target.hp - after.hp} 伤害`);
  });
});

describe('B04 标记连描边都落在热区内', () => {
  it.each([BATTLE_LAYOUT.minSpacing, 114, 140, BATTLE_LAYOUT.maxSpacing])('点距 %i', spacing => {
    const size = enemyTargetSize(spacing);
    expect(size.halfWidth * 2).toBeLessThan(spacing);
    expect(size.height - size.bottom).toBe(175);
    expect(size.radiusX + 5 + 4).toBeLessThan(size.halfWidth);
    expect(4 + size.radiusY + 3 + 4).toBeLessThan(size.bottom);
    const ring = slotMarkerSize(spacing);
    const hit = slotHitCircle(spacing);
    expect(hit.offsetY + ring.dy + ring.arrowRadius).toBeLessThan(hit.radius);
    for (let i = 0; i < 360; i++) {
      const a = i * Math.PI / 180;
      const x = ring.radiusX * Math.cos(a);
      const y = hit.offsetY + ring.dy + ring.radiusY * Math.sin(a);
      expect(Math.hypot(x, y) + ring.outline / 2).toBeLessThanOrEqual(hit.radius);
    }
  });
});
