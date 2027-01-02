import { StoryControls } from '../ui/story-controls';
import Phaser from 'phaser';
import { SCENE_KEYS } from '../app/scene-keys';
import { ref } from '@phaser-mvvm/core';
import { UIScene } from '@phaser-mvvm/phaser';
import { TOUCH } from '../theme/touch-layout';
import { Button, Column, Row } from '@phaser-mvvm/widgets/compose';
import { enterModule } from '../app/director';
import { applyCamera, getViewportPlan } from '../app/viewport';
import { audioDirector } from '../audio/audio-director';
import { isPointerOnUiControl } from '../ui/ui-pointer-guard';
import { routeUiAdvanceKey } from '../ui/ui-key-guard';
import { bgmManager } from '../audio/bgm-manager';
import { resolveReducedMotion, settings, textSpeedFactor } from '../app/settings';
import { SCREEN_LAYERS } from '../render/layers';
import { MOTION_TOKENS, cssColor } from '../theme/avm-tokens';
import {
  PROLOGUE_CUES,
  TYPE_MS,
  cueText,
  type PrologueCue,
} from '../story/prologue';
import { ProloguePlayer, type PrologueEvent } from '../story/prologue-player';
import { CH01_END_CARD } from '../story/ch01-dorm';
import {
  CinematicBackdrop,
  INK,
  MeteorSweep,
  PAPER,
  GOLD,
  SparkField,
  TitleCard,
  WarOverlay,
  addCinematicScrim,
  addLetterbox,
  addStaticStarfield,
  addTextBacking,
  flashScreen,
  makeSceneText,
  shakeScreen,
} from '../ui/cinematic';

/** 主文字默认字号：38 → 42。`cue.size` 显式给的长句（`src/story/prologue.ts`）照旧，不动剧情数据。 */
const MAIN_TEXT_SIZE = 42;
/** 「点击继续」字号：24 → 28。 */
const HINT_SIZE = 28;
/** 主文字衬底带：设计高的 0.60–0.87，文字在带子中线（0.735）上垂直居中。 */
const TEXT_BAND_TOP = 0.6;
const TEXT_BAND_BOTTOM = 0.87;
const TEXT_CENTER = 0.735;
/** 上下遮幅（设计 px）：上遮幅托住右上角两个图标按钮，下遮幅装「点击继续」。 */
const LETTERBOX_TOP = 84;
const LETTERBOX_BOTTOM = 72;
/** 日期卡整块（金线 → 副标题）的一半高度：让整块落在衬底带中线上。 */
const CARD_BLOCK_HALF = 92;

/**
 * 开幕剧情。
 *
 * 原生 Phaser 层负责画面/文字/光效；UIScene 只挂右上角两个图标按钮：自动播放开关与跳过。
 * 时间线在 `ProloguePlayer` 里，场景每帧把 delta 喂进去。
 *
 * 默认手动：逐字打字时给每个字配一声提示音，打完一句停住，等玩家点一下再继续；
 * 右上角「自动」可以切回按 holdMs 自动播放（最后一张日期卡仍然等点击）。
 */
export class PrologueScene extends UIScene {
  private player: ProloguePlayer | null = null;
  private backdrop: CinematicBackdrop | null = null;
  private sparks: SparkField | null = null;
  private meteor: MeteorSweep | null = null;
  private war: WarOverlay | null = null;
  private card: TitleCard | null = null;
  private mainText: Phaser.GameObjects.Text | null = null;
  private hint: Phaser.GameObjects.Text | null = null;
  /** 主文字衬底带 + 上下遮幅（屏幕层，shutdown 时 destroy）。 */
  private backing: Phaser.GameObjects.Image | null = null;
  private letterbox: Phaser.GameObjects.Container | null = null;
  /** 衬底带中线（设计 y）：主文字与日期卡都按它垂直居中。 */
  private textCenterY = 0;
  private startTimer: Phaser.Time.TimerEvent | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  /** 「点击继续」当前是否显示着（reduced 下没有 tween，要靠它避免每帧重设）。 */
  private hintShown = false;
  private cueImageKey: string | null = null;
  private currentCueIndex = -1;
  private lastTypedCount = 0;
  private autoIcon: Phaser.GameObjects.Image | null = null;
  private started = false;
  private leaving = false;
  private readonly autoMode = ref(false);
  /**
   * 系统 `prefers-reduced-motion` 与游戏内「动效：减弱」的合成结果。
   * 每次读取：场景实例在游戏启动时就创建，设置面板里后来改为「减弱」也必须立刻生效。
   */
  private get reduced(): boolean {
    return resolveReducedMotion();
  }

  constructor() {
    super(SCENE_KEYS.prologue);
  }

  private readonly story = new StoryControls();
  private preview = false;

