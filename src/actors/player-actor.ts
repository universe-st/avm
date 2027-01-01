import Phaser from 'phaser';
import {
  CH01_STATIC_SPRITES,
  CH01_WALK_FRAME_COUNT,
  CH01_WALK_SHEETS,
} from '../assets/keys';
import type { Facing, MapPoint, RoomDef } from '../map/types';
import { tileCenter } from '../map/core/room';
import { LAYERS, characterDepth, setDepthIfChanged } from '../render/layers';
import { setLinearTextures, setPixelTextures } from '../ui/pixel';
import {
  initialPose,
  planPlayerTexture,
  poseAfterMove,
  poseAfterSetSitting,
  poseAfterStandUpSettled,
  walkFrameIndex,
  type PlayerPose,
  type SideIdleTexture,
} from './player-pose';
import { CROUCH_CYCLE, WALK_CYCLE, gaitDistance } from './gait';
import { SpritePose } from './sprite-pose';

export interface PlayerActorOptions {
  readonly spawn?: { readonly at: readonly [number, number]; readonly facing: Facing };
  readonly sittingKey?: string;
  readonly sitting?: boolean;
  readonly sittingOffsetY?: number;
  /**
   * 坐姿贴图单独的显示缩放；省略 = 与站立相同。
   *
   * 坐姿素材常常和站立帧不是同一个画布尺寸（现有占位 `zhou_sit` 是 96×160，
   * Q 版站立帧是 160×400）。共用一个缩放会让人坐下时突然缩成一小只，
   * 所以按坐姿图自身的尺寸补一个比例。
   */
  readonly sittingScale?: number;
  /**
   * 起身结束后的侧面站立 idle（正侧面朝右，与起身末帧同角度）。
   *
   * 只有 `pose.sideIdle` 为真、朝向匹配、纹理已加载时才用；玩家一动就回到八向逻辑。
   * 省略 = 不做这段特例（起身后直接切 `staticKeys[facing]`）。
   */
  readonly sideIdle?: SideIdleTexture;
  /** 静态八向 key；省略用旧版 64×96 周全（斜向回退主轴）。 */
  readonly staticKeys?: Readonly<Record<Facing, string>>;
  /** 行走 sheet key；省略用旧版 64×96 周全。 */
  readonly walkSheets?: Readonly<Record<Facing, string>>;
  /** 下蹲潜行的八向静态图 key（缺图时潜行不换贴图，只降速）。 */
  readonly crouchStaticKeys?: Readonly<Record<Facing, string>>;
  /** 下蹲潜行的八向行走 sheet key（8 帧）。 */
  readonly crouchWalkSheets?: Readonly<Record<Facing, string>>;
  readonly crouchFrameCount?: number;
  /**
   * 下蹲 sheet 的帧宽；省略 = 与 `frameWidth` 相同。
   *
   * 下蹲画布比站立宽（240 vs 168），帧宽不单独给的话切帧会切错、人看起来「被压窄」。
   */
  readonly crouchFrameWidth?: number;
  /**
   * 偷袭突刺的横排 strip（帧宽/帧高与站立 Q 版不同：320×400 × 8）。
   *
   * 必须在构造时把每一帧注册进纹理，否则 `setTexture(key, n)` 会报
   * `Texture has no frame`（2026-11-29 实测 17 条 warning）。
   */
  readonly strikeStrip?: {
    readonly key: string;
    readonly frameCount: number;
    readonly frameWidth: number;
    readonly frameHeight: number;
  };
  readonly frameWidth?: number;
  readonly frameHeight?: number;
  readonly walkFrameCount?: number;
  /** 整张 sprite 显示缩放，用于 Q 版 160×400 → 地图设计尺寸。 */
  readonly spriteScale?: number;
  /** 头顶到脚底的设计距离（未乘 spriteScale 时传显示后的值）。 */
  readonly headOffset?: number;
  /**
   * 坐姿的头顶到脚底距离（设计 px）。省略 = 与站立相同。
   *
   * 坐地后人物只有站立高度的约 2/3，表情气泡若用站姿 `headOffset` 会飘在半空。
   */
  readonly sittingHeadOffset?: number;
  /** Q 版等非像素素材用 LINEAR 采样。 */
  readonly linearTextures?: boolean;
  /** 地图像素高度；大图必须传，否则角色 depth 会盖过迷雾/特效。 */
  readonly depthMaxY?: number;
}

