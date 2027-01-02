import { StoryControls } from '../ui/story-controls';
import { DialogueReading } from '../ui/dialogue-reading';
import { loadRunState } from '../app/run-store';
import { previewRun } from '../rpg/run-state';
import Phaser from 'phaser';
import { ref } from '@phaser-mvvm/core';
import { UIScene, type ModalHandle } from '@phaser-mvvm/phaser';
import { enterModule } from '../app/director';
import { SCENE_KEYS } from '../app/scene-keys';
import { applyCamera, getViewportPlan } from '../app/viewport';
import { autoAdvanceDelay, shakeCamera, resolveReducedMotion, settings } from '../app/settings';
import { audioDirector } from '../audio/audio-director';
import { bgmManager } from '../audio/bgm-manager';
import { SceneLifecycle } from '../app/scene-lifecycle';
import { PALACE_ASSET_KEYS } from '../assets/keys';
import { isStageLaunchContext, stageParam } from '../dev/stage-types';
import { LAYERS, SCREEN_LAYERS, characterDepth } from '../render/layers';
import { buildPalaceHud } from '../ui/palace-hud';
import { openCh01ExitConfirm } from '../ui/ch01-modals';
import { openDialogueHistory } from '../ui/history-modal';
import { openGameMenu } from '../ui/game-menu';
import { evaluateSaveAvailability } from '../app/save/save-availability';
import { restoreSaveFromScene } from '../app/save/load';
import { CinematicDirector } from '../ui/cinematic-director';
import { EmotionBubble } from '../ui/emotion-bubble';
import { PortraitLayer } from '../ui/portrait-layer';
import {
  addContactShadow,
  addDustMotes,
  addEdgeLight,
  addEmbers,
  addLightShaft,
  addSoftGlow,
  addVignette,
  impactRing,
  ledPulse,
  shardBurst,
  sparkBurst,
} from '../ui/fx-kit';
import { addStageFrame, type StageFrameHandle } from '../ui/stage-frame';
import { isPointerOnUiControl } from '../ui/ui-pointer-guard';
import { routeUiAdvanceKey } from '../ui/ui-key-guard';
import { DANGER, GOLD, INK, PAPER } from '../ui/cinematic';
import { displayFontStyle } from '../theme/avm-tokens';
import {
  dialogueLayout,
  balanceDialogueLine,
  speakerLabel,
  speakerTone,
  type DialogueRole,
  type EmotionKind,
  type SpeakerTone,
} from '../story/dialogue';
import { paginateText } from '../story/dialogue-player';
import { Typewriter, typewriterIntervalMs, type TypewriterStep } from '../story/typewriter';
import { typeVoiceForSpeaker } from '../audio/type-voice';
import { DialogueHistory } from '../story/dialogue-history';
import { setLinearTextures } from '../ui/pixel';
import {
  PALACE_BEATS,
  PALACE_START,
  PALACE_TEXTURES,
  PALACE_WALK,
  palaceDirOf,
  reducePortraitForSay,
  type PalaceDir,
} from '../story/ch01-palace';
import type { PortraitEmotion } from '../story/dialogue';
import {
  PalacePlayer,
  type PalaceAction,
  type PalaceActorId,
  type PalaceEmotionTarget,
  type PalaceEvent,
} from '../story/palace-player';
import { PALACE_ACTOR_SCALE, palaceHeadPointFor, palaceShadowFor } from './ch01-palace-shadow';

/** 金殿房间：33×54 格，和寝室同一套坐标口径（设计宽 720）。 */
const PALACE_ROOM = {
  size: [33, 54] as const,
  /** 设计像素/格：720 / 33。 */
  tileSize: 720 / 33,
} as const;

/**
 * 构图修正（2026-12-12「全面美化」WP3）：下半屏红毯空置。
 *
 * 房间比屏幕矮一截，旧版把房间**垂直居中**，于是殿上的人全挤在上半屏，下半屏是一大片没人走的红毯
 * （对话面板一出现就更明显）。两件事一起改，**只动 `worldRoot`，不改 `cameras.main.zoom`**：
 *
 * - `shiftY`：整座殿往下挪这么多设计 px。角色站位（格 y≈30–33）落到屏幕中段，红毯被对话面板吃掉一截；
 *   顶部露出的画框带变宽，正好给页眉让位。两种视口都验过（390×844 / 1200×648），不会把龙椅顶出屏幕。
 * - `zoomBias`：时间线里的每个 `camera` 推拉再乘这个系数（1.14）。推得近一点，空地毯自然被裁掉。
 *   系数只作用在场景这一层，`src/story/ch01-palace.ts` 里的镜头数值一个字没动。
 */
const PALACE_COMPOSITION = {
  shiftY: 100,
  zoomBias: 1.14,
} as const;

/**
 * 字卡（`stamp`）的样式：开放式菱形、短线与描边展示字。
 *
 * 旧版是「描边大字直接压在画面上」（`CinematicDirector.stamp`），「楚公公」三个字正好盖住龙椅。
 * 现在落在**对话面板上方的红毯上**：不压龙椅、不压角色。
 */
const NAME_CARD = {
  height: 68,
  paddingX: 34,
  emblem: 18,
  /** 字卡中心离屏幕底边的距离：对话面板（300）+ 面板外边距（24）+ 一点呼吸。 */
  liftFromBottom: 388,
  /** 最靠下也只到屏幕 74% 处（短屏上不给页眉/菜单挤）。 */
  maxScreenRatio: 0.74,
} as const;

/**
 * 角色帧是 200×420，脚底基准线在 400：
 * 金殿比寝室大得多（也要同时站五个人），按 0.5 缩放后约 186 设计像素高，
 * 一个人横向约 5 格宽，才排得下「龙椅 + 楚公公 + 两个太监 + 跪着的周全」。
 *
 * 缩放值本身由 `ch01-palace-shadow.ts` 定义：阴影的接触面换算要用同一个数，
 * 两处各写一份迟早会飘。
 */
const ACTOR_SCALE = PALACE_ACTOR_SCALE;
const ACTOR_FOOT_RATIO = 400 / 420;

/**
 * 「换形态」的贴图：换过去的那一帧要做一下 0.5 → 0.54 → 0.5 的缩放弹跳。
 *
 * 只给这三张贴图——跪地、裂皮、现出矿工骨架，是「形体变了」；
 * 换朝向（郑卿走完台阶转身看周全）走的是同一个 `texture` action，
 * 但**不该**让整个人鼓一下，所以按 key 白名单决定，别退化成「所有换图都弹」。
 */
const FORM_TEXTURES: ReadonlySet<string> = new Set([
  PALACE_TEXTURES.chuKneel,
  PALACE_TEXTURES.eunuchCrack,
  PALACE_TEXTURES.miner,
]);

/** 软边接触阴影相对硬边椭圆的放大倍数与浓度（硬边椭圆本身仍是 `palaceShadowFor` 那张表）。 */
const CONTACT_SHADOW = { scaleX: 1.36, scaleY: 1.7, alpha: 0.34 } as const;