  init(data?: { preview?: boolean }): void {
    this.preview = data?.preview === true;
  }

  override create(): void {
    this.story.begin(this.sys.settings.key, PROLOGUE_CUES, this.preview);
    this.resetState();
    applyCamera(this);

    const plan = getViewportPlan();
    const { designWidth: w, designHeight: h } = plan;

    addStaticStarfield(this);
    this.backdrop = new CinematicBackdrop(this, this.reduced);
    addCinematicScrim(this);
    this.sparks = new SparkField(this, {
      depth: 6,
      alpha: 0.42,
      reduced: this.reduced,
    });
    this.meteor = new MeteorSweep(this, this.reduced);
    // 减弱动效：WarOverlay 只保留静态点亮的电子眼；TitleCard 只淡入、不展开金线 / 不上浮。
    this.war = new WarOverlay(this, this.reduced);

    /**
     * 底部渐隐衬底 + 上下遮幅（2026-12-12 美化）。
     *
     * 衬底带只盖文字那一段（0.60h–0.87h），带子下面照常透出画面——夜空那张的城市剪影不再被整屏压黑吃掉；
     * 白字坐在带子里，亮色校园图上照样可读。遮幅是屏幕层 `SCREEN_LAYERS.letterbox`，
     * 文字 / 日期卡 / 「点击继续」抬到 `SCREEN_LAYERS.stamp`（遮幅之上）。
     */
    this.textCenterY = h * TEXT_CENTER;
    this.backing = addTextBacking(this, { top: h * TEXT_BAND_TOP, bottom: h * TEXT_BAND_BOTTOM });
    this.letterbox = addLetterbox(this, { top: LETTERBOX_TOP, bottom: LETTERBOX_BOTTOM });
    this.card = new TitleCard(this, {
      depth: SCREEN_LAYERS.stamp,
      // 副标题取剧情真值里的章节名（不新造文案）；要换文案只改 `src/story/ch01-dorm.ts` 的 kicker。
      subtitle: CH01_END_CARD.kicker,
      y: this.textCenterY - CARD_BLOCK_HALF,
      reduced: this.reduced,
    });

    this.mainText = makeSceneText(this, w / 2, this.textCenterY, '', {
      size: MAIN_TEXT_SIZE,
      color: PAPER,
      originX: 0.5,
      originY: 0,
      fixedWidth: 640,
      fixedHeight: 260,
      depth: SCREEN_LAYERS.stamp,
      alpha: 0,
    });
    // 「点击继续」坐在下遮幅里：28px、保留呼吸（reduced 下静态）。
    this.hint = makeSceneText(this, w / 2, h - LETTERBOX_BOTTOM / 2, '', {
      size: HINT_SIZE,
      color: GOLD,
      depth: SCREEN_LAYERS.stamp,
      alpha: 0,
    });

    super.create();
    audioDirector.attach(this);
    bgmManager.enterScene(this);
    this.cameras.main.fadeIn(this.reduced ? 220 : 600, 5, 6, 10);

    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.keyboard?.on('keydown-SPACE', this.onAdvanceKey, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);

    this.startTimer = this.time.delayedCall(420, () => {
      this.startTimer = null;
      if (this.leaving) return;
      this.startSequence();
    });
  }

  override update(_time: number, delta: number): void {
    const clamped = Math.min(100, Math.max(0, delta));
    this.sparks?.update(clamped);
    if (!this.started || this.leaving) return;
    if (!this.player) return;
    if (this.story.blocked) return;
    if (this.player.state.phase === 'awaiting-continue') this.story.fast.value = false;
    else if (this.story.due(clamped)) this.advance();
    this.handleEvents(this.player.tick(clamped));
    this.syncHint();
  }

  protected content(): void {
    Column({ width: 'fill', height: 'fill', padding: 24 }, () => {
      Row({ width: 'fill', gap: TOUCH?.gap ?? 10, justifyContent: 'end', alignItems: 'center' }, () => {
        // 图标按钮：可见文字为空，读屏名与选中状态由 label/toggle 提供。
        this.autoIcon = this.add
          .image(0, 0, 'img.ui.icon.auto')
          .setOrigin(0, 0)
          .setDisplaySize(28, 28)
          .setTint(PAPER);
        // 两个 28px 白图标都带底衬（secondary：墨色面 + 描边），亮色画面上也看得清；
        // 自动播放开启时换成鎏金底、图标转墨色。
        Button('', {
          icon: this.autoIcon,
          label: '自动播放',
          variant: () => (this.autoMode.value ? 'primary' : 'secondary'),
          size: 'sm',
          width: Math.max(56, TOUCH?.min ?? 0),
          toggle: true,
          value: this.autoMode,
          onValueChange: (next) => this.applyAutoMode(next),
        });

        Button(() => this.story.fast.value ? '暂停' : '快进', {
          size: 'sm', width: 100, visible: () => this.story.read.value,
          variant: () => this.story.fast.value ? 'primary' : 'secondary',
          onClick: () => this.story.toggle(),
        });
        const skipIcon = this.add
          .image(0, 0, 'img.ui.icon.skip')
          .setOrigin(0, 0)
          .setDisplaySize(28, 28)
          .setTint(PAPER);
        this.story.skipButton = Button('', {
          icon: skipIcon,
          label: '跳过剧情',
          variant: 'secondary',
          size: 'sm',
          width: Math.max(56, TOUCH?.min ?? 0),
          onClick: () => this.story.request(this.mvvm, () => this.skip()),
        });
      });
    });
  }

