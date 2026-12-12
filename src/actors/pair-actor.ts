import Phaser from 'phaser';
import type { MapPoint } from '../map/types';
import { characterDepth } from '../render/layers';
import { makeSceneText } from '../ui/cinematic';
import { addContactShadow } from '../ui/fx-kit';
import {
  CH01_KITCHEN_FRAME,
  CH01_KITCHEN_WALK_FRAME_COUNT,
  KITCHEN_CAST,
  KITCHEN_CAST_ADULT_BIAS,
  KITCHEN_CAST_BASE_SCALE,
  castDir,
  castScale,
  type KitchenCastKeys,
} from '../assets/keys';

/**
 * 老麦/老肯的替身：幻影立绘 + 名字，沿路径走。
 *
 * 两位都是**人形幻影**（一个觉得御膳房是他们的了，一个是老肯），不是矿工：
 * 游戏里「矿工」专指因泰里的机器人门卫，别把人类角色套成机器人。
 */

/** 脚底接触阴影：宽 × 高（设计 px）与不透明度（与巡逻怪同一套数值）。 */
const SHADOW_WIDTH = 96;
const SHADOW_HEIGHT = 28;
const SHADOW_ALPHA = 0.6;
/** 中心实心半径占比：踩实的核心大一点，暗色地砖上才读得出「脚踩在地上」。 */
const SHADOW_CORE = 0.4;

export class PairActor {
  readonly name: string;
  private readonly container: Phaser.GameObjects.Container;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly label: Phaser.GameObjects.Text;
  /** 脚底接触阴影（`addContactShadow`）：不在容器里——它要压在地面之上、角色与迷雾之下。 */
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly mapHeight: number;
  private positionValue: MapPoint;
  private path: MapPoint[] = [];
  private index = 0;
  private speed = 100;
  private onDone: (() => void) | null = null;
  private done = true;
  private scriptVisible = false;
  private visionVisible = true;
  private visibility = 0;
  private targetVisibility = 0;
  private facingKey: PairDir = 'down';
  private readonly cast: KitchenCastKeys;
  private walkClock = 0;
  private walkFrame = 0;
  /**
   * 木偶模式（2026-12-06）：当**玩家的替身**用——不沿路径走，也不做视线淡出，
   * 只按场景每帧喂进来的脚底坐标/朝向画。善变换皮走的就是这条。
   */
  private puppet = false;
  private puppetWalking = false;

