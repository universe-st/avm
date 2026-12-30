import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DIRECT_DROP_FALLBACK_NOTE,
  DROP_RETRY_FAILED_NOTE,
  dropSummaryText,
  dropsForCiningKind,
  dropsForEnemy,
  dropsForKitchenKind,
  grantDirectDrops,
  grantedDropNote,
} from '../src/rpg/drops';
import { KITCHEN_ENEMY_TEMPLATES } from '../src/battle/data/kitchen-battle';

/**
 * 背刺掉落（2026-12-26 邮件 uid=284 新口径）：**得手即直接入包，不再落地拾取**。
 *
 * 一半是纯逻辑（掉落表来自巡逻种类），一半是**源码级护栏**：
 * 「背刺分支真的直接发放入包、没有生成地面掉落、失败才落兜底、同 id 只发一次」这些接线
 * 只能从场景源码里读到——纯函数测试证明不了场景调没调。
 */

const root = process.cwd();
const read = (path: string): string => readFileSync(join(root, path), 'utf8');
const kitchenScene = (read('src/scenes/ch01-kitchen-scene.ts') + '\n' + read('src/explore/features/kitchen/kitchen-core.ts').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const dropsSource = read('src/rpg/drops.ts');

function sliceBetween(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`找不到切片：${start} … ${end}`);
  return source.slice(from, to);
}

const onAttack = sliceBetween(kitchenScene, 'private onAttack(): void {', 'private removeClearedEnemy(');
const grantDrop = sliceBetween(kitchenScene, 'private grantBackstabDrops(', 'private spawnGroundDrop(');
const spawnDrop = sliceBetween(kitchenScene, 'private spawnGroundDrop(', 'private findNearGroundDrop(');
const findDrop = sliceBetween(kitchenScene, 'private findNearGroundDrop(', 'private pickupAvailable(');
const pickupDrop = sliceBetween(kitchenScene, 'private pickUpGroundDrop(', 'private removeGroundDrop(');
const updateNear = sliceBetween(kitchenScene, 'protected override updateNear(): void {', 'private syncHideMarker(');
const interact = sliceBetween(kitchenScene, 'protected override interact(): void {', 'private handleInteractable(');
const initBody = sliceBetween(kitchenScene, 'override init(data: unknown): void {', 'protected override get mapId()');
const resetState = sliceBetween(kitchenScene, 'private resetState(): void {', 'protected override createWorldModules(): void {');
const debugSnapshot = sliceBetween(kitchenScene, 'private buildKitchenDebug(): unknown {', 'protected override destroyMapModules(): void {');

describe('背刺掉落：纯逻辑', () => {
  it('按被刺者的 battleKind 取与胜利同一张表', () => {
    for (const kind of ['cook', 'helper', 'eunuch', 'guard'] as const) {
      expect(dropsForKitchenKind(kind)).toEqual(dropsForEnemy(KITCHEN_ENEMY_TEMPLATES[kind].type));
    }
    expect(dropSummaryText(dropsForKitchenKind('helper'))).toBe(
      '欢欣的残片 ×1 · 识能碎屑 ×1',
    );
    expect(dropSummaryText(dropsForKitchenKind('eunuch'))).toBe(
      '愤怒的残片 ×1 · 识能碎屑 ×1',
    );
    // 御厨（`spot=backstab` 的固定靶）：宁静的残片 ×1 + 识能碎屑 ×1。
    expect(dropsForKitchenKind('cook').fragments['emo.calm.shard']).toBe(1);
    expect(dropsForKitchenKind('cook').items['chip']).toBe(1);
  });
});

