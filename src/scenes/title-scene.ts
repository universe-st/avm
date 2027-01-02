import { buildSettings } from '../ui/settings-panel';
import { TOUCH, touchLayout } from '../theme/touch-layout';
import Phaser from 'phaser';
import { UIScene, currentUiScene, emitWidget, type ModalHandle } from '@phaser-mvvm/phaser';
import { Button as ButtonWidget, type ButtonOptions } from '@phaser-mvvm/widgets';
import {
  Button,
  Column,
  Image,
  Panel,
  Rect,
  Row,
  Spacer,
  Text,
} from '@phaser-mvvm/widgets/compose';
import { ref, watch } from '@phaser-mvvm/core';
import { usePreviewSettings, resolveReducedMotion, settings } from '../app/settings';
import { continueDestination, loadProgress, type ProgressV1 } from '../app/progress';
import { SCENE_KEYS } from '../app/scene-keys';
import { enterModule } from '../app/director';
import { applyCamera, getViewportPlan } from '../app/viewport';
import { audioDirector } from '../audio/audio-director';
import { bgmManager } from '../audio/bgm-manager';
import { LAYERS } from '../render/layers';
import { AVM_THEME } from '../theme/theme';
import { MOTION_TOKENS, cssColor, displayFontStyle, rgbaColor } from '../theme/avm-tokens';
import { TITLE_ART } from '../assets/keys';
import { addTitleBackdrop } from '../ui/title-backdrop';
import { addScrims } from '../ui/background';
import { addVignette } from '../ui/fx-kit';
import { cardHeader } from '../ui/card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from '../ui/modal-guard';
import { isStageLaunchContext } from '../dev/stage-types';
import { openLoadSlotsModal } from '../ui/save-slots';
import { SAVE_WRITE_MESSAGES, hasReadableSave } from '../app/save/save-store';
import { restoreSaveFromScene, saveRestoreErrorMessage } from '../app/save/load';
import { playClock } from '../app/play-time';
import {
  NEW_GAME_CONFIRM_COPY,
  TITLE_CONTINUE_LABEL,
  newGameConfirmBody,
  newGameNeedsConfirm,
  startNewGame,
  titleMenuLayout,
} from '../app/title-menu';

/** 标题三行（文案不动；只换字体 / 字号 / 颜色来源）。 */
const TITLE_KICKER = '此刻，潜入谁的梦？';
const TITLE_NAME = '刺客大战矿工';
const TITLE_EN = 'ASSASSINS  VS.  MINERS';
/** 徽记：正式 logo（title bundle）。资源 key 与 `addCoverImage(this, 'img.title.bg')` 同一写法。 */
const TITLE_LOGO_KEY = 'img.title.logo';
/** 徽记显示边长：512 源图按 1/4 缩（像素素材只按整数倍缩放）。 */
const TITLE_LOGO_SIZE = 128;
/** 按钮文字的像素字号（24 / 36 / 48 三档里的最小一档）。 */
const BUTTON_FONT_SIZE = 24;
// 桌面横窗经 FIT 后也可能只有约 0.5 CSS px / 设计单位。
const target = TOUCH ?? touchLayout(getViewportPlan());
const menuGap = Math.max(14, target.gap);
/**
 * 标题衬底（墨底渐隐带）的位置：上沿 62、高 262 → 实心段约 99–235，正好托住 y=100–228 的标题组。
 * 设计高随视口变，标题组始终贴顶，所以这张贴图不随设计高变。
 */
const TITLE_PLATE_TOP = 62;
const TITLE_PLATE_HEIGHT = 262;
const TITLE_PLATE_KEY = '__avm.title.plate';
/** 徽记柔光：压在标题墨带之上、Compose UI 之下；半径 200 设计 px 只照到徽记四周，不洗白右侧三行字。 */
const CREST_HALO_KEY = '__avm.title.halo';
const CREST_HALO_SIZE = 200;
/** 页脚左右两栏定宽：中间版权行因此真正居中（「测试」按钮与版本号宽度不同也不会偏）。 */
const FOOTER_SIDE_WIDTH = 110;