/** 角色身后的边缘光（暖色柔光，垫在贴图下面）。 */
const RIM_LIGHT = {
  radius: 86,
  stretchX: 0.92,
  stretchY: 1.28,
  color: 0xffd98a,
  alpha: 0.2,
  /** 往窗光一侧（屏幕左上）偏多少设计 px。 */
  sideShift: 8,
  /** 柔光中心落在「落点 → 头顶」的哪个比例上（0.55 ≈ 胸口）。 */
  bodyRatio: 0.55,
} as const;

export class Ch01PalaceScene extends UIScene {
  private player!: PalacePlayer;
  private readonly actors = new Map<PalaceActorId, Phaser.GameObjects.Image>();
  /** 每个角色的脚底接触阴影，跟着走位一起移动。 */
  private readonly shadows = new Map<PalaceActorId, Phaser.GameObjects.Ellipse>();
  /**
   * 每个角色脚下的**软边接触阴影**（`fx-kit` 的 `addContactShadow`）：给硬边椭圆垫一层半影，
   * 人是「踩」在地上的。宽度/位置跟着 `ch01-palace-shadow.ts` 那张 alpha 轮廓表走，表一个数没动。
   */
  private readonly contactShadows = new Map<PalaceActorId, Phaser.GameObjects.Image>();
  /**
   * 每个角色身后的**边缘光**（`addSoftGlow`，垫在贴图下面、偏窗光一侧）：
   * 贴图是平光的，垫一团暖光后轮廓边会亮一圈，人从暗背景里「跳」出来。
   */
  private readonly rimLights = new Map<PalaceActorId, Phaser.GameObjects.Image>();
  /** 边缘光相对角色落点的偏移（设计 px），走位时每帧只动位置。 */
  private readonly rimOffsets = new Map<PalaceActorId, { x: number; y: number }>();
  /**
   * 阴影相对角色落点的偏移（设计 px）。跪姿比站姿高、侧身/翻面会左右偏，
   * 走位每帧只动位置，偏移量从这张小表里取，不重新算一遍像素轮廓。
   */
  private readonly shadowOffsets = new Map<PalaceActorId, { x: number; y: number }>();
  /** 舞台框 + 氛围层（光柱/余烬/暗角），shutdown 统一销毁。 */
  private stageFrame: StageFrameHandle | null = null;
  private ambientFx: Phaser.GameObjects.GameObject[] = [];
  /** 正在走路的角色：帧动画计时器 + 停下后要换回的静态图 key。 */
  private readonly walking = new Map<PalaceActorId, { timer: Phaser.Time.TimerEvent; base: string }>();
  private director: CinematicDirector | null = null;
  private portrait: PortraitLayer | null = null;
  /** 上一次真正上过脸的说话人（旁白收脸后再开口时用 soft 淡回来）。 */
  private lastPortraitSpeaker: string | null = null;
  /** 郑卿愤怒 / 周全震惊的表情气泡（世界层，跟着镜头推拉）。 */
  private emotionBubble: EmotionBubble | null = null;
  /** 世界层（地图 + 角色）：镜头推拉通过缩放它实现，不碰相机，所以 DOM/Compose 的对话框不会被带走。 */
  private worldRoot: Phaser.GameObjects.Container | null = null;
  private roomOriginY = 96;
  private transitioning = false;
  private preview = false;
  private seed = 1;
  private encounterId = 'ch01.miner.vanguard';
  private historyModal: ModalHandle | null = null;
  /** 右上角图标菜单。金殿是纯演出：菜单只提供音量/返回标题/读档，保存项禁用。 */
  private menuModal: ModalHandle | null = null;
  private autoTimer: Phaser.Time.TimerEvent | null = null;
  /** 见 `src/app/scene-lifecycle.ts`：每轮 `create()` 复位，回调先验 runId。 */
  private readonly lifecycle = new SceneLifecycle();
  private readonly history = new DialogueHistory();
  /** 当前这句的逐字状态；say 事件进入时 start，点击补全/打完/跳过时清干净。 */
  private readonly typewriter = new Typewriter();
  /** 当前这句的声线与角色：逐字音按它选 blip（旁白最轻）。 */
  private lineSpeaker: string | undefined;
  private lineRole: DialogueRole | undefined;
  /** 上一帧已经显示的字数：一帧补多个字时也只播一次逐字音。 */
  private lastTyped = 0;
  /**
   * 当前这句的分页结果。金殿过场和寝室/御膳房共用同一条排版规则：
   * `paginateText`（句末断点 + 行首禁则）→ `balanceDialogueLine`（孤行控制）。
   */
  private linePages: readonly string[] = [];
  private linePageIndex = 0;

  private get reduced(): boolean {
    return resolveReducedMotion();
  }

  private readonly sayVisible = ref(false);
  private readonly story = new StoryControls();
  private readonly reading = new DialogueReading(
    this, () => this.sayVisible.value, () => this.advance(), () => this.autoTimer,
  );
  private readonly saySpeaker = ref('');
  private readonly sayTone = ref<SpeakerTone>('default');
  private readonly sayText = ref('');
  private readonly sayHint = ref('点击继续');
  private readonly sayPageIndex = ref(0);
  private readonly largeDialogue = ref(false);
  private readonly sayPageCount = ref(1);

  constructor() {
    super(SCENE_KEYS.ch01Palace);
  }

  init(data: unknown): void {
    const launch = data as { encounterId?: string; seed?: number; preview?: boolean } | null;
    const context = isStageLaunchContext(data) ? data : null;
    this.preview = context?.preview === true || launch?.preview === true;
    this.seed = context?.seed ?? launch?.seed ?? 1;
    if (typeof launch?.encounterId === 'string') this.encounterId = launch.encounterId;
    if (context && stageParam(context, 'phase') === 'skip') {
      // 调试用：直接看最后的矿工形态
    }
  }

  protected override content(): void {
    this.palaceHud();
  }