describe('grantDirectDrops：背刺直接入包的唯一公共口径（纯逻辑）', () => {
  const at = { x: 120, y: 240 };
  const drops = dropsForKitchenKind('cook');

  it('成功：collect 一次 → showCard(drops, at) → notify 已获得 summary，不落兜底', () => {
    const calls: string[] = [];
    const seen: { drops?: unknown; at?: unknown } = {};
    const outcome = grantDirectDrops(drops, at, false, {
      collect: (bundle) => { calls.push('collect'); seen.drops = bundle; return { ok: true }; },
      showCard: (bundle, position) => { calls.push('showCard'); expect(bundle).toBe(drops); expect(position).toBe(at); },
      notify: (text) => { calls.push('notify'); expect(text).toBe('已获得 宁静的残片 ×1 · 识能碎屑 ×1'); },
      fallback: () => { calls.push('fallback'); },
    });
    expect(outcome).toBe('granted');
    expect(calls).toEqual(['collect', 'showCard', 'notify']);
    expect(seen.drops).toBe(drops);
  });

  it('写盘失败：collect 一次 → fallback(drops, summary) → notify 失败提示，不播获得卡片、不丢奖励', () => {
    const calls: string[] = [];
    const outcome = grantDirectDrops(drops, at, false, {
      collect: () => { calls.push('collect'); return { ok: false }; },
      showCard: () => { calls.push('showCard'); },
      notify: (text) => { calls.push(`notify:${text}`); },
      fallback: (bundle, summary) => {
        calls.push('fallback');
        expect(bundle).toBe(drops);
        expect(summary).toBe('宁静的残片 ×1 · 识能碎屑 ×1');
      },
    });
    expect(outcome).toBe('fallback');
    expect(calls).toEqual(['collect', 'fallback', `notify:${DIRECT_DROP_FALLBACK_NOTE}`]);
    expect(DIRECT_DROP_FALLBACK_NOTE).toBe('背刺奖励入包失败：存档写入失败，掉落已留在地上');
  });

  it('幂等：duplicate=true 时完全不碰 collect / 卡片 / 提示 / 兜底（重进 / 重播不重复发）', () => {
    const calls: string[] = [];
    const outcome = grantDirectDrops(drops, at, true, {
      collect: () => { calls.push('collect'); return { ok: true }; },
      showCard: () => { calls.push('showCard'); },
      notify: () => { calls.push('notify'); },
      fallback: () => { calls.push('fallback'); },
    });
    expect(outcome).toBe('duplicate');
    expect(calls).toEqual([]);
  });

  it('空掉落：什么都不做（未知怪不会凭空发东西）', () => {
    const calls: string[] = [];
    const outcome = grantDirectDrops({ fragments: {}, items: {} }, at, false, {
      collect: () => { calls.push('collect'); return { ok: true }; },
      showCard: () => { calls.push('showCard'); },
      notify: () => { calls.push('notify'); },
      fallback: () => { calls.push('fallback'); },
    });
    expect(outcome).toBe('empty');
    expect(calls).toEqual([]);
  });

  it('慈宁宫金吾卫（guard-cining）按真值入包：忧虑残片 ×1 + 识能碎屑 ×1', () => {
    const guardDrops = dropsForCiningKind('guard');
    const texts: string[] = [];
    const outcome = grantDirectDrops(guardDrops, at, false, {
      collect: (bundle) => {
        expect(bundle.fragments).toEqual({ 'emo.worry.shard': 1 });
        expect(bundle.items).toEqual({ chip: 1 });
        return { ok: true };
      },
      showCard: () => {},
      notify: (text) => texts.push(text),
      fallback: () => {},
    });
    expect(outcome).toBe('granted');
    expect(texts).toEqual(['已获得 忧虑的残片 ×1 · 识能碎屑 ×1']);
    expect(grantedDropNote(dropSummaryText(guardDrops))).toBe(texts[0]);
  });
});

