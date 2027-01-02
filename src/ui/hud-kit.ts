import { TRACK_SKY } from '../theme/track-colors';
import { decorateDialogue } from './dialogue-ornament';
import { dialogueLayout } from '../story/dialogue';
import Phaser from 'phaser';
import {
  Branch,
  Button,
  Column,
  Panel,
  Rect,
  Row,
  Text,
} from '@phaser-mvvm/widgets/compose';
import { currentUiScene } from '@phaser-mvvm/phaser';
import { ref, type Ref } from '@phaser-mvvm/core';
import type { Widget } from '@phaser-mvvm/phaser';
import type { Label } from '@phaser-mvvm/widgets';
import type { SpeakerTone } from '../story/dialogue';
import { resolveReducedMotion, settings } from '../app/settings';
import { getViewportPlan } from '../app/viewport';
import { LAYERS } from '../render/layers';
import { AVM_THEME } from '../theme/theme';
import { TOUCH } from '../theme/touch-layout';
import { TOUCH_ACTION_STRIP } from './ui-pointer-guard';
import {
  HEADER_SCRIM_BLEED,
  HEADER_SCRIM_HEIGHT,
  HEADER_SCRIM_STOPS,
  HEADER_MASK_HEIGHT,
} from './hud-scrim-plan';
import {
  CARD_TOKENS,
  MOTION_TOKENS,
  cssColor,
  displayFontStyle,
  rgbaColor,
} from '../theme/avm-tokens';

/**
 * 全项目统一的阶段 HUD（探索 / 过场 / 战斗共用）。
 *
 * 只负责排版与绑定，不读剧情、不碰原生世界；所有动作由场景回调。
 * 之前三套 HUD 的面板宽、说话人字号、旁白颜色、按钮位置各写各的，这里收成一套。
 */

/** 旁白文字色：天蓝（语义色板里没有蓝，只在这一处用显式颜色）。 */
export const NARRATION_COLOR = '#87ceeb';

/**
 * 系统提示行（教程/规则说明）的黄色。
 *
 * 取主题金色系里最亮的一档 `colors.focusRing`（#f0d79a）：深色对话面板（`surface` #10131c）
 * 上对比度约 13:1，390 宽下仍是「一眼看到的黄字」，又不会像纯 #ffff00 那样刺眼/显廉价。
 * 2026-12-03 邮件 uid=233 的「现实中获取的食物……」那一行用它（`SpeakerTone: 'system'`）。
 */
export const SYSTEM_NOTICE_COLOR = cssColor(AVM_THEME.colors.focusRing);

/** 说话人语义色：正文与说话人名共用，避免「小白」和「矿工」一个颜色。 */
export const TONE_TEXT_COLOR: Readonly<Record<SpeakerTone, string>> = {
  narration: NARRATION_COLOR,
  zhou: '#f2efe6',
  zheng: '#e9cc86',
  xiaobai: '#bfe9ff',
  miner: '#ff6b5b',
  system: SYSTEM_NOTICE_COLOR,
  default: '#f2efe6',
};