  constructor(
    scene: Phaser.Scene,
    name: string,
    color: number,
    start: MapPoint,
    mapHeight: number,
    cast: KitchenCastKeys = KITCHEN_CAST.oldMai,
  ) {
    this.name = name;
    this.cast = cast;
    this.mapHeight = mapHeight;
    this.positionValue = start;
    this.container = scene.add
      .container(start.x, start.y)
      .setDepth(characterDepth(start.y, mapHeight))
      .setAlpha(0)
      .setVisible(false);
    this.sprite = scene.add
      .sprite(0, 0, cast.still[castDir(cast, 'down')])
      .setOrigin(0.5, 394 / 400)
      // 同 KitchenEnemy：按方向补偿，转身不会忽大忽小。
      .setScale(castScale(cast, castDir(cast, 'down')));
    // 新美术自带配色，不再染色（tint 会把小丑脸糊成一片橙）。
    const bodyScale = (KITCHEN_CAST_BASE_SCALE * KITCHEN_CAST_ADULT_BIAS) / cast.heightRatio;
    this.label = makeSceneText(scene, 0, Math.round(-246 * (bodyScale / KITCHEN_CAST_BASE_SCALE)), name, {
      size: 15,
      color,
      alpha: 0.85,
      originX: 0.5,
      originY: 0.5,
      depth: 0,
    });
    this.container.add([this.sprite, this.label]);
    this.shadow = addContactShadow(scene, {
      x: start.x,
      y: start.y + 2,
      width: SHADOW_WIDTH,
      height: SHADOW_HEIGHT,
      alpha: SHADOW_ALPHA,
      core: SHADOW_CORE,
    }).setVisible(false);
    for (const key of Object.values(cast.walk)) {
      if (!scene.textures.exists(key)) continue;
      const texture = scene.textures.get(key);
      for (let index = 0; index < CH01_KITCHEN_WALK_FRAME_COUNT; index += 1) {
        if (!texture.has(String(index))) {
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

  /** 当前朝向（用于"他有没有看见你"判定，不是给渲染用的）。 */
  get facing(): PairDir {
    return this.facingKey;
  }

  get position(): MapPoint {
    return this.positionValue;
  }

  /**
   * 头顶最高点（世界 y）：名字牌与贴图里更靠上的那个。
   *
   * 任务星标要抬到「头顶上方」（2026-12-12 邮件 256 第 2 条），不能糊在脸上；
   * 名字牌挂在 -246 一带，比贴图顶还高，所以两者取 min。
   */
  get topY(): number {
    const spriteTop = this.sprite.getBounds().top;
    if (!this.label.visible) return spriteTop;
    return Math.min(spriteTop, this.label.getBounds().top);
  }

  get walking(): boolean {
    return !this.done;
  }

  /**
   * 现在画不画得出来（脚本可见 + 视线/屏幕内可见已淡入）。
   *
   * 场景用它决定「要不要给这个人画视锥」：隐藏/淡出中的人不能留一条幽灵锥。
   */
  get shown(): boolean {
    return this.scriptVisible && this.visibility > 0.02;
  }

  setPosition(point: MapPoint): void {
    const dx = point.x - this.positionValue.x;
    const dy = point.y - this.positionValue.y;
    if (Math.hypot(dx, dy) > 0.2) {
      // 只记朝向；贴图由 updateAnimation 统一决定（静止→静态图，行走→行走 sheet）。
      this.facingKey = directionFromVector(dx, dy);
    }
    this.positionValue = point;
    this.container.setPosition(point.x, point.y);
    this.container.setDepth(characterDepth(point.y, this.mapHeight));
    this.shadow.setPosition(point.x, point.y + 2);
  }

  /**
   * 行走帧推进：只在真正移动时切到行走 sheet，站定时回到静态图。
   * 帧表用 `texture.add` 注册（和 KitchenEnemy 同一套），否则 Phaser 会报 no frame。
   */
  updateAnimation(dtMs: number): void {
    const walking = this.puppet ? this.puppetWalking : this.walking;
    if (!walking) {
      const stillKey = this.cast.still[castDir(this.cast, this.facingKey)];
      if (this.sprite.texture.key !== stillKey) {
        this.sprite.setTexture(stillKey);
      }
      this.sprite.setScale(castScale(this.cast, castDir(this.cast, this.facingKey)));
      return;
    }
    const walkKey = this.cast.walk[castDir(this.cast, this.facingKey)];
    if (this.sprite.texture.key !== walkKey) {
      this.sprite.setTexture(walkKey);
      this.sprite.setScale(castScale(this.cast, castDir(this.cast, this.facingKey), true));
      this.walkFrame = 0;
      this.walkClock = 0;
    }
    this.walkClock += dtMs;
    if (this.walkClock >= PAIR_WALK_FRAME_MS) {
      this.walkClock = 0;
      this.walkFrame = (this.walkFrame + 1) % PAIR_WALK_FRAME_COUNT;
      this.sprite.setFrame(this.walkFrame);
    }
  }

  setVisible(visible: boolean): void {
    this.scriptVisible = visible;
    this.applyVisibilityTarget();
  }

  /**
   * 立即消失（不走 180ms 淡出）。
   *
   * 对话期间 `update()` 不跑巡逻/`updateVisibility`，淡出会停在半透明——
   * 解离老肯/老麦之后，那张半透明的身体会在整段台词里挂着（2026-12-05 实测）。
   */
  hideNow(): void {
    this.scriptVisible = false;
    this.visibility = 0;
    this.targetVisibility = 0;
    this.container.setVisible(false);
    this.shadow.setVisible(false);
  }

  /** 玩家视线是否落在该角色格；被挡住/出视野时淡出。 */
  setVisionVisible(visible: boolean): void {
    this.visionVisible = visible;
    this.applyVisibilityTarget();
  }

  /**
   * 木偶模式：当玩家的替身（善变换皮）。
   *
   * 打开后：名字隐藏、不再走视线淡出，只认 `poseAt()` 喂进来的坐标/朝向。
   */
  setPuppetMode(on: boolean): void {
    this.puppet = on;
    this.label.setVisible(!on);
    if (!on) {
      // 退出木偶模式后回到「脚本可见 + 视线淡出」那套；阴影交给 `updateVisibility()` / `hideNow()`。
      this.shadow.setVisible(false);
      return;
    }
    this.scriptVisible = true;
    this.visionVisible = true;
    this.visibility = 1;
    this.container.setVisible(true).setAlpha(1);
    this.shadow.setVisible(true).setAlpha(SHADOW_ALPHA);
  }

  /**
   * 把替身钉在给定脚底坐标与朝向上（木偶模式每帧调用）。
   *
   * `walking` 决定静态图还是行走帧；朝向直接照抄玩家（不靠位移推断，
   * 站着不动时也要跟玩家转身）。
   */
  poseAt(point: MapPoint, facing: PairDir, walking: boolean): void {
    this.positionValue = point;
    this.facingKey = facing;
    this.puppetWalking = walking;
    this.container.setPosition(point.x, point.y).setDepth(characterDepth(point.y, this.mapHeight));
    this.container.setVisible(true).setAlpha(1);
    this.shadow.setPosition(point.x, point.y + 2).setVisible(true).setAlpha(SHADOW_ALPHA);
  }

  updateVisibility(dtMs: number): void {
    const step = Math.min(1, Math.max(0, dtMs) / 180);
    this.visibility += (this.targetVisibility - this.visibility) * step;
    if (this.visibility < 0.01) {
      this.visibility = 0;
      this.container.setVisible(false);
      this.shadow.setVisible(false);
      return;
    }
    this.container.setVisible(true).setAlpha(this.visibility);
    this.shadow.setVisible(true).setAlpha(SHADOW_ALPHA * this.visibility);
  }

  private applyVisibilityTarget(): void {
    this.targetVisibility = this.scriptVisible && this.visionVisible ? 1 : 0;
  }

  walk(path: readonly MapPoint[], speed: number, onDone?: () => void): void {
    this.path = [...path];
    this.index = 0;
    this.speed = Math.max(1, speed);
    this.onDone = onDone ?? null;
    this.done = this.path.length === 0;
    if (this.done) this.onDone?.();
  }

  update(dtMs: number): void {
    if (this.done) return;
    const target = this.path[this.index];
    if (!target) {
      this.done = true;
      this.onDone?.();
      return;
    }
    const dx = target.x - this.positionValue.x;
    const dy = target.y - this.positionValue.y;
    const remaining = Math.hypot(dx, dy);
    const step = (this.speed * Math.min(100, Math.max(0, dtMs))) / 1000;
    if (remaining <= Math.max(4, step)) {
      this.setPosition(target);
      this.index += 1;
      if (this.index >= this.path.length) {
        this.done = true;
        this.onDone?.();
      }
      return;
    }
    this.setPosition({
      x: this.positionValue.x + (dx / remaining) * step,
      y: this.positionValue.y + (dy / remaining) * step,
    });
  }

  destroy(): void {
    this.shadow.destroy();
    this.container.destroy(true);
  }
}


/** 行走帧播放速度：65ms/帧 ≈ 1.3s 一循环，和主角一致。 */
const PAIR_WALK_FRAME_MS = 65;
const PAIR_WALK_FRAME_COUNT = CH01_KITCHEN_WALK_FRAME_COUNT;

type PairDir = 'down' | 'up' | 'left' | 'right' | 'downLeft' | 'downRight' | 'upLeft' | 'upRight';

function directionFromVector(dx: number, dy: number): PairDir {
  const angle = Math.atan2(dy, dx);
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  const dirs: PairDir[] = ['right', 'downRight', 'down', 'downLeft', 'left', 'upLeft', 'up', 'upRight'];
  return dirs[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8] ?? 'down';
}
