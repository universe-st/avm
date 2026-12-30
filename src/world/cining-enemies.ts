import type { MapPoint } from '../map/types';
import type { CiningAction, CiningBattleRequest, CiningContext } from '../scenes/cining-context';
import {
  ciningDisguiseDisplayLabel,
  type CiningEnemyKind,
} from '../map/core/cining-enemy-roles';
import { CINING_ROOM } from '../map/rooms/ch01-cining';
import {
  FieldEnemies,
  type FieldEnemiesConfig,
  type FieldEnemiesContext,
} from '../explore/features/enemies/field-enemies';
import { countdownBadgeLabel } from '../explore/features/enemies/disguise';
import { CINING_FLOWER_IDENTITY } from '../explore/features/enemies/flower-identity';
import { CINING_KEY_CARRIER } from '../explore/features/enemies/key-carrier';
import { CINING_ECHO } from '../explore/features/enemies/echo';

/**
 * C3 · 慈宁宫探索侧的敌人总控（薄包装）。
 *
 * 全部主体逻辑（巡逻 / 视锥 / 警觉 / 追击 / 暴露槽 / 攻击锁定与背刺出招 / 事件队列 /
 * 10 秒善变 / 掌花太监 30 秒重刷 / 铜钥掉落 / 重映映影 / 房间换房归约 / 调试快照）都在
 * `src/explore/features/enemies/field-enemies.ts` 的通用 `FieldEnemies` 底座；
 * 这里只保留慈宁宫的构造签名、导出类型与能力配置：
 * - `disguise`：10 秒善变（慈宁宫式倒计时电子屏 / 全活怪背刺得伪装）；
 * - `respawn: single`：只有掌花太监 30 秒重刷；
 * - `flower-identity` / `key-carrier` / `echo`：掌花身份、双齿铜钥、漏窗重映；
 * - `reconcileRoomChange`：门/桥开关换房只 rebind 不重建。
 *
 * 导出面保持与重构前一致（`CiningEnemiesOptions` / `CiningEnemyEvent` / 全部 getter/方法）。
 */

export interface CiningEnemiesOptions {
  /** 曝光满格/被送回入口时回调（C2 负责黑幕、落点、宽限）。只回调一次。 */
  readonly onExpel?: () => void;
  /** 钥匙落点失效时的东院固定可达点（C1 的 `CINING_POINTS.keyFallback`）；省略用持钥者巡逻起点。 */
  readonly keyFallback?: MapPoint;
}

/** 本模块交给场景的一次性事件（`takeEvents()` 取走后清空）。 */
export type CiningEnemyEvent =
  | { readonly type: 'expel' }
  | { readonly type: 'battle'; readonly request: CiningBattleRequest };

function ciningEnemiesConfig(
  options: CiningEnemiesOptions,
): FieldEnemiesConfig<CiningBattleRequest> {
  return {
    battle: {
      attackStyle: 'single',
      buildRequest: (draft) => ({
        chasers: draft.chasers,
        kinds: draft.kinds as readonly CiningEnemyKind[],
        initiative: draft.initiative,
        chase: draft.chase,
        keyHolder: draft.keyHolder === true,
        clearedIds: draft.clearedIds,
        point: draft.point,
      }),
    },
    onExpel: options.onExpel,
    keyFallback: options.keyFallback,
    disguise: {
      labelFor: (enemyId) => ciningDisguiseDisplayLabel(enemyId, CINING_ROOM.patrols ?? []),
      badge: {
        width: 112,
        glow: true,
        normalTextColor: '#9ffbff',
        criticalTextColor: '#ffd79a',
        label: countdownBadgeLabel,
      },
    },
    respawn: { mode: 'single' },
    flowerIdentity: CINING_FLOWER_IDENTITY,
    keyCarrier: CINING_KEY_CARRIER,
    echo: CINING_ECHO,
    reconcileRoomChange: true,
    skipHiddenTargets: false,
    visibilityWhilePaused: false,
    underWatchIgnoresDisguise: false,
    hideConesWhileYieldingOrDisguised: false,
  };
}

export class CiningEnemies extends FieldEnemies<CiningBattleRequest> {
  constructor(ctx: CiningContext, options: CiningEnemiesOptions = {}) {
    super(ctx as unknown as FieldEnemiesContext<CiningBattleRequest>, ciningEnemiesConfig(options));
  }

  /**
   * 善变 HUD 的显示名：读 `CINING_ROOM.patrols` 的 `label`（重映按掌花太监查）。
   * 没有标签返回 null —— 不把内部 id（flower / key / echo:flower）显示给玩家。
   */
  override get disguiseLabel(): string | null {
    return ciningDisguiseDisplayLabel(this.disguiseId, CINING_ROOM.patrols ?? []);
  }

  /** 地面拾取契约沿用 CiningAction（与通用 FieldEnemyAction 结构一致）。 */
  override pickup(): CiningAction | null {
    return super.pickup();
  }

  override takeEvents(): CiningEnemyEvent[] {
    return super.takeEvents();
  }
}