export interface StageHeaderModel {
  readonly dream?: boolean;
  readonly reading?: Ref<boolean>;
  /** 左上角地点：`寝室 / 群英高中`、`梦域 / 金殿`。 */
  readonly location: string;
  /** 左上角章节：`第一章 · 权力之梦`；有目标时只显示目标。 */
  readonly chapter: string;
  /** 探索/战斗的目标文本；省略时显示章节名。 */
  readonly objective?: Ref<string>;
  /** 对话进行中：显示「跳过 / 自动 / 记录」。 */
  readonly dialogueVisible?: Ref<boolean>;
  readonly story?: import('./story-controls').StoryControls;
  readonly onFast?: () => void;
  readonly onSkip?: () => void;
  readonly onAuto?: () => void;
  readonly onHistory?: () => void;
  readonly onMenu: () => void;
  readonly menuHint?: () => boolean;
  /** 可选：菜单按钮显隐（坤宁宫在对话/分镜期间隐藏，避免与跳过/自动按钮并排误触）。 */
  readonly menuVisible?: () => boolean;
  /**
   * 可选：右上角「地图」按钮（只有御膳房传）。
   *
   * 对话中不显示——对话时右上角已经挤着「跳过 / 自动 / 记录」三个按钮，
   * 再加一个 92px 会把左侧目标文字顶出 390 宽屏幕。
   */
  readonly onMap?: () => void;
  /** 战斗里不显示章节名，改成一个短标签（如「清除协议」）。 */
  readonly subtitle?: string;
  /**
   * 可选：左上角目标区点开「任务」面板（2026-12-11 邮件 uid=255 第 3 条）。
   *
   * 只有寝室 / 御膳房传；金殿过场与战斗不传，行为与以前完全一致。
   * 传了之后目标区会带一个金色小标签「任务 ›」提示可点，无障碍名字也是「任务」。
   */
  readonly questSummary?: Ref<string>;
  readonly onObjective?: () => void;
  /**
   * 目标区现在**能不能**点。
   *
   * 对话 / 卡面 / 演出 / 转场期间为 false：那时目标区退回普通文字，
   * 免得一块不能用的「可点区域」把「点屏幕推进对话」吞掉。
   * 省略 = 一直可点。场景每帧把它收敛到 ref 里（和其它 HUD 状态同一条路）。
   */
  readonly objectiveClickable?: Ref<boolean>;
}

const SMALL_BUTTON_WIDTH = 92;

/** 图标本身不放大，只扩大外层透明 Panel。 */
export const MENU_ICON_SIZE = AVM_THEME.controlHeight.sm;
const HEADER_GAP = TOUCH?.gap ?? 8;
/** 汉堡图标三条横线的宽/高/间距（设计 px）。 */
const MENU_BAR_WIDTH = 28;
const MENU_BAR_HEIGHT = 3;
const MENU_BAR_GAP = 6;
/** 与主题 `colors.text`（宣纸白）一致的图标色；不做 hover 变色，靠 Panel 的 hover 底衬反馈。 */
const MENU_ICON_COLOR = AVM_THEME.colors.text;

/**
 * 右上角按钮行在三种状态下的宽度（设计 px），与上面左列的预算同源。
 *
 * 按钮行必须**显式**给宽度：它的子节点靠 `visible` 切换占位，而布局引擎的测量缓存键只有
 * 「约束 + 基准尺寸」、校验只看节点自己的 revision——子节点显隐翻转不会改这两样，于是
 * auto 宽度会在后续某一趟命中「按钮还藏着时」的旧条目，整行被量成 56、按钮被推到屏幕外
 * （2026-12-12 寝室探索期对话实测：x=632..988）。显式宽度走 `setLayoutParams` → `markDirty()`，
 * revision 一变旧条目全部失效。
 */
const HEADER_ACTIONS_DIALOGUE = (SMALL_BUTTON_WIDTH + HEADER_GAP) * 3 + MENU_ICON_SIZE;
const HEADER_ACTIONS_MAP = SMALL_BUTTON_WIDTH + HEADER_GAP + MENU_ICON_SIZE;
const HEADER_ACTIONS_MENU = MENU_ICON_SIZE;

/** 页眉衬底贴图 key（按用途前缀；同一张贴图全项目复用，不重复生成）。 */
const HEADER_SCRIM_KEY = '__avm.fx.hudkit.headerScrim';
/** 页眉遮罩贴图 key（内容带内完全不透明的墨色底，与渐隐衬底分开，不受渐变停靠点改动牵连）。 */
const HEADER_MASK_KEY = '__avm.fx.hudkit.headerMask';

/**
 * 页眉衬底贴图：4×256 的小画布画一条竖向线性渐变（墨色 → 透明），再由 `Image` 拉满宽度。
 *
 * Phaser 4 的 `Graphics.fillGradientStyle` 在 Canvas 回退渲染器里只取第一个颜色，所以渐变统一走
 * canvas 贴图（和 `ui/background.ts` 的 scrim、`ui/stage-frame.ts` 的底板同一套做法）。
 * 颜色只取主题墨色 `colors.background`，不写十六进制。
 */