/**
 * 玩家角色表现层。
 *
 * 只负责 sprite、八向静态图/行走 sheet、脚底锚点和 depth；不负责碰撞/输入/剧情。
 * 场景把 `moveWithCollision` 的解算结果交给 `moveTo()`。
 */
export class PlayerActor {
  private readonly scene: Phaser.Scene;
  private readonly sprite: Phaser.GameObjects.Image | null;
  /** 脚底接触阴影：贴在角色下面、地图家具上面，role 的「脚踩地面」全靠它。 */
  private readonly shadow: Phaser.GameObjects.Ellipse | null;
  private feetPoint: MapPoint;
  private facingValue: Facing;
  /**
   * 姿态唯一真值（坐/走/站立帧时钟）。
   *
   * 坐姿是独占姿态：`moveTo()` 只在**没坐着**时才变成行走；这样表演里
   * walk tween 的最后一帧不会把 sit 步骤的坐姿覆盖掉（t23 真机回归的根因）。
   */
  private pose: PlayerPose;
  private readonly sittingKey?: string;
  private readonly sittingOffsetY: number;
  private readonly sittingScale: number;
  private readonly staticKeys: Readonly<Record<Facing, string>>;
  private readonly walkSheets: Readonly<Record<Facing, string>>;
  private readonly crouchStaticKeys: Readonly<Record<Facing, string>> | null;
  private readonly crouchWalkSheets: Readonly<Record<Facing, string>> | null;
  private readonly crouchFrameCount: number;
  private readonly crouchFrameWidth: number;
  private readonly strikeStrip: PlayerActorOptions['strikeStrip'] | null;
  /** 潜行姿态：独立的布尔，不进 `PlayerPose`（坐姿仍是最高的独占姿态）。 */
  private crouching = false;
  /** 偷袭/受击这类「临时串帧」期间不跑常规贴图归属，由场景逐帧喂帧。 */
  private strikeOverride = false;
  private readonly sideIdle?: SideIdleTexture;
  private readonly frameWidth: number;
  private readonly frameHeight: number;
  private readonly walkFrameCount: number;
  private readonly spriteScale: number;
  /** 贴图/缩放的幂等缓存；偷袭串帧绕过它时必须 reset。 */
  private readonly poseCache: SpritePose | null;
  private readonly headOffset: number;
  private readonly sittingHeadOffset: number;
  private readonly depthMaxY: number;

