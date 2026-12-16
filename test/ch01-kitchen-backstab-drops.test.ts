import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  dropSummaryText,
  dropsForEnemy,
  dropsForKitchenKind,
} from '../src/rpg/drops';
import { KITCHEN_ENEMY_TEMPLATES } from '../src/battle/data/kitchen-battle';

/**
 * 背刺掉落与主动拾取（2026-12-16 任务 2）。
 *
 * 一半是纯逻辑（掉落表来自巡逻种类），一半是**源码级护栏**：
 * 「背刺分支真的生成了地面掉落、真的没给经验、拾取真的挂在 [E] 上」这些接线
 * 只能从场景源码里读到——纯函数测试证明不了场景调没调。
 */

const root = process.cwd();
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const kitchenScene = read('src/scenes/ch01-kitchen-scene.ts');

function sliceBetween(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`找不到切片：${start} … ${end}`);
  return source.slice(from, to);
}

const onAttack = sliceBetween(kitchenScene, 'private onAttack(): void {', 'private flashStrikeHit(');
const spawnDrop = sliceBetween(kitchenScene, 'private spawnGroundDrop(', 'private findNearGroundDrop(');
const updateNear = sliceBetween(kitchenScene, 'private updateNear(): void {', 'private syncHideMarker(');
const interact = sliceBetween(kitchenScene, 'private interact(): void {', 'private handleInteractable(');
const resetState = sliceBetween(kitchenScene, 'private resetState(): void {', 'private createWorld(): void {');
const debugSnapshot = sliceBetween(kitchenScene, 'private debugSnapshot(): unknown {', 'private startFromPhase(');

describe('背刺掉落：纯逻辑', () => {
  it('按被刺者的 battleKind 取与胜利同一张表', () => {
    for (const kind of ['cook', 'helper', 'eunuch', 'guard'] as const) {
      expect(dropsForKitchenKind(kind)).toEqual(dropsForEnemy(KITCHEN_ENEMY_TEMPLATES[kind].type));
    }
    expect(dropSummaryText(dropsForKitchenKind('helper'))).toBe(
      '欢欣的残片 ×1 · 梦域结算晶片 ×1',
    );
    expect(dropSummaryText(dropsForKitchenKind('eunuch'))).toBe(
      '愤怒的残片 ×1 · 梦域结算晶片 ×1',
    );
  });
});

describe('背刺分支生成了地面掉落（源码级）', () => {
  it('stealth 分支：摘怪 → 记录背刺 → 生成掉落 → 变身，掉落用命中前抓的坐标', () => {
    const stealthBranch = onAttack.slice(onAttack.indexOf('if (stealth) {'));
    expect(stealthBranch).toContain('this.spawnGroundDrop(target.battleKind, targetPos, target.def.id)');
    // 顺序：掉落必须在 beginStealthDisguise 之前（伪装开始后不再处理战斗目标）。
    expect(stealthBranch.indexOf('this.spawnGroundDrop')).toBeLessThan(
      stealthBranch.indexOf('this.beginStealthDisguise'),
    );
    // 用的坐标是 onAttack 开头抓的那份（淡出/摘怪之后 target.position 不再可靠）。
    expect(onAttack).toContain('const targetPos = { x: target.position.x, y: target.position.y };');
  });

  it('背刺**不给经验、不进战斗**：onAttack 里没有 settleBattle / gainExp / beginEncounter 的 stealth 路径', () => {
    expect(onAttack).not.toContain('settleBattle');
    expect(onAttack).not.toContain('gainExp');
    const stealthBranch = onAttack.slice(onAttack.indexOf('if (stealth) {'));
    const beforeReturn = stealthBranch.slice(0, stealthBranch.indexOf('return;'));
    expect(beforeReturn).not.toContain('beginEncounter');
    // 非 stealth 分支照旧进战斗（不能为了掉落把普通遭遇战改坏）。
    expect(onAttack).toContain('this.beginEncounter({');
  });

  it('生成器：掉落来自 dropsForKitchenKind、空掉落不生成、同 id 不重复', () => {
    expect(spawnDrop).toContain('dropsForKitchenKind(kind)');
    expect(spawnDrop).toContain('isEmptyDrops(drops)');
    expect(spawnDrop).toContain('this.groundDrops.some((drop) => drop.id === sourceId)');
    // 可见的物件 + 名称提示（世界层），不动资源 key。
    expect(spawnDrop).toContain('dropSummaryText(drops)');
    expect(spawnDrop).toContain('makeSceneText');
    expect(spawnDrop).toContain('LAYERS.markers');
    // 不写盘：掉落物本身只进场景内存。
    expect(spawnDrop).not.toContain('saveRunState');
    expect(spawnDrop).not.toContain('localStorage');
  });
});