function ensureHeaderScrimTexture(scene: Phaser.Scene): string | null {
  if (scene.textures.exists(HEADER_SCRIM_KEY)) return HEADER_SCRIM_KEY;
  const texture = scene.textures.createCanvas(HEADER_SCRIM_KEY, 4, 256);
  if (!texture) return null;

  const total = HEADER_SCRIM_BLEED + HEADER_SCRIM_HEIGHT;
  const context = texture.context;
  const gradient = context.createLinearGradient(0, 0, 0, 256);
  for (const [offset, alpha] of HEADER_SCRIM_STOPS) {
    const at = (offset + HEADER_SCRIM_BLEED) / total;
    gradient.addColorStop(Math.min(1, Math.max(0, at)), rgbaColor(AVM_THEME.colors.background, alpha));
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, 4, 256);
  texture.refresh();
  return HEADER_SCRIM_KEY;
}

/** 页眉遮罩贴图：4×4 纯墨色（alpha = 1），由 `Image` 拉满页眉内容带。 */
function ensureHeaderMaskTexture(scene: Phaser.Scene): string | null {
  if (scene.textures.exists(HEADER_MASK_KEY)) return HEADER_MASK_KEY;
  const texture = scene.textures.createCanvas(HEADER_MASK_KEY, 4, 4);
  if (!texture) return null;
  const context = texture.context;
  context.fillStyle = rgbaColor(AVM_THEME.colors.background, 1);
  context.fillRect(0, 0, 4, 4);
  texture.refresh();
  return HEADER_MASK_KEY;
}

/**
 * 右上角菜单图标：三条横线（矢量绘制，不引 png、不写「菜单」两个字）。
 *
 * 用 `Panel({ interactive: true })` 而不是 `Button`：Button 只会画文字，
 * 而这里要的是图标 + 透明点击区。`label: '菜单'` 同时给无障碍镜像一个可读名字。
 * 点击/键盘激活都走 `onActivate`（Button 也是同一条路径，`isPointerOnUiControl()` 认得出它）。
 */
function buildMenuIcon(onMenu: () => void, hint?: () => boolean, visible?: () => boolean): void {
  const icon = Panel(
    {
      width: MENU_ICON_SIZE,
      height: MENU_ICON_SIZE,
      padding: 0,
      gap: 0,
      variant: 'plain',
      border: false,
      radius: 6,
      interactive: true,
      alignItems: 'center',
      justifyContent: 'center',
      label: '菜单',
      name: 'stage-header-menu',
      ...(visible ? { visible } : {}),
    },
    () => {
      if (hint) Text('新', { visible: hint, size: 'xs', tone: 'primary' });
      Column({ gap: MENU_BAR_GAP, alignItems: 'center' }, () => {
        Rect({ width: MENU_BAR_WIDTH, height: MENU_BAR_HEIGHT, color: MENU_ICON_COLOR });
        Rect({ width: MENU_BAR_WIDTH, height: MENU_BAR_HEIGHT, color: MENU_ICON_COLOR });
        Rect({ width: MENU_BAR_WIDTH, height: MENU_BAR_HEIGHT, color: MENU_ICON_COLOR });
      });
    },
  );
  icon.onActivate = () => onMenu();
}

/** 这个 widget 连同所有祖先容器是不是都可见（页眉被整页隐藏时衬底也要跟着收）。 */
function isEffectivelyVisible(widget: Phaser.GameObjects.Container): boolean {
  let node: Phaser.GameObjects.Container | null = widget;
  while (node) {
    if (!node.visible) return false;
    node = node.parentContainer;
  }
  return true;
}

