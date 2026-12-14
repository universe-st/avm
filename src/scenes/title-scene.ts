import { openControlSettings } from '../ui/control-settings';
import { TOUCH } from '../theme/touch-layout';
import Phaser from 'phaser';
import { UIScene, currentUiScene, emitWidget, type ModalHandle } from '@phaser-mvvm/phaser';
import { Button as ButtonWidget, type ButtonOptions } from '@phaser-mvvm/widgets';
import {
  Button,
  Column,
  Divider,
  Image,
  Panel,
  Row,
  Slider,
  Spacer,
  Text,
} from '@phaser-mvvm/widgets/compose';
import { settings, resetSettings, resolveReducedMotion } from '../app/settings';
import { continueDestination, loadProgress, type ProgressV1 } from '../app/progress';
import { SCENE_KEYS } from '../app/scene-keys';
import { enterModule } from '../app/director';
import { applyCamera, getViewportPlan } from '../app/viewport';
import { audioDirector } from '../audio/audio-director';
import { bgmManager } from '../audio/bgm-manager';
import { LAYERS } from '../render/layers';
import { AVM_THEME } from '../theme/theme';
import { cssColor, displayFontStyle, rgbaColor } from '../theme/avm-tokens';
import { addCoverImage, addScrims } from '../ui/background';
import { addEmbers, addVignette } from '../ui/fx-kit';
import { cardHeader } from '../ui/card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from '../ui/modal-guard';
import { isStageLaunchContext } from '../dev/stage-types';
import { launchStage } from '../dev/stage-runner';
import { openStageListModal } from '../ui/stage-list-modal';
import { openLoadSlotsModal } from '../ui/save-slots';
import { hasReadableSave } from '../app/save/save-store';
import { saveLoadRoute } from '../app/save/restore-plan';
import { adoptRunState } from '../app/run-store';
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
/**
 * 标题衬底（墨底渐隐带）的位置：上沿 62、高 262 → 实心段约 99–235，正好托住 y=100–228 的标题组。
 * 设计高随视口变，标题组始终贴顶，所以这张贴图不随设计高变。
 */
const TITLE_PLATE_TOP = 62;
const TITLE_PLATE_HEIGHT = 262;
const TITLE_PLATE_KEY = '__avm.title.plate';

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
  }
}

/** 在当前 UI 作用域里建一个像素字体按钮（等价于 Compose 的 `Button(label, options)`）。 */
function pixelButton(label: string, options: ButtonOptions = {}): PixelButton {
  const scene = currentUiScene();
  const button = new PixelButton(scene, { minWidth: TOUCH?.min ?? 0, ...options, text: label });
  scene.add.existing(button);
  emitWidget(button);
  return button;
}

export class TitleScene extends UIScene {
  private fx: Phaser.GameObjects.GameObject[] = [];
  /** 舞台预览启动的标题：继续游戏时要带 preview，避免写真实进度。 */
  private preview = false;
  /** 测试入口的清单模态（保持引用，方便随场景关闭一起释放）。 */
  private stageListModal: ModalHandle | null = null;
  /** 读档槽位弹窗。 */
  private loadModal: ModalHandle | null = null;
  /** 「新的游戏」确认弹窗。 */
  private newGameModal: ModalHandle | null = null;

  constructor() {
    super(SCENE_KEYS.title);
  }

  init(data: unknown): void {
    this.preview = isStageLaunchContext(data) && data.preview === true;
  }

