import type { SaveSlotId } from './save/schema';
import { readActiveSlot } from './save/active-slot';
import { readSlot, writeSlot, type SaveStorage } from './save/save-store';
import { saveRunState, type RunStorage } from './run-store';
import type { RunStateV1 } from '../rpg/run-state';

/**
 * 金手指属性修改的落盘（2026-12-20 邮件 uid=264）。
 *
 * 每次修改都要：
 * 1. 写「当前周目」`avm.run.v1`（`saveRunState`，走正规序列化与规整）；
 * 2. 若存在最近使用的可读手动槽（`avm.activeSlot.v1` → 第 N 槽），把它的 `run` 快照
 *    替换成同一份新周目（场景进度等其它字段原样保留），读那个槽不会把属性改回去；
 * 3. 预览模式（`preview: true`）**绝不写任何存储**：不写当前周目、不碰手动槽（硬规则 14）。
 *
 * 返回值带一句给玩家看的中文提示；纯逻辑可注入内存存储，Node 单测覆盖。
 */

export const GOLDENFINGER_PREVIEW_NOTICE = '预览模式不写存档：金手指属性修改已停用。';

export interface GoldenFingerPersistOptions {
  readonly preview?: boolean;
  /** 注入当前周目的存储（缺省 = localStorage）；单测用内存实现。 */
  readonly runStorage?: RunStorage | null;
  /** 注入存档槽存储（缺省 = localStorage）；单测用内存实现。 */
  readonly saveStorage?: SaveStorage | null;
  /** 显式指定要同步的槽位；省略 = 用最近使用槽位。传 null = 不同步任何槽。 */
  readonly slot?: SaveSlotId | null;
}

export interface GoldenFingerPersistResult {
  /** 当前周目写入成功（或预览停用）。 */
  readonly ok: boolean;
  readonly runSaved: boolean;
  /** 尝试同步的手动槽（没有则 null）。 */
  readonly slot: SaveSlotId | null;
  readonly slotSynced: boolean;
  readonly message: string;
}

export function persistGoldenFingerRun(
  run: RunStateV1,
  options: GoldenFingerPersistOptions = {},
): GoldenFingerPersistResult {
  if (options.preview === true) {
    return {
      ok: false,
      runSaved: false,
      slot: null,
      slotSynced: false,
      message: GOLDENFINGER_PREVIEW_NOTICE,
    };
  }

  const runSaved = saveRunState(run, { preview: false, storage: options.runStorage });
  if (!runSaved) {
    return {
      ok: false,
      runSaved: false,
      slot: null,
      slotSynced: false,
      message: '写入当前周目失败：本地存储不可用，属性未保存',
    };
  }

  const slot = options.slot === undefined ? readActiveSlot(options.saveStorage) : options.slot;
  if (slot === null) {
    return {
      ok: true,
      runSaved: true,
      slot: null,
      slotSynced: false,
      message: '已写入当前周目；尚无最近使用的存档槽，未同步任何手动存档',
    };
  }

  const summary = readSlot(slot, options.saveStorage);
  if (summary.status !== 'ok' || !summary.save) {
    const label = summary.status === 'empty' ? '为空' : '不可读';
    return {
      ok: true,
      runSaved: true,
      slot,
      slotSynced: false,
      message: `已写入当前周目；第 ${slot} 槽${label}，未同步`,
    };
  }

  // 只替换 run 快照：落点/目标/检查点等场景状态仍保持那个槽保存时的样子。
  const written = writeSlot({ ...summary.save, run }, { storage: options.saveStorage });
  if (!written.ok) {
    return {
      ok: false,
      runSaved: true,
      slot,
      slotSynced: false,
      message: `已写入当前周目，但第 ${slot} 槽同步失败`,
    };
  }
  return {
    ok: true,
    runSaved: true,
    slot,
    slotSynced: true,
    message: `已写入当前周目，并同步第 ${slot} 槽`,
  };
}
