import type { KunningBattleRequest, KunningContext } from './kunning-context';
import {
  KUNNING_DISGUISE_LABEL,
  KUNNING_RESPAWN_NOTICE,
  kunningBackstabGivesDisguise,
} from '../map/core/kunning-enemy-rules';
import { KUNNING_STORY_GUARDS } from '../map/rooms/ch01-kunning';
import { clearKunningPatrol, tickKunningRespawns, type KunningState } from '../app/kunning-state';
import {
  FieldEnemies,
  type FieldEnemiesConfig,
  type FieldEnemiesContext,
} from '../explore/features/enemies/field-enemies';
import { eunuchSecondsBadgeLabel } from '../explore/features/enemies/disguise';

/**
 * 坤宁宫探索侧敌人总控（12 巡逻 + 2 剧情哨兵，薄包装）。
 *
 * 主体逻辑全部在 `src/explore/features/enemies/field-enemies.ts` 的通用 `FieldEnemies`：
 * - 太监·幻影背刺 → 直接得 10 秒太监伪装（不掉落、不进战斗），伪装期间普通巡逻不认破；
 * - 金吾卫背刺 / 正面攻击 / `?` / `!` / 被追上 → 按 `resolveEngagement()` 进普通遭遇战；
 * - 被清除 → `clearKunningPatrol` 写 `cleared` + 30 秒重刷倒计时（`tickKunningRespawns`）；
 * - 蒋妃形态：全部巡逻停步、收枪、垂首让路（不动/不追/不致警觉/不触发战斗）、攻击键隐藏；
 * - 养心殿偏门 2 名剧情哨兵站岗（1-B / 1-C / 6-A 由场景按距离与状态触发）。
 *
 * 这里只注入坤宁宫的构造选项与能力配置：
 * `disguise`（太监标签 / `太监 Ns` 电子屏 / 只有太监背刺得伪装）、`respawn: all`（全巡逻 30 秒）、
 * `story-guards`（养心殿偏门 2 哨兵）、`yield`（蒋妃让路与攻击隐藏）、群攻进战请求（带追击同伙）。
 */

export interface KunningEnemiesOptions {
  readonly onExpel?: () => void;
}

export type KunningEnemyEvent =
  | { readonly type: 'expel' }
  | { readonly type: 'battle'; readonly request: KunningBattleRequest; readonly normal?: Record<string, unknown> };

function kunningEnemiesConfig(options: KunningEnemiesOptions): FieldEnemiesConfig<KunningBattleRequest> {
  return {
    battle: {
      attackStyle: 'group',
      buildRequest: (draft) => ({
        mode: 'normal',
        chasers: draft.chasers,
        kinds: draft.kinds,
        initiative: draft.initiative,
        chase: draft.chase,
        clearedIds: draft.clearedIds,
        point: draft.point,
      }),
    },
    onExpel: options.onExpel,
    disguise: {
      labelFor: (enemyId) => (enemyId ? KUNNING_DISGUISE_LABEL : null),
      backstabGivesDisguise: (kind) => kunningBackstabGivesDisguise(kind),
      badge: {
        width: 118,
        glow: false,
        normalTextColor: '#9ffbff',
        criticalTextColor: '#ffc35b',
        label: eunuchSecondsBadgeLabel,
      },
    },
    respawn: {
      mode: 'all',
      notice: KUNNING_RESPAWN_NOTICE,
      clear: (state, id) => {
        clearKunningPatrol(state as unknown as KunningState, id);
      },
      tick: (state, dtMs) =>
        tickKunningRespawns(state as unknown as KunningState, dtMs).respawned,
    },
    storyGuards: {
      guards: KUNNING_STORY_GUARDS,
      markText: '躬身让路',
    },
    yield: {
      isActive: (state) => state.jiangfeiForm === true,
      notice: '巡逻的幻影与金吾卫纷纷停步垂首，让开了路。',
      markText: '停步让路',
      guardMarkText: '躬身让路',
    },
    reconcileRoomChange: false,
    skipHiddenTargets: true,
    visibilityWhilePaused: true,
    underWatchIgnoresDisguise: true,
    hideConesWhileYieldingOrDisguised: true,
  };
}

export class KunningEnemies extends FieldEnemies<KunningBattleRequest> {
  constructor(ctx: KunningContext, options: KunningEnemiesOptions = {}) {
    super(ctx as unknown as FieldEnemiesContext<KunningBattleRequest>, kunningEnemiesConfig(options));
  }

  override takeEvents(): KunningEnemyEvent[] {
    return super.takeEvents();
  }
}
