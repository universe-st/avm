import { ITEM_DEFS, CHIP_ITEM_ID, buffBonusText, type ItemId } from '../rpg/items';
import {
  itemCount,
  markItemSeen,
  normalizeRunState,
  previewRun,
  useFieldItem,
  type RunStateV1,
} from '../rpg/run-state';
import { SKILL_UPGRADE_REASON_TEXT, skillPowerMultiplier, upgradeSkill } from '../rpg/skills-upgrade';
import { applyDrops, exchangeChips, type DropBundle } from '../rpg/drops';
import { HEART_UNLOCK_REASON_TEXT, unlockHeartNode as applyHeartUnlock } from '../rpg/heart-map';
import { templateFor } from '../rpg/characters';
import { SKILLS } from '../battle/data/skills';
import { openKitchenChest, type ChestResult } from '../rpg/kitchen-chests';
import { loadRunState, saveRunState } from './run-store';
import {
  openedCiningChests,
  readCiningCarry,
  readCiningState,
  writeCiningState,
  type CiningState,
} from './cining-state';
import { openCiningChest as applyCiningChest, type CiningChestDef } from '../rpg/cining-chests';
import {
  openedKunningChests,
  readKunningCarry,
  readKunningState,
  writeKunningState,
  type KunningState,
} from './kunning-state';
import { openKunningChest as applyKunningChest, type KunningChestDef } from '../rpg/kunning-chests';
import { readMapSnapshot, writeMapSnapshot } from '../explore/state';

/** 探索场景每次进入重新创建。预览变更仅在本次场景内有效。 */
export class FieldBag {
  private sample?: RunStateV1;

  constructor(private readonly preview: boolean, previewSeed?: number, initialRun?: RunStateV1) {
    if (!preview) return;
    // 预览里从菜单读取已有存档：周目快照只进内存样本，不落盘，场景进度/背包/门桥都要按存档恢复。
    const restored = initialRun ? normalizeRunState(initialRun) : null;
    if (restored) this.sample = restored;
    else if (previewSeed !== undefined) this.sample = { ...previewRun(), chestSeed: previewSeed };
  }

  openChest(id: string): ChestResult {
    const result = openKitchenChest(this.read(), id);
    if (!result.ok || this.write(result.run)) return result;
    return { ok: false, message: '开箱保存失败，请重试' };
  }

  read(): RunStateV1 {
    return this.preview ? this.sample ?? previewRun() : loadRunState();
  }

  write(run: RunStateV1): boolean {
    if (!this.preview) return saveRunState(run);
    this.sample = run;
    return true;
  }

  // ------------------------------------------------------------------ 通用地图快照（run.maps[mapId]）

  /** 读周目里某张地图的原始快照（未规整；没有 `maps[mapId]` 返回 undefined）。 */
  mapSnapshot(mapId: string): unknown {
    return readMapSnapshot(this.read(), mapId);
  }

  /**
   * 写某张地图的快照（通用入口，不可变写回 `run.maps[mapId]`）。
   * 预览只写内存样本，正式写盘；写盘失败返回 false。
   */
  saveMapSnapshot(mapId: string, snapshot: unknown): boolean {
    return this.write(writeMapSnapshot(this.read(), mapId, snapshot));
  }

  // ------------------------------------------------------------------ 慈宁宫（C5）

  /**
   * 慈宁宫本区的可变工作状态（从周目桶读，缺失/损坏回默认）。
   *
   * 场景**每次读这一份**、改完立刻 `saveCining()`；不要缓存副本。
   * 预览模式返回的是内存样本，改动只在本次场景内有效。
   */
  cining(): CiningState {
    return readCiningState(this.read());
  }

  /** 原子提交整份慈宁宫状态（含宝箱已开集合与探索记忆）。失败返回 false，调用方提示即可。 */
  saveCining(state: CiningState): boolean {
    return this.write(writeCiningState(this.read(), state));
  }

  /** 已开宝箱集合（只读）。宝箱记录存在周目 `maps.cining.chests`，不占 `run.flags` 的 64 项。 */
  ciningChests(): ReadonlySet<string> {
    return openedCiningChests(this.read());
  }