  constructor(scene: Phaser.Scene, room: RoomDef, options: PlayerActorOptions = {}) {
    this.scene = scene;
    const spawn = options.spawn ?? { at: room.spawn.at, facing: room.spawn.facing };
    this.feetPoint = tileCenter(room, spawn.at[0], spawn.at[1]);
    this.facingValue = spawn.facing;
    this.sittingKey = options.sittingKey;
    this.sittingOffsetY = options.sittingOffsetY ?? 0;
    this.pose = poseAfterSetSitting(
      initialPose(),
      options.sitting === true && options.sittingKey !== undefined,
    );
    this.sideIdle = options.sideIdle;
    this.staticKeys = options.staticKeys ?? CH01_STATIC_SPRITES;
    this.walkSheets = options.walkSheets ?? CH01_WALK_SHEETS;
    this.crouchStaticKeys = options.crouchStaticKeys ?? null;
    this.crouchWalkSheets = options.crouchWalkSheets ?? null;
    this.crouchFrameCount = Math.max(1, options.crouchFrameCount ?? 8);
    this.strikeStrip = options.strikeStrip ?? null;
    this.frameWidth = options.frameWidth ?? 64;
    // 必须在 frameWidth 之后：省略 crouchFrameWidth 时默认跟随站立帧宽。
    this.crouchFrameWidth = Math.max(1, options.crouchFrameWidth ?? this.frameWidth);
    this.frameHeight = options.frameHeight ?? 96;
    this.walkFrameCount = options.walkFrameCount ?? CH01_WALK_FRAME_COUNT;
    this.spriteScale = options.spriteScale ?? 1;
    this.sittingScale =
      typeof options.sittingScale === 'number' && options.sittingScale > 0
        ? options.sittingScale
        : this.spriteScale;
    this.headOffset = options.headOffset ?? (this.pose.sitting ? 64 : 96);
    this.sittingHeadOffset = options.sittingHeadOffset ?? this.headOffset;
    this.depthMaxY = options.depthMaxY ?? 1600;

    const keys: string[] = [
      ...Object.values(this.staticKeys),
      ...Object.values(this.walkSheets),
      ...Object.values(this.crouchStaticKeys ?? {}),
      ...Object.values(this.crouchWalkSheets ?? {}),
    ];
    if (options.sittingKey) keys.push(options.sittingKey);
    if (options.sideIdle) keys.push(options.sideIdle.key);
    if (options.linearTextures === true) setLinearTextures(scene, keys);
    else setPixelTextures(scene, keys);
    const registerFrames = (sheets: Readonly<Record<Facing, string>>, count: number): void => {
      for (const key of Object.values(sheets)) {
        if (!scene.textures.exists(key)) continue;
        const texture = scene.textures.get(key);
        for (let index = 0; index < count; index += 1) {
          if (!texture.has(String(index))) {
            texture.add(index, 0, index * this.frameWidth, 0, this.frameWidth, this.frameHeight);
          }
        }
      }
    };
    registerFrames(this.walkSheets, this.walkFrameCount);
    if (this.crouchWalkSheets) {
      // 下蹲 sheet 的帧宽和站立不同（240 vs 168），要单独切帧。
      for (const key of Object.values(this.crouchWalkSheets)) {
        if (!scene.textures.exists(key)) continue;
        const texture = scene.textures.get(key);
        for (let index = 0; index < this.crouchFrameCount; index += 1) {
          if (!texture.has(String(index))) {
            texture.add(
              index,
              0,
              index * this.crouchFrameWidth,
              0,
              this.crouchFrameWidth,
              this.frameHeight,
            );
          }
        }
      }
    }
    if (this.strikeStrip && scene.textures.exists(this.strikeStrip.key)) {
      const texture = scene.textures.get(this.strikeStrip.key);
      for (let index = 0; index < this.strikeStrip.frameCount; index += 1) {
        if (!texture.has(String(index))) {
          texture.add(
            index,
            0,
            index * this.strikeStrip.frameWidth,
            0,
            this.strikeStrip.frameWidth,
            this.strikeStrip.frameHeight,
          );
        }
      }
    }

    const staticKey = this.staticKeys[this.facingValue];
    this.shadow = scene.add
      .ellipse(
        this.feetPoint.x,
        this.feetPoint.y + 2,
        Math.max(34, 52 * this.spriteScale),
        Math.max(10, 15 * this.spriteScale),
        0x000000,
        0.3,
      )
      .setDepth(LAYERS.props - 1);
    this.sprite = scene.textures.exists(staticKey)
      ? scene.add
          .image(this.feetPoint.x, this.feetPoint.y, staticKey)
          /**
           * 立绘的脚在帧内 y=394（帧高 400，下面留了 6px 余白给鞋影）。
           * 用 1.0 当锚点的话 feetY 会比视觉脚底低 6px，角色看起来就「踩进」了地面的障碍物；
           * 0.985 = 394/400，让视觉脚底和碰撞用的脚底坐标对上。
           */
          .setOrigin(0.5, 0.985)
          .setScale(this.spriteScale)
          .setDepth(characterDepth(this.feetPoint.y, this.depthMaxY))
      : null;
    this.poseCache = this.sprite ? new SpritePose(this.sprite) : null;
    // `sitting: true` 开局（战后回寝室）必须在这里就换成坐姿贴图；
    // 否则第一帧会先闪一张站着的图，等下一次 sync 才坐下。
    this.sync();
  }

