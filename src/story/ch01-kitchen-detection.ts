import type { KitchenEnemyKind } from '../battle/data/kitchen-encounter';
import type { DialogueLine } from './dialogue';

/**
 * 追踪剧情里「被发现 = 任务失败」的唯一真值（2026-12-11 邮件 uid=255 第 6 条）。
 *
 * 用户原文：
 * 「处于特定追踪剧情状态时：如追踪老肯期间，被任何地图上的敌人发现则任务失败，
 *   且触发不同剧情对话。（老肯/老麦：你是什么人？ 太监：大胆贼子，给咱家拿下！
 *   御厨：呔，哪里来的小偷！）任务失败后回到原来的点重新开始。」
 *
 * 三个东西只在这里定义：
 * 1. `KITCHEN_TRACKING_PHASES`：哪些幕算「特定追踪剧情状态」；
 * 2. `TRACKING_SPOT_LINES`：谁发现你，就说哪句；
 * 3. `TRACKING_CHECKPOINTS`：失败后回哪个原点重来。
 *
 * 场景只消费，不要在 `ch01-kitchen-scene.ts` 里写第二份映射。
 */

/** 失败卡的重开检查点（场景 `KitchenCheckpoint` 的真值在 `src/story/`）。 */
export type KitchenCheckpoint = 'explore' | 'gate' | 'pair' | 'stove' | 'follow';

/**
 * 「特定追踪剧情状态」：从跟着两人往灶房走开始，到伪装跟踪老麦结束。
 *
 * 注意**不包括** `hide`（门开躲屏风）：那一幕的失败是 9 秒躲藏窗口，不是「被巡逻看见」；
 * 也不包括 `gate`（推门）与 `explore`（自由探索，被看见是进战斗/涨警觉）。
 */
export type TrackingPhase = 'pair' | 'haystack' | 'return' | 'follow';

export const KITCHEN_TRACKING_PHASES: readonly TrackingPhase[] = [
  'pair',
  'haystack',
  'return',
  'follow',
];

export function isTrackingPhase(phase: string): phase is TrackingPhase {
  return (KITCHEN_TRACKING_PHASES as readonly string[]).includes(phase);
}

/** 发现者：被跟踪的两个人，或地图上的四种巡逻。 */
export type TrackingSpotter = 'oldMai' | 'oldKen' | 'cook' | 'helper' | 'eunuch' | 'guard';

/**
 * 「谁发现你」→ 那一句台词。
 *
 * 禁军/帮厨没有自己的专属句，按**最接近的角色**归类（邮件只给了三个说话人）：
 * - 禁军（`guard`）→ 太监那句「大胆贼子，给咱家拿下！」：都是「拿下」的执法者口吻；
 * - 帮厨（`helper`）→ 御厨那句「呔，哪里来的小偷！」：同属灶房的人，抓偷吃/偷东西的逻辑一致。
 *
 * 太监、御厨/帮厨/禁军在这句里**都没有半身立绘**：`SPEAKER_PORTRAITS` 显式登记 `null`（开口时收脸，
 * 不顶别人的脸）。金殿那张蓝袍脸走的是 `PALACE_SPEAKER_PORTRAIT`（bundle 在 `cutscene.ch01palace`），
 * 别为了御膳房的一句巡逻台词把 6MB 金殿包塞进 `ch01Kitchen`。
 */
export const TRACKING_SPOT_LINES: Readonly<Record<TrackingSpotter, DialogueLine>> = {
  oldMai: { speaker: '老麦', text: '你是什么人？' },
  oldKen: { speaker: '老肯', text: '你是什么人？' },
  eunuch: { speaker: '太监', text: '大胆贼子，给咱家拿下！' },
  // 禁军与太监同一句（归类说明见上）。
  guard: { speaker: '禁军', text: '大胆贼子，给咱家拿下！' },
  cook: { speaker: '御厨', text: '呔，哪里来的小偷！' },
  // 帮厨与御厨同一句（归类说明见上）。
  helper: { speaker: '帮厨', text: '呔，哪里来的小偷！' },
};

/** 巡逻种类 → 发现者。 */
export function trackingSpotterForKind(kind: KitchenEnemyKind): TrackingSpotter {
  if (kind === 'eunuch') return 'eunuch';
  if (kind === 'guard') return 'guard';
  if (kind === 'helper') return 'helper';
  return 'cook';
}

/** 被跟踪的两个人谁先看见你（老麦/老肯的脸不能挂错）。 */
export function trackingSpotterForPair(who: 'mai' | 'ken'): TrackingSpotter {
  return who === 'mai' ? 'oldMai' : 'oldKen';
}

/** 发现者 → 台词。 */
export function trackingSpotLine(spotter: TrackingSpotter): DialogueLine {
  return TRACKING_SPOT_LINES[spotter];
}

/**
 * 失败后回「原来的点」：pair → 屏风后，haystack/return → 灶台前，follow → 门前。
 *
 * 和现有失败卡的重开点一致（`docs/CH01-KITCHEN-SCRIPT.md` §3.2 的表）。
 */
export const TRACKING_CHECKPOINTS: Readonly<Record<TrackingPhase, KitchenCheckpoint>> = {
  pair: 'pair',
  haystack: 'stove',
  return: 'stove',
  follow: 'follow',
};

export function trackingCheckpointFor(phase: TrackingPhase): KitchenCheckpoint {
  return TRACKING_CHECKPOINTS[phase];
}