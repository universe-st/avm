import Phaser from 'phaser';
import { getViewportPlan } from '../app/viewport';
import { SCREEN_LAYERS } from '../render/layers';
import { makeSceneText } from './cinematic';
import { drawAreaMap, type AreaMapDrawSpec } from './area-map-draw';
import {
  AREA_MAP_IGNORE_POINTER_MS,
  AREA_MAP_SCRIM,
  AREA_MAP_TEXTS,
  AREA_MAP_TEXT_STYLE,
  areaMapPointToDesign,
  planAreaMapLayout,
  type AreaMapLayoutPlan,
} from './area-map-model';

export { AREA_MAP_IGNORE_POINTER_MS, planAreaMapLayout, areaMapPointToDesign, areaMapZoneSeen } from './area-map-model';
export type { AreaMapLayoutPlan } from './area-map-model';
export { drawAreaMap } from './area-map-draw';
export type {
  AreaMapDrawSpec,
  AreaMapMarker,
  AreaMapTerrainBlock,
  AreaMapTerrainSource,
  AreaMapZone,
} from './area-map-draw';

/**
 * 屏幕「区域地图」公共件：御膳房与慈宁宫共用同一份画布绘制与通用打开逻辑。
 *
 * 两关只提供各自数据（整图底图或分块贴图列表、房间尺寸、已探索集合、分区列表、玩家位置、
 * 标题与可选标记）；不要在任何场景里再复制画布代码。
 */

/** 面板布局句柄：给场景（如御膳房首次看地图的聚光）把世界坐标投到设计坐标，并可临时收起关闭提示。 */
export interface AreaMapLayout {
  readonly plan: AreaMapLayoutPlan;
  toDesign(worldX: number, worldY: number): { x: number; y: number };
  hideCloseHint(): void;
}

export interface AreaMapOverlayOptions {
  readonly title: string;
  readonly plan: AreaMapLayoutPlan;
  readonly roomTileSize: number;
  readonly hint?: string;
  readonly closeHint?: string;
}

/**
 * 屏幕地图覆盖层：夜色遮罩 + 地图图 + 标题 + 提示 + 「点任意处关闭」。
 *
 * 关闭由 `AreaMapController` 统一接线（任意 pointerdown / 场景返回键），这里只负责建与销毁。
 */
export class AreaMapOverlay {
  private readonly container: Phaser.GameObjects.Container;
  readonly layout: AreaMapLayout;

  constructor(scene: Phaser.Scene, textureKey: string, options: AreaMapOverlayOptions) {
    const { plan, title, roomTileSize } = options;
    const container = scene.add.container(0, 0).setScrollFactor(0).setDepth(SCREEN_LAYERS.stamp + 2);
    const scrim = scene.add.rectangle(plan.centerX, plan.centerY, plan.designWidth, plan.designHeight, AREA_MAP_SCRIM.color, AREA_MAP_SCRIM.alpha);
    const image = scene.add.image(plan.centerX, plan.centerY, textureKey).setScale(plan.fit);
    const titleText = makeSceneText(scene, plan.centerX, plan.titleY, title, {
      size: AREA_MAP_TEXT_STYLE.title.size,
      color: AREA_MAP_TEXT_STYLE.title.color,
      depth: 0,
      originX: 0.5,
      originY: 0.5,
      bold: true,
      stroke: AREA_MAP_TEXT_STYLE.title.stroke,
    });
    const hintText = makeSceneText(scene, plan.centerX, plan.hintY, options.hint ?? AREA_MAP_TEXTS.hint, {
      size: AREA_MAP_TEXT_STYLE.hint.size,
      color: AREA_MAP_TEXT_STYLE.hint.color,
      depth: 0,
      originX: 0.5,
      originY: 0.5,
      stroke: AREA_MAP_TEXT_STYLE.hint.stroke,
    });
    const closeText = makeSceneText(scene, plan.centerX, plan.closeY, options.closeHint ?? AREA_MAP_TEXTS.close, {
      size: AREA_MAP_TEXT_STYLE.close.size,
      color: AREA_MAP_TEXT_STYLE.close.color,
      depth: 0,
      originX: 0.5,
      originY: 0.5,
      stroke: AREA_MAP_TEXT_STYLE.close.stroke,
    });
    for (const child of [scrim, image, titleText, hintText, closeText]) child.setScrollFactor(0);
    container.add([scrim, image, titleText, hintText, closeText]);
    this.container = container;
    this.layout = {
      plan,
      toDesign: (worldX, worldY) => areaMapPointToDesign(plan, worldX, worldY, roomTileSize),
      hideCloseHint: () => closeText.setVisible(false),
    };
  }