  override create(): void {
    super.create();
    this.reading.bind();
    /**
     * 收尾必须挂在 SHUTDOWN 事件上。
     *
     * Phaser 的 `Systems.shutdown()` 只派发 SHUTDOWN，**不会调用场景子类的 `shutdown()` 方法**；
     * 以前把清理写在同名方法里等于没写（2026-11-18 实测：切走后 portrait/worldRoot 仍在）。
     * `once` 每轮 create 重新注册，restart / 离场都能收到。
     */
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
    // 大殿的循环音（环境音/心跳）走 audioDirector 的循环表：注册宿主场景后，
    // SHUTDOWN 会由 AudioDirector 自动兜底 stopAllLoops，不依赖场景自己记得停。
    audioDirector.attach(this);
    // 场景绑定：梦域金殿《小皇帝的早朝》（见 bgm-tracks.ts）；裂皮 cue 硬切《清除协议》，
    // 进战斗再切《刺王杀驾》并从 0 起播（每个场景入场都重头）。
    bgmManager.enterScene(this);
    this.actors.clear();
    this.shadows.clear();
    this.contactShadows.clear();
    this.rimLights.clear();
    this.rimOffsets.clear();
    this.shadowOffsets.clear();
    this.transitioning = false;
    // 金殿也会被 `scene.restart()` / 重进复用同一个实例：先开一轮新运行。
    this.lifecycle.beginRun();

    applyCamera(this);
    this.cameras.main.setBackgroundColor('#08060a');

    this.worldRoot = this.add.container(0, 0).setDepth(LAYERS.background);
    this.director = new CinematicDirector(this, this.reduced, this.worldRoot);
    this.portrait = new PortraitLayer(this, this.reduced);
    this.emotionBubble = new EmotionBubble(this, this.reduced);
    this.createRoom();
    this.createActors();
    this.installInput();

    this.story.begin(this.sys.settings.key, PALACE_BEATS, this.preview);
    this.player = new PalacePlayer(PALACE_BEATS);
    this.history.clear();
    this.cancelAutoAdvance();
    this.sayVisible.value = false;
    this.saySpeaker.value = '';
    this.sayTone.value = 'default';
    this.sayText.value = '';
    this.sayHint.value = '点击继续';
    this.sayPageIndex.value = 0;
    this.sayPageCount.value = 1;
    this.typewriter.reset();
    this.lineSpeaker = undefined;
    this.lineRole = undefined;
    this.lastTyped = 0;
    this.linePages = [];
    this.linePageIndex = 0;
  }

  override update(_time: number, delta: number): void {
    if (!this.player) return;
    this.director?.syncOverlays();
    // 菜单打开 = 演出暂停：时间线与逐字都停在当前帧。
    if (this.menuModal?.open === true) return;
    if (this.transitioning) return;
    const dt = Math.min(80, Math.max(0, delta));
    if (this.reading.pressed) return;
    if (this.story.blocked || this.historyModal?.open) return;
    if (this.player.state.waiting && this.story.due(dt)) {
      this.advance();
      return;
    }
    this.handleEvents(this.player.tick(dt));
    this.advanceTypewriter(dt);
  }

  /**
   * SHUTDOWN 收尾（`create()` 里注册）。不是 Phaser 的 `shutdown()` 钩子——
   * 那个方法名不会被调用，见 `create()` 的注释。
   */
  private onShutdown(): void {
    this.story.reset();
    this.lifecycle.close();
    this.cancelAutoAdvance();
    this.typewriter.reset();
    this.lastTyped = 0;
    this.historyModal?.close();
    this.historyModal = null;
    this.menuModal?.close('scene');
    this.menuModal = null;
    this.input.off('pointerdown', this.onPointerDown, this);
    for (const id of [...this.walking.keys()]) this.stopWalk(id);
    // 循环音效（大殿环境音、心跳）不能跟着进战斗
    audioDirector.stopAllLoops();
    this.portrait?.destroy();
    this.portrait = null;
    this.emotionBubble?.destroy();
    this.emotionBubble = null;
    this.stageFrame?.destroy();
    this.stageFrame = null;
    for (const fx of this.ambientFx) fx.destroy();
    this.ambientFx = [];
    this.shadows.clear();
    this.contactShadows.clear();
    this.rimLights.clear();
    this.rimOffsets.clear();
    this.shadowOffsets.clear();
    this.worldRoot?.destroy(true);
    this.worldRoot = null;
    this.director?.destroy();
    this.director = null;
  }

  protected override onBack(): boolean {
    if (this.transitioning) return true;
    this.openExitConfirm();
    return true;
  }

  // ---------------------------------------------------------------- 场景搭建

  private createRoom(): void {
    const [cols, rows] = PALACE_ROOM.size;
    const tile = PALACE_ROOM.tileSize;
    const roomHeight = rows * tile;
    const designH = this.scale.height / (this.cameras.main.zoom || 1);
    // 整座殿一屏看全：房间比屏幕高时向下取整对齐，避免上下留白不一致。
    // 再整体下挪 `shiftY`：下半屏那块没人走的红毯交给对话面板，殿上的人回到屏幕中段（见 PALACE_COMPOSITION）。
    this.roomOriginY = Math.round(Math.max(0, (designH - roomHeight) / 2) + PALACE_COMPOSITION.shiftY);

    // 舞台框：把上下留白做成墨色底板 + 鎏金界框，而不是两条纯黑。
    this.stageFrame = addStageFrame(this, {
      x: 0,
      y: this.roomOriginY,
      width: cols * tile,
      height: roomHeight,
      variant: 'palace',
      reduced: this.reduced,
    });

    const key = PALACE_ASSET_KEYS.map.hall;
    if (!this.textures.exists(key)) {
      this.add
        .rectangle(0, this.roomOriginY, cols * tile, rows * tile, 0x241416)
        .setOrigin(0, 0)
        .setDepth(LAYERS.background);
      return;
    }
    setLinearTextures(this, [key]);
    const map = this.add
      .image(0, this.roomOriginY, key)
      .setOrigin(0, 0)
      .setDisplaySize(cols * tile, rows * tile);
    this.worldRoot?.add(map);
    this.addPalaceAmbience();
  }

  /**
   * 金殿氛围：窗棂斜光柱（对应旁白「光从雕花窗棂里斜进来」）、香炉余烬、浮尘、暗角。
   * 光柱/浮尘在世界层与角色之间，余烬在角色之上（前景灰），暗角压整屏。
   */
  private addPalaceAmbience(): void {
    const top = this.roomOriginY;
    const shaftA = addLightShaft(this, {
      x: 210,
      y: top + 60,
      width: 240,
      height: 760,
      angleDeg: 14,
      color: 0xffd98a,
      alpha: 0.1,
      reduced: this.reduced,
      depth: LAYERS.props + 2,
    });
    const shaftB = addLightShaft(this, {
      x: 540,
      y: top + 60,
      width: 220,
      height: 700,
      angleDeg: -12,
      color: 0xffcf7a,
      alpha: 0.08,
      reduced: this.reduced,
      depth: LAYERS.props + 2,
    });
    const dust = addDustMotes(this, {
      x: 80,
      y: top + 180,
      width: 560,
      height: 520,
      count: 18,
      seed: this.seed,
      color: 0xffe1a8,
      alpha: 0.4,
      reduced: this.reduced,
      depth: LAYERS.props + 3,
    });
    const embers = addEmbers(this, {
      x: 60,
      y: top + 620,
      width: 600,
      height: 520,
      count: 18,
      seed: this.seed,
      color: 0xe8a24c,
      reduced: this.reduced,
      depth: LAYERS.effects,
    });
    // 光柱/浮尘/余烬是「世界里的东西」，跟着镜头推拉一起缩放；暗角留在屏幕上。
    this.worldRoot?.add([shaftA, shaftB, dust, embers]);
    // 边缘光（屏幕层，不随镜头推拉）：窗棂的暖光从左侧与上方斜进来，把画面「夹」在光里。
    // 压在立绘 / 遮幅 / 字卡之下（`SCREEN_LAYERS.questArrow`），更不会盖到 Compose 的页眉与对话框。
    const edgeLeft = addEdgeLight(this, {
      edge: 'left',
      color: 0xffd98a,
      alpha: 0.24,
      size: 170,
      reduced: this.reduced,
    });
    const edgeRight = addEdgeLight(this, {
      edge: 'right',
      color: 0xffb37a,
      alpha: 0.12,
      size: 130,
      reduced: this.reduced,
    });
    const edgeTop = addEdgeLight(this, {
      edge: 'top',
      color: 0xffd98a,
      alpha: 0.2,
      size: 280,
      reduced: this.reduced,
    });
    this.ambientFx.push(shaftA, shaftB, dust, embers, edgeLeft, edgeRight, edgeTop, addVignette(this, { alpha: 0.38 }));
  }