/** 标题页说明行：6×6 鎏金菱形 + 弱化正文，让「为什么这个键是灰的」读起来是提示而不是散字。 */
function hintLine(text: string): void {
  Row({ gap: 8, alignItems: 'center', justifyContent: 'center' }, () => {
    Rect({ width: 6, height: 6, color: AVM_THEME.colors.primary });
    Text(text, { size: 'xs', tone: 'muted' });
  });
}

/**
 * 像素字体按钮：Compose `Button` 每次重绘都会把标签重置成主题字体，
 * 这里在 `refreshAppearance()` 之后换回方舟像素 24（`displayFontStyle` 的三档之一）。
 *
 * 不改 vendor：只覆盖一个 protected 钩子。基类构造器会先调一次 `refreshAppearance()`
 * （那时标签还没建出来），所以要判空。颜色仍由基类按状态给（禁用灰 / 主按钮墨色）。
 */
class PixelButton extends ButtonWidget {
  protected override refreshAppearance(): void {
    super.refreshAppearance();
    const label: Phaser.GameObjects.Text | undefined = this.label;
    if (!label) return;
    const { fontFamily, fontSize } = displayFontStyle(BUTTON_FONT_SIZE, this.getText());
    // 只在真的变了的时候写：hover / press 的重绘不该每次都重烘文字纹理。
    if (label.style.fontFamily !== fontFamily || label.style.fontSize !== fontSize) {
      label.setStyle({ fontFamily, fontSize });
    }
    /**
     * 禁用态可读性：主题的 textDisabled（0x5b564c）在墨底上实测约 2.4:1，24px 像素字发灰发虚。
     * 标题页把它抬到 textMuted（0x9b9486，约 6:1），仍与启用键的宣纸白、实底主键拉开层级；
     * 只在禁用态改字色，启用态完全沿用主题。
     */
    if (!this.enabled) label.setColor(cssColor(AVM_THEME.colors.textMuted));
  }
}

/** 在当前 UI 作用域里建一个像素字体按钮（等价于 Compose 的 `Button(label, options)`）。 */
function pixelButton(label: string, options: ButtonOptions = {}): PixelButton {
  const scene = currentUiScene();
  const button = new PixelButton(scene, { minWidth: target.min, minHeight: target.min, ...options, text: label });
  scene.add.existing(button);
  emitWidget(button);
  return button;
}

export class TitleScene extends UIScene {
  /** 舞台预览启动的标题：继续游戏时要带 preview，避免写真实进度。 */
  private preview = false;
  private progress: ProgressV1 | null = null;
  /** 测试入口的清单模态（保持引用，方便随场景关闭一起释放）。 */
  private stageListModal: ModalHandle | null = null;
  /** 动态 import 进行中的单飞闩 + 场景轮次令牌（shutdown 后旧 Promise 不再弹窗）。 */
  private stageListOpening = false;
  private stageListToken = 0;
  /** 读档槽位弹窗。 */
  private loadModal: ModalHandle | null = null;
  /** 「新的游戏」确认弹窗。 */
  private newGameModal: ModalHandle | null = null;
  /** 存档/读档失败提示（写成功或重新操作时清空，绝不假装已保存）。 */
  private readonly storageNotice = ref('');
  /** 徽记金色柔光与呼吸 tween（reduced 下静态；切换动效设置时重建）。 */
  private titleHalo: Phaser.GameObjects.Image | null = null;
  private haloPulse: Phaser.Tweens.Tween | null = null;
  /** 入场分组：设置条 → 标题组 → 菜单 → 页脚，错峰淡入（reduced 下直接到位）。 */
  private entranceGroups: { node: { setAlpha(value: number): unknown }; delay: number }[] = [];

  constructor() {
    super(SCENE_KEYS.title);
  }

  init(data: unknown): void {
    this.preview = isStageLaunchContext(data) && data.preview === true;
    usePreviewSettings(this.preview);
    this.storageNotice.value = '';
  }