/**
 * 页眉衬底 + 页眉遮罩（原生层 Image，从 `buildStageHeader` 里建，**不用改场景**）。
 *
 * 为什么不是 Compose 的 `Image`：Compose UI 根（`UI_ROOT_DEPTH`）在所有原生层之上，
 * 衬底放在那里会把屏顶的任务追踪出屏箭头（`SCREEN_LAYERS.questArrow`）和目标星标
 * （`LAYERS.questMarker`）一起压暗——箭头正是「往哪走」这条信息本身。
 * 于是分两口，都用 `setScrollFactor(0)`（相机怎么滚都不动）：
 * - **渐隐衬底**落 **`LAYERS.headerScrim`**（502）：高于全部世界雾层（`fog` 500 与 `fog + 1 / + 1.6`
 *   的两层全图薄雾），低于角色（1000），负责内容带以下那 100px 的收尾渐变；
 * - **不透明遮罩**落 **`LAYERS.headerMask`**（2400）：只铺页眉内容带（`-HEADER_SCRIM_BLEED ..
 *   HEADER_SCRIM_SOLID`），盖住内容带内全部世界物件（角色/宝箱/立物按 `characterDepth()`
 *   落在 1000–1900，2027-01-02 邮件 uid=299 慈宁宫顶部黑带露出红金宝箱）；仍低于任务星标
 *   `LAYERS.questMarker`(2600)、出屏蓝箭头 `SCREEN_LAYERS.questArrow`(6900)、立绘/遮幅与
 *   Compose UI（`UI_ROOT_DEPTH`=10000），不会压暗它们。
 *
 * 页眉内容带内衬底必须**不透明**（`HEADER_SCRIM_STOPS` 在 0..200 全是 1，见 `hud-scrim-plan.ts`）：
 * 文字直接画在衬底上，只要下面还透出逐帧滚动的世界像素（地砖、薄雾），字形边缘的抗锯齿
 * 每帧混入不同亮度，读起来就是「地图」两个字在微微颤动（2026-12-31）。
 *
 * 三条约束：
 * - 随页眉一起出现/收起：每帧问一次「页眉连同祖先是否可见」（御膳房扭曲转场会整页隐藏、
 *   暂停菜单打开时 `hideHeaderUnderPauseMenu` 收起页眉），不可见就连同遮罩一起收；
 * - 不撑高：原生对象不进布局，页眉底边仍是文字那一条；
 * - 不吃点击：两张 Image 都没有命中区，`isPointerOnUiControl()` 不会把它们算成 UI。
 *
 * 销毁：页眉 widget 销毁时（场景 shutdown / 重开）摘掉每帧同步并销毁两张 Image。
 */
function addHeaderScrim(scene: Phaser.Scene, header: Widget): void {
  const scrimKey = ensureHeaderScrimTexture(scene);
  const maskKey = ensureHeaderMaskTexture(scene);
  if (scrimKey === null || maskKey === null) return;
  const designWidth = getViewportPlan().designWidth;
  const scrim = scene.add
    .image(0, -HEADER_SCRIM_BLEED, scrimKey)
    .setOrigin(0, 0)
    .setDisplaySize(designWidth, HEADER_SCRIM_BLEED + HEADER_SCRIM_HEIGHT)
    .setScrollFactor(0)
    .setDepth(LAYERS.headerScrim);
  const mask = scene.add
    .image(0, -HEADER_SCRIM_BLEED, maskKey)
    .setOrigin(0, 0)
    .setDisplaySize(designWidth, HEADER_MASK_HEIGHT)
    .setScrollFactor(0)
    .setDepth(LAYERS.headerMask);
  const layers = [scrim, mask];
  let lastVisible: boolean | null = null;
  const sync = (): void => {
    const visible = isEffectivelyVisible(header);
    if (visible === lastVisible) return;
    lastVisible = visible;
    for (const layer of layers) layer.setVisible(visible);
  };
  sync();
  scene.events.on(Phaser.Scenes.Events.UPDATE, sync);
  header.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, sync);
    for (const layer of layers) layer.destroy();
  });
}

/**
 * 顶部信息条：左侧地点/目标，右侧操作按钮；衬底（墨色 → 透明）见 `addHeaderScrim`。
 */
