import type { CiningBridgeSpan } from './cining-puzzle';
import type { FootBlockerRect, FootBox } from '../types';

/**
 * 慈宁宫半桥几何唯一真值（碰撞判定与 `CiningBridgeVisual` 美术共用）。
 *
 * 两座半桥共用同一张俯视汉白玉石桥贴图：1344×576 = 7×3 格设计尺寸 672×288 的 2×。
 * 桥面石栏直接烘焙在贴图里，source y 测量值（`public/assets/img/map/ch01/cining/puzzle/bridge.webp`）：
 * - 上侧石栏（含望柱与基座）：y ∈ [0, 138)。y≈133 是基座底沿暗缝，y≥136 起已是石板桥面；
 *   这里取 138（设计 69px），留 2px 余量，脚盒上沿不会压到栏杆底沿。
 * - 下侧石栏：y ∈ [444, 576)。望柱顶最高出现在 y≈446；这里取 444（设计 222px），
 *   留 2px 余量，脚盒下沿不会压到望柱。
 *
 * 因此真正可踩的桥面是两条栏杆之间 source y ∈ [138, 444) 的横向安全带
 * （设计 69–222px，换算到 row 42–44 即世界 y ∈ [4101, 4254]）。
 * 桥格 rows 42–44 仍是 3 行可行走格（`ciningRoom` 在桥升起且门开时改 `.`），
 * 但脚盒（含 padding）压进任一栏杆矩形时 `canStandAt()` 判为不可站。
 */
export const CINING_BRIDGE_ART = {
  /** 入库贴图像素尺寸（7×3 格设计尺寸的 2×）。 */
  sourceWidth: 1344,
  sourceHeight: 576,
  tileCols: 7,
  tileRows: 3,
  /** 上侧石栏底沿（source y，栏杆占 [0, railTopSourceY)）。 */
  railTopSourceY: 138,
  /** 下侧石栏顶沿（source y，栏杆占 [railBottomSourceY, sourceHeight)）。 */
  railBottomSourceY: 444,
} as const;

export interface CiningBridgeGeometry {
  readonly center: { readonly x: number; readonly y: number };
  readonly length: number;
  readonly height: number;
  /** 整张贴图（含两侧栏杆）在设计坐标里的矩形。 */
  readonly image: FootBlockerRect;
  /** 两栏之间真正可踩的桥面矩形。 */
  readonly deck: FootBlockerRect;
  readonly railTop: FootBlockerRect;
  readonly railBottom: FootBlockerRect;
  /** 上栏底沿 / 下栏顶沿占整张贴图高度的比例（美术/测试共用）。 */
  readonly railTopRatio: number;
  readonly railBottomRatio: number;
}

/** 由 C1 的桥跨度算出贴图摆放矩形、内侧桥面与两条栏杆矩形（设计/世界坐标）。 */
export function ciningBridgeGeometry(
  span: CiningBridgeSpan,
  tileSize: number,
  origin: { readonly x: number; readonly y: number },
): CiningBridgeGeometry {
  const a = {
    x: origin.x + (span.from[0] + 0.5) * tileSize,
    y: origin.y + (span.from[1] + 0.5) * tileSize,
  };
  const b = {
    x: origin.x + (span.to[0] + 0.5) * tileSize,
    y: origin.y + (span.to[1] + 0.5) * tileSize,
  };
  const centerX = (a.x + b.x) / 2;
  const centerY = (a.y + b.y) / 2;
  const length = Math.abs(b.x - a.x) + tileSize;
  const height = span.widthCells * tileSize;
  const left = centerX - length / 2;
  const right = centerX + length / 2;
  const top = centerY - height / 2;
  const bottom = centerY + height / 2;
  const railTopRatio = CINING_BRIDGE_ART.railTopSourceY / CINING_BRIDGE_ART.sourceHeight;
  const railBottomRatio = CINING_BRIDGE_ART.railBottomSourceY / CINING_BRIDGE_ART.sourceHeight;
  const deckTop = top + height * railTopRatio;
  const deckBottom = top + height * railBottomRatio;
  return {
    center: { x: centerX, y: centerY },
    length,
    height,
    image: { left, top, right, bottom },
    deck: { left, top: deckTop, right, bottom: deckBottom },
    railTop: { left, top, right, bottom: deckTop },
    railBottom: { left, top: deckBottom, right, bottom },
    railTopRatio,
    railBottomRatio,
  };
}

/** 半桥两侧石栏的脚盒禁区（两座桥同构；用于 `RoomDef.footBlockers`）。 */
export function ciningBridgeFootBlockers(
  span: CiningBridgeSpan,
  tileSize: number,
  origin: { readonly x: number; readonly y: number },
): readonly FootBlockerRect[] {
  const geometry = ciningBridgeGeometry(span, tileSize, origin);
  return [geometry.railTop, geometry.railBottom];
}

export interface CiningBridgeFootBand {
  /** 脚底中心 y 的最小值（脚盒上沿 + padding 正好贴住上栏内沿）。 */
  readonly minFeetY: number;
  /** 脚底中心 y 的最大值（脚盒下沿 + padding 正好贴住下栏内沿）。 */
  readonly maxFeetY: number;
}

/** 某脚盒在桥面上允许的脚底 y 安全带（只按竖直方向；横向由桥面格/桥端决定）。 */
export function ciningBridgeFootBand(geometry: CiningBridgeGeometry, foot: FootBox): CiningBridgeFootBand {
  const pad = foot.padding ?? 0;
  return {
    minFeetY: geometry.deck.top + foot.height + pad,
    maxFeetY: geometry.deck.bottom - pad,
  };
}

/** 脚盒（含 padding）是否压进矩形（边界相接不算压入）。 */
export function footBoxIntersectsRect(
  feet: { readonly x: number; readonly y: number },
  foot: FootBox,
  rect: FootBlockerRect,
): boolean {
  const pad = foot.padding ?? 0;
  const half = foot.width / 2;
  const left = feet.x - half - pad;
  const right = feet.x + half + pad;
  const top = feet.y - foot.height - pad;
  const bottom = feet.y + pad;
  return right > rect.left && left < rect.right && bottom > rect.top && top < rect.bottom;
}
