import { OpportunityCue } from '../app/feedback';
import { audioDirector } from '../audio/audio-director';
import type { AttackFeedbackState } from './attack-target';

/**
 * 「攻击 → 偷袭」这一下切换的提示音（2026-12-20）。
 *
 * 唯一入口：御膳房与慈宁宫两场景都只调 `sync()`，内部复用 `OpportunityCue` 的边沿判定：
 * - 只在可操作帧进入可偷袭态时响一次；
 * - 菜单/对话/演出把按钮遮起来时 `ready=false`，既不消耗也不重置已提示状态，
 *   关闭后仍满足偷袭条件不会重播；
 * - 真正离开偷袭条件（不再有背袭目标）再回来才会再次提示。
 * 音效由 `audioDirector.playOpportunity()` 统一走静音/音量设置。
 */
export class AttackOpportunityCue {
  private readonly cue = new OpportunityCue();

  reset(): void {
    this.cue.reset();
  }

  /** 返回本次是否触发了提示音（单测 / 验收采样用）。 */
  sync(ready: boolean, state: AttackFeedbackState): boolean {
    if (!this.cue.update(ready, state === 'backstab')) return false;
    audioDirector.playOpportunity();
    return true;
  }
}