export function buildStageHeader(model: StageHeaderModel): {
  /**
   * 整块页眉（地点行 / 目标行 / 副标题行 + 上下内边距）的 widget。
   *
   * 战斗 HUD 需要它的**底边**来排行动表：页眉会被 UI 根的安全区 padding 往下推，
   * 原生行动表按设计坐标画，两边只能用「实测底边」对齐（见 `src/battle/layout.ts` 文件头）。
   */
  readonly header: Widget;
} {
  const actionsWidth = () => model.dialogueVisible?.value === true
    ? HEADER_ACTIONS_DIALOGUE + (model.story?.read.value ? SMALL_BUTTON_WIDTH + HEADER_GAP : 0)
    : model.onMap ? HEADER_ACTIONS_MAP : HEADER_ACTIONS_MENU;
  const header = Column(
    {
      width: 'fill',
      padding: 24,
      gap: 0,
      alignItems: 'stretch',
      name: 'stage-header',
    },
    () => {
      Row({ width: 'fill', gap: HEADER_GAP, alignItems: 'start' }, () => {
        const info = Column(
          {
            gap: 2,
            name: 'stage-info',
            alignItems: 'start',
            // 取安全区内的剩余宽度；固定宽再 shrink 会让任务卡子节点仍以旧宽命中。
            width: 'fill',
          },
          () => {
            // 地点行：金色小徽标（菱形）+ 像素字体 24（`displayFontStyle` 只放行 24/36/48 三档，
            // 并按地点文案过一遍缺字表：命中缺字就整串回落系统黑体，不让像素字里夹黑体字）。
            Row({ gap: 8, alignItems: 'center' }, () => {
              const badge = Rect({ width: 8, height: 8, color: model.dream ? TRACK_SKY : CARD_TOKENS.gold });
              if (model.dream) {
                const glow = badge.scene.add.graphics();
                glow.fillStyle(TRACK_SKY, 0.12).fillCircle(4, 4, 13);
                glow.lineStyle(2, TRACK_SKY, 0.65).strokeCircle(4, 4, 9);
                badge.add(glow);
              }
              badge.shape.setRotation(Math.PI / 4);
              Text(() => model.story?.read.value ? '已读剧情' : model.location, {
                size: 24,
                tone: 'muted',
                maxLines: 1,
                ellipsis: true,
                style: displayFontStyle(24, model.story ? model.location + '已读剧情' : model.location),
              });
            });
            if (model.objective) {
              // 目标正文只写一次：普通分支与「可点任务卡」分支共用，别在两处各抄一遍。
              const objectiveBody = (): void => {
                Text(() => model.story?.read.value ? model.location.split(' / ')[0] ?? '' : model.objective?.value ?? '', {
                  size: 'md',
                  tone: 'primary',
                  // 最宽也只有 272（对话时），长目标最多两行；三行会顶到右上角按钮。
                  maxLines: 2,
                  ellipsis: true,
                });
                if (model.subtitle) {
                  Text(model.subtitle, { size: 'xs', tone: 'muted', maxLines: 1, ellipsis: true });
                }
              };
              if (model.onObjective) {
                Branch(() => (model.objectiveClickable?.value === false ? 'plain' : 'task'), {
                  plain: () => {
                    Column({ gap: 2, alignItems: 'start' }, objectiveBody);
                  },
                  task: () => {
                    const expanded = ref(false);
                    const showing = () => expanded.value && !!model.questSummary?.value;
                    Row({ width: 'fill', gap: HEADER_GAP, alignItems: 'center' }, () => {
                      const card = Panel({
                        width: 98, height: AVM_THEME.controlHeight.md, padding: 0,
                        alignItems: 'center', justifyContent: 'center', variant: 'surfaceAlt',
                        interactive: true, label: '任务', name: 'stage-header-objective',
                      }, () => Text('任务 ›', { size: 'sm', tone: 'primary' }));
                      card.onActivate = () => model.onObjective?.();
                      const summary = Panel({
                        width: 'fill', minHeight: AVM_THEME.controlHeight.md, padding: 4,
                        justifyContent: 'center', variant: () => showing() ? 'surface' : 'plain',
                        interactive: true, label: '目标说明', name: 'stage-header-summary',
                      }, () => {
                        Text(() => showing() ? `▴ ${model.questSummary?.value}` : `▾ ${model.objective?.value}`, {
                          size: 'sm', tone: 'primary', wrap: true, width: 'fill',
                        });
                      });
                      summary.onActivate = () => { expanded.value = !expanded.value; };
                    });
                  },
                });
              } else {
                objectiveBody();
              }
            } else {
              Text(() => model.story?.read.value ? model.location.split(' / ').at(-1) ?? '' : model.chapter, { size: 'sm', tone: 'primary', maxLines: 1, ellipsis: true });
            }
          },
        );

        const reading = model.reading ?? model.dialogueVisible;
        if (reading) {
          const events = info.scene.events;
          let lastAlpha = -1;
          const sync = () => {
            const alpha = reading.value ? 0.35 : 1;
            if (alpha === lastAlpha) return;
            lastAlpha = alpha;
            info.setAlpha(alpha);
          };
          events.on('postupdate', sync);
          info.once('destroy', () => events.off('postupdate', sync));
        }

        // 右上角按钮行的宽度**显式给**，不靠子节点
        // `visible` 切换后让 auto 容器自己量。2026-12-12 实测：auto 宽度 + 子节点 visible 翻转时，
        // 布局引擎的测量缓存会命中「按钮还藏着时」的旧条目（键 = 约束 + 基准尺寸，不含子节点可见性；
        // 节点自己的 revision 也没变），整行被量成 56，三个对话按钮被推到屏幕外（x=632..988）。
        // 显式宽度走 `setLayoutParams` → `markDirty()` → revision 变 → 旧缓存条目全部失效。
        Row(
          {
            gap: HEADER_GAP,
            alignItems: 'center',
            width: actionsWidth,
            ...(TOUCH ? { name: TOUCH_ACTION_STRIP } : {}),
          },
          () => {
            if (model.onSkip) {
              const skipButton = Button('跳过', {
                variant: 'secondary',
                size: 'sm',
                width: SMALL_BUTTON_WIDTH,
                visible: () => model.dialogueVisible?.value === true,
                onClick: model.onSkip,
              });
              if (model.story) model.story.skipButton = skipButton;
            }
            if (model.onAuto) {
              Button(() => (settings.autoAdvance && !model.story?.fast.value ? '自动·开' : '自动'), {
                variant: 'ghost',
                size: 'sm',
                width: SMALL_BUTTON_WIDTH,
                visible: () => model.dialogueVisible?.value === true,
                onClick: model.onAuto,
              });
            }
            if (model.onFast && model.story) {
              const story = model.story;
              Button(() => story.fast.value ? '暂停' : '快进', {
                variant: () => story.fast.value ? 'primary' : 'secondary',
                size: 'sm', width: SMALL_BUTTON_WIDTH,
                visible: () => model.dialogueVisible?.value === true && story.read.value,
                onClick: model.onFast,
              });
            }
            if (model.onHistory) {
              Button('记录', {
                variant: 'ghost',
                size: 'sm',
                width: SMALL_BUTTON_WIDTH,
                visible: () => model.dialogueVisible?.value === true,
                onClick: model.onHistory,
              });
            }
            if (model.onMap) {
              // 显式行宽已处理显隐缓存；这里不能放零宽 Spacer，它仍会产生一段 gap。
              Button('地图', {
                name: 'stage-header-map',
                variant: 'ghost',
                size: 'sm',
                width: SMALL_BUTTON_WIDTH,
                visible: () => model.dialogueVisible?.value !== true,
                onClick: model.onMap,
              });
            }
            buildMenuIcon(model.onMenu, model.menuHint, model.menuVisible);
          },
        );
      });
    },
  );
  addHeaderScrim(currentUiScene(), header);
  hideHeaderUnderPauseMenu(header);
  return { header };
}