  private createActors(): void {
    const spawns: Array<[PalaceActorId, { x: number; y: number }, string]> = [
      ['zheng', PALACE_START.zheng, PALACE_TEXTURES.zhengDown],
      ['chu', PALACE_START.chu, PALACE_TEXTURES.chuRight],
      ['eunuchLeft', PALACE_START.eunuchLeft, PALACE_TEXTURES.eunuch],
      ['eunuchRight', PALACE_START.eunuchRight, PALACE_TEXTURES.eunuch],
      ['zhou', PALACE_START.zhou, PALACE_TEXTURES.zhouKneelUp],
    ];

    const contacts: Phaser.GameObjects.Image[] = [];
    const rims: Phaser.GameObjects.Image[] = [];
    const ellipses: Phaser.GameObjects.Ellipse[] = [];
    const images: Phaser.GameObjects.Image[] = [];

    for (const [id, at, texture] of spawns) {
      const { x, y } = this.toPixel(at);
      // 脚底接触阴影：尺寸/位置按这张贴图自己的 alpha 轮廓算（跪姿和站姿不是一套参数），
      // 参数表在 `ch01-palace-shadow.ts`，像素数字由 `tools/measure-actor-footprint.py` 量出来。
      const params = palaceShadowFor(texture, { scale: ACTOR_SCALE });
      // 软边半影：比硬边椭圆大一圈、淡一档，垫在它下面 —— 人是「踩」在地上的，不是浮在一块圆片上。
      const contact = addContactShadow(this, {
        x: x + params.offsetX,
        y: y + params.offsetY,
        width: params.width * CONTACT_SHADOW.scaleX,
        height: params.height * CONTACT_SHADOW.scaleY,
        alpha: CONTACT_SHADOW.alpha,
        core: 0.2,
        falloff: 1.5,
        reduced: this.reduced,
        depth: LAYERS.props - 2,
      });
      // 边缘光：垫在贴图下面的一团暖光（偏窗光一侧），轮廓边亮一圈。
      const rim = addSoftGlow(this, {
        x,
        y,
        radius: RIM_LIGHT.radius,
        stretchX: RIM_LIGHT.stretchX,
        stretchY: RIM_LIGHT.stretchY,
        color: RIM_LIGHT.color,
        alpha: RIM_LIGHT.alpha,
        falloff: 1.9,
        reduced: this.reduced,
        depth: LAYERS.props - 1,
      });
      const shadow = this.add
        .ellipse(x + params.offsetX, y + params.offsetY, params.width, params.height, 0x000000, params.alpha)
        .setDepth(LAYERS.props - 1);
      const image = this.add
        .image(x, y, texture)
        .setOrigin(0.5, ACTOR_FOOT_RATIO)
        .setScale(ACTOR_SCALE)
        .setDepth(characterDepth(y));

      this.contactShadows.set(id, contact);
      this.rimLights.set(id, rim);
      this.shadows.set(id, shadow);
      this.shadowOffsets.set(id, { x: params.offsetX, y: params.offsetY });
      this.actors.set(id, image);
      this.syncRim(id);
      contacts.push(contact);
      rims.push(rim);
      ellipses.push(shadow);
      images.push(image);
    }

    // 容器里的子节点按**加入顺序**渲染（Phaser 4 的 Container 不按 depth 排序），
    // 所以光影三件套统一垫在所有角色贴图之下：别人的影子 / 边缘光不会盖到前一个人的身上。
    this.worldRoot?.add([...contacts, ...rims, ...ellipses, ...images]);
  }

  /** 边缘光相对角色落点的偏移：跟着这张贴图的头顶位置走（跪姿比站姿矮一截）。 */
  private syncRim(id: PalaceActorId): void {
    const actor = this.actors.get(id);
    const rim = this.rimLights.get(id);
    if (!actor || !rim) return;
    const head = palaceHeadPointFor(actor.texture.key, { scale: ACTOR_SCALE, flipX: actor.flipX });
    const offset = {
      x: Math.round(head.offsetX - RIM_LIGHT.sideShift),
      y: Math.round(head.offsetY * RIM_LIGHT.bodyRatio),
    };
    rim.setPosition(actor.x + offset.x, actor.y + offset.y);
    this.rimOffsets.set(id, offset);
  }

  /**
   * 重算一个角色的阴影：换姿势（跪/裂皮/矿工）、换朝向、走完停下都要走这里。
   *
   * 行走 sheet 里没有登记接触面，会按站姿兜底——走路时本来就该用站姿阴影。
   * 换贴图后阴影的**宽度和上边缘**都要跟着动，否则跪姿又会出现「人悬在一摊影子上面」。
   */
  private syncShadow(id: PalaceActorId): void {
    const actor = this.actors.get(id);
    const shadow = this.shadows.get(id);
    if (!actor || !shadow) return;
    const params = palaceShadowFor(actor.texture.key, { scale: ACTOR_SCALE, flipX: actor.flipX });
    shadow.setSize(params.width, params.height);
    shadow.setFillStyle(0x000000, params.alpha);
    shadow.setPosition(actor.x + params.offsetX, actor.y + params.offsetY);
    this.shadowOffsets.set(id, { x: params.offsetX, y: params.offsetY });
    // 软边半影跟着同一张表走（放大倍数固定），不另算一套轮廓。
    const contact = this.contactShadows.get(id);
    if (contact) {
      contact
        .setDisplaySize(params.width * CONTACT_SHADOW.scaleX, params.height * CONTACT_SHADOW.scaleY)
        .setPosition(actor.x + params.offsetX, actor.y + params.offsetY);
    }
    this.syncRim(id);
  }

