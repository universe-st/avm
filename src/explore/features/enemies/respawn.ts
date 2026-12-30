import type { FieldEnemiesState } from './types';

/**
 * 清怪重刷能力。
 *
 * - `all`（坤宁宫）：所有被清除巡逻各自 30 秒时钟存 `state.respawnMs`，到点逐只回场；
 * - `single`（慈宁宫）：只有掌花太监有 30 秒时钟（`state.flowerRespawnMs`），且玩家正在
 *   冒充他时等到伪装结束再刷；其余清怪永不回场。
 *
 * 时钟只在世界推进段扣（菜单/对话/暂停冻结），由 FieldEnemies 统一编排。
 */
export interface RespawnAllConfig {
  readonly mode: 'all';
  readonly notice: string;
  /** 写 cleared + 30 秒时钟（背刺得手 / 战斗返场）。 */
  readonly clear: (state: FieldEnemiesState, id: string) => void;
  /** 推进所有倒计时并返回本次到点、应从 cleared 移除的 id。 */
  readonly tick: (state: FieldEnemiesState, dtMs: number) => readonly string[];
}

export interface RespawnSingleConfig {
  readonly mode: 'single';
}

export type RespawnConfig = RespawnAllConfig | RespawnSingleConfig;

export function respawnClockState(state: FieldEnemiesState): {
  cleared: string[];
  respawnMs: Record<string, number>;
} {
  return { cleared: state.cleared, respawnMs: state.respawnMs ?? {} };
}