/**
 * 暂停菜单（`name: 'stage-menu'`）打开时收掉页眉。
 *
 * 两个理由：
 * - 模态自带遮罩与卡头（「暂停」），页眉留在背后既不可点、又会透出「地图 / 菜单」的幽灵按钮；
 * - 788×1288 的矮设计框（1309）上，心图页卡片高约 1154，居中后顶边只剩 ~78 设计 px，
 *   正好切在页眉目标行上（截图里「摸清御膳房…」被卡片压掉半行）。
 *
 * 只认暂停菜单这一层（按 `modal.handles` 里是否还有 `stage-menu`，叠了「返回标题？」确认窗时
 * 页眉也保持收起）；任务卷宗 / 教程卡 / 剧情选项等其它模态保持既有行为。隐藏后 `addHeaderScrim`
 * 的可见性同步会连带收掉页眉衬底，关菜单后自动恢复。
 */
function hideHeaderUnderPauseMenu(header: Widget): void {
  const scene = header.scene as Phaser.Scene & { mvvm?: import('@phaser-mvvm/phaser').MVVMPlugin };
  const mvvm = scene.mvvm;
  if (!mvvm) return;
  let hidden = false;
  let lastDepth = -1;
  const sync = (): void => {
    // 常态（没有模态增删）每帧只读一次 depth 长度，不调用会分配数组的 modal.handles。
    const depth = mvvm.modal.depth;
    if (depth === lastDepth) return;
    lastDepth = depth;
    const next = mvvm.modal.handles.some((handle) => handle.widget?.name === 'stage-menu');
    if (next === hidden) return;
    hidden = next;
    header.setVisible(!next);
  };
  sync();
  scene.events.on(Phaser.Scenes.Events.UPDATE, sync);
  header.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, sync);
  });
}