  protected override onBack(): boolean {
    if (this.leaving) return true;
    this.finish('title');
    return true;
  }

  private resetState(): void {
    this.player = null;
    this.backdrop = null;
    this.sparks = null;
    this.meteor = null;
    this.war = null;
    this.card = null;
    this.mainText = null;
    this.hint = null;
    this.backing = null;
    this.letterbox = null;
    this.textCenterY = 0;
    this.startTimer = null;
    this.hintTween = null;
    this.hintShown = false;
    this.cueImageKey = null;
    this.currentCueIndex = -1;
    this.lastTypedCount = 0;
    this.autoIcon = null;
    this.autoMode.value = false;
    this.started = false;
    this.leaving = false;
  }

  private startSequence(): void {
    this.player = new ProloguePlayer(PROLOGUE_CUES, {
      auto: this.autoMode.value,
      // 设置里的文字速度同样作用于开幕：instant 用 1ms 近似整句直出。
      typeMs: Math.max(1, Math.round(TYPE_MS * textSpeedFactor(settings.textSpeed))),
    });
    this.started = true;
    this.handleEvents(this.player.start());
  }

  private handleEvents(events: readonly PrologueEvent[]): void {
    for (const event of events) {
      if (this.leaving) return;
      switch (event.type) {
        case 'enter':
          this.enterCue(event.cueIndex);
          break;
        case 'type':
          this.typeCue(event);
          break;
        case 'leave':
          this.leaveCue();
          break;
        case 'await-continue':
          this.showContinue();
          break;
        case 'complete':
          this.story.complete();
          this.finish('ch01Opening');
          break;
      }
    }
    this.syncHint();
  }

  private enterCue(index: number): void {
    const cue = this.player?.cue;
    if (!cue) return;

    const firstCue = this.currentCueIndex < 0;
    const imageChanged = this.cueImageKey !== cue.image;
    this.currentCueIndex = index;
    this.cueImageKey = cue.image;
    this.lastTypedCount = 0;

    if (imageChanged) {
      this.backdrop?.show(cue.image, this.reduced ? 220 : 900);
      if (!firstCue) {
        flashScreen(this, { reduced: this.reduced, alpha: 0.34, duration: 440 });
        if (cue.image === 'img.prologue.disaster') shakeScreen(this, this.reduced);
      }
    }

    if (cue.image === 'img.prologue.war') {
      this.war?.start();
    } else {
      this.war?.stop();
    }

    if (cue.kind === 'card') {
      this.hideMainText(0);
      this.card?.show(cue.lines);
      this.hideContinue();
      return;
    }

    this.card?.hide();
    this.hideContinue();
    this.configureMainText(cue);
    this.fadeIn(this.mainText, 420);

    if (cue.meteor) {
      this.meteor?.play();
    }
  }

  private typeCue(event: Extract<PrologueEvent, { type: 'type' }>): void {
    const cue = this.player?.cue;
    if (!cue || cue.kind === 'card') return;
    const text = event.done ? cueText(cue) : event.text;
    if (this.mainText && this.mainText.text !== text) {
      this.mainText.setText(text);
    }
    this.blipFor(event.typedCount);
  }

  /**
   * 逐字提示音：每冒出一个字响一声。
   *
   * 点击「补全整句」时 typedCount 会一次跳很多字，跳过配声，免得变成一串爆音；
   * 自然打完最后一个字仍然响一下（一次只跳 1–2 个字）。
   */
  private blipFor(typedCount: number): void {
    const gained = typedCount - this.lastTypedCount;
    if (gained > 0 && gained <= 2) audioDirector.playTypeBlip();
    this.lastTypedCount = typedCount;
  }

  private leaveCue(): void {
    const cue: PrologueCue | undefined = this.player?.cue;
    if (cue?.kind === 'card') {
      this.card?.hide();
    } else {
      this.hideMainText(260);
    }
    this.war?.stop();

    if (this.meteor) {
      this.meteor.destroy();
      this.meteor = null;
    }
  }

