import type { ItemId } from '../rpg/items';
import { itemCount, markItemSeen, previewRun, useFieldItem, type RunStateV1 } from '../rpg/run-state';
import { loadRunState, saveRunState } from './run-store';

/** 探索场景每次进入重新创建。预览变更仅在本次场景内有效。 */
export class FieldBag {
  private sample?: RunStateV1;

  constructor(private readonly preview: boolean) {}

  read(): RunStateV1 {
    return this.preview ? this.sample ?? previewRun() : loadRunState();
  }

  write(run: RunStateV1): boolean {
    if (!this.preview) return saveRunState(run);
    this.sample = run;
    return true;
  }

  view(id: ItemId): RunStateV1 {
    const current = this.read();
    const next = markItemSeen(current, id);
    if (current !== next && !this.write(next)) return current;
    return next;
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
      message: `已使用${buff.name} · 剩余 ×${itemCount(result.run, itemId)}\n暴击点数 +${buff.critBonus}，持续 ${buff.battlesLeft} 场战斗`,
      run: result.run,
    };
  }
}
