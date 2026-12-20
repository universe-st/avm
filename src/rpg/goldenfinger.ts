import { isItemId } from './items';
import { LEVEL_CAP, expToNext } from './level';
import {
  addItem,
  characterOf,
  itemCount,
  maxHpForCharacter,
  removeItem,
  type CharacterStateV1,
  type RunStateV1,
} from './run-state';

/**
 * 金手指版「设置 → 金手指」的属性修改（纯逻辑，2026-12-20 邮件 uid=264）。
 *
 * 只在金手指版 UI 里可达；所有函数都是 `RunStateV1 → RunStateV1` 的不可变规约：
 * - **属性派生值一个都不存**：等级/心图/经验变完，攻击、防御、最大生命等仍由
 *   `statsForRun()` / `maxHpForCharacter()` 现算，不写死任何衍生数值；
 * - 等级变化按游戏既有的升级规则处理当前生命：`maxHpForCharacter` 变化多少，当前 HP 同幅变化，
 *   再夹在 `1..新上限`（与 `settleBattle()` 的升级结算同一口径；降级时同样按上限差回退、至少 1）；
 * - 经验是「当前等级内的经验」，夹在 `0..expToNext(level)-1`；改等级时超出的经验自动夹回新等级上限；
 * - 当前 HP 夹在 `1..本角色有效最大生命`（心图生命节点也计入，读取 `maxHpForCharacter`）；
 * - 零钱夹在 `0..99_999_999`，与 `normalizeRunState()` 的存档口径一致；
 * - 背包数量走既有 `addItem()` / `removeItem()`，保留「新物品」标记语义，数量夹在 `0..99`。
 */

export const GOLDENFINGER_LEVEL_MIN = 1;
export const GOLDENFINGER_MONEY_MAX = 99_999_999;
export const GOLDENFINGER_ITEM_MAX = 99;
export const GOLDENFINGER_HP_MIN = 1;

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function targetCharacter(run: RunStateV1, characterId?: string): CharacterStateV1 | null {
  if (characterId === undefined) return run.party[0] ?? null;
  return run.party.find((entry) => entry.id === characterId) ?? null;
}

function replaceCharacter(run: RunStateV1, next: CharacterStateV1): RunStateV1 {
  return {
    ...run,
    party: run.party.map((entry) => (entry.id === next.id ? next : entry)),
  };
}

/** 当前周目主角色（第一个上阵角色）。 */
export function goldenFingerCharacter(run: RunStateV1): CharacterStateV1 {
  return characterOf(run);
}

/**
 * 把角色等级设为 `level`（夹在 1..50）。
 *
 * 等级基础属性由 `statsForLevel()` 现算；当前生命按新、旧有效上限的差值调整
 * （升级加了多少最大生命，当前生命就加多少——与战斗升级结算一致），
 * 降级时同幅回退并至少保留 1 点。等级内经验夹到新等级上限以内。
 */
export function setRunLevel(run: RunStateV1, characterId: string | undefined, level: number): RunStateV1 {
  const current = targetCharacter(run, characterId);
  if (!current) return run;
  const nextLevel = clampInt(level, GOLDENFINGER_LEVEL_MIN, LEVEL_CAP, current.level);
  if (nextLevel === current.level) return run;

  const oldMax = maxHpForCharacter(run, current);
  const leveled: CharacterStateV1 = {
    ...current,
    level: nextLevel,
    exp: Math.min(current.exp, expToNext(nextLevel) - 1),
  };
  const withLevel = replaceCharacter(run, leveled);
  const newMax = maxHpForCharacter(withLevel, leveled);
  const hp = clampInt(current.hp + (newMax - oldMax), GOLDENFINGER_HP_MIN, newMax, newMax);
  return replaceCharacter(withLevel, { ...leveled, hp });
}

/** 设置当前等级内的经验（夹在 `0..expToNext(level)-1`，不会改等级）。 */
export function setRunExp(run: RunStateV1, characterId: string | undefined, exp: number): RunStateV1 {
  const current = targetCharacter(run, characterId);
  if (!current) return run;
  const nextExp = clampInt(exp, 0, Math.max(0, expToNext(current.level) - 1), current.exp);
  if (nextExp === current.exp) return run;
  return replaceCharacter(run, { ...current, exp: nextExp });
}

/** 设置当前 HP（夹在 `1..本角色有效最大生命`，心图生命节点计入上限）。 */
export function setRunHp(run: RunStateV1, characterId: string | undefined, hp: number): RunStateV1 {
  const current = targetCharacter(run, characterId);
  if (!current) return run;
  const maxHp = maxHpForCharacter(run, current);
  const nextHp = clampInt(hp, GOLDENFINGER_HP_MIN, maxHp, current.hp);
  if (nextHp === current.hp) return run;
  return replaceCharacter(run, { ...current, hp: nextHp });
}

/** 设置零钱（夹在 `0..99_999_999`，与存档规整口径一致）。 */
export function setRunMoney(run: RunStateV1, money: number): RunStateV1 {
  const next = clampInt(money, 0, GOLDENFINGER_MONEY_MAX, run.money);
  if (next === run.money) return run;
  return { ...run, money: next };
}

/**
 * 设置某件背包道具数量（夹在 `0..99`）。
 *
 * 增加走 `addItem()`（会亮「新物品」标记），减少走 `removeItem()`（会清该标记），
 * 不直接改 inventory 这个 Record，保证与拾取/使用同一套语义。
 */
export function setRunItemCount(run: RunStateV1, itemId: string, count: number): RunStateV1 {
  if (!isItemId(itemId)) return run;
  const next = clampInt(count, 0, GOLDENFINGER_ITEM_MAX, itemCount(run, itemId));
  const current = itemCount(run, itemId);
  if (next === current) return run;
  return next > current ? addItem(run, itemId, next - current) : removeItem(run, itemId, current - next);
}
