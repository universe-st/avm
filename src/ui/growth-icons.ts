import { GROWTH_UI_ASSET_KEYS, UI_ICON_KEYS } from '../assets/keys';
import { fragmentDef, type FragmentFamily } from '../rpg/fragments';
import { HEART_NODES } from '../rpg/heart-map';
import type { DropBundle, DropLine } from '../rpg/drops';
import {
  CHIP_GEM_COLOR,
  emotionColor,
  virtueColor,
} from '../theme/fragment-colors';

/**
 * 成长界面的图标 / 颜色映射（纯函数，2026-12-16 美化）。
 *
 * 技能页、结算卡掉落块、御膳房地面掉落三处都要回答同一类问题：
 * 「这个技能用哪张图」「这件碎片是什么颜色」「这一行掉落画什么图标」。
 * 映射只写一份，UI 不各自 if，也不写资源 key 字面量（key 只取 `assets/keys.ts`）。
 *
 * 不依赖 Phaser：单测直接 import。
 */

/** 技能图标回落：未知技能按「突刺」画（与原来技能页的视觉语言一致）。 */
export const SKILL_ICON_FALLBACK: string = UI_ICON_KEYS.thrust;

/**
 * 技能 id → 图标。
 *
 * - 普通攻击 `player.basic` → 交叉双剑；
 * - 解离突刺 `player.jielitusi` → 突刺；
 * - 破釜突刺 `player.pofu` → 心图专用徽记（`icon_pofu.png`，已是鎏金线稿，**不要再染色**）；
 * - 未知技能 → 突刺。
 */
export const SKILL_ICON_KEYS: Readonly<Record<string, string>> = {
  'player.basic': UI_ICON_KEYS.attack,
  'player.jielitusi': UI_ICON_KEYS.thrust,
  'player.pofu': GROWTH_UI_ASSET_KEYS.pofu,
};

/** 技能图标纹理 key。 */
export function skillIconKey(skillId: string): string {
  return SKILL_ICON_KEYS[skillId] ?? SKILL_ICON_FALLBACK;
}

/**
 * 技能图标要不要按主题鎏金染色。
 *
 * `UI_ICON_KEYS` 是**纯白烘焙**的线稿（要染），`icon_pofu` 本身已经是鎏金成品图
 * （再乘一层金会发暗），所以按纹理 key 判断。
 */
export function skillIconTintable(skillId: string): boolean {
  return skillIconKey(skillId) !== GROWTH_UI_ASSET_KEYS.pofu;
}

/** 等级刻痕：5 档里点亮到当前 Lv，未到为暗色。 */
export function skillLevelPips(level: number, maxLevel: number): readonly boolean[] {
  const total = Math.max(1, Math.floor(maxLevel));
  const lit = Math.max(0, Math.min(total, Math.floor(level)));
  return Array.from({ length: total }, (_entry, index) => index < lit);
}

/**
 * 不可升级技能的信息行。
 *
 * 破釜突刺来自心图「勇敢 · 瑰宝」节点，按心图真值（`HEART_NODES`）拼出
 * 「心图 · 勇敢瑰宝解锁」，不把分支/档位写死在 UI 里；普通攻击等返回 null。
 */
export function skillUnlockNote(skillId: string): string | null {
  const node = HEART_NODES.find((entry) => entry.grantedSkillId === skillId);
  if (!node) return null;
  return `心图 · ${node.virtueName}${node.tierName}解锁`;
}

/** 碎片 id → 代表色（情绪 / 品格两族，未知 id 回落晶片金）。 */
export function fragmentColor(id: string): number {
  const def = fragmentDef(id);
  return familyColor(def?.family ?? null, def?.key ?? '');
}

function familyColor(family: FragmentFamily | null, key: string): number {
  if (family === 'emotion') return emotionColor(key);
  if (family === 'virtue') return virtueColor(key);
  return CHIP_GEM_COLOR;
}

/** 一行掉落的图标画法：碎片按情绪/品格色，结算晶片走金色。 */
export interface DropIconPaint {
  readonly texture: string;
  readonly tint: number;
}

/**
 * 掉落行图标：统一复用 `fragmentGem`（不新增图片资源）。
 *
 * 碎片：按碎片 id 上色；结算晶片 / 其它物品：晶片金。
 */
export function dropIconFor(line: DropLine): DropIconPaint {
  if (line.kind === 'fragment') {
    return { texture: GROWTH_UI_ASSET_KEYS.fragmentGem, tint: fragmentColor(line.id) };
  }
  return { texture: GROWTH_UI_ASSET_KEYS.fragmentGem, tint: CHIP_GEM_COLOR };
}

/**
 * 一整包掉落的代表色（地面掉落物用「第一件碎片」的颜色，没有碎片就金色）。
 *
 * 顺序按 `dropLines()` 的固定顺序（碎片在前、56 件表顺序），
 * 所以同一份掉落每次显示都是同一种颜色。
 */
export function dropBundleTint(drops: DropBundle): number {
  for (const id of Object.keys(drops.fragments)) {
    if ((drops.fragments[id] ?? 0) > 0) return fragmentColor(id);
  }
  return CHIP_GEM_COLOR;
}