export interface DialoguePanelModel {
  readonly autoRemaining?: () => number;
  /** 说话人显示名；旁白传入空字符串。 */
  readonly speaker: Ref<string>;
  /** 当前句的语义色档位。 */
  readonly tone: Ref<SpeakerTone>;
  readonly text: Ref<string>;
  /** `继续` / `补全` / `点击继续`。 */
  readonly hint: Ref<string>;
  readonly pageIndex: Ref<number>;
  readonly largeDialogue: Ref<boolean>;
  readonly pageCount: Ref<number>;
  readonly visible: Ref<boolean>;
  /**
   * 说话人标签的实体（`Label`），只在需要给它挂特效时用。
   *
   * 目前只有「名字从白色小精灵变成小白」的 `rename` 演出要（`src/ui/name-rename-fx.ts`）：
   * 特效是作为这个 Label 的子对象画的，所以坐标天然跟着面板走。
   * 不传就是纯文字面板，行为与以前完全一致。
   */
  readonly onSpeakerLabel?: (label: Label) => void;
}

/** 对话面板宽（设计 px，720 宽减左右各 24）。 */
const DIALOGUE_PANEL_WIDTH = 672;
/** 面板高度上限：正文最多 5 行，再高就吃掉立绘。 */
const DIALOGUE_PANEL_MAX_HEIGHT = 370;
/** 面板内容宽（672 − 两侧内边距）。 */
const DIALOGUE_CONTENT_WIDTH = 628;
/** 说话人行固定高：名牌在不在（旁白没有名牌）都不改变面板高度。 */
const DIALOGUE_HEAD_HEIGHT = 46;

/**
 * 呼吸：`alpha` 在 1 ↔ 0.4 之间一来一回（单程 `MOTION_TOKENS.breathMs`）。
 *
 * reduced（系统 `prefers-reduced-motion` 或游戏内「动效：减弱」）下**不建 tween**，保持静态。
 * tween 挂在 widget 自己的 DESTROY 事件上收掉：面板被 Branch 换掉时不会留下悬空 tween。
 */
function startBreathing(target: Widget): void {
  if (resolveReducedMotion()) return;
  const scene = target.scene;
  if (!scene) return;
  const tween = scene.tweens.add({
    targets: target,
    alpha: { from: 1, to: 0.4 },
    duration: MOTION_TOKENS.breathMs,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });
  target.once(Phaser.GameObjects.Events.DESTROY, () => tween.stop());
}

