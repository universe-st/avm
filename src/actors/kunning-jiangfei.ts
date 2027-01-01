import Phaser from 'phaser';
import {
  CH01_ZHOU_STAND_FRAME,
  KUNNING_ASSET_KEYS,
  KUNNING_WALK_FRAME,
} from '../assets/keys';
import type { Facing, MapPoint } from '../map/types';
import { characterDepth, setDepthIfChanged } from '../render/layers';
import { addContactShadow } from '../ui/fx-kit';
import { gaitDistance, gaitFrame } from './gait';
import { SpritePose } from './sprite-pose';

const SHADOW_WIDTH = 96;
const SHADOW_HEIGHT = 26;
const SHADOW_ALPHA = 0.55;
const SHADOW_CORE = 0.4;
/** 蒋妃行走 sheet 里人物本体占帧高比例（与周全 Q 版同档：371/400）。 */
const CHAR_HEIGHT_RATIO = 371 / 400;

const DIR_KEYS: Readonly<Record<Facing, keyof typeof KUNNING_ASSET_KEYS.walk>> = {
  down: 'down',
  up: 'up',
  left: 'left',
  right: 'right',
  downLeft: 'downLeft',
  downRight: 'downRight',
  upLeft: 'upLeft',
  upRight: 'upRight',
};

/** 让蒋妃形态与周全同屏显高（约 228 设计 px，脚底基准 394/400）。 */
export function kunningJiangfeiScale(): number {
  const idleHeight = CH01_ZHOU_STAND_FRAME.height * CH01_ZHOU_STAND_FRAME.displayScale;
  return idleHeight / (KUNNING_WALK_FRAME.height * CHAR_HEIGHT_RATIO);
}

