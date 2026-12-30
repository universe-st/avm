/**
 * 掌花太监身份能力开关（慈宁宫花门铜镜只认这只）。
 *
 * 身份判定本身复用共享纯规则 `disguiseIsFlower(state, CINING_FLOWER_ID)`；
 * 位移/时钟规则在 `cining-enemy-rules.ts`，这里只给 `FieldEnemies` 一个开启标记。
 */
export interface FlowerIdentityConfig {
  readonly enabled: true;
}

export const CINING_FLOWER_IDENTITY: FlowerIdentityConfig = { enabled: true };