  ciningChestOpened(id: string): boolean {
    return this.ciningChests().has(id);
  }

  /**
   * 开慈宁宫宝箱：**一次提交**奖励、新品标记与「已领取」；任一步失败整箱保持未开。
   * `chests` 是地图数据（C1 的 `CINING_CHESTS`），奖励数量只从它取，实测不会信任 UI。
   */
  openCiningChest(id: string, chests: readonly CiningChestDef[]): ChestResult {
    const result = applyCiningChest(this.read(), id, chests);
    if (!result.ok || this.write(result.run)) return result;
    return { ok: false, message: '开箱保存失败，请重试' };
  }

  /**
   * 战斗返场（或预览跨场景重放）：把进战时带走的整份本区快照接回周目（含已开箱集合）。
   *
   * `carry` 形状见 `cining-state.ts` 的 `CiningCarry`（`{ maps: { cining: CiningSnapshotV1 } }`）；
   * 读不懂返回 null，调用方保留周目里现有快照即可。预览只写内存样本，不落盘。
   */
  adoptCiningCarry(carry: unknown): CiningState | null {
    const snapshot = readCiningCarry(carry);
    if (snapshot === null) return null;
    if (!this.saveMapSnapshot('cining', snapshot)) return null;
    return this.cining();
  }

  // ------------------------------------------------------------------ 坤宁宫

  /** 坤宁宫本区的可变工作状态（从周目桶读，缺失/损坏回默认）；场景改完立刻 `saveKunning()`。 */
  kunning(): KunningState {
    return readKunningState(this.read());
  }

  /** 原子提交整份坤宁宫状态（含宝箱已开集合与探索记忆）。失败返回 false，调用方提示即可。 */
  saveKunning(state: KunningState): boolean {
    return this.write(writeKunningState(this.read(), state));
  }

  /** 已开宝箱集合（只读）。宝箱记录存在周目 `maps.kunning.chests`，不占 `run.flags` 的 64 项。 */
  kunningChests(): ReadonlySet<string> {
    return openedKunningChests(this.read());
  }

  kunningChestOpened(id: string): boolean {
    return this.kunningChests().has(id);
  }

  /**
   * 开坤宁宫宝箱：**一次提交**奖励、新品标记与「已领取」；任一步失败整箱保持未开。
   * `chests` 是地图数据（`KUNNING_CHESTS`），奖励数量只从它取。
   */
  openKunningChest(id: string, chests: readonly KunningChestDef[]): ChestResult {
    const result = applyKunningChest(this.read(), id, chests);
    if (!result.ok || this.write(result.run)) return result;
    return { ok: false, message: '开箱保存失败，请重试' };
  }

  /**
   * 战斗返场（或预览跨场景重放）：把进战时带走的整份坤宁宫快照接回周目（含已开箱集合）。
   * `carry` 形状见 `kunning-state.ts` 的 `KunningCarry`（`{ maps: { kunning: KunningSnapshotV1 } }`）；
   * 读不懂返回 null，调用方保留周目里现有快照即可。预览只写内存样本，不落盘。
   */
  adoptKunningCarry(carry: unknown): KunningState | null {
    const snapshot = readKunningCarry(carry);
    if (snapshot === null) return null;
    if (!this.saveMapSnapshot('kunning', snapshot)) return null;
    return this.kunning();
  }

  view(id: ItemId): RunStateV1 {
    const current = this.read();
    const next = markItemSeen(current, id);
    if (current !== next && !this.write(next)) return current;
    return next;
  }

  /** 技能升级（探索 / 准备阶段）：预览只改本次场景内的样本，不写盘。 */
  upgradeSkill(
    characterId: string,
    skillId: string,
  ): { readonly ok: boolean; readonly message: string; readonly run?: RunStateV1 } {
    const current = this.read();
    const result = upgradeSkill(current, characterId, skillId);
    if (!result.ok) return { ok: false, message: `升级失败：${SKILL_UPGRADE_REASON_TEXT[result.reason]}` };
    if (!this.write(result.run)) return { ok: false, message: '保存失败，未升级技能。' };
    const name = SKILLS[skillId]?.name ?? skillId;
    return {
      ok: true,
      message: `${name} 升到 Lv.${result.level} · 威力 ×${skillPowerMultiplier(result.level).toFixed(2)}`,
      run: result.run,
    };
  }

