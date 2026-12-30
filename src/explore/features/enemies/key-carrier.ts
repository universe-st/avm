/**
 * 持钥者 / 双齿铜钥掉落能力开关（慈宁宫西线铃门）。
 *
 * 落点、可站性、连通区 BFS、拾取优先级全部复用 `cining-enemy-rules.ts` 的纯函数；
 * 双齿铜钥仍是地面主动拾取（与普通背刺直接入包不同），这里只声明能力开启。
 */
export interface KeyCarrierConfig {
  readonly enabled: true;
}

export const CINING_KEY_CARRIER: KeyCarrierConfig = { enabled: true };