  /** 走位时阴影跟着落点走（偏移量来自接触面表：跪姿的阴影比站姿高 7.5 设计 px）。 */
  private followShadow(id: PalaceActorId): void {
    const actor = this.actors.get(id);
    const shadow = this.shadows.get(id);
    const offset = this.shadowOffsets.get(id);
    if (!actor || !shadow || !offset) return;
    shadow.setPosition(actor.x + offset.x, actor.y + offset.y);
    this.contactShadows.get(id)?.setPosition(actor.x + offset.x, actor.y + offset.y);
    const rim = this.rimOffsets.get(id);
    if (rim) this.rimLights.get(id)?.setPosition(actor.x + rim.x, actor.y + rim.y);
  }

  private toPixel(at: { x: number; y: number }): { x: number; y: number } {
    const tile = PALACE_ROOM.tileSize;
    return {
      x: (at.x + 0.5) * tile,
      y: this.roomOriginY + (at.y + 1) * tile,
    };
  }

  private installInput(): void {
    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.keyboard?.on('keydown-SPACE', this.onAdvanceKey, this);
    this.input.keyboard?.on('keydown-ENTER', this.onAdvanceKey, this);
  }

  /** 键盘推进：系统长按重复不算、任意 Compose 模态（退出确认等）背后不推进。 */
  private onAdvanceKey(event: KeyboardEvent): void {
    event.preventDefault();
    if (event.repeat) return;
    // 有 MVVM 焦点控件/模态时交给 MVVM（只激活焦点控件）；没有时场景推进并消费这次按键。
    routeUiAdvanceKey(this.mvvm, event, () => this.advance(), {
      blocked: () =>
        this.historyModal?.open === true ||
        this.mvvm.modal.top !== null || this.menuModal?.open === true,
    });
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    // 按在「跳过 / 自动 / 记录 / 菜单」或任意 Compose 弹窗上时，这次点击不属于对话推进。
    if (isPointerOnUiControl(this, pointer)) return;
    this.reading.begin(pointer);
  }

  // ---------------------------------------------------------------- 时间线

  private handleEvents(events: readonly PalaceEvent[]): void {
    for (const event of events) {
      if (event.type === 'action') this.runAction(event.action);
      else if (event.type === 'say') {
        // 开口前先把立绘对齐到说话人：数据里漏写换立绘也不会再出现「周全的名字配郑卿的脸」。
        this.alignPortraitForLine(event.speaker, event.portraitEmotion);
        const tone = speakerTone(event.speaker, event.role);
        this.sayTone.value = tone;
        this.saySpeaker.value = speakerLabel(event.speaker);
        this.lineSpeaker = event.speaker;
        this.lineRole = event.role;
        this.lastTyped = 0;
        this.sayVisible.value = true;
        // 整句原文进历史（分页不影响历史——玩家回看的是整句）；
        // 屏幕上先只露出这一页的遮罩文本（全角空格占位，行数不变），逐字填。
        this.history.push({
          speaker: speakerLabel(event.speaker),
          avatar: this.portrait?.currentKey ?? undefined,
          text: event.text,
          narration: tone === 'narration',
          at: this.time.now,
        });
        this.largeDialogue.value = settings.largeText;
        const { pageChars, lineChars } = dialogueLayout(this.largeDialogue.value);
        this.linePages = paginateText(event.text, pageChars).map((page) =>
          balanceDialogueLine(page, lineChars),
        );
        this.sayPageCount.value = this.linePages.length;
        this.showLinePage(0);
      } else if (event.type === 'complete') {
        this.story.complete();
        this.cancelAutoAdvance();
        this.typewriter.reset();
        this.lastTyped = 0;
        this.linePages = [];
        this.linePageIndex = 0;
        this.sayPageIndex.value = 0;
        this.sayPageCount.value = 1;
        this.finish();
      }
    }
  }

  /** 每个角色四个正向的静态图（走完停下要回到对应朝向；斜向落回正面）。 */
  private staticFor(id: PalaceActorId, dir: PalaceDir): string {
    const cardinals = ['down', 'up', 'left', 'right'] as const;
    const key: (typeof cardinals)[number] = (cardinals as readonly string[]).includes(dir)
      ? (dir as (typeof cardinals)[number])
      : 'down';
    const map: Partial<Record<PalaceActorId, Record<(typeof cardinals)[number], string>>> = {
      zheng: {
        down: PALACE_TEXTURES.zhengDown,
        up: PALACE_TEXTURES.zhengUp,
        left: PALACE_TEXTURES.zhengLeft,
        right: PALACE_TEXTURES.zhengRight,
      },
      chu: {
        down: PALACE_TEXTURES.chuDown,
        up: PALACE_TEXTURES.chuUp,
        left: PALACE_TEXTURES.chuLeft,
        right: PALACE_TEXTURES.chuRight,
      },
    };
    const entry = map[id];
    if (!entry) return '';
    return entry[key];
  }

  /** 每个角色的行走 sheet（只有郑卿和楚公公做了八方向行走）。 */
  private walkSheetsFor(id: PalaceActorId): Partial<Record<PalaceDir, string>> {
    if (id === 'zheng') return PALACE_WALK.zheng;
    if (id === 'chu') return PALACE_WALK.chu;
    return {};
  }

  private startWalk(id: PalaceActorId, dir: PalaceDir): void {
    const sheet = this.walkSheetsFor(id)[dir];
    const actor = this.actors.get(id);
    if (!actor || !sheet || !this.textures.exists(sheet)) return;

    const base = this.staticFor(id, dir);
    this.stopWalk(id);

    const texture = this.textures.get(sheet);
    if (texture.frameTotal <= 1) {
      for (let i = 0; i < PALACE_WALK.frameCount; i += 1) {
        texture.add(i, 0, i * PALACE_WALK.frameWidth, 0, PALACE_WALK.frameWidth, PALACE_WALK.frameHeight);
      }
    }
    actor.setTexture(sheet, 0);
    this.syncShadow(id);
    const timer = this.time.addEvent({
      delay: 65,
      loop: true,
      callback: () => {
        const current = typeof actor.frame?.name === 'number' ? actor.frame.name : 0;
        actor.setFrame((current + 1) % PALACE_WALK.frameCount);
      },
    });
    this.walking.set(id, { timer, base });
  }

  private stopWalk(id: PalaceActorId): void {
    const entry = this.walking.get(id);
    if (!entry) return;
    entry.timer.remove(false);
    if (entry.base) this.actors.get(id)?.setTexture(entry.base, 0);
    this.syncShadow(id);
    this.walking.delete(id);
  }

  /**
   * 显示当前这句的第 `index` 页：换文本、重置逐字、刷新页码。
   *
   * 进句/翻页都不播逐字音（这些字不是「逐字打出来」的）；之后每帧新增的字才响。
   */
  private showLinePage(index: number): void {
    const page = this.linePages[index] ?? '';
    if (page === '') {
      this.linePages = [];
      this.linePageIndex = 0;
      this.sayPageIndex.value = 0;
      this.sayPageCount.value = 1;
      this.applyTypeStep(this.typewriter.complete(), { blip: false });
      return;
    }
    this.linePageIndex = index;
    this.sayPageIndex.value = index;
    this.lastTyped = 0;
    this.applyTypeStep(this.typewriter.start(page, typewriterIntervalMs(settings.textSpeed)), {
      blip: false,
    });
  }