  get position(): MapPoint {
    return this.feetPoint;
  }

  get facing(): Facing {
    return this.facingValue;
  }

  get isSitting(): boolean {
    return this.pose.sitting;
  }

  /** 当前贴图应有的显示缩放（坐姿和站立可能不同尺寸）。 */
  get displayScale(): number {
    return this.pose.sitting ? this.sittingScale : this.spriteScale;
  }

  /** 相机跟随/屏幕坐标换算用的显示对象；没有精灵时为 null。 */
  get display(): Phaser.GameObjects.Image | null {
    return this.sprite;
  }

  /**
   * 侧面 idle 的贴图与显示缩放（只读，**不改变当前姿态**）。
   *
   * 只有极短融合时才用得上：过渡层必须在主角切贴图**之前**就摆成侧面 idle 的样子。
   * 没配置/没加载这个素材时返回 null，调用方直接硬切。
   */
  get sideIdleLook(): { readonly key: string; readonly scale: number } | null {
    if (this.sideIdle === undefined) return null;
    if (!this.scene.textures.exists(this.sideIdle.key)) return null;
    // 侧面 idle 与站立 Q 帧同一套 160×400 画布，缩放就是 spriteScale。
    return { key: this.sideIdle.key, scale: this.spriteScale };
  }

  /** 头顶中心（精灵顶部），供表情气泡把尾巴钉在头上；坐着时用坐姿高度。 */
  get headPoint(): MapPoint {
    return {
      x: this.feetPoint.x,
      y: this.feetPoint.y - (this.pose.sitting ? this.sittingHeadOffset : this.headOffset),
    };
  }

  /**
   * 场景移动解算后调用；`deltaMs` 用于推进行走帧。
   *
   * 坐姿是独占姿态：坐着时调用本方法只挪脚底/朝向，不会把贴图切回行走帧。
   * （表演里 walk tween 和 sit 定时器会在同一 tick 结束，Clock 先于 TweenManager，
   * 旧实现会在这里 `sitting = false` 把 sit 覆盖掉。）
   */
  moveTo(position: MapPoint, facing: Facing, walking: boolean, deltaMs: number): void {
    // 每帧「原地站着」也会调进来（walking=false、坐标/朝向不变）；那不是「动了」，
    // 不能把起身后的侧面 idle 刷掉。只有真的位移或转向才作废。
    const distance = walking && deltaMs > 0 ? gaitDistance(this.feetPoint, position) : 0;
    const stirred =
      walking ||
      position.x !== this.feetPoint.x ||
      position.y !== this.feetPoint.y ||
      facing !== this.facingValue;
    this.feetPoint = position;
    this.facingValue = facing;
    this.pose = poseAfterMove(this.pose, distance > 0, distance, stirred);
    this.sync();
  }

  /**
   * 起身序列播完：站定，并把站立 idle 换成侧面素材（与末帧同朝向，可硬切）。
   *
   * 玩家之后一移动/转向，`moveTo()` 会清掉 `sideIdle`，贴图自动回到八向逻辑。
   */
  settleStandUp(): void {
    this.pose = poseAfterStandUpSettled();
    this.sync();
  }

  get isCrouching(): boolean {
    return this.crouching;
  }

  /**
   * 进入/退出「临时串帧」模式（偷袭演出用）。
   *
   * 打开期间 `sync()` 变成空操作，场景可以自己 `showStrikeFrame()` 逐帧换图；
   * 关闭时补一次 `sync()` 回到正常姿态。忘了关会导致角色永远停在那一帧。
   */
  setStrikeOverride(on: boolean): void {
    if (this.strikeOverride === on) return;
    this.strikeOverride = on;
    this.poseCache?.reset();
    if (!on) {
      this.sprite?.setFlipX(false);
      this.sync();
    }
  }