  override create(): void {
    applyCamera(this);
    this.progress = loadProgress();
    const dream = this.progress !== null && this.textures.exists(TITLE_ART.dream);
    const reduced = resolveReducedMotion();
    let backdrop = addTitleBackdrop(this, dream, reduced);
    addScrims(this, dream);
    this.addTitlePlate();
    addVignette(this, { alpha: 0.34, depth: LAYERS.background + 2 });

    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const refresh = () => {
      const next = resolveReducedMotion();
      if (backdrop.reduced === next) return;
      backdrop.destroy();
      backdrop = addTitleBackdrop(this, dream, next);
      this.addCrestHalo(next);
    };
    const unwatch = watch(() => settings.motion, refresh);
    media.addEventListener('change', refresh);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unwatch();
      media.removeEventListener('change', refresh);
      this.shutdown();
    });

    super.create();
    this.playEntrance(reduced);
    this.addCrestHalo(reduced);
    this.cameras.main.fadeIn(520, 5, 6, 10);

    audioDirector.attach(this);
    // 场景 → 曲子的映射在 bgm-manager.ts；BgmManager 自己处理首次手势前的补播。
    bgmManager.enterScene(this);

    const unlock = (): void => {
      audioDirector.unlock();
      bgmManager.unlock();
    };
    this.input.once('pointerdown', unlock);
    this.input.keyboard?.once('keydown', unlock);
  }

  shutdown(): void {
    this.stageListToken += 1;
    this.stageListOpening = false;
    if (this.stageListModal?.open === true) this.stageListModal.close();
    this.stageListModal = null;
    if (this.loadModal?.open === true) this.loadModal.close();
    this.loadModal = null;
    if (this.newGameModal?.open === true) this.newGameModal.close();
    this.newGameModal = null;
    this.clearCrestHalo();
    this.entranceGroups = [];
  }

  /** 错峰淡入：只动透明度（不改布局坐标，窗口尺寸变化时不会和重排打架）。 */
  private playEntrance(reduced: boolean): void {
    const groups = this.entranceGroups;
    this.entranceGroups = [];
    if (groups.length === 0) return;
    if (reduced) {
      for (const group of groups) group.node.setAlpha(1);
      return;
    }
    for (const group of groups) {
      group.node.setAlpha(0);
      this.tweens.add({
        targets: group.node,
        alpha: 1,
        duration: 360,
        delay: group.delay,
        ease: 'Sine.easeOut',
      });
    }
  }

  /** 找到 Compose 渲染出的 128px 徽记节点，取其世界中心（设计坐标）作为柔光锚点。 */
  private findLogoCenter(): { x: number; y: number } | null {
    let center: { x: number; y: number } | null = null;
    const visit = (node: unknown): void => {
      if (!node || typeof node !== 'object' || center !== null) return;
      const obj = node as {
        texture?: { key?: string };
        getBounds?: () => Phaser.Geom.Rectangle;
        list?: unknown[];
      };
      if (obj.texture?.key === TITLE_LOGO_KEY && typeof obj.getBounds === 'function') {
        const bounds = obj.getBounds();
        center = { x: bounds.centerX, y: bounds.centerY };
        return;
      }
      if (Array.isArray(obj.list)) for (const child of obj.list) visit(child);
    };
    visit(this.children.list.find((child) => (child as { depth?: number }).depth === 10000));
    return center;
  }

  /** 徽记金色柔光：ADD 径向渐变，呼吸 alpha/scale；reduced 下只保留静态光晕。 */
  private addCrestHalo(reduced: boolean): void {
    this.clearCrestHalo();
    const center = this.findLogoCenter();
    if (!center) return;
    if (!this.textures.exists(CREST_HALO_KEY)) {
      const texture = this.textures.createCanvas(CREST_HALO_KEY, 128, 128);
      if (texture) {
        const ctx = texture.context;
        const gradient = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
        gradient.addColorStop(0, rgbaColor(AVM_THEME.colors.primary, 0.5));
        gradient.addColorStop(0.55, rgbaColor(AVM_THEME.colors.primary, 0.16));
        gradient.addColorStop(1, rgbaColor(AVM_THEME.colors.primary, 0));
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 128, 128);
        texture.refresh();
      }
    }
    if (!this.textures.exists(CREST_HALO_KEY)) return;
    const halo = this.add
      .image(center.x, center.y, CREST_HALO_KEY)
      .setDisplaySize(CREST_HALO_SIZE, CREST_HALO_SIZE)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(LAYERS.background + 0.75)
      .setName('title-crest-halo')
      .setAlpha(reduced ? 0.72 : 0.5);
    this.titleHalo = halo;
    if (reduced) return;
    this.haloPulse = this.tweens.add({
      targets: halo,
      alpha: 0.95,
      scaleX: halo.scaleX * 1.08,
      scaleY: halo.scaleY * 1.08,
      duration: MOTION_TOKENS.breathAltMs,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private clearCrestHalo(): void {
    this.haloPulse?.stop();
    this.haloPulse = null;
    if (this.titleHalo) {
      this.tweens.killTweensOf(this.titleHalo);
      this.titleHalo.destroy();
      this.titleHalo = null;
    }
  }

  /**
   * 标题衬底：一条上下都渐隐的墨底带，托住标题组。
   *
   * 标题组在矿工头盔上沿，
   * 压低夜雾亮度，边缘渐隐所以读起来是「光晕」不是「色块」。
   * 静态贴图，reduced 与非 reduced 一致。
   *
   * depth = `LAYERS.background + 0.5`：夹在背景图 / 上下压暗（都在 background 这一档）之上、
   * 余烬（1）与暗角（2）之下——只压背景，不压 Compose UI。
   */
  private addTitlePlate(): Phaser.GameObjects.Image | null {
    const plan = getViewportPlan();
    const ink = AVM_THEME.colors.background;
    if (!this.textures.exists(TITLE_PLATE_KEY)) {
      const texture = this.textures.createCanvas(TITLE_PLATE_KEY, 8, 256);
      if (texture) {
        const ctx = texture.context;
        const gradient = ctx.createLinearGradient(0, 0, 0, 256);
        gradient.addColorStop(0, rgbaColor(ink, 0));
        gradient.addColorStop(0.14, rgbaColor(ink, 0.74));
        gradient.addColorStop(0.66, rgbaColor(ink, 0.74));
        gradient.addColorStop(1, rgbaColor(ink, 0));
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 8, 256);
        texture.refresh();
      }
    }
    if (!this.textures.exists(TITLE_PLATE_KEY)) return null;
    return this.add
      .image(0, TITLE_PLATE_TOP, TITLE_PLATE_KEY)
      .setOrigin(0, 0)
      .setDisplaySize(plan.designWidth, TITLE_PLATE_HEIGHT)
      .setDepth(LAYERS.background + 0.5);
  }

  protected content(): void {
    const progress = this.progress;
    const menu = titleMenuLayout(progress);
    const canLoad = hasReadableSave();
    // 颜色只取主题令牌：宣纸白 / 鎏金 / 墨底（描边用）。
    const paper = cssColor(AVM_THEME.colors.text);
    const gold = cssColor(AVM_THEME.colors.primary);
    const ink = cssColor(AVM_THEME.colors.background);

    Column(
      {
        width: 'fill',
        height: 'fill',
        padding: 30,
        gap: 0,
        alignItems: 'center',
      },
      () => {
        const topBar = Row({ width: 'fill', justifyContent: 'end', alignItems: 'center' }, () => {
          pixelButton('设 置', {
            variant: 'ghost',
            size: 'sm',
            onClick: () => {
              audioDirector.playClick();
              this.openSettings();
            },
          });
        });

        Spacer({ height: 14 });

        /**
         * 标题组：贴顶（y≈100–228），徽记在左、三行字在右。
         * 上移之后整组落在主视觉中心 4:5 安全区之上，夜雾由 `addTitlePlate()` 的墨底带压住。
         */
        const titleRow = Row({ gap: 18, alignItems: 'center', justifyContent: 'center' }, () => {
          Image({
            texture: TITLE_LOGO_KEY,
            width: TITLE_LOGO_SIZE,
            height: TITLE_LOGO_SIZE,
            fit: 'contain',
            label: '徽记',
          });
          Column({ gap: 6, alignItems: 'start' }, () => {
            Text(TITLE_KICKER, {
              size: 24,
              style: displayFontStyle(24, TITLE_KICKER, {
                color: paper,
                stroke: ink,
                strokeThickness: 3,
              }),
            });
            Text(TITLE_NAME, {
              size: 48,
              style: displayFontStyle(48, TITLE_NAME, {
                color: paper,
                stroke: ink,
                strokeThickness: 6,
              }),
            });
            Text(TITLE_EN, {
              size: 24,
              style: displayFontStyle(24, TITLE_EN, {
                color: gold,
                stroke: ink,
                strokeThickness: 3,
                letterSpacing: 2,
              }),
            });
          });
        });

        Spacer({ grow: 1 });

        // 主动作占满首行，其余三键等宽。两行提示始终在对应动作之下，留出周全的背影。
        const menuColumn = Column({ width: 600, gap: menuGap, alignItems: 'stretch' }, () => {
          const continueGame = (): void => {
            if (!progress) return;
            audioDirector.playClick();
            const destination = continueDestination(progress.checkpoint);
            if (!this.preview) playClock.begin();
            void enterModule(this, destination.module, {
              ...destination.data,
              ...(progress.kitchenRecap ? { kitchenRecap: progress.kitchenRecap } : {}),
              ...(this.preview ? { preview: true } : {}),
            });
          };
          const start = () => pixelButton(menu.startLabel, {
            name: 'title-start',
            variant: menu.startVariant,
            grow: 1,
            onClick: () => this.requestNewGame(progress, canLoad),
          });
          const resume = () => pixelButton(TITLE_CONTINUE_LABEL, {
            name: 'title-continue',
            variant: menu.continueVariant,
            disabled: menu.continueDisabled,
            grow: 1,
            onClick: continueGame,
          });
          const hasProgress = menu.main === 'continue';
          Row({ width: 'fill' }, hasProgress ? resume : start);
          if (menu.checkpointLabel !== null) {
            Text(menu.checkpointLabel, { size: 'xs', tone: 'muted', align: 'center' });
          }
          Row({ width: 'fill', gap: menuGap }, () => {
            if (hasProgress) start();
            else resume();
            pixelButton('读取存档', {
              name: 'title-load',
              variant: 'secondary',
              grow: 1,
              disabled: !canLoad,
              onClick: () => {
                audioDirector.playClick();
                this.openLoadSlots();
              },
            });
            pixelButton('制作名单', {
              name: 'title-credits',
              variant: 'secondary',
              grow: 1,
              onClick: () => {
                audioDirector.playClick();
                this.openCredits();
              },
            });
          });
          if (menu.showNoProgressHint || !canLoad) {
            // 提示成组：两条说明行紧贴（间距 6），不再按按钮间距 14 散开。
            Column({ width: 'fill', gap: 6, alignItems: 'center' }, () => {
              if (menu.showNoProgressHint) {
                hintLine('还没有进度：从「开始游戏」进入第一章');
              }
              if (!canLoad) {
                hintLine('还没有存档：在自由探索时点右上角菜单存档');
              }
            });
          }
          Text(() => this.storageNotice.value, {
            size: 'xs',
            tone: 'danger',
            align: 'center',
            wrap: true,
            visible: () => this.storageNotice.value !== '',
          });
        });

        Spacer({ height: menuGap });
        // 底部一行：左下角是测试入口（直接跳到任意章节/场景），右下角是版权。
        // 2026-12-20 邮件 264：测试入口只编进金手指版（__AVM_GOLDENFINGER__）；
        // 发布版连按钮、面板模块与舞台启动器都不进产物（构建期常量 + 动态 import 摇树）。
        // 版本号从左上角移到右下角，与版权同排成「元信息」；左右两栏定宽，版权始终居中。
        const footer = Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
          Column({ width: FOOTER_SIDE_WIDTH, alignItems: 'start' }, () => {
            if (__AVM_GOLDENFINGER__) {
              pixelButton('测试', {
                variant: 'ghost',
                size: 'sm',
                onClick: () => {
                  audioDirector.playClick();
                  this.openStageList();
                },
              });
            } else {
              // 发布版没有左下按钮：仍保留同宽占位（并保证两版页脚左栏结构一致）。
              Spacer({ width: 56 });
            }
          });
          Text('© 2026 Universest', { size: 18, tone: 'muted' });
          Column({ width: FOOTER_SIDE_WIDTH, alignItems: 'end' }, () => {
            Text(`v${__APP_VERSION__}`, { size: 18, tone: 'muted' });
          });
        });

        this.entranceGroups = [
          { node: topBar, delay: 0 },
          { node: titleRow, delay: 80 },
          { node: menuColumn, delay: 170 },
          { node: footer, delay: 250 },
        ];
      },
    );
  }

  protected override onBack(): boolean {
    // 设置/名单弹窗会先消费 back；到标题页就吞掉，避免 Cordova 在某些机型上
    // 把同一次返回再交给系统默认行为、直接退出应用。M1 会加「再按一次退出」确认。
    return true;
  }

  /**
   * 测试入口：列出舞台目录里的全部场景/CG/战斗，点一条直接跳过去。
   *
   * 清单来自 `STAGE_CATALOG`，新增场景只要登记舞台目录就会自动出现
   * （见 docs/STAGE-PREVIEW.md §11），不要在这里手写第二份列表。
   */
  private openStageList(): void {
    if (!__AVM_GOLDENFINGER__) return;
    // 动态 import 未完成时点「开始/继续」会切走场景；进行中再点「测试」也不能叠第二个窗。
    if (this.stageListOpening || this.stageListModal?.open === true) return;
    this.stageListOpening = true;
    const token = ++this.stageListToken;
    // 动态 import：发布版里这个分支被 define 成 `if (false)`，这两个模块不会进产物。
    void Promise.all([import('../ui/stage-list-modal'), import('../dev/stage-runner')])
      .then(([{ openStageListModal }, { launchStage }]) => {
        this.stageListOpening = false;
        if (token !== this.stageListToken || !this.scene.isActive()) return;
        const { modal } = openStageListModal(this.mvvm, {
          onPick: (stage) => {
            if (token !== this.stageListToken || !this.scene.isActive()) return;
            void launchStage(this.game, stage.id, { origin: 'hud' }).catch((error: unknown) => {
              console.warn('[title] 打开舞台失败', error);
            });
          },
        });
        this.stageListModal = modal;
      })
      .catch((error: unknown) => {
        this.stageListOpening = false;
        console.warn('[title] 加载测试入口失败', error);
      });
  }

  /**
   * 标题读档：选一个槽位 → 进存档对应的场景，带 `{ restore }` 数据。
   *
   * 路由在 `saveLoadRoute()`（纯函数、有单测）：存档只可能落在寝室/御膳房；
   * 预览态启动的标题保持 `preview`，那样读进来的会话也不会写进度。
   */
  private openLoadSlots(): void {
    this.loadModal = openLoadSlotsModal(this.mvvm, {
      title: '读取存档',
      onPick: (save) => {
        this.storageNotice.value = '';
        void restoreSaveFromScene(this, save, { preview: this.preview }).catch((error: unknown) => {
          // 加载/切场失败时 restoreSaveFromScene 已回滚周目；这里只负责吞掉 rejection，标题保持可再次读档。
          console.warn('[title] 读取存档失败', error);
          this.storageNotice.value = saveRestoreErrorMessage(error);
        });
      },
      onClose: () => {
        this.loadModal = null;
      },
    });
  }

  /**
   * 「开始游戏 / 新的游戏」的唯一入口。
   *
   * 首次没有正式进度：没有任何东西会被覆盖，直接开始（沿用 A03 之前的体验）；
   * 已有进度：先弹确认，明确当前周目会重置；手动槽能不能找回旧进度按实际情况说明。
   */
  private requestNewGame(progress: ProgressV1 | null, hasManualSave: boolean): void {
    audioDirector.playClick();
    if (!newGameNeedsConfirm(progress)) {
      this.beginNewGame();
      return;
    }
    this.openNewGameConfirm(hasManualSave);
  }

  /**
   * 真正开始新游戏：重置当前周目 → 进开幕。
   *
   * `startNewGame()` 自带预览护栏（`preview: true` 时既不写周目也不清检查点）；
   * 手动存档槽不在它的写入范围内。
   */
  private beginNewGame(): void {
    this.storageNotice.value = '';
    const result = startNewGame({ preview: this.preview });
    if (!result.ok) {
      console.warn('[title] 新游戏写入失败', result.reason);
      this.storageNotice.value = `无法开始新游戏：${SAVE_WRITE_MESSAGES[result.reason]}。旧进度未被改动，请重试。`;
      return;
    }
    if (!this.preview) playClock.begin({ playTimeMs: 0 });
    void enterModule(this, 'prologue', this.preview ? { preview: true } : undefined);
  }

  /**
   * 「新的游戏」确认卡。
   *
   * 取消 / 点空白 / 返回键只关卡片，**不碰任何存储**；只有「开始新的游戏」才走
   * `beginNewGame()`。卡片外壳与卡头复用 `card-kit` + `modal-guard`，不另造弹窗。
   */
  private openNewGameConfirm(hasManualSave: boolean): void {
    let modal: ModalHandle | null = null;
    modal = this.mvvm.modal.open(
      () => {
        Panel({ width: 600, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
          cardHeader(NEW_GAME_CONFIRM_COPY.title);
          Column({ width: 'fill', padding: [22, 30, 26, 30], gap: 16 }, () => {
            Text(NEW_GAME_CONFIRM_COPY.resetBody, { size: 'sm' });
            Text(newGameConfirmBody(hasManualSave), { size: 'xs', tone: 'muted' });
            Row({ width: 'fill', gap: menuGap, justifyContent: 'end' }, () => {
              Button(NEW_GAME_CONFIRM_COPY.cancel, {
                minHeight: target.min,
                name: 'title-new-game-cancel',
                variant: 'secondary',
                size: 'md',
                width: 160,
                onClick: () => {
                  audioDirector.playClick();
                  modal?.close();
                },
              });
              Button(NEW_GAME_CONFIRM_COPY.confirm, {
                minHeight: target.min,
                name: 'title-new-game-confirm',
                variant: 'primary',
                size: 'md',
                width: 220,
                onClick: () => {
                  audioDirector.playClick();
                  modal?.close();
                  this.beginNewGame();
                },
              });
            });
          });
        });
      },
      {
        ...MODAL_NO_AUTOFOCUS,
        transition: modalTransition(),
        dismissible: true,
        name: 'new-game-confirm',
        onClose: () => {
          this.newGameModal = null;
        },
      },
    );
    this.newGameModal = modal;
  }

  private openSettings(): void {
    let modal: ModalHandle | null = null;
    modal = this.mvvm.modal.open(
      () => {
        // 卡片件（参考实现 `src/ui/history-modal.ts`）：零内边距外壳 + 卡头（6px 压边 + 鎏金标题 + 2px 金线），
        // 正文块自己带内边距。入场 / 退场交给 `mvvm.modal.open()` 的转场，这里不手写 tween。
        Panel({ width: 600, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
          cardHeader('设置');
          Column({ width: 'fill', padding: [22, 30, 26, 30], gap: 18 }, () => {
            buildSettings(this.mvvm, this.preview, 'sound');
            Button('关闭', {
              variant: 'primary', size: 'md', width: 'fill',
              onClick: () => { audioDirector.playClick(); modal?.close(); },
            });
          });
        });
      },
      { ...MODAL_NO_AUTOFOCUS, transition: modalTransition(), dismissible: true },
    );
  }

  private openCredits(): void {
    let modal: ModalHandle | null = null;
    modal = this.mvvm.modal.open(
      () => {
        // 与设置窗同一套卡片件。
        Panel({ width: 600, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
          cardHeader('制作名单');
          Column({ width: 'fill', padding: [22, 30, 26, 30], gap: 16 }, () => {
            Text(
              '策划 / 程序：universe-st\n' +
                '美术：seedance 模型\n' +
                '代码：deepseek 模型\n' +
                '引擎：Phaser 4.2.1（Giedi）\n' +
                '字体：方舟像素字体（OFL）/ 思源黑体\n' +
                '音乐与音效：游戏素材大师生成',
              { size: 'sm', tone: 'muted' },
            );
            Row({ width: 'fill', justifyContent: 'end' }, () => {
              Button('关闭', {
                variant: 'primary',
                size: 'md',
                onClick: () => {
                  audioDirector.playClick();
                  modal?.close();
                },
              });
            });
          });
        });
      },
      { ...MODAL_NO_AUTOFOCUS, transition: modalTransition(), dismissible: true },
    );
  }
}
