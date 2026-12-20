import Phaser from 'phaser';
import { gaitDistance, gaitFrame } from './gait';
import { SpritePose } from './sprite-pose';
import type { MapPoint } from '../map/types';
import { characterDepth } from '../render/layers';
import { addContactShadow } from '../ui/fx-kit';
import { drawCiningRoleMarker } from './cining-role-marker';
import {
  CH01_KITCHEN_FRAME,
  CH01_KITCHEN_WALK_FRAME_COUNT,
  KITCHEN_CAST,
  castDir,
  castScale,
  type KitchenCastKeys,
} from '../assets/keys';
import type { CiningEnemyKind } from '../map/core/cining-enemy-roles';

/**
 * 背刺善变用的「替身」：顶在玩家脚底的被刺者样子。
 *
 * 御膳房用的是 `PairActor` 的木偶模式（那里正好有老麦/老肯两套木偶）；
 * 慈宁宫没有这一对，所以单独做一层薄的表现：
 * - 只跟着 `player.position` 走，不参与碰撞/输入；
 * - 脚底阴影 + 20 帧行走（复用 `ch01.kitchen` 的太监/禁军素材，不新增图片）；
 * - 伪装结束由世界模块 `destroy()`，同时把玩家本体贴图放回来。
 */
const SHADOW_WIDTH = 92;
const SHADOW_HEIGHT = 26;
const SHADOW_ALPHA = 0.55;
const SHADOW_CORE = 0.4;

type CastDir =
  | 'down'
  | 'up'
  | 'left'
  | 'right'
  | 'downLeft'
  | 'downRight'
  | 'upLeft'
  | 'upRight';

export class CiningDisguiseBody {
  private readonly cast: KitchenCastKeys;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly pose: SpritePose;
  private readonly shadow: Phaser.GameObjects.Image;
  /** 冒充掌花太监时帽上别同一枚缺瓣金花（冒充普通太监/金吾卫时为 null）。 */
  private readonly roleMarker: Phaser.GameObjects.Graphics | null;
  private readonly mapHeight: number;
  private facingKey: CastDir = 'down';
  private walkDistance = 0;
  private lastX = 0;
  private lastY = 0;

  constructor(
    scene: Phaser.Scene,
    kind: CiningEnemyKind,
    mapHeight: number,
    markerRole: 'flower' | null = null,
  ) {
    this.cast = kind === 'guard' ? KITCHEN_CAST.guard : KITCHEN_CAST.eunuch;
    this.mapHeight = Math.max(1, mapHeight);
    this.ensureWalkFrames(scene);
    const still = scene.textures.exists(this.cast.still.down)
      ? this.cast.still.down
      : '__MISSING';
    this.sprite = scene.add
      .sprite(0, 0, still)
      .setOrigin(0.5, 394 / 400)
      .setScale(castScale(this.cast, castDir(this.cast, this.facingKey)))
      .setDepth(characterDepth(0, this.mapHeight));
    this.pose = new SpritePose(this.sprite);
    this.shadow = addContactShadow(scene, {
      x: 0,
      y: 2,
      width: SHADOW_WIDTH,
      height: SHADOW_HEIGHT,
      alpha: SHADOW_ALPHA,
      core: SHADOW_CORE,
    });
    if (markerRole === 'flower') {
      this.roleMarker = scene.add.graphics().setDepth(characterDepth(0, this.mapHeight));
      drawCiningRoleMarker(this.roleMarker, 'flower');
    } else {
      this.roleMarker = null;
    }
  }

  setVisible(visible: boolean): void {
    this.sprite.setVisible(visible);
    this.shadow.setVisible(visible);
    this.roleMarker?.setVisible(visible);
  }

  /** 每帧：跟着玩家脚底，按位移播行走帧。 */
  update(dtMs: number, position: MapPoint): void {
    const distance = gaitDistance({ x: this.lastX, y: this.lastY }, position);
    const moved = dtMs > 0 && distance > 0.0001;
    if (moved) {
      const dx = position.x - this.lastX;
      const dy = position.y - this.lastY;
      this.facingKey = directionFromVector(dx, dy, this.facingKey);
    }
    this.lastX = position.x;
    this.lastY = position.y;
    this.sprite.setPosition(position.x, position.y);
    this.sprite.setDepth(characterDepth(position.y, this.mapHeight));
    this.shadow.setPosition(position.x, position.y + 2);
    this.roleMarker?.setPosition(position.x, position.y)
      .setDepth(characterDepth(position.y, this.mapHeight));
    const dir = castDir(this.cast, this.facingKey);
    if (!moved) {
      this.walkDistance = 0;
      const key = this.cast.still[dir];
      if (this.sprite.scene.textures.exists(key)) {
        this.pose.apply(key, undefined, castScale(this.cast, dir));
      }
      return;
    }
    this.walkDistance += distance;
    const key = this.cast.walk[dir];
    if (!this.sprite.scene.textures.exists(key)) return;
    const frame = gaitFrame(this.walkDistance, CH01_KITCHEN_WALK_FRAME_COUNT);
    this.pose.apply(key, frame, castScale(this.cast, dir, true));
  }

  destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
    this.roleMarker?.destroy();
  }

  private ensureWalkFrames(scene: Phaser.Scene): void {
    for (const key of Object.values(this.cast.walk)) {
      if (!scene.textures.exists(key)) continue;
      const texture = scene.textures.get(key);
      for (let index = 0; index < CH01_KITCHEN_WALK_FRAME_COUNT; index += 1) {
        if (texture.has(String(index))) continue;
        texture.add(
          index,
          0,
          index * this.cast.walkFrameWidth,
          0,
          this.cast.walkFrameWidth,
          CH01_KITCHEN_FRAME.height,
        );
      }
    }
  }
}

function directionFromVector(dx: number, dy: number, fallback: CastDir): CastDir {
  if (Math.hypot(dx, dy) <= 0.0001) return fallback;
  const angle = Math.atan2(dy, dx);
  const dirs: CastDir[] = [
    'right',
    'downRight',
    'down',
    'downLeft',
    'left',
    'upLeft',
    'up',
    'upRight',
  ];
  const index = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return dirs[index] ?? fallback;
}
