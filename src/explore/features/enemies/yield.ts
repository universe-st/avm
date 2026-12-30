import type { FieldEnemiesState } from './types';

/**
 * 形态巡逻让路能力（坤宁宫蒋妃形态）：
 * 全部巡逻停步 / 收枪 / 垂首让路（不动、不追、不致警觉、不触发战斗），
 * 同时攻击键隐藏、曝光强制 0、警觉态不上报。
 */
export interface YieldConfig {
  readonly isActive: (state: FieldEnemiesState) => boolean;
  readonly notice: string;
  /** 巡逻头顶标记（如「停步让路」）。 */
  readonly markText: string;
  /** 剧情哨兵头顶标记（如「躬身让路」）。 */
  readonly guardMarkText: string;
}