  destroy(): void {
    this.container.destroy(true);
  }
}

export interface AreaMapOpenSpec {
  readonly textureKey: string;
  /** 完整标题，如「御膳房 · 地图」。 */
  readonly title: string;
  readonly draw: AreaMapDrawSpec;
  /** 可选重绘签名：提供且与上次相同 + 纹理还在时直接复用（慈宁宫缓存）。 */
  readonly signature?: string;
  readonly hint?: string;
  readonly closeHint?: string;
  /** 覆盖层建好后的回调（可拿布局句柄做聚光等）。 */
  readonly onOpened?: (layout: AreaMapLayout) => void;
}

export interface AreaMapControllerOptions {
  readonly scene: Phaser.Scene;
  readonly ignorePointerMs?: number;
  /** true = 关地图保留画布纹理直到场景销毁（慈宁宫签名缓存）；默认 false = 关地图就释放（御膳房原行为）。 */
  readonly keepTextureOnClose?: boolean;
  /** 例如御膳房教学聚光打开期间，点击只推进聚光不关地图。 */
  readonly isPointerCloseBlocked?: () => boolean;
  /** 关闭完成（已销毁覆盖层、移掉监听、释放纹理）后的场景回调。 */
  readonly onClosed?: () => void;
}

/**
 * 区域地图的通用打开/关闭控制器（两场景各持有一个实例）：
 * 防误触窗口、原生屏幕层覆盖层、任意 pointerdown 关闭、纹理生命周期全部只此一份。
 */
export class AreaMapController {
  private openFlag = false;
  private ignoreUntil = 0;
  private overlay: AreaMapOverlay | null = null;
  private textureKey: string | null = null;
  private signature: string | null = null;

  constructor(private readonly options: AreaMapControllerOptions) {}

  get isOpen(): boolean {
    return this.openFlag;
  }

  open(spec: AreaMapOpenSpec): boolean {
    if (this.openFlag) return false;
    const scene = this.options.scene;
    const reuse = spec.signature !== undefined
      && this.signature === spec.signature
      && scene.textures.exists(spec.textureKey);
    if (!reuse) {
      const drawn = drawAreaMap(scene, spec.draw, spec.textureKey);
      if (!drawn) return false;
      this.signature = spec.signature ?? null;
    }
    this.textureKey = spec.textureKey;
    this.openFlag = true;
    this.ignoreUntil = scene.time.now + (this.options.ignorePointerMs ?? AREA_MAP_IGNORE_POINTER_MS);
    const viewport = getViewportPlan();
    const plan = planAreaMapLayout({
      designWidth: viewport.designWidth,
      designHeight: viewport.designHeight,
      cols: spec.draw.room.size[0],
      rows: spec.draw.room.size[1],
      tile: spec.draw.tile,
    });
    this.overlay = new AreaMapOverlay(scene, spec.textureKey, {
      title: spec.title,
      plan,
      roomTileSize: spec.draw.room.tileSize,
      hint: spec.hint,
      closeHint: spec.closeHint,
    });
    scene.input.on('pointerdown', this.onPointerDown, this);
    spec.onOpened?.(this.overlay.layout);
    return true;
  }

  private onPointerDown(): void {
    if (this.options.isPointerCloseBlocked?.() === true) return;
    if (!this.openFlag) return;
    if (this.options.scene.time.now < this.ignoreUntil) return;
    this.close();
  }

  close(): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    const scene = this.options.scene;
    scene.input.off('pointerdown', this.onPointerDown, this);
    this.overlay?.destroy();
    this.overlay = null;
    if (this.options.keepTextureOnClose !== true) {
      this.releaseTexture();
    }
    this.options.onClosed?.();
  }

  /** 场景复用时复位：静默关闭覆盖层、移除监听并释放纹理/签名（不触发 onClosed）。 */
  reset(): void {
    this.openFlag = false;
    const scene = this.options.scene;
    scene.input.off('pointerdown', this.onPointerDown, this);
    this.overlay?.destroy();
    this.overlay = null;
    this.releaseTexture();
  }

  /** 场景 SHUTDOWN：与 reset 相同，保留方法名表达生命周期结束。 */
  destroy(): void {
    this.reset();
  }

  private releaseTexture(): void {
    const scene = this.options.scene;
    if (this.textureKey && scene.textures.exists(this.textureKey)) {
      scene.textures.remove(this.textureKey);
    }
    this.textureKey = null;
    this.signature = null;
  }
}