describe('背刺分支直接入包（源码级）', () => {
  it('stealth 分支：摘怪 → 记录背刺 → 直接发放入包 → 变身，掉落用命中前抓的坐标', () => {
    const stealthBranch = onAttack.slice(onAttack.indexOf('if (stealth) {'));
    expect(stealthBranch).toContain('const firstClear = !this.clearedEnemies.has(target.def.id);');
    expect(stealthBranch).toContain('this.grantBackstabDrops(target.battleKind, targetPos, target.def.id)');
    // 邮件 uid=284：得手即入包，不再生成任何地面掉落物 / 星晶 / 名称提示。
    expect(stealthBranch).not.toContain('spawnGroundDrop');
    expect(stealthBranch).not.toContain('groundDrops');
    const clearAt = stealthBranch.indexOf('this.removeClearedEnemy(target);');
    const ambushAt = stealthBranch.indexOf('this.recap.ambushes++;');
    const grantAt = stealthBranch.indexOf('this.grantBackstabDrops(');
    const disguiseAt = stealthBranch.indexOf('this.beginStealthDisguise');
    expect(clearAt).toBeGreaterThanOrEqual(0);
    expect(ambushAt).toBeGreaterThan(clearAt);
    expect(grantAt).toBeGreaterThan(ambushAt);
    expect(disguiseAt).toBeGreaterThan(grantAt);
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

  it('grantBackstabDrops：dropsForKitchenKind → 公共 grantDirectDrops（bag.collect 入包 + 卡片 + 提示）', () => {
    expect(grantDrop).toContain('dropsForKitchenKind(kind)');
    expect(grantDrop).toContain('grantDirectDrops(');
    expect(grantDrop).toContain('collect: (drops) => this.bag.collect(drops)');
    expect(grantDrop).toContain('showCard: (drops, position) => getExplorePickup(this, this.reduced).showDrops(drops, position)');
    expect(grantDrop).toContain('notify: (text) => this.flashKitchenNote(text)');
    // 不直接写盘：写盘只由 FieldBag 决定（preview 时只改样本、不写盘）。
    expect(grantDrop).not.toContain('saveRunState');
    expect(grantDrop).not.toContain('localStorage');
    // 成功才记账（失败走兜底，之后重试拾取成功时 `pickUpGroundDrop` 再记同一个 id）。
    expect(grantDrop).toContain("if (outcome === 'granted') this.grantedBackstabDrops.add(sourceId)");
    // 文案与判定都不在场景里另写一份。
    expect(dropsSource).toContain("export const DIRECT_DROP_FALLBACK_NOTE = '背刺奖励入包失败：存档写入失败，掉落已留在地上'");
    expect(dropsSource).toContain('export function grantedDropNote(summary: string): string');
    expect(grantDrop).not.toContain("'已获得 ");
  });

  it('幂等：clearedEnemies + grantedBackstabDrops + groundDrops sourceId 三层防重', () => {
    expect(onAttack).toContain('const firstClear = !this.clearedEnemies.has(target.def.id);');
    expect(onAttack).toContain('if (firstClear) this.grantBackstabDrops(');
    expect(grantDrop).toContain(
      'this.grantedBackstabDrops.has(sourceId) || this.groundDrops.some((drop) => drop.id === sourceId)',
    );
    expect(initBody).toContain('this.grantedBackstabDrops.clear();');
  });
});

describe('bag.collect 失败兜底（不静默丢奖励）', () => {
  it('写盘失败时留一条可拾取地面掉落兜底（spawnGroundDrop 只在 fallback 钩子里被调用）', () => {
    expect(grantDrop).toContain('fallback: (drops) => {');
    expect(grantDrop).toContain('this.spawnGroundDrop(drops, at, sourceId)');
    expect(grantDrop).toContain("audioDirector.action('reject')");
    // 全场景只有失败分支这一处调用 spawnGroundDrop（正常背刺不会走到）。
    expect(kitchenScene.match(/this\.spawnGroundDrop\(/g)?.length).toBe(1);
  });

  it('兜底生成器：同一 sourceId 不重复生成、带名称/星晶/柔光、不直接写盘', () => {
    expect(spawnDrop).toContain('this.groundDrops.some((drop) => drop.id === sourceId)');
    expect(spawnDrop).toContain('dropSummaryText(drops)');
    expect(spawnDrop).toContain('makeSceneText');
    expect(spawnDrop).toContain('LAYERS.markers');
    expect(spawnDrop).not.toContain('saveRunState');
    expect(spawnDrop).not.toContain('localStorage');
  });

  it('兜底拾取：重试 bag.collect（预览只改样本），失败不移除掉落物、成功才移除并记已获得', () => {
    expect(pickupDrop).toContain('this.bag.collect(drop.drops)');
    expect(pickupDrop).toContain('this.flashKitchenNote(DROP_RETRY_FAILED_NOTE)');
    expect(DROP_RETRY_FAILED_NOTE).toBe('拾取失败：存档写入失败');
    expect(pickupDrop).toContain('this.grantedBackstabDrops.add(drop.id)');
    expect(pickupDrop).toContain('getExplorePickup(this, this.reduced).showDrops(drop.drops, drop.position)');
    expect(pickupDrop).toContain('this.flashKitchenNote(grantedDropNote(summary))');
    expect(pickupDrop).toContain('this.removeGroundDrop(drop)');
    expect(pickupDrop).toContain("this.interactLabel.value = interactHint('交互')");
    expect(pickupDrop).toContain('this.interactAvailable.value = false');
    expect(pickupDrop).toContain('this.highlightRing?.setVisible(false)');
    expect(pickupDrop).not.toContain('saveRunState');
    expect(pickupDrop.indexOf('if (!collected.ok)')).toBeLessThan(pickupDrop.indexOf('this.removeGroundDrop(drop)'));
    expect(pickupDrop.indexOf('this.grantedBackstabDrops.add(drop.id)')).toBeLessThan(
      pickupDrop.indexOf('grantedDropNote(summary)'),
    );
  });

  it('updateNear：兜底掉落排在躲藏点与地图交互物之后的**最低优先级**（正常背刺时为空、无交互）', () => {
    const hideAt = updateNear.indexOf('const hide =');
    const itemAt = updateNear.indexOf('const item =');
    const dropAt = updateNear.indexOf('const drop =');
    expect(hideAt).toBeGreaterThanOrEqual(0);
    expect(itemAt).toBeGreaterThan(hideAt);
    expect(dropAt).toBeGreaterThan(itemAt);
    expect(updateNear).toContain('this.findNearGroundDrop()');
    // 只有没有 hide/item 时才把兜底掉落当目标。
    expect(updateNear.slice(dropAt, dropAt + 120)).toContain('hide || item');
    // 有兜底掉落时交互按钮可用、文案是「拾取掉落」（桌面带 [E]）。
    expect(updateNear).toContain("this.interactLabel.value = interactHint('拾取掉落')");
  });

  it('interact：躲藏点 → 地图交互物 → 兜底掉落，按交互键才重试入包', () => {
    const hideAt = interact.indexOf('this.findNearHide()');
    const itemAt = interact.indexOf('this.findNearInteractable()');
    const dropAt = interact.indexOf('this.findNearGroundDrop()');
    expect(hideAt).toBeGreaterThanOrEqual(0);
    expect(itemAt).toBeGreaterThan(hideAt);
    expect(dropAt).toBeGreaterThan(itemAt);
    expect(interact).toContain('this.pickUpGroundDrop(drop)');
  });

  it('兜底拾取半径仍是「走到旁边」，不是全屏自动吸附', () => {
    expect(findDrop).toContain('DROP_PICK_RADIUS');
    expect(kitchenScene).toContain('const DROP_PICK_RADIUS = 132;');
    expect(findDrop).toContain('player.position.x');
    expect(findDrop).toContain('drop.position.x');
  });
});

describe('生命周期与 DEV 验收字段', () => {
  it('resetState 只清兜底地面掉落；init 清已发放记录（场景实例复用）', () => {
    expect(resetState).toContain('this.groundDrops = [];');
    expect(resetState).not.toContain('grantedBackstabDrops');
    expect(initBody).toContain('this.clearedEnemies.clear();');
    expect(initBody).toContain('this.grantedBackstabDrops.clear();');
  });

  it('__avmKitchen() 暴露兜底掉落数 / 已发放 id / 零钱与碎屑（只读快照）', () => {
    expect(debugSnapshot).toContain('groundDropCount: this.groundDrops.length');
    expect(debugSnapshot).toContain('nearestGroundDropId: this.findNearGroundDrop()?.id ?? null');
    expect(debugSnapshot).toContain('grantedDrops: [...this.grantedBackstabDrops]');
    expect(debugSnapshot).toContain('note: this.sneakHint.value');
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
