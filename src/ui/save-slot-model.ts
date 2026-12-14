import type { SaveSlotSummary } from '../app/save/save-store';
import type { SaveDataV1, SaveSlotId } from '../app/save/schema';
import { ZHOU_QUAN } from '../rpg/characters';
import { characterOf, starterRun } from '../rpg/run-state';

/** 按毫秒比较可读档，同刻取较小槽号，不改变列表顺序。 */
export function latestReadableSlot(slots: readonly SaveSlotSummary[]): SaveSlotId | null {
  let latest: SaveDataV1 | null = null;
  for (const { status, save } of slots) {
    if (status !== 'ok' || !save) continue;
    if (!latest || save.savedAt > latest.savedAt ||
        (save.savedAt === latest.savedAt && save.slot < latest.slot)) {
      latest = save;
    }
  }
  return latest?.slot ?? null;
}

/** 只读选中槽自己的快照，旧档沿用正式读档的初始等级。 */
export function slotDetails({ status, save, meta }: SaveSlotSummary) {
  if (status !== 'ok' || !save || !meta) return null;
  const hero = characterOf(save.run ?? starterRun(), ZHOU_QUAN.id);
  return {
    module: save.module,
    location: `${meta.chapterLabel} · ${meta.sceneLabel}`,
    character: `${ZHOU_QUAN.name} Lv.${hero.level}`,
    task: `任务：${meta.objective}`,
    time: meta.timeLabel,
  };
}