function facingFromVector(dx: number, dy: number, fallback: Facing): Facing {
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return fallback;
  const angle = Math.atan2(dy, dx);
  const clock: Facing[] = [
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
  return clock[index] ?? fallback;
}

/**
 * 蒋妃稳态形态的可见身体（行走 sheet 8 向 × N 帧）。
 *
 * 与 `PlayerActor`（周全 Q 版）互斥显示：场景在 `state.jiangfeiForm` 为真时隐藏
 * 周全本体、显示本类；读档/变身/预览 form 都走同一套贴图与脚底基准。
 * 素材缺失时退化为程序化暖红衣影（不让形态切换把场景卡死）。
 */
export class KunningJiangfeiBody {
  private readonly scene: Phaser.Scene;
  private readonly mapHeight: number;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly pose: SpritePose;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly fallback: Phaser.GameObjects.Graphics | null;
  private facingKey: Facing = 'down';
  private walkDistance = 0;
  private lastX = 0;
  private lastY = 0;
  private destroyed = false;
  private shown = true;
  private readonly hasWalkArt: boolean;

  constructor(scene: Phaser.Scene, mapHeight: number, facing: Facing = 'down') {
    this.scene = scene;
    this.mapHeight = Math.max(1, mapHeight);
    this.facingKey = facing;
    this.ensureWalkFrames(scene);
    this.hasWalkArt = Object.values(KUNNING_ASSET_KEYS.walk).some((key) => scene.textures.exists(key));
    const key = this.walkKey(facing);
    this.sprite = scene.add
      .sprite(0, 0, key === null ? '__MISSING' : key, '0')
      .setOrigin(0.5, 394 / 400)
      .setScale(kunningJiangfeiScale())
      .setDepth(characterDepth(0, this.mapHeight))
      .setVisible(this.hasWalkArt);
    this.pose = new SpritePose(this.sprite);
    this.shadow = addContactShadow(scene, {
      x: 0,
      y: 2,
      width: SHADOW_WIDTH,
      height: SHADOW_HEIGHT,
      alpha: SHADOW_ALPHA,
      core: SHADOW_CORE,
    });
    this.fallback = this.hasWalkArt ? null : this.drawFallback();
  }

  get facing(): Facing {
    return this.facingKey;
  }

  get visible(): boolean {
    return this.shown;
  }

  setVisible(visible: boolean): void {
    this.shown = visible;
    this.sprite.setVisible(visible && this.hasWalkArt);
    this.shadow.setVisible(visible);
    this.fallback?.setVisible(visible && !this.hasWalkArt);
  }

  setDepth(depth: number): void {
    this.sprite.setDepth(depth);
    this.fallback?.setDepth(depth);
    this.shadow.setDepth(Math.min(depth - 1, characterDepth(0, this.mapHeight)));
  }

  setAlpha(alpha: number): void {
    this.sprite.setAlpha(alpha);
    this.fallback?.setAlpha(alpha);
  }

  /** 每帧同步脚底坐标与步态（只有世界推进时才传 dt > 0）。 */
  update(dtMs: number, position: MapPoint): void {
    if (this.destroyed) return;
    const distance = gaitDistance({ x: this.lastX, y: this.lastY }, position);
    const moved = dtMs > 0 && distance > 0.0001;
    if (moved) {
      this.facingKey = facingFromVector(
        position.x - this.lastX,
        position.y - this.lastY,
        this.facingKey,
      );
    }
    this.lastX = position.x;
    this.lastY = position.y;
    const depth = characterDepth(position.y, this.mapHeight);
    this.sprite.setPosition(position.x, position.y);
    setDepthIfChanged(this.sprite, depth);
    this.shadow.setPosition(position.x, position.y + 2);
    if (this.fallback) {
      this.fallback.setPosition(position.x, position.y);
      setDepthIfChanged(this.fallback, depth);
    }
    if (!this.hasWalkArt) return;
    const key = this.walkKey(this.facingKey);
    if (key === null) return;
    const frameCount = this.frameCount(key);
    if (!moved) {
      this.walkDistance = 0;
      this.pose.apply(key, 0, kunningJiangfeiScale());
      return;
    }
    this.walkDistance += distance;
    const frame = gaitFrame(this.walkDistance, frameCount);
    this.pose.apply(key, frame, kunningJiangfeiScale());
  }

  /** 演出用：直接指定朝向（不依赖位移）。 */
  face(facing: Facing): void {
    this.facingKey = facing;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.sprite.destroy();
    this.shadow.destroy();
    this.fallback?.destroy();
  }

  private walkKey(facing: Facing): string | null {
    const key = KUNNING_ASSET_KEYS.walk[DIR_KEYS[facing]];
    return this.scene.textures.exists(key) ? key : null;
  }

  private frameCount(key: string): number {
    const texture = this.scene.textures.exists(key) ? this.scene.textures.get(key) : null;
    if (texture) {
      const width = texture.getSourceImage()?.width ?? texture.source[0]?.width ?? 0;
      if (width > 0) {
        const derived = Math.max(1, Math.floor(width / KUNNING_WALK_FRAME.width));
        return derived;
      }
    }
    return KUNNING_WALK_FRAME.count;
  }

  private ensureWalkFrames(scene: Phaser.Scene): void {
    for (const key of Object.values(KUNNING_ASSET_KEYS.walk)) {
      if (!scene.textures.exists(key)) continue;
      const texture = scene.textures.get(key);
      const frameCount = this.frameCount(key);
      for (let index = 0; index < frameCount; index += 1) {
        if (texture.has(String(index))) continue;
        texture.add(
          index,
          0,
          index * KUNNING_WALK_FRAME.width,
          0,
          KUNNING_WALK_FRAME.width,
          KUNNING_WALK_FRAME.height,
        );
      }
    }
  }

  private drawFallback(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    g.fillStyle(0x8d1f2d, 0.96);
    g.beginPath();
    g.moveTo(-26, -8);
    g.lineTo(-18, -92);
    g.lineTo(18, -92);
    g.lineTo(26, -8);
    g.closePath();
    g.fillPath();
    g.fillStyle(0xd9b36c, 0.95);
    g.fillRect(-22, -58, 44, 8);
    g.fillStyle(0xf2d4b2, 1);
    g.fillCircle(0, -112, 15);
    g.fillStyle(0x1f1618, 1);
    g.fillCircle(0, -120, 16);
    g.fillStyle(0xf2d4b2, 1);
    g.fillCircle(0, -109, 13);
    g.fillStyle(0xd9b36c, 1);
    g.fillCircle(-14, -126, 5);
    g.fillCircle(14, -126, 5);
    return g.setDepth(characterDepth(0, this.mapHeight));
  }
}