  /**
   * 每帧推进逐字。历史弹窗/切场/收尾期间不喂 delta，等于就地暂停。
   */
  private advanceTypewriter(deltaMs: number): void {
    if (this.lifecycle.shuttingDown || this.transitioning) return;
    if (this.historyModal?.open === true) return;
    const step = this.typewriter.tick(deltaMs);
    if (step === null) return;
    this.applyTypeStep(step);
  }

  /**
   * 把逐字状态画到 Compose 面板上。
   *
   * - 文本用遮罩串，固定文本框不会逐字跳行；
   * - 一帧「新增字数 > 0」只播一次 blip（掉帧一帧补多字也不连发）；
   * - `blip: false` 用于开场/点击补全：补出来的字不发声。
   */
  private applyTypeStep(step: TypewriterStep, options: { blip?: boolean } = {}): void {
    this.sayText.value = step.text;
    this.sayHint.value = step.done ? '点击继续' : '点击补全';
    const gained = step.revealed - this.lastTyped;
    this.lastTyped = step.revealed;
    if (options.blip !== false && gained > 0) {
      audioDirector.playTypeBlip(typeVoiceForSpeaker(this.lineSpeaker, this.lineRole));
    }
    if (step.done) this.scheduleAutoAdvance();
    else this.cancelAutoAdvance();
  }

  private advance(): void {
    if (this.story.blocked || this.historyModal?.open) return;
    if (this.reading.pressed) return;
    if (!this.player || this.transitioning) return;
    if (this.menuModal?.open === true) return;
    if (this.mvvm.modal.top !== null) return;
    if (!this.player.state.waiting) return;
    // 打字中点击 = 先补全本句：不进下一句，也不播点击音。
    if (this.typewriter.typing) {
      this.cancelAutoAdvance();
      this.applyTypeStep(this.typewriter.complete(), { blip: false });
      return;
    }
    // 这一句还有下一页：翻页重新逐字，不推进时间线（与地图对话的点击语义一致）。
    if (this.linePageIndex + 1 < this.linePages.length) {
      audioDirector.playClick();
      this.cancelAutoAdvance();
      this.showLinePage(this.linePageIndex + 1);
      return;
    }
    audioDirector.playClick();
    this.cancelAutoAdvance();
    this.sayVisible.value = false;
    this.linePages = [];
    this.linePageIndex = 0;
    this.handleEvents(this.player.advance());
  }

  private skip(): void {
    if (!this.player || this.transitioning) return;
    if (this.menuModal?.open === true) return;
    if (this.mvvm.modal.top !== null) return;
    this.cancelAutoAdvance();
    this.typewriter.reset();
    this.lastTyped = 0;
    this.linePages = [];
    this.linePageIndex = 0;
    this.sayPageIndex.value = 0;
    this.sayPageCount.value = 1;
    this.sayVisible.value = false;
    this.handleEvents(this.player.skip());
  }

  private cancelAutoAdvance(): void {
    this.reading.cancel();
    this.autoTimer?.remove();
    this.autoTimer = null;
  }

  /** 金殿的台词逐字打完后再停留；停留时长按字数估算，从打完那一刻开始计时。 */
  private scheduleAutoAdvance(): void {
    this.cancelAutoAdvance();
    if (this.story.fast.value || this.historyModal?.open) return;
    if (this.lifecycle.shuttingDown) return;
    if (!settings.autoAdvance || !this.player || this.transitioning) return;
    // 打字中不计时：打完那一帧会再次调到这里。
    if (this.typewriter.typing) return;
    const delay = autoAdvanceDelay(Array.from(this.sayText.value).length, settings.autoSpeed);
    this.autoTimer = this.time.delayedCall(delay, () => {
      this.autoTimer = null;
      if (this.story.skipButton?.pressed) return this.scheduleAutoAdvance();
      if (this.historyModal?.open === true) return;
      if (this.player?.state.waiting) this.advance();
    });
  }

  private openHistory(): void {
    if (this.historyModal?.open === true) return;
    this.cancelAutoAdvance();
    this.historyModal = openDialogueHistory(this.mvvm, this.history.entries, {
      onClose: () => {
        this.historyModal = null;
        // 关掉记录时若还在逐字，就让它继续打；打完自然会排自动播放。
        if (this.player?.state.waiting && !this.typewriter.typing) this.scheduleAutoAdvance();
      },
    });
  }

  /**
   * 立绘对位：每句台词开口前跑一次 `reducePortraitForSay()`。
   *
   * 这是**结构性防线**，不是演出细节：谁开口，屏幕上就只能挂谁的立绘。
   * 数据里显式写的 `portrait` / `portraitHide` act 仍然优先（提前入画、换站位、收脸），
   * 这里只负责「换人时必须换脸、没立绘的人不许顶别人的脸」。
   * 契约见 `src/story/ch01-palace.ts` 的 `PALACE_SPEAKER_PORTRAIT`。
   */
  private alignPortraitForLine(
    speaker: string | undefined,
    emotion?: PortraitEmotion,
  ): void {
    const currentKey = this.portrait?.currentKey ?? null;
    const step = reducePortraitForSay(
      speaker,
      currentKey ? { key: currentKey } : null,
      emotion,
    );
    if (step.action === 'show') {
      const soft = this.lastPortraitSpeaker !== null && this.lastPortraitSpeaker === speaker;
      this.portrait?.show(step.key, step.side, { soft });
      this.lastPortraitSpeaker = speaker ?? null;
    } else if (step.action === 'hide') {
      this.portrait?.hide();
    }
  }

