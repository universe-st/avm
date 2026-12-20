import { LAYERS } from '../render/layers';

/**
 * 慈宁宫水域渲染契约（2026-12-20 邮件 uid=268）。
 *
 * 用户原话：「游鱼在水中时应该被半透明的水遮挡。并且和荷叶、水草等装饰物重叠时，
 * 应该被装饰物遮挡，而不是游到荷叶上面。」
 *
 * 从下到上的唯一顺序（数值全部由 `LAYERS.props` 派生，场景只准引用这里的常量）：
 *   background(0)  地形底图：水底渐变 + 已烘焙的水纹/浮瓣/池岸（荷叶已拆出，不再烘在底图）
 *   < ripples(101) 水纹与地面落瓣 Graphics（低于鱼）
 *   < koi(102)     8 条锦鲤 sprite strip（只在南池四条水带游动）
 *   < surface(102.2) 整池半透明水面罩层：盖住锦鲤，使鱼沉在水色之下
 *   < decor(102.4) 荷叶/莲苞独立装饰层（`CINING_MAP_WATER_DECORS`，盖住鱼与水面）
 *   < bridgeDeck(103) C4 桥面/水槽/门扇（`cining-puzzles-art.ts` 既有层级）
 *   < fog(500)     白雾三态（整层盖住水域，不改变原揭示逻辑）
 *   < characters(1000–1900) 角色/敌人/宝箱/立物（含 8 丛水内芦苇 standee，按根脚 y 排序）
 *
 * 所有池（南池西/东水带、北池）共用同一份半透明参数，不按池分别调，也不通过调淡鱼本体来伪装。
 */
export const CINING_WATER_LAYERS = {
  /** 水纹/落瓣运行层：在鱼之下（既有 props+1）。 */
  ripples: LAYERS.props + 1,
  /** 8 条锦鲤：水纹之上、半透明水面与荷叶装饰之下。 */
  koi: LAYERS.props + 2,
  /** 半透明水面罩层：鱼 < 水面 < 装饰 < 桥面/角色/白雾。 */
  surface: LAYERS.props + 2.2,
  /** 烘焙拆出的荷叶等水面装饰层：在半透明水面之上、桥面/白雾/角色之下。 */
  decor: LAYERS.props + 2.4,
} as const;

/** C4 桥面容器的既有深度（`cining-puzzles-art.ts` 的 `CiningBridgeVisual`，仅用于顺序护栏/对拍）。 */
export const CINING_BRIDGE_DECK_DEPTH = LAYERS.props + 3;

/**
 * 半透明水面罩层参数：颜色取池塘水面实测中位色调（`tools/cining_art.py` 的 water_deep/water_shallow
 * 在底图上合成后的中间青绿 #4c7b74），alpha 0.30。
 * 调参约束：alpha 必须 > 0（鱼明显在水色之下）且 < 0.6（仍能看清红白/橙金/三色/墨鲤的花色与游动）。
 */
export const CINING_WATER_SURFACE = Object.freeze({
  color: 0x4c7b74,
  alpha: 0.3,
});

/** 水域各层深度快照：供单测/验收断言「鱼 < 水面/装饰 < 桥面 < 白雾 < 角色」大顺序。 */
export interface CiningWaterDepthOrder {
  readonly background: number;
  readonly ripples: number;
  readonly koi: number;
  readonly surface: number;
  readonly decor: number;
  readonly bridgeDeck: number;
  readonly fog: number;
  readonly characters: number;
}

export function ciningWaterDepthOrder(): CiningWaterDepthOrder {
  return {
    background: LAYERS.background,
    ripples: CINING_WATER_LAYERS.ripples,
    koi: CINING_WATER_LAYERS.koi,
    surface: CINING_WATER_LAYERS.surface,
    decor: CINING_WATER_LAYERS.decor,
    bridgeDeck: CINING_BRIDGE_DECK_DEPTH,
    fog: LAYERS.fog,
    characters: LAYERS.characters,
  };
}

/** 大顺序校验：严格递增（背景 < 水纹 < 鱼 < 水面 < 装饰 < 桥面 < 白雾 < 角色）。 */
export function ciningWaterLayersOrdered(order: CiningWaterDepthOrder = ciningWaterDepthOrder()): boolean {
  return order.background < order.ripples
    && order.ripples < order.koi
    && order.koi < order.surface
    && order.surface < order.decor
    && order.decor < order.bridgeDeck
    && order.bridgeDeck < order.fog
    && order.fog < order.characters;
}
