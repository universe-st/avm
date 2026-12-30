/**
 * 慈宁宫半桥几何（薄包装）：通用几何在 `src/explore/features/puzzles/gate-geometry.ts`。
 *
 * 两座半桥共用同一张俯视汉白玉石桥贴图：1344×576 = 7×3 格设计尺寸 672×288 的 2×。
 * 桥面石栏直接烘焙在贴图里，source y 测量值（`public/assets/img/map/ch01/cining/puzzle/bridge.webp`）：
 * - 上侧石栏（含望柱与基座）：y ∈ [0, 138)，取 138（设计 69px）留 2px 余量；
 * - 下侧石栏：y ∈ [444, 576)，取 444（设计 222px）留 2px 余量；
 * - 真正可踩的桥面是两栏之间 source y ∈ [138, 444) 的横向安全带。
 */
import type { CiningBridgeSpan } from './cining-puzzle';
import type { FootBlockerRect, FootBox } from '../types';
import {
  BRIDGE_ART,
  bridgeFootBand,
  bridgeFootBlockers,
  bridgeGeometry,
  footBoxIntersectsRect,
  type BridgeArtSpec,
  type BridgeFootBand,
  type BridgeGeometry,
} from '../../explore/features/puzzles/gate-geometry';

export const CINING_BRIDGE_ART: BridgeArtSpec = BRIDGE_ART;

export type CiningBridgeGeometry = BridgeGeometry;

/** 由 C1 的桥跨度算出贴图摆放矩形、内侧桥面与两条栏杆矩形（设计/世界坐标）。 */
export function ciningBridgeGeometry(
  span: CiningBridgeSpan,
  tileSize: number,
  origin: { readonly x: number; readonly y: number },
): CiningBridgeGeometry {
  return bridgeGeometry(span, tileSize, origin, CINING_BRIDGE_ART);
}

/** 半桥两侧石栏的脚盒禁区（两座桥同构；用于 `RoomDef.footBlockers`）。 */
export function ciningBridgeFootBlockers(
  span: CiningBridgeSpan,
  tileSize: number,
  origin: { readonly x: number; readonly y: number },
): readonly FootBlockerRect[] {
  return bridgeFootBlockers(span, tileSize, origin, CINING_BRIDGE_ART);
}

export type CiningBridgeFootBand = BridgeFootBand;

/** 某脚盒在桥面上允许的脚底 y 安全带（只按竖直方向；横向由桥面格/桥端决定）。 */
export function ciningBridgeFootBand(geometry: CiningBridgeGeometry, foot: FootBox): CiningBridgeFootBand {
  return bridgeFootBand(geometry, foot);
}

export { footBoxIntersectsRect };