  private runAction(action: PalaceAction): void {
    switch (action.kind) {
      case 'camera':
        // 推拉只缩放 `worldRoot`（`CinematicDirector.zoomWorld`），相机 zoom 一个像素都不动；
        // 系数见 `PALACE_COMPOSITION.zoomBias`（把下半屏的空红毯裁掉）。
        this.director?.zoomTo(action.zoom * PALACE_COMPOSITION.zoomBias, action.ms);
        return;
      case 'pan':
        this.director?.panBy(action.dx, action.dy, action.ms);
        return;
      case 'letterbox':
        this.director?.letterbox(action.on, action.ms ?? 260);
        return;
      case 'speedlines':
        this.director?.speedLines(action.color, action.ms ?? 420);
        return;
      case 'stamp':
        this.showNameCard(action.text, action.tone ?? 'gold', action.ms ?? 900);
        return;
      case 'cut':
        this.director?.cut(action.color ?? 'black', action.ms ?? 320);
        return;
      case 'hitstop':
        this.director?.hitstop(action.ms ?? 90);
        return;
      case 'portrait':
        this.portrait?.show(action.key, action.side ?? 'right');
        return;
      case 'portraitHide':
        this.portrait?.hide();
        return;
      case 'emotion':
        this.showEmotionBubble(action.by, action.emotion);
        return;
      case 'sfx': {
        audioDirector.playSfxAt(action.key, {
          ...(action.volume === undefined ? {} : { volume: action.volume }),
          ...(action.loop === undefined ? {} : { loop: action.loop }),
        });
        return;
      }
      case 'sfxStop': {
        audioDirector.stopLoop(action.key);
        return;
      }
      case 'bgm': {
        bgmManager.play(action.id, action.hard === true ? { hard: true } : undefined);
        return;
      }
      case 'fx': {
        if (this.reduced) return;
        if (action.fx === 'flash') this.cameras.main.flash(200, 255, 255, 255);
        else if (action.fx === 'flashRed') this.cameras.main.flash(220, 255, 80, 60);
        else if (action.fx === 'shake') shakeCamera(this.cameras.main, 220, 0.006);
        else shakeCamera(this.cameras.main, 600, 0.012);
        return;
      }
      case 'move': {
        const actor = this.actors.get(action.actor);
        if (!actor) return;
        const to = this.toPixel({ x: action.x, y: action.y });
        // 位移超过一格半才播行走，避免小碎步抖动
        const dx = to.x - actor.x;
        const dy = to.y - actor.y;
        const far = Math.hypot(dx, dy) > PALACE_ROOM.tileSize * 1.5;
        if (far) this.startWalk(action.actor, palaceDirOf(dx, dy));
        this.tweens.add({
          targets: actor,
          x: to.x,
          y: to.y,
          duration: this.reduced ? 0 : action.ms,
          ease: 'Sine.easeInOut',
          // 走位时同步脚底深度，否则走到别人前面会被挡住。
          onUpdate: () => {
            actor.setDepth(characterDepth(actor.y));
            this.followShadow(action.actor);
          },
          onComplete: () => this.stopWalk(action.actor),
        });
        return;
      }
      case 'texture': {
        const actor = this.actors.get(action.actor);
        if (!actor) return;
        this.stopWalk(action.actor);
        actor.setTexture(action.texture);
        // 跪姿/裂皮/矿工的接触面和站姿完全不同，换完贴图立刻把影子按新轮廓重算。
        this.syncShadow(action.actor);
        // 裂皮 / 现出矿工：金属碎片 + 火星 + 轻微震屏，再给核心一盏脉动红光。
        if (action.texture === PALACE_TEXTURES.eunuchCrack || action.texture === PALACE_TEXTURES.miner) {
          shardBurst(this, actor.x, actor.y - 70, {
            color: 0xc7ccd4,
            count: 12,
            seed: this.seed,
            reduced: this.reduced,
            depth: LAYERS.effects,
          });
          sparkBurst(this, actor.x, actor.y - 60, {
            color: 0xff8a5c,
            count: 18,
            seed: this.seed + 7,
            reduced: this.reduced,
            depth: LAYERS.effects,
          });
          impactRing(this, actor.x, actor.y - 40, {
            color: 0xd6453c,
            radius: 120,
            ms: 420,
            reduced: this.reduced,
            depth: LAYERS.effects,
          });
          if (action.texture === PALACE_TEXTURES.miner) {
            this.ambientFx.push(
              ledPulse(this, actor.x, actor.y - 96, {
                color: 0xff3b30,
                radius: 10,
                reduced: this.reduced,
                depth: LAYERS.effects,
              }),
            );
          }
        }
        // 换形态的一瞬间给一点「胀」：0.5 → 0.54 → 0.5（只有 `FORM_TEXTURES` 那几张，见常量注释）
        if (!this.reduced && FORM_TEXTURES.has(action.texture)) {
          const base = actor.scaleX;
          this.tweens.add({
            targets: actor,
            scaleX: base * 1.08,
            scaleY: base * 1.08,
            duration: 120,
            yoyo: true,
            ease: 'Quad.easeOut',
          });
        }
        return;
      }
      case 'faceLeft':
        this.actors.get(action.actor)?.setFlipX(true);
        // 翻面会把接触面镜像到另一侧，影子跟着挪，不然侧身时影子会偏到身体一侧之外。
        this.syncShadow(action.actor);
        return;
      case 'faceRight':
        this.actors.get(action.actor)?.setFlipX(false);
        this.syncShadow(action.actor);
        return;
      case 'spawn': {
        const actor = this.actors.get(action.actor);
        const to = this.toPixel({ x: action.x, y: action.y });
        if (actor) {
          actor.setPosition(to.x, to.y).setVisible(true);
          this.syncShadow(action.actor);
          this.shadows.get(action.actor)?.setVisible(true);
          this.contactShadows.get(action.actor)?.setVisible(true);
          this.rimLights.get(action.actor)?.setVisible(true);
          return;
        }
        return;
      }
      case 'hide':
        this.actors.get(action.actor)?.setVisible(false);
        this.shadows.get(action.actor)?.setVisible(false);
        this.contactShadows.get(action.actor)?.setVisible(false);
        this.rimLights.get(action.actor)?.setVisible(false);
        return;
      default:
        return;
    }
  }

