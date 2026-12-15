import type { KitchenRuntimePhase } from './ch01-kitchen';
import { trackingSpotLine, type KitchenCheckpoint, type TrackingSpotter } from './ch01-kitchen-detection';

const RESTART: Record<KitchenCheckpoint, string> = {
  explore: '从御膳房入口重新开始',
  gate: '从传膳门前重新开始',
  pair: '从屏风后重新跟踪',
  stove: '从灶台前重新开始',
  follow: '从传膳门前重新接话',
};

const REASONS = {
  gate: '没能及时藏好，门卫的红光扫到了你。',
  ahead: '你走到了老肯前面，暴露了行踪。',
  cabinet: '你躲在橱柜里，没能避开老肯的搜查。',
  hay: '老肯搜到草堆时，你没藏在干草里。',
  disguise: '善变时间耗尽，老麦看到了你的真面目。',
  missed: '两次接话都超时了，老麦起了疑心。',
  preview: '跟踪时被发现了。',
};

export type KitchenFailure = keyof typeof REASONS | { spotter: TrackingSpotter };
export interface FailureStreak {
  readonly challenge: KitchenRuntimePhase;
  readonly count: number;
}

/** 只由当前失败卡的重试载荷传递。共用落点的两幕仍是不同挑战。 */
export function kitchenFailure(
  cause: KitchenFailure,
  checkpoint: KitchenCheckpoint,
  challenge: KitchenRuntimePhase,
  previous: FailureStreak | null,
) {
  const count = previous?.challenge === challenge ? previous.count + 1 : 1;
  let reason: string;
  let lesson: keyof typeof HINTS;
  if (typeof cause === 'string') {
    reason = REASONS[cause];
    lesson = cause;
  } else {
    reason = `${trackingSpotLine(cause.spotter).speaker}发现了你。`;
    const pair = cause.spotter === 'oldKen' || cause.spotter === 'oldMai';
    lesson = pair ? (challenge === 'pair' ? 'ahead' : 'hay') : 'patrol';
  }
  return {
    cause,
    streak: { challenge, count },
    reason,
    restart: RESTART[checkpoint],
    hint: count >= 2 ? HINTS[lesson] : null,
    lesson: count >= 3 ? lesson : null,
  };
}

const HINTS = {
  gate: '门闩一响，往右边的屏风走。',
  ahead: '跟在队尾的老肯身后，转弯时别抄近路。',
  cabinet: '灶房西南角的干草堆能藏身。',
  hay: '趁老肯还没过来，先躲进干草堆。',
  disguise: '留意善变倒计时，紧跟老麦。',
  missed: '等接话选项出现，在倒计时结束前选中它。',
  patrol: '先等巡逻转身，再从背后绕过。',
  preview: '跟在队尾，避开视野。',
};

/** 操作说明只供阅读，不启动引导、计时或剧情。 */
export function failureLesson(id: keyof typeof HINTS, touch: boolean, attackKey: string): string[] {
  const move = touch ? '推摇杆' : '用方向键';
  const hide = touch ? '点' : '按 E 键';
  switch (id) {
    case 'gate':
      return ['先查看传膳门，等门闩响。', `${move}靠近右边的屏风。`, `${hide}「躲到屏风后」，等两人进门。`];
    case 'cabinet':
    case 'hay':
      return [`${move}走到灶房左下方的干草堆。`, `${hide}「躲进干草堆」，留在里面。`, `等老肯走近，${touch ? '点「偷袭」' : `按 ${attackKey} 键偷袭`}。`];
    case 'disguise':
      return [`${move}跟在老麦身后，别跑到前面。`, '出现应答选项时，任选一句回应。', '抵达门前后，留意接话提示。'];
    case 'missed':
      return ['等「老麦在等你接话」出现。', touch ? '点「看，飞机！」接话。' : '按回车或点击「看，飞机！」。', '错过第一次后，第二次时间更短。'];
    case 'patrol':
      return ['观察巡逻前方的暖色扇形。', '在扇形外停下，等巡逻转身。', `${move}绕到背后，避开其他视线。`];
    case 'preview':
    case 'ahead':
      return [`${move}跟在老肯身后。`, '转弯时等老肯先走，再跟着转。', '避开两人前方的淡青色扇形。'];
  }
}