  /** 串帧模式下直接指定「哪张图第几帧」（key 必须是横排 strip）。 */
  showStrikeFrame(key: string, frame: number, flipX: boolean): void {
    if (!this.sprite || !this.scene.textures.exists(key)) return;
    this.strikeOverride = true;
    this.poseCache?.reset();
    this.sprite.setTexture(key, frame);
    this.sprite.setFlipX(flipX);
    this.sprite.setScale(this.spriteScale);
    this.sprite.setPosition(this.feetPoint.x, this.feetPoint.y);
    setDepthIfChanged(this.sprite, characterDepth(this.feetPoint.y, this.depthMaxY));
    this.shadow?.setPosition(this.feetPoint.x, this.feetPoint.y + 2);
  }

  /**
   * 潜行姿态开关（下蹲贴图）。
   *
   * 独立于 `PlayerPose`：坐姿优先级更高，坐着时本开关不生效也不报错；
   * 缺下蹲素材时静默退化成站立（只保留降速），不阻断玩法。
   */
  setCrouch(value: boolean): void {
    if (this.crouching === value) return;
    this.crouching = value;
    this.sync();
  }

  /** 坐下/起身的唯一入口；开始探索时由场景解除坐姿。 */
  setSitting(value: boolean): void {
    this.pose = poseAfterSetSitting(this.pose, value && this.sittingKey !== undefined);
    this.sync();
  }

  /** 刷新 sprite（章节卡/对话时也可调用）。 */
  sync(): void {
    if (!this.sprite) return;
    const poseCache = this.poseCache;
    if (!poseCache) return;
    // 偷袭串帧期间贴图由场景接管，常规归属让位。
    if (this.strikeOverride) return;
    // 潜行：坐姿 > 下蹲 > 站立/行走；缺图时退回下面的常规链路。
    if (this.crouching && !this.pose.sitting) {
      const crouchKey = this.pose.walking
        ? this.crouchWalkSheets?.[this.facingValue]
        : this.crouchStaticKeys?.[this.facingValue];
      if (crouchKey !== undefined && this.scene.textures.exists(crouchKey)) {
        poseCache.apply(
          crouchKey,
          this.pose.walking
            ? walkFrameIndex(this.pose, CROUCH_CYCLE, this.crouchFrameCount)
            : 0,
          this.spriteScale,
        );
        this.sprite.setPosition(this.feetPoint.x, this.feetPoint.y);
        setDepthIfChanged(this.sprite, characterDepth(this.feetPoint.y, this.depthMaxY));
        this.shadow?.setPosition(this.feetPoint.x, this.feetPoint.y + 2);
        return;
      }
    }
    // 贴图归属（坐/走/侧面 idle/站立）全部在纯逻辑里决定，这里只照做。
    const plan = planPlayerTexture({
      pose: this.pose,
      facing: this.facingValue,
      statics: this.staticKeys,
      walkSheets: this.walkSheets,
      ...(this.sittingKey === undefined ? {} : { sittingKey: this.sittingKey }),
      ...(this.sideIdle === undefined ? {} : { sideIdle: this.sideIdle }),
      available: (key) => this.scene.textures.exists(key),
    });
    poseCache.apply(
      plan.key,
      plan.kind === 'walking'
        ? walkFrameIndex(this.pose, WALK_CYCLE, this.walkFrameCount)
        : 0,
      // 坐姿素材画布尺寸和站立帧不同（96×160 vs 160×400），共用缩放会让人忽大忽小。
      this.displayScale,
    );
    // 上下起伏已经烘进 20 帧序列里，这里不再叠一层随机相位的 bob（会和步态打架）。
    const sittingOffset = this.pose.sitting ? this.sittingOffsetY : 0;
    this.sprite.setPosition(this.feetPoint.x, this.feetPoint.y + sittingOffset);
    setDepthIfChanged(this.sprite, characterDepth(this.feetPoint.y, this.depthMaxY));
    this.shadow?.setPosition(this.feetPoint.x, this.feetPoint.y + sittingOffset + 2);
  }

  destroy(): void {
    this.sprite?.destroy();
    this.shadow?.destroy();
    this.pose = initialPose();
  }
}
