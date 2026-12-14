import { settings } from '../app/settings';
import { AVM_THEME, ASSIST_COLORS } from '../theme/theme';
import { SEARCH_ICON } from '../ui/kitchen-alert';
import Phaser from 'phaser';
import type { MapPoint, PatrolDef, RoomDef } from '../map/types';
import { PatrolUnit, type PatrolPhase } from '../map/core/patrol';
import { characterDepth } from '../render/layers';
import { makeSceneText } from '../ui/cinematic';
import { EmotionBubble } from '../ui/emotion-bubble';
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
 * 巡逻/守卫的表现：立绘 + 名字牌 + 头顶 `?/!` 气泡 + 脚底接触阴影。
 *
 * 逻辑在 `PatrolUnit`（无 Phaser）；这里只负责把位置/朝向/警戒画出来。
 */

/** 脚底接触阴影：宽 × 高（设计 px）与不透明度；与主角同一套「踩在地上」的语言。 */
const SHADOW_WIDTH = 96;
const SHADOW_HEIGHT = 28;
const SHADOW_ALPHA = 0.6;
/** 中心实心半径占比：踩实的核心大一点，暗色地砖上才读得出「脚踩在地上」。 */
const SHADOW_CORE = 0.4;
/** 钉住气泡的 `holdMs` 占位：钉住模式忽略它（见 `EmotionBubbleShowOptions.pinned`）。 */
const PINNED_HOLD_MS = 0;

/** 头顶气泡此刻该画什么：`none` = 不画。 */
type AlertBubbleState = 'none' | 'suspect' | 'alert' | 'search';

export class KitchenEnemy {
  readonly def: PatrolDef;
  readonly unit: PatrolUnit;
  private readonly mapHeight: number;
  private readonly container: Phaser.GameObjects.Container;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly label: Phaser.GameObjects.Text;
  /** 脚底接触阴影（`addContactShadow`）：不在容器里——它要压在地面之上、角色与迷雾之下。 */
  private readonly shadow: Phaser.GameObjects.Image;
  /** 头顶 `?` / `!` 气泡（钉住模式）：状态不变就一直挂着。 */
  private readonly bubble: EmotionBubble;
  /** 气泡锚点离脚底多高（世界 y 的偏移，负数向上）：尾巴尖落在名字牌上沿。 */
  readonly bubbleOffsetY: number;
  /** 气泡当前在画哪一种（逻辑态；和 `bubble.visible` 分开，退场动画期间不会重复触发）。 */
  private bubbleKind: AlertBubbleState = 'none';
  private coneTilesValue: ReadonlySet<string> = new Set<string>();
  private visibility = 0;
  private targetVisibility = 0;
  private facingKey: PhantomDir = 'down';
  private walkClock = 0;
  private walkFrame = 0;
  private lastX = 0;
  private lastY = 0;
  private readonly guard: boolean;
  private readonly cook: boolean;
  private readonly cast: KitchenCastKeys;