  /**
   * 定格字卡：仅给字形描边，不用矩形围住人名。
   *
   * 旧版走 `CinematicDirector.stamp`：「描边大字直接压在画面上」，「楚公公」正好盖住龙椅。
   * 现在落在**对话面板上方的红毯上**（屏幕层 `SCREEN_LAYERS.stamp`，不随镜头推拉），
   * 不压龙椅、不压角色，字也换成展示字体（`displayFontStyle`，缺字整串回落系统黑体）。
   *
   * `reduced`：只做淡入淡出（不位移）。字宽按「字数 × 字号」算——汉字是全角，
   * 像素字体加载完没加载完都一样宽，卡片不会因为字体晚到而抖动。
   */
  private showNameCard(text: string, tone: 'gold' | 'danger', ms: number): void {
    const plan = getViewportPlan();
    const color = tone === 'danger' ? DANGER : GOLD;
    const fontSize = 36;
    const textWidth = Array.from(text).length * fontSize;
    const width = Math.round(textWidth + NAME_CARD.paddingX * 2 + NAME_CARD.emblem);
    const halfW = width / 2;
    const plate = this.add.graphics();
    plate.lineStyle(2, color, 0.95);
    plate.lineBetween(-halfW, 0, -halfW + 18, 0);
    plate.lineBetween(halfW - 18, 0, halfW, 0);
    const emblemX = -halfW + NAME_CARD.paddingX - 4;
    plate.fillStyle(color, 0.95);
    plate.beginPath();
    plate.moveTo(emblemX, -9);
    plate.lineTo(emblemX + 7, 0);
    plate.lineTo(emblemX, 9);
    plate.lineTo(emblemX - 7, 0);
    plate.closePath();
    plate.fillPath();
    plate.fillCircle(halfW - NAME_CARD.paddingX + 4, 0, 3);

    // 保留纸白色，墨色沿字形勾边，确保红毯和暗景上都清楚。
    const label = this.add
      .text(NAME_CARD.emblem / 2, 0, text, {
        ...displayFontStyle(fontSize, text),
        stroke: `#${INK.toString(16).padStart(6, '0')}`,
        strokeThickness: 5,
        color: `#${PAPER.toString(16).padStart(6, '0')}`,
        align: 'center',
      })
      .setOrigin(0.5, 0.5)
      .setResolution(plan.scale);

    // 默认落在对话面板上方；镜头推近时角色会往下走，字卡再让到最低的那双脚下面（不盖人）。
    const baseY = Math.min(
      plan.designHeight * NAME_CARD.maxScreenRatio,
      plan.designHeight - NAME_CARD.liftFromBottom,
    );
    const root = this.worldRoot;
    let lowestFeet = 0;
    for (const actor of this.actors.values()) {
      if (!actor.visible) continue;
      lowestFeet = Math.max(lowestFeet, (root?.y ?? 0) + actor.y * (root?.scaleY ?? 1));
    }
    const y = Math.round(
      Math.min(
        Math.max(baseY, lowestFeet + NAME_CARD.height / 2 + 10),
        plan.designHeight - NAME_CARD.liftFromBottom + 24,
      ),
    );
    const card = this.add
      .container(plan.designWidth / 2, y, [plate, label])
      .setDepth(SCREEN_LAYERS.stamp)
      .setScrollFactor(0);

    const fadeIn = this.reduced ? 160 : 180;
    const fadeOut = this.reduced ? 200 : 260;
    const hold = Math.max(120, ms - fadeIn - fadeOut);
    card.setAlpha(0);
    if (!this.reduced) card.setY(y + 14);
    this.tweens.add({
      targets: card,
      alpha: 1,
      y,
      duration: fadeIn,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: card,
          alpha: 0,
          y: this.reduced ? y : y - 8,
          delay: hold,
          duration: fadeOut,
          onComplete: () => card.destroy(true),
        });
      },
    });
  }

  /**
   * 在世界层角色的头顶冒一个表情气泡。
   *
   * 气泡自己挂在场景根节点（`EmotionBubble` 内部建 container），角色却在 `worldRoot` 里；
   * 过场推拉只缩放/平移 `worldRoot`（`CinematicDirector.zoomWorld`，不动相机），
   * 所以角色的世界层坐标要手动过一遍同一个变换，否则镜头一推气泡就离开头顶。
   * 气泡本身**不跟缩放**：它是「信息」，不是「世界里的物体」。
   */
  private showEmotionBubble(by: PalaceEmotionTarget, emotion: EmotionKind): void {
    const actor = this.actors.get(by);
    const bubble = this.emotionBubble;
    if (!actor || !bubble || !actor.visible) return;
    const head = palaceHeadPointFor(actor.texture.key, { scale: ACTOR_SCALE, flipX: actor.flipX });
    const root = this.worldRoot;
    const scale = root?.scaleX ?? 1;
    const x = (root?.x ?? 0) + (actor.x + head.offsetX) * scale;
    const y = (root?.y ?? 0) + (actor.y + head.offsetY) * scale;
    // 1100ms：够玩家看清，又不会拖到下一句台词还在头上挂着。
    bubble.show(emotion, x, y, 1100);
  }

  private finish(): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.cancelAutoAdvance();
    this.typewriter.reset();
    this.lastTyped = 0;
    this.sayVisible.value = false;
    this.cameras.main.fadeOut(this.reduced ? 120 : 320, 4, 4, 8);
    audioDirector.stopAllLoops();
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      void enterModule(this, 'battleCh01', {
        encounterId: this.encounterId,
        seed: this.seed,
        preview: this.preview,
      }).catch((error: unknown) => {
        console.warn('[ch01-palace] 进入战斗失败', error);
        this.transitioning = false;
      });
    });
  }

  // ---------------------------------------------------------------- HUD

  private palaceHud(): void {
    buildPalaceHud({
      sayVisible: this.sayVisible,
      autoRemaining: this.reading.remaining,
      saySpeaker: this.saySpeaker,
      sayTone: this.sayTone,
      sayText: this.sayText,
      sayHint: this.sayHint,
      pageIndex: this.sayPageIndex,
      largeDialogue: this.largeDialogue,
      pageCount: this.sayPageCount,
      onSkip: () => {
        audioDirector.playClick();
        this.cancelAutoAdvance();
        this.story.request(this.mvvm, () => this.skip(), () => this.scheduleAutoAdvance());
      },
      story: this.story,
      onFast: () => {
        audioDirector.playClick();
        this.story.toggle();
        this.scheduleAutoAdvance();
      },
      onAuto: () => {
        audioDirector.playClick();
        settings.autoAdvance = this.story.fast.value || !settings.autoAdvance;
        this.story.fast.value = false;
        if (settings.autoAdvance && this.player?.state.waiting) this.scheduleAutoAdvance();
        else this.cancelAutoAdvance();
      },
      onHistory: () => {
        audioDirector.playClick();
        this.openHistory();
      },
      onMenu: () => {
        audioDirector.playClick();
        this.openMenu();
      },
    });
  }

  /**
   * 右上角菜单（金殿是纯演出：保存项禁用并显示原因，读档/音量/返回标题可用）。
   *
   * 打开期间暂停过场推进：`update()` 早退（时间线 + 逐字都停在当前帧），
   * SPACE/ENTER 与点屏推进也被 `menuModal` 挡住；关闭后从原状态继续。
   */
  private openMenu(): void {
    this.reading.cancel();
    if (this.menuModal?.open === true) return;
    this.cancelAutoAdvance();
    this.menuModal = openGameMenu(this.mvvm, {
      preview: this.preview,
      availability: evaluateSaveAvailability({
        preview: this.preview,
        module: 'ch01Palace',
        phase: 'performance',
        dialogue: this.sayVisible.value,
        transition: this.transitioning,
        ended: this.player?.state.done === true,
      }),
      sceneLabel: '梦域 · 金殿',
      run: this.preview ? previewRun() : loadRunState(),
      // 保存按钮在这里恒为禁用（见上面的 module），这个回调只是兜底。
      onSave: (slot) => ({ ok: false, slot, reason: 'io' }),
      onLoad: (save) => {
        void restoreSaveFromScene(this, save, { preview: this.preview }).catch((error: unknown) => {
          console.warn('[palace] 读档失败', error);
        });
      },
      onRequestTitle: () => this.openExitConfirm(),
      onClose: () => {
        this.menuModal = null;
        if (this.player?.state.waiting && !this.typewriter.typing) this.scheduleAutoAdvance();
      },
    });
  }

  private openExitConfirm(): void {
    openCh01ExitConfirm(this.mvvm, {
      onTitle: () => {
        audioDirector.playClick();
        void enterModule(this, 'title');
      },
    });
  }
}