/**
 * 底部对话面板：宽 672、正文 34 或 40px / 最多 5 行，**高度按当前页的实际行数自适应**（1–5 行，370 为上限）。
 *
 * 面板只展示；「点屏幕任意位置推进」由场景的全局指针处理，按钮/弹窗点击区域除外
 * （实现落点：`src/ui/ui-pointer-guard.ts` 的 `isPointerOnUiControl()`，场景推进处理器开头早退）。
 * 正文按 tone 换色：旁白天蓝、小白淡青、矿工朱红、其余纸白。
 *
 * 三条不变量：
 * - **贴底**：面板是 HUD 根 Column 的最后一个节点（上面是 `Spacer({ grow: 1 })`），长高时向上长、
 *   底边不动；换行不跳版。逐字时 `maskDialogueText()` 用全角空格占位，文本长度不变，所以打字过程中
 *   行数（也就是面板高度）不会变。
 * - **名牌不重建**：说话人名是整个面板生命周期里**同一个** `Label`（`rename` 演出往它身上挂子对象），
 *   只用 `visible` 控制名牌在不在（旁白 / 系统行没有名字），不按 tone 走 Branch。
 * - **换行禁则与分页不动**：分页在 `src/story/dialogue-player.ts`，折行在框架的 `rewrapOverflowingLines()`，
 *   这里只给 `wrap: true` + `maxLines: 5`。
 */
export function buildDialoguePanel(model: DialoguePanelModel): void {
  /** 提示标签（「继续 / 补全 / 点击继续」）要呼吸，引用从内容 lambda 里带出来。 */
  const hintRef: { label: Widget | null } = { label: null };
  let speakerLabel!: Label;

  const panel = Panel(
    {
      width: DIALOGUE_PANEL_WIDTH,
      maxHeight: DIALOGUE_PANEL_MAX_HEIGHT,
      padding: 22,
      gap: 8,
      variant: 'surface',
      margin: { bottom: 4 },
      name: 'dialogue-panel',
      visible: () => model.visible.value,
    },
    () => {
      Row(
        {
          width: DIALOGUE_CONTENT_WIDTH,
          height: DIALOGUE_HEAD_HEIGHT,
          justifyContent: 'space-between',
          alignItems: 'center',
        },
        () => {
          Row({ gap: 8, alignItems: 'center' }, () => {
            // 姓名单独留白，不加框或底色。改名演出持有内部 Label。
            Row(
              {
                padding: [3, 14, 5, 14],
                visible: () => model.speaker.value.trim() !== '',
              },
              () => {
                speakerLabel = Text(() => model.speaker.value, { size: 'sm' });
                model.onSpeakerLabel?.(speakerLabel);
              },
            );
            Text(() => (model.pageCount.value > 1
              ? `${model.pageIndex.value + 1}/${model.pageCount.value}`
              : ''), { size: 'xs', tone: 'muted' });
          });
          hintRef.label = Text(() => model.hint.value, { size: 'xs', tone: 'muted' });
        },
      );

      // 开播时固定字号与分页，途中暂停改偏好不会挤掉本页末行。只刷新正文，保留名牌。
      const body = (large: boolean) => {
        const line = (color: string) => Text(() => model.text.value, {
          size: dialogueLayout(large).fontSize, wrap: true, maxLines: 5, style: { color },
        });
        Branch(() => {
          const tone = model.tone.value;
          if (tone === 'system') return 'system';
          return tone === 'narration' || tone === 'xiaobai' || tone === 'miner' ? tone : 'speech';
        }, {
          narration: () => line(NARRATION_COLOR),
          xiaobai: () => line(TONE_TEXT_COLOR.xiaobai),
          miner: () => line(TONE_TEXT_COLOR.miner),
          system: () => line(SYSTEM_NOTICE_COLOR),
          speech: () => line(TONE_TEXT_COLOR.default),
        });
      };
      Branch(() => model.largeDialogue.value ? 'large' : 'standard', {
        large: () => body(true), standard: () => body(false),
      });
    },
  );

  decorateDialogue(panel, speakerLabel, model);
  if (hintRef.label !== null) startBreathing(hintRef.label);
}