describe('主动拾取（不是自动吸附）', () => {
  it('updateNear：掉落物排在躲藏点与地图交互物之后的**最低优先级**', () => {
    const hideAt = updateNear.indexOf('const hide =');
    const itemAt = updateNear.indexOf('const item =');
    const dropAt = updateNear.indexOf('const drop =');
    expect(hideAt).toBeGreaterThanOrEqual(0);
    expect(itemAt).toBeGreaterThan(hideAt);
    expect(dropAt).toBeGreaterThan(itemAt);
    expect(updateNear).toContain('this.findNearGroundDrop()');
    // 只有没有 hide/item 时才把掉落物当目标。
    expect(updateNear.slice(dropAt, dropAt + 120)).toContain('hide || item');
    // 有掉落物时交互按钮可用、文案是「拾取掉落」（桌面带 [E]）。
    expect(updateNear).toContain("this.interactLabel.value = interactHint('拾取掉落')");
  });

  it('interact：躲藏点 → 地图交互物 → 掉落物，按交互键才拾取', () => {
    const hideAt = interact.indexOf('this.findNearHide()');
    const itemAt = interact.indexOf('this.findNearInteractable()');
    const dropAt = interact.indexOf('this.findNearGroundDrop()');
    expect(hideAt).toBeGreaterThanOrEqual(0);
    expect(itemAt).toBeGreaterThan(hideAt);
    expect(dropAt).toBeGreaterThan(itemAt);
    expect(interact).toContain('this.pickUpGroundDrop(drop)');
  });

  it('拾取：只发一次、立刻复位提示与金圈、走 FieldBag（预览不写盘）', () => {
    const pickup = sliceBetween(kitchenScene, 'private pickUpGroundDrop(', 'private removeGroundDrop(');
    expect(pickup).toContain('this.bag.collect(drop.drops)');
    expect(pickup).toContain('this.removeGroundDrop(drop)');
    expect(pickup).toContain("this.interactLabel.value = interactHint('交互')");
    expect(pickup).toContain('this.interactAvailable.value = false');
    expect(pickup).toContain('this.highlightRing?.setVisible(false)');
    // 写盘只由 FieldBag 决定（preview 时只改样本）。
    expect(pickup).not.toContain('saveRunState');
    // 先摘掉再提示：同一条不可能被拾取两次。
    expect(pickup.indexOf('this.removeGroundDrop(drop)')).toBeLessThan(
      pickup.indexOf('已拾取'),
    );
  });

  it('拾取半径是「走到旁边」，不是全屏自动吸附', () => {
    const finder = sliceBetween(kitchenScene, 'private findNearGroundDrop(', 'private pickUpGroundDrop(');
    expect(finder).toContain('DROP_PICK_RADIUS');
    expect(kitchenScene).toContain('const DROP_PICK_RADIUS = 132;');
    // 判定距离用的是玩家脚底与掉落点，不读屏幕坐标。
    expect(finder).toContain('player.position.x');
    expect(finder).toContain('drop.position.x');
  });
});

describe('生命周期与 DEV 验收字段', () => {
  it('resetState 清空地面掉落（场景实例复用，重进不残留）', () => {
    expect(resetState).toContain('this.groundDrops = [];');
  });

  it('__avmKitchen() 暴露未拾取掉落数 / 最近掉落 id / 零钱与晶片（只读快照）', () => {
    expect(debugSnapshot).toContain('groundDropCount: this.groundDrops.length');
    expect(debugSnapshot).toContain('nearestGroundDropId: this.findNearGroundDrop()?.id ?? null');
    expect(debugSnapshot).toContain('money: this.bag.read().money');
    expect(debugSnapshot).toContain("chips: this.bag.read().inventory['chip'] ?? 0");
    // 快照只读：整个 debugSnapshot 里没有任何写操作。
    expect(debugSnapshot).not.toContain('saveRunState');
    expect(debugSnapshot).not.toContain('localStorage');
  });

  it('原有背刺伪装与清怪逻辑一字未动', () => {
    expect(onAttack).toContain('this.removeClearedEnemy(target);');
    expect(onAttack).toContain('this.recap.ambushes++;');
    expect(onAttack).toContain('this.beginStealthDisguise(target.battleKind);');
    expect(kitchenScene).toContain('private beginStealthDisguise(kind: KitchenEnemyKind): void {');
  });
});