  constructor(scene: Phaser.Scene, room: RoomDef, def: PatrolDef, reduced = false) {
    this.def = def;
    this.unit = new PatrolUnit(room, def);
    this.mapHeight = room.size[1] * room.tileSize;
    // 探索期不再有机器人形态：门卫也是梦中人，只有进战斗才会露出铁皮。
    this.guard = def.kind === 'guard';
    this.cook = def.id.startsWith('cook');
    this.cast = resolveCast(def);
    for (const key of Object.values(this.cast.walk)) {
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
    this.container = scene.add
      .container(0, 0)
      .setDepth(characterDepth(this.unit.position.y, this.mapHeight))
      .setAlpha(0)
      .setVisible(false);
    this.sprite = scene.add
      .sprite(0, 0, this.cast.still.down)
      .setOrigin(0.5, 394 / 400)
      // 矿工机器人本体只占帧高的一半（内容 ~196px），按人类那套 0.6138 缩完只剩 120px，
      // 站在玩家旁边像个零件；单独放大到 0.8，让它仍然比人矮、但不至于看不见。
      // 按"这个方向"的实际身高反算缩放：各方向被宽度卡的程度不同，
      // 用一个统一值会让怪物转身忽大忽小。
      .setScale(castScale(this.cast, castDir(this.cast, this.facingKey)));
    const bodyScale = (KITCHEN_CAST_BASE_SCALE * KITCHEN_CAST_ADULT_BIAS) / this.cast.heightRatio;
    const labelY = Math.round(-246 * (bodyScale / KITCHEN_CAST_BASE_SCALE));
    // 名字牌保留（`PairActor.topY` 的口径依赖它；这里也不动）。气泡整体挂在名字牌上方：
    // 尾巴尖（气泡中心 +34）落在名字牌上沿再往上 4px。
    this.bubbleOffsetY = labelY - 12 - 34 + 24;
    this.label = makeSceneText(scene, 0, labelY, this.displayName, {
      size: 14,
      color: this.guard ? 0xff9a86 : this.cook ? 0xf0c070 : 0xe8d6b0,
      alpha: 0.8,
      originX: 0.5,
      originY: 0.5,
      depth: 0,
    });
    this.container.add([this.sprite, this.label]);
    this.shadow = addContactShadow(scene, {
      x: this.unit.position.x,
      y: this.unit.position.y + 2,
      width: SHADOW_WIDTH,
      height: SHADOW_HEIGHT,
      alpha: SHADOW_ALPHA,
      core: SHADOW_CORE,
    }).setVisible(false);
    this.bubble = new EmotionBubble(scene, reduced);
    this.lastX = this.unit.position.x;
    this.lastY = this.unit.position.y;
    this.sync();
  }

  get position(): MapPoint {
    return this.unit.position;
  }

  /** 头顶显示名（与名字牌同一套回退：门卫 / 御厨 / 幻影）。 */
  get displayName(): string {
    return this.def.label ?? (this.guard ? '门卫' : this.cook ? '御厨' : '幻影');
  }

  get facingRad(): number {
    return this.unit.facingRad;
  }

  get phase(): PatrolPhase {
    return this.unit.phase;
  }

  get alertValue(): number {
    return this.unit.alert;
  }

  get caught(): boolean {
    return this.unit.caught;
  }

  /**
   * 进战斗时它算哪一种幻影（御厨/帮厨/太监/禁军）。
   *
   * 与 `resolveCast()` 同一套判定：用户验收点是「偷袭太监，战斗里也得是太监」。
   */
  get battleKind(): 'cook' | 'helper' | 'eunuch' | 'guard' {
    if (this.guard) return 'guard';
    if (this.def.id.includes('pantry') || this.def.label === '太监') return 'eunuch';
    if (this.def.label === '帮厨') return 'helper';
    return 'cook';
  }

  /** 当前贴图帧号（DEV 验收用：证明它在播行走帧，不是在平移）。 */
  get spriteFrame(): string {
    const frame = this.sprite.frame;
    return frame ? String(frame.name) : '0';
  }

  /** 被命中的红闪（偷袭那一拍：用户要求「怪物身上红色闪过」）。 */
  flash(color = 0xff3b30, ms = 90): void {
    this.sprite.setTint(color);
    this.container.scene.time.delayedCall(Math.max(1, ms), () => {
      if (this.sprite.active) this.sprite.clearTint();
    });
  }

  get coneTiles(): ReadonlySet<string> {
    return this.coneTilesValue;
  }

  setConeTiles(tiles: ReadonlySet<string>): void {
    this.coneTilesValue = tiles;
  }

  /** 目标可见性；实际透明度由 updateVisibility 做 ~180ms 淡入淡出。 */
  setBodyVisible(visible: boolean): void {
    this.targetVisibility = visible ? 1 : 0;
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

  sync(): void {
    const position = this.unit.position;
    this.container.setPosition(position.x, position.y);
    this.container.setDepth(characterDepth(position.y, this.mapHeight));
    this.shadow.setPosition(position.x, position.y + 2);
    this.facingKey = directionFromRad(this.unit.facingRad);
  }

  get seen(): boolean {
    return this.targetVisibility > 0 && this.visibility > 0.01;
  }

  /** search 优先于残留警觉，回程不延续问号。 */
  get suspicious(): boolean {
    return this.unit.phase === 'suspicious' || (this.unit.phase === 'patrol' && this.unit.alert > 0.1);
  }

  syncAlertBubble(enabled: boolean): void {
    const want: AlertBubbleState = !enabled || !this.seen ? 'none'
      : this.unit.phase === 'chase' ? 'alert'
      : this.unit.phase === 'search' ? 'search'
      : this.suspicious ? 'suspect' : 'none';
    const position = this.unit.position;
    const x = position.x;
    const y = position.y + this.bubbleOffsetY;
    if (want !== this.bubbleKind) {
      this.bubbleKind = want;
      if (want === 'none') {
        this.bubble.hide();
      } else {
        this.bubble.show(want === 'alert' ? 'surprised' : 'confused', x, y, PINNED_HOLD_MS, {
          pinned: true,
          signal: {
            background: AVM_THEME.colors.background,
            accent: want === 'alert' ? (settings.colorAssist ? ASSIST_COLORS.critical : 0xff6157)
              : want === 'search' ? ASSIST_COLORS.calm : ASSIST_COLORS.nervous,
            ...(want === 'search' ? { icon: SEARCH_ICON } : {}),
          },
        });
      }
    }
    if (want !== 'none') this.bubble.follow(x, y);
  }

  /** 每帧：脚底位移驱动 20 帧行走；停下回静态八向。 */
  updateAnimation(dtMs: number): void {
    const position = this.unit.position;
    const moved = Math.hypot(position.x - this.lastX, position.y - this.lastY) > 0.18;
    this.lastX = position.x;
    this.lastY = position.y;
    // 以前这里还 `|| this.cook`：厨系怪永远不播行走帧。站桩时 `moved=false` 本来就回静态，
    // 加了这条件之后它们一旦会追人（2026-11-29）就变成「平移」。
    if (!moved) {
      this.walkClock = 0;
      this.walkFrame = 0;
      this.sprite.setTexture(this.cast.still[castDir(this.cast, this.facingKey)]);
      this.sprite.setScale(castScale(this.cast, castDir(this.cast, this.facingKey)));
      this.sprite.setFrame(0);
      return;
    }
    this.walkClock += Math.max(0, dtMs);
    if (this.walkClock >= 65) {
      this.walkClock %= 65;
      this.walkFrame = (this.walkFrame + 1) % CH01_KITCHEN_WALK_FRAME_COUNT;
    }
    this.sprite.setTexture(this.cast.walk[castDir(this.cast, this.facingKey)]);
    // 行走帧比静态图更矮（抽帧时宽度更容易被卡），要按行走身高单独补偿，否则一迈步就变矮。
    this.sprite.setScale(castScale(this.cast, castDir(this.cast, this.facingKey), true));
    this.sprite.setFrame(this.walkFrame);
  }

  /**
   * 偷袭得手：淡出（不负责销毁，场景在演出结束后 `destroy()`）。
   *
   * 停掉淡入淡出的目标值，否则 `updateVisibility()` 会把它拉回来。
   * 阴影跟着身体一起淡掉，气泡立刻收（人没了，气泡不能留在原地）。
   */
  dissolve(ms: number): void {
    this.targetVisibility = 0;
    this.visibility = 1;
    this.container.setVisible(true).setAlpha(1);
    this.shadow.setVisible(true).setAlpha(SHADOW_ALPHA);
    this.bubbleKind = 'none';
    this.bubble.hide();
    const duration = Math.max(1, ms);
    this.container.scene.tweens.add({
      targets: this.container,
      alpha: 0,
      duration,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.container.setVisible(false);
      },
    });
    this.container.scene.tweens.add({
      targets: this.shadow,
      alpha: 0,
      duration,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.shadow.setVisible(false);
      },
    });
  }

  destroy(): void {
    this.bubble.destroy();
    this.shadow.destroy();
    this.container.destroy(true);
  }
}


type PhantomDir = 'down' | 'up' | 'left' | 'right' | 'downLeft' | 'downRight' | 'upLeft' | 'upRight';

function resolveCast(def: PatrolDef): KitchenCastKeys {
  // 每个巡逻一套自己的形象：御厨胖厨子、太监宦官、门卫禁军，其余按人形幻影处理。
  if (def.kind === 'guard') return KITCHEN_CAST.guard;
  if (def.id.includes('pantry')) return KITCHEN_CAST.eunuch;
  if (def.id.startsWith('cook')) return KITCHEN_CAST.cook;
  if (def.label === '太监') return KITCHEN_CAST.eunuch;
  return KITCHEN_CAST.cook;
}

function directionFromRad(rad: number): PhantomDir {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  const dirs: PhantomDir[] = ['right', 'downRight', 'down', 'downLeft', 'left', 'upLeft', 'up', 'upRight'];
  const index = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  return dirs[index] ?? 'down';
}
