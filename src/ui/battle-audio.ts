import { BATTLE_ASSET_KEYS } from '../assets/keys';

/**
 * 战斗音效的候选链（按优先级）。
 *
 * 历史：`battle_sweep`（敌方横扫/挥击）、`battle_turn`（受击转身）、`battle_quake`
 * 原先只登记在 `battle.ch01`（金殿独占），而 `battle.kitchen` 闭包（御膳房 / 慈宁宫 /
 * 沙盒共用）只带 `battle.common` 的打击音。`playSfx()` 对缓存里没有的 key 直接返回，
 * 于是「菜刀横扫 / 热油泼洒 / 拂尘横扫 / 袖里阴风 / 禁军冲撞」在御膳房与慈宁宫**全程静默**，
 * 只剩命中那一下的 `battle_hit`，出招与命中分不出两拍。
 *
 * 2026-12-25 起三个 key 已迁入 `battle.common`（三场战斗 + 沙盒都拿得到，首选命中原版音色）；
 * 候选链保留为兜底：未来若某个舞台再缺键，也不会退回静默。
 *
 * 兜底只选同包内语义最接近的音效（横扫→玩家同款刀刃挥击、转身→闪现轻响）。
 */
export function battleSfxChain(key: string): readonly string[] {
  switch (key) {
    case BATTLE_ASSET_KEYS.sfx.sweep:
      return [key, BATTLE_ASSET_KEYS.sfx.slash];
    case BATTLE_ASSET_KEYS.sfx.turn:
      return [key, BATTLE_ASSET_KEYS.sfx.blink];
    case BATTLE_ASSET_KEYS.sfx.quake:
      return [key, BATTLE_ASSET_KEYS.sfx.hit];
    default:
      return [key];
  }
}

/** 按候选链取第一个已加载的 key；都没有返回 null（静默，不报错）。 */
export function pickBattleSfx(key: string, exists: (candidate: string) => boolean): string | null {
  for (const candidate of battleSfxChain(key)) {
    if (exists(candidate)) return candidate;
  }
  return null;
}