  /**
   * 心图点亮（探索 / 准备阶段）：扣对应品格碎片、写回 `heartNodes`；
   * 生命节点会同步抬高当前生命（见 `unlockHeartNode`）。预览只改样本，不写盘。
   */
  unlockHeartNode(
    characterId: string,
    nodeId: string,
  ): { readonly ok: boolean; readonly message: string; readonly run?: RunStateV1 } {
    const current = this.read();
    const result = applyHeartUnlock(current, characterId, nodeId);
    if (!result.ok) return { ok: false, message: `点亮失败：${HEART_UNLOCK_REASON_TEXT[result.reason]}` };
    if (!this.write(result.run)) return { ok: false, message: '保存失败，未点亮心图节点。' };
    const name = templateFor(characterId)?.name ?? characterId;
    const node = result.node;
    const gained = node.attribute === 'hp' && result.hpGained > 0 ? ` · 生命 +${result.hpGained}` : '';
    return {
      ok: true,
      message: `${name} 点亮「${node.virtueName} · ${node.tierName}」· ${node.attributeName} +${node.bonus}${gained}`,
      run: result.run,
    };
  }

  /** 掉落入包（战斗胜利 / 背刺拾取共用）：预览只改本次场景内的样本，不写盘。 */
  collect(drops: DropBundle): { readonly ok: boolean; readonly run?: RunStateV1 } {
    const current = this.read();
    const next = applyDrops(current, drops);
    if (next === current) return { ok: true, run: current };
    return this.write(next) ? { ok: true, run: next } : { ok: false };
  }

  /**
   * 物品页「兑换」：全部识能碎屑 → 零钱（1 枚 = 5）。
   *
   * 走独立的归约路径，**不经过 `planFieldUse`**：识能碎屑不是消耗品，
   * 不能借用探索 buff 那条链（DESIGN-GROWTH §4.3）。
   */
  exchangeChips(): { readonly ok: boolean; readonly message: string; readonly run?: RunStateV1 } {
    const current = this.read();
    const result = exchangeChips(current);
    if (!result.ok) return { ok: false, message: `没有可兑换的${ITEM_DEFS[CHIP_ITEM_ID].name}。` };
    if (!this.write(result.run)) return { ok: false, message: '保存失败，未兑换。' };
    return {
      ok: true,
      message: `兑换 ${result.chips} 枚${ITEM_DEFS[CHIP_ITEM_ID].name} · 零钱 ¥${result.run.money}`,
      run: result.run,
    };
  }

  use(itemId: ItemId): {
    readonly ok: boolean;
    readonly message: string;
    readonly run?: RunStateV1;
  } {
    const current = this.read();
    if (itemId === 'phone') {
      return { ok: true, run: this.view(itemId), message: '屏幕裂了一道细纹。梦里没有信号，但时间还在走。' };
    }
    const result = useFieldItem(current, itemId);
    if (!result.ok) {
      const messages: Record<string, string> = {
        'same-buff': '同名效果还没消失，不能再用。',
        'too-many-buffs': '最多同时生效 3 个持续效果。',
        'not-enough': '数量不够。',
        'not-field': '这个道具只能在别的地方使用。',
        'not-consumable': '剧情道具不能使用。',
        'not-found': '没有这个道具。',
      };
      return { ok: false, message: messages[result.reason] ?? '现在不能用。' };
    }
    if (!this.write(result.run)) return { ok: false, message: '保存失败，未使用物品。' };
    const buff = result.run.activeBuffs.at(-1)!;
    return {
      ok: true,
      message: `已使用${buff.name} · 剩余 ×${itemCount(result.run, itemId)}\n${buffBonusText(buff)}，持续 ${buff.battlesLeft} 场战斗`,
      run: result.run,
    };
  }
}
