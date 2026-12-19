/**
 * 碎片 / 掉落代表色（2026-12-16 成长界面美化）。
 *
 * 情绪碎片与品格碎片各 7 种，掉落、技能升级消耗、地面掉落物三处必须**同一套颜色**
 * （技能页的小宝石、结算卡的掉落行、御膳房地上的星晶都按这张表上色），
 * 否则同一个「欢欣的残片」在三个界面会是三种黄。
 *
 * 取值口径：
 * - 只服务于**深色 UI**（卡片 `surface` / `surfaceAlt`），明度都压在 0.55–0.9，
 *   这样 `fragmentGem` 的鎏金线稿乘上颜色后仍然读得出来；
 * - 同族 7 色拉开色相，相邻色相之间至少差 40°（黄 / 橙 / 红 / 紫 / 青灰 / 亮黄 / 青绿）；
 * - 碎屑是「钱」，不属于 56 件碎片，单独给一枚暖金。
 *
 * 本文件**不 import 任何东西**：它是主题真值，UI / 场景 / 单测都能直接读，
 * 也不会把 Phaser 拉进 Node 测试。十六进制只允许出现在这里。
 */

/** 情绪碎片（顺序同 `src/rpg/fragments.ts` 的 `EMOTION_FRAGMENT_KINDS`）。 */
export const EMOTION_FRAGMENT_COLORS = {
  /** 幸福：蜜橙。 */
  happy: 0xffb27a,
  /** 悲伤：静蓝。 */
  sad: 0x6f9fe0,
  /** 愤怒：朱红。 */
  angry: 0xe05a4a,
  /** 尴尬：藕紫。 */
  awkward: 0xc08fe0,
  /** 忧虑：灰青。 */
  worry: 0x8ea7b8,
  /** 欢欣：亮黄。 */
  joy: 0xffe066,
  /** 宁静：青绿。 */
  calm: 0x7fd8c0,
} as const;

/** 品格碎片（顺序同 `src/rpg/fragments.ts` 的 `VIRTUE_FRAGMENT_KINDS`）。 */
export const VIRTUE_FRAGMENT_COLORS = {
  /** 忠诚：赤金。 */
  loyal: 0xd9a24a,
  /** 谦逊：天青。 */
  humble: 0x8fbcd4,
  /** 仁义：浅绿。 */
  kind: 0x9fd88a,
  /** 勇敢：朱红（比愤怒稍深，避免同屏撞色）。 */
  brave: 0xd9664f,
  /** 节制：淡紫。 */
  temper: 0xb59ad8,
  /** 理性：钢蓝。 */
  reason: 0x6fa8dc,
  /** 勤奋：麦黄。 */
  diligent: 0xe3cf82,
} as const;

/** 识能碎屑的「钱」色：与主题鎏金同族，但更亮一档，压得住卡面。 */
export const CHIP_GEM_COLOR = 0xf0d79a;

/** 情绪色；未知 key 回落到碎屑金（坏数据也能显示，不抛错）。 */
export function emotionColor(key: string): number {
  return (EMOTION_FRAGMENT_COLORS as Readonly<Record<string, number>>)[key] ?? CHIP_GEM_COLOR;
}

/** 品格色；未知 key 回落到碎屑金。 */
export function virtueColor(key: string): number {
  return (VIRTUE_FRAGMENT_COLORS as Readonly<Record<string, number>>)[key] ?? CHIP_GEM_COLOR;
}