  private configureMainText(cue: PrologueCue): void {
    const text = this.mainText;
    if (!text) return;
    const size = cue.size ?? MAIN_TEXT_SIZE;
    text.setFontSize(size);
    text.setColor(cssColor(cue.tone === 'gold' ? GOLD : PAPER));
    // 整句在衬底带中线上垂直居中：行数与字号都是 cue 的常量，逐字过程不跳版。
    const lineSpacing = Math.round(size * 0.32);
    const blockHeight = cue.lines.length * size + Math.max(0, cue.lines.length - 1) * lineSpacing;
    text.setY(this.textCenterY - blockHeight / 2);
    text.setText('');
    text.setAlpha(0);
  }

  private hideMainText(duration: number): void {
    if (!this.mainText) return;
    this.tweens.add({
      targets: this.mainText,
      alpha: 0,
      duration: this.reduced ? Math.min(160, duration) : duration,
      ease: 'Sine.easeInOut',
    });
  }

  private fadeIn(target: Phaser.GameObjects.Text | null, duration: number): void {
    if (!target) return;
    this.tweens.add({
      targets: target,
      alpha: 1,
      duration: this.reduced ? Math.min(180, duration) : duration,
      ease: 'Sine.easeOut',
    });
  }

  /** 等玩家点击时显示呼吸提示；自动模式与打字过程中藏起来。 */
  private syncHint(): void {
    const phase = this.player?.state.phase;
    if (phase === 'waiting' || phase === 'awaiting-continue') this.showContinue();
    else this.hideContinue();
  }

  private showContinue(): void {
    const text = this.hint;
    if (!text || this.hintTween || this.hintShown) return;
    this.hintShown = true;
    text.setText('点击继续');
    if (this.reduced) {
      // reduced：保留提示（信息层），去掉呼吸。
      text.setAlpha(0.9);
      return;
    }
    text.setAlpha(0.65);
    this.hintTween = this.tweens.add({
      targets: text,
      alpha: 1,
      duration: MOTION_TOKENS.breathMs,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private hideContinue(): void {
    if (!this.hintShown && !this.hintTween) return;
    this.hintShown = false;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hint?.setAlpha(0);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.leaving || !this.started) return;
    // 右上角「自动 / 跳过」与任意 Compose 弹窗：按布局树命中，点按钮不推进剧情。
    if (isPointerOnUiControl(this, pointer)) return;
    this.advance();
  }

  private onAdvanceKey(event: KeyboardEvent): void {
    if (this.leaving || !this.started) return;
    // Space 与 MVVM 焦点激活共用同一个原生事件：有焦点控件/模态时交给 MVVM，否则由场景推进并消费。
    routeUiAdvanceKey(this.mvvm, event, () => this.advance(), {
      blocked: () => this.story.blocked,
    });
  }

  private advance(): void {
    if (!this.player || this.leaving || this.story.blocked) return;
    this.handleEvents(this.player.requestAdvance());
    this.syncHint();
  }

  /** 右上角「自动」：切换自动/手动，当前这句按新节奏继续。 */
  private applyAutoMode(next: boolean): void {
    if (this.leaving) return;
    audioDirector.playClick();
    this.story.fast.value = false;
    this.player?.setAuto(next);
    this.syncAutoIcon(next);
    this.syncHint();
  }

  /** 自动开启时按钮是鎏金底，图标要换成墨色才看得清。 */
  private syncAutoIcon(auto: boolean): void {
    this.autoIcon?.setTint(auto ? INK : PAPER);
  }

  private skip(): void {
    if (this.leaving) return;
    audioDirector.playClick();
    this.finish('ch01Opening');
  }

  private finish(destination: 'title' | 'ch01Opening'): void {
    if (this.leaving) return;
    this.leaving = true;
    this.started = false;
    this.hideContinue();
    this.war?.stop();
    this.startTimer?.remove();
    this.startTimer = null;
    this.cameras.main.fadeOut(this.reduced ? 220 : 480, 5, 6, 10);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      void enterModule(this, destination, destination === 'ch01Opening' && this.preview ? { preview: true } : undefined);
    });
  }

  private onShutdown(): void {
    this.story.reset();
    this.input.off('pointerdown', this.onPointerDown, this);
    this.input.keyboard?.off('keydown-SPACE', this.onAdvanceKey, this);
    this.startTimer?.remove();
    this.startTimer = null;
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintShown = false;
    this.war?.stop();
    this.letterbox?.destroy(true);
    this.letterbox = null;
    this.backing?.destroy();
    this.backing = null;
    this.autoIcon = null;
    this.player = null;
    this.started = false;
    this.leaving = false;
  }
}