  override create(): void {
    applyCamera(this);
    const cover = addCoverImage(this, 'img.title.bg');
    addScrims(this);
    const plan = getViewportPlan();
    const reduced = resolveReducedMotion();

    // 主视觉轻微推近（Ken Burns）+ 下半区余烬：标题页不再是一张死图。
    if (cover && !reduced) {
      const base = cover.scale;
      this.tweens.add({
        targets: cover,
        scale: base * 1.025,
        duration: 14000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
    const plate = this.addTitlePlate();
    this.fx.push(
      ...(plate ? [plate] : []),
      addEmbers(this, {
        x: 40,
        y: plan.designHeight * 0.45,
        width: plan.designWidth - 80,
        height: plan.designHeight * 0.4,
        count: 16,
        seed: 7,
        color: AVM_THEME.colors.primary,
        reduced,
        depth: 1,
      }),
      addVignette(this, { alpha: 0.34, depth: 2 }),
    );

    super.create();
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
    for (const object of this.fx) object.destroy();
    this.fx = [];
    if (this.stageListModal?.open === true) this.stageListModal.close();
    this.stageListModal = null;
    if (this.loadModal?.open === true) this.loadModal.close();
    this.loadModal = null;
    if (this.newGameModal?.open === true) this.newGameModal.close();
    this.newGameModal = null;
  }

  /**
   * 标题衬底：一条上下都渐隐的墨底带，托住标题组。
   *
   * 标题组上移之后仍然落在星座线稿那一段（主视觉中心 4:5 安全区在它下面），
   * 线稿直接从字缝里穿过去会花；这条带把线稿压下去，边缘渐隐所以读起来是「光晕」不是「色块」。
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
    const progress = loadProgress();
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
        Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
          Text(`v${__APP_VERSION__}`, { size: 18, tone: 'muted' });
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
         * 上移之后整组落在主视觉中心 4:5 安全区之上，星座线稿由 `addTitlePlate()` 的墨底带压住。
         */
        Row({ gap: 18, alignItems: 'center', justifyContent: 'center' }, () => {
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

        /**
         * 四个按钮压成一列同族（主按钮鎏金 + 三个 secondary），贴底排。
         * 说明文字只在需要时出现：无进度的提示、有进度的检查点、无存档的提示；
         * 有进度 / 有存档时按钮列本身不再多挂说明，少盖住下半屏的矿工腿与学生背影。
         */
        Column({ width: 380, gap: TOUCH?.gap ?? 10, alignItems: 'stretch' }, () => {
          /**
           * 有正式进度时，主按钮是「继续游戏」，「开始游戏」降为「新的游戏」；
           * 无进度时维持旧版：主按钮「开始游戏」+ 禁用的「继续游戏」。
           * 布局只读纯函数 `titleMenuLayout()`，不要在场景里另写一份 if。
           */
          const continueGame = (): void => {
            if (!progress) return;
            audioDirector.playClick();
            const destination = continueDestination(progress.checkpoint);
            void enterModule(this, destination.module, {
              ...destination.data,
              ...(this.preview ? { preview: true } : {}),
            });
          };
          if (menu.main === 'continue') {
            pixelButton(TITLE_CONTINUE_LABEL, {
              name: 'title-continue',
              variant: menu.continueVariant,
              size: 'md',
              onClick: continueGame,
            });
            if (menu.checkpointLabel !== null) {
              Text(menu.checkpointLabel, {
                size: 'xs',
                tone: 'muted',
                align: 'center',
              });
            }
            pixelButton(menu.startLabel, {
              name: 'title-start',
              variant: menu.startVariant,
              size: 'md',
              onClick: () => this.requestNewGame(progress, canLoad),
            });
          } else {
            pixelButton(menu.startLabel, {
              name: 'title-start',
              variant: menu.startVariant,
              size: 'md',
              onClick: () => this.requestNewGame(progress, canLoad),
            });
            pixelButton(TITLE_CONTINUE_LABEL, {
              name: 'title-continue',
              variant: menu.continueVariant,
              size: 'md',
              disabled: menu.continueDisabled,
              onClick: continueGame,
            });
          }
          if (menu.showNoProgressHint) {
            Text('还没有进度：从「开始游戏」进入第一章', {
              size: 'xs',
              tone: 'muted',
              align: 'center',
            });
          }
          // 正式存档的入口：和「继续游戏」并列，闭合「存档 → 退出 → 读档」这条路。
          pixelButton('读取存档', {
            name: 'title-load',
            variant: 'secondary',
            size: 'md',
            disabled: !canLoad,
            onClick: () => {
              audioDirector.playClick();
              this.openLoadSlots();
            },
          });
          if (!canLoad) {
            Text('还没有存档：在自由探索时点右上角菜单存档', {
              size: 'xs',
              tone: 'muted',
              align: 'center',
            });
          }
          pixelButton('制作名单', {
            name: 'title-credits',
            variant: 'secondary',
            size: 'md',
            onClick: () => {
              audioDirector.playClick();
              this.openCredits();
            },
          });
        });

        Spacer({ height: 14 });
        // 底部一行：左下角是测试入口（直接跳到任意章节/场景），右下角是版权。
        Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
          pixelButton('测试', {
            variant: 'ghost',
            size: 'sm',
            onClick: () => {
              audioDirector.playClick();
              this.openStageList();
            },
          });
          Text('© 2026 Universest', { size: 18, tone: 'muted' });
          Spacer({ width: 56 });
        });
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
    const { modal } = openStageListModal(this.mvvm, {
      onPick: (stage) => {
        void launchStage(this.game, stage.id, { origin: 'hud' }).catch((error: unknown) => {
          console.warn('[title] 打开舞台失败', error);
        });
      },
    });
    this.stageListModal = modal;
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
        const route = saveLoadRoute(save);
        if (!route) {
          console.warn(`[title] 存档模块不可读档：${String(save.module)}`);
          return;
        }
        adoptRunState(save.run, { preview: this.preview });
        void enterModule(this, route.module, {
          ...route.data,
          ...(this.preview ? { preview: true } : {}),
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
    startNewGame({ preview: this.preview });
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
            Row({ width: 'fill', gap: 12, justifyContent: 'end' }, () => {
              Button(NEW_GAME_CONFIRM_COPY.cancel, {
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
            Text(() => `音乐音量  ${Math.round(settings.bgm * 100)}%`, {
              size: 'sm',
              tone: 'muted',
            });
            Slider({
              value: settings.bgm * 100,
              min: 0,
              max: 100,
              step: 1,
              width: 520,
              trackThickness: 4,
              knobRadius: 8,
              onValueChange: (value) => bgmManager.setBgmVolume(value / 100),
            });

            Text(() => `音效音量  ${Math.round(settings.sfx * 100)}%`, {
              size: 'sm',
              tone: 'muted',
            });
            Slider({
              value: settings.sfx * 100,
              min: 0,
              max: 100,
              step: 1,
              width: 520,
              trackThickness: 4,
              knobRadius: 8,
              onValueChange: (value) => audioDirector.setSfxVolume(value / 100),
            });

            Row({ width: 'fill', gap: TOUCH?.gap ?? 10, alignItems: 'center' }, () => {
              Button(() => (settings.muted ? '声音：关' : '声音：开'), {
                variant: 'secondary',
                size: 'md',
                onClick: () => {
                  audioDirector.playClick();
                  bgmManager.setMuted(!settings.muted);
                },
              });
              Button('恢复默认', {
                variant: 'ghost',
                size: 'md',
                onClick: () => {
                  audioDirector.playClick();
                  resetSettings(this.preview);
                  bgmManager.setBgmVolume(settings.bgm);
                  audioDirector.setSfxVolume(settings.sfx);
                  bgmManager.syncVolume();
                },
              });
            });

            Divider({});
            Text('文字速度', { size: 'sm', tone: 'muted' });
            Row({ width: 'fill', gap: TOUCH?.gap ?? 8, alignItems: 'center' }, () => {
              const speeds = [
                ['slow', '慢'],
                ['normal', '正常'],
                ['fast', '快'],
                ['instant', '瞬间'],
              ] as const;
              for (const [value, label] of speeds) {
                Button(() => (settings.textSpeed === value ? `● ${label}` : label), {
                  variant: 'ghost',
                  size: 'md',
                  width: 120,
                  onClick: () => {
                    audioDirector.playClick();
                    settings.textSpeed = value;
                  },
                });
              }
            });

            Row({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
              Text('自动播放', { size: 'sm', tone: 'muted' });
              Button(() => (settings.autoAdvance ? '开' : '关'), {
                variant: 'ghost',
                size: 'md',
                width: 120,
                onClick: () => {
                  audioDirector.playClick();
                  settings.autoAdvance = !settings.autoAdvance;
                },
              });
            });

            Text('动效', { size: 'sm', tone: 'muted' });
            Row({ width: 'fill', gap: TOUCH?.gap ?? 8, alignItems: 'center' }, () => {
              const motions = [
                ['system', '跟随系统'],
                ['reduced', '减弱'],
                ['full', '完整'],
              ] as const;
              for (const [value, label] of motions) {
                Button(() => (settings.motion === value ? `● ${label}` : label), {
                  variant: 'ghost',
                  size: 'md',
                  width: 150,
                  onClick: () => {
                    audioDirector.playClick();
                    settings.motion = value;
                  },
                });
              }
            });
            Text('动效设置在下一次进入场景时生效', { size: 'xs', tone: 'muted' });

            Divider({});
            Row({ width: 'fill', justifyContent: 'space-between' }, () => {
              Button('操作设置', {
                size: 'md', variant: 'secondary', onClick: () => {
                  audioDirector.playClick();
                  openControlSettings(this.mvvm, this.preview);
                },
              });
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
