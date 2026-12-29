import type { BattleLogEntry } from '../battle/types';
import { battleLogPage, LOG_PAGE_SIZE } from './battle-log';
import Phaser from 'phaser';
import type { ModalHandle, MVVMPlugin, Widget } from '@phaser-mvvm/phaser';
import { getTheme } from '@phaser-mvvm/phaser';
import { ref, type Ref } from '@phaser-mvvm/core';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';
import {
  Absolute,
  Branch,
  Button,
  Column,
  Image,
  Panel,
  Rect,
  Row,
  Scroll,
  Spacer,
  Stack,
  Text,
} from '@phaser-mvvm/widgets/compose';
import { audioDirector } from '../audio/audio-director';
import {
  codexAttributes,
  codexRowSummary,
  codexVisibleInstances,
  codexVisibleSkills,
  type BattleCodexAttribute,
  type BattleCodexEntry,
  type BattleCodexSkill,
  type BattleCodexStatus,
  type BattleCodexStatusTable,
  type BattleCodexUnit,
} from '../battle/codex-entries';
import { CH01_BATTLE_BANNER } from '../story/ch01-dorm';
import { resolveReducedMotion } from '../app/settings';
import { UI_ICON_KEYS } from '../assets/keys';
import type { ItemId } from '../rpg/items';
import { TRACK_SKY } from '../theme/track-colors';
import { TOUCH } from '../theme/touch-layout';
import type { BattleSkillCard } from './battle-skill-card';
import { ITEM_ICON_KEYS } from './rpg-menu-model';
import { dropIconFor } from './growth-icons';
import { AVM_THEME } from '../theme/theme';
import { cardAccent, cssColor, rgbaColor, type CardTone } from '../theme/avm-tokens';
import { cardHeader, goldRule, iconButton } from './card-kit';
import {
  buildSettlementView,
  type defeatPresentation,
  buildVictoryView,
  expSnapshotAt,
  victoryTimeline,
  type BattleVictoryReport,
  type SettlementView,
  type VictoryTimeline,
} from './battle-victory-view';

/**
 * 战斗相关模态（v2）。
 *
 * 三张卡都允许由战斗数据覆盖文案：金殿剧情战与御膳房遭遇战的规则/收尾完全不同，
 * 不能再把「固定 1 伤害」「矿场清除协议」写死在这层 UI 里。
 *
 * 2026-12-12「全面美化」WP3：技能窗 / 图鉴 / 物品窗 / 开场卡统一换成 `card-kit` 的卡头
 * （6px 压边 + 鎏金像素标题 + 副标题 + 2px 金线），按钮挂 `UI_ICON_KEYS` 图标，
 * 敌人挂现有头像；未知怪用**程序剪影**（不引图片）。入场 / 退场一律交给
 * `mvvm.modal.open()` 的转场（`modalTransition()` 把游戏内「动效：减弱」也接进来）。
 */

/**
 * 纯白烘焙的图标染成主题色（`card-kit` 的 `iconButton` 约定：传现成 GameObject，左上原点）。
 *
 * 主按钮是鎏金底，白图标压在上面看不清 → 染 `onPrimary`；次按钮是暗底 → 原样白。
 */
function tintedIcon(
  scene: Phaser.Scene,
  key: string,
  color: number,
  size = 30,
): Phaser.GameObjects.Image {
  return new Phaser.GameObjects.Image(scene, 0, 0, key)
    .setOrigin(0, 0)
    .setDisplaySize(size, size)
    .setTint(color);
}

/** 未知怪的程序剪影（96×96 canvas 纹理，同一场景只生成一次）：一个没有五官的半身。 */
const UNKNOWN_SILHOUETTE_KEY = '__avm.battle.codex.unknown';

function ensureUnknownSilhouette(scene: Phaser.Scene): string {
  if (scene.textures.exists(UNKNOWN_SILHOUETTE_KEY)) return UNKNOWN_SILHOUETTE_KEY;
  const size = 96;
  const texture = scene.textures.createCanvas(UNKNOWN_SILHOUETTE_KEY, size, size);
  if (!texture) return UNKNOWN_SILHOUETTE_KEY;
  const context = texture.context;
  context.clearRect(0, 0, size, size);
  // 底：比卡面高一档的圆章；人：主题「禁用文字」色 —— 读作「还没看清是谁」。
  context.fillStyle = cssColor(AVM_THEME.colors.surfaceHover);
  context.beginPath();
  context.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = cssColor(AVM_THEME.colors.textDisabled);
  context.beginPath();
  context.arc(size / 2, 38, 17, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.moveTo(18, 90);
  context.quadraticCurveTo(20, 60, size / 2, 58);
  context.quadraticCurveTo(size - 20, 60, size - 18, 90);
  context.closePath();
  context.fill();
  // 只露上半身：把圆章以外的部分擦掉，剪影才像「站在圆章里」。
  context.globalCompositeOperation = 'destination-in';
  context.beginPath();
  context.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
  context.fill();
  context.globalCompositeOperation = 'source-over';
  texture.refresh();
  return UNKNOWN_SILHOUETTE_KEY;
}

export function openBattleIntro(
  mvvm: MVVMPlugin,
  callbacks: {
    /** 场景实例：主按钮上的图标要染 `onPrimary`（纯白图标压在鎏金底上看不清）。 */
    readonly scene: Phaser.Scene;
    onClose: () => void;
    readonly badge?: string;
    readonly title?: string;
    readonly target?: string;
    readonly lines?: readonly string[];
    readonly ruleText?: string;
    readonly buttonLabel?: string;
    /** 目标那一行的头像（去重后的敌人头像 key）；省略就不画。 */
    readonly headKeys?: readonly string[];
  },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 620, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader(callbacks.title ?? '矿场清除协议', {
          tone: 'danger',
          align: 'center',
          subtitle: callbacks.badge ?? 'PROTOCOL / CLEAR',
        });
        Column({ width: 'fill', padding: 26, gap: 14, alignItems: 'center' }, () => {
          const headKeys = (callbacks.headKeys ?? []).filter((key) => key !== '');
          if (headKeys.length > 0) {
            Row({ gap: 12, justifyContent: 'center' }, () => {
              for (const key of headKeys) {
                Image({ texture: key, width: 72, height: 72 });
              }
            });
          }
          Text(`目标：${callbacks.target ?? CH01_BATTLE_BANNER.subtitle}`, {
            size: 'md',
            align: 'center',
          });
          /**
           * 介绍与操作说明**可以为空**（2026-12-05 用户要求御膳房那张卡只留目标）。
           * 空串不画：留一个空 Text 会顶出一截多余的行距，卡片看着像少了东西。
           */
          const introLines = (callbacks.lines ?? CH01_BATTLE_BANNER.intro).filter(
            (line) => line.trim() !== '',
          );
          if (introLines.length > 0) {
            Text(introLines.join('\n'), {
              size: 'sm',
              tone: 'muted',
              align: 'center',
            });
          }
          const ruleText = (callbacks.ruleText ?? '你只能移动与防御。').trim();
          if (ruleText !== '') {
            Text(ruleText, {
              size: 'sm',
              tone: 'primary',
              align: 'center',
            });
          }
          goldRule('fill');
          Row({ width: 'fill', justifyContent: 'center' }, () => {
            iconButton(
              callbacks.buttonLabel ?? '迎战',
              tintedIcon(callbacks.scene, UI_ICON_KEYS.attack, AVM_THEME.colors.onPrimary),
              {
              variant: 'primary',
              size: 'lg',
              width: 240,
              onClick: () => {
                modal?.close();
              },
              },
            );
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      dismissible: false,
      name: 'ch01-battle-intro',
      // ModalHost 比场景 cleanup 更早销毁。切场不算迎战，不能在已释放的界面上开教程。
      onClose: reason => {
        if (reason !== 'scene') callbacks.onClose();
      },
    },
  );
  return modal;
}

/* ------------------------------------------------------------------ *
 * 结算区（胜利 / 失败共用，2026-12-12 邮件 uid=257）
 *
 * 失败结算要「经验 +N（战败 · 仅 10%）/ 经验条从战前滚到战后 / 升级块 /
 * 生命 已恢复至 X/X」，与胜利结算的数值结构完全一致——所以数值与动效都走
 * `battle-victory-view.ts` 那一份（`buildSettlementView` / `expSnapshotAt` /
 * `victoryTimeline`），这里只共用同一套组件拼装，**不复制第二套公式**。
 * ------------------------------------------------------------------ */

interface SettlementRefs {
  readonly gained: Ref<number>;
  readonly level: Ref<number>;
  readonly exp: Ref<number>;
  readonly need: Ref<number>;
  /** 经验条填充块要等 widget 建好才有引用（Compose 先声明后填）。 */
  readonly expFill: { node: Widget | null };
  /** 经验条轨道：量它的宽度给流光算行程。 */
  readonly expTrack: { node: Widget | null };
  /** 经验条上的流光：`x` 是布局槽（`left`），滚动时逐帧改；`reduced` 下保持 alpha 0。 */
  readonly glint: { node: Widget | null; x: Ref<number> };
  /** 右侧滚动的 `+N`：落定那一刻弹一下。 */
  readonly gainedNode: { node: Widget | null };
  readonly levelUnderlines: Widget[];
  readonly levelStars: Widget[];
}

/** 流光块宽（设计 px）。 */
const GLINT_WIDTH = 64;

function createSettlementRefs(view: SettlementView | null): SettlementRefs {
  return {
    gained: ref(view?.expGained ?? 0),
    level: ref(view?.start.level ?? 0),
    exp: ref(view?.start.exp ?? 0),
    need: ref(view?.start.need ?? 0),
    expFill: { node: null },
    expTrack: { node: null },
    glint: { node: null, x: ref(-GLINT_WIDTH) },
    gainedNode: { node: null },
    levelUnderlines: [],
    levelStars: [],
  };
}

type RevealNode = <T extends Widget>(node: T) => T;

/* ------------------------------------------------------------------ *
 * 结算卡的程序纹样（2026-12-12「全面美化」WP3）
 *
 * 两样都是按强调色缓存的 canvas 纹理，不引图片：
 * - **回纹带** 640×12：压在卡头压边下面与卡片底边，给这张卡一圈「印出来的边」；
 * - **徽记** 72×72：胜利是四芒星，失败是裂开的菱形。
 * 颜色只取 `cardAccent(tone)`（主题主色 / 危险色）。
 * ------------------------------------------------------------------ */

const MEANDER_WIDTH = 640;
const MEANDER_HEIGHT = 12;
const CREST_SIZE = 72;

function ensureMeanderTexture(scene: Phaser.Scene, tone: CardTone): string {
  const key = `__avm.battle.settlement.meander.${tone}`;
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, MEANDER_WIDTH, MEANDER_HEIGHT);
  if (!texture) return key;
  const context = texture.context;
  context.clearRect(0, 0, MEANDER_WIDTH, MEANDER_HEIGHT);
  context.strokeStyle = rgbaColor(cardAccent(tone), 0.5);
  context.lineWidth = 1.5;
  // 方回字：一格 16px，逐格连成一条带。
  const unit = 16;
  for (let x = 0; x + unit <= MEANDER_WIDTH; x += unit) {
    context.beginPath();
    context.moveTo(x + 1, MEANDER_HEIGHT - 1);
    context.lineTo(x + 1, 1);
    context.lineTo(x + unit - 3, 1);
    context.lineTo(x + unit - 3, MEANDER_HEIGHT - 4);
    context.lineTo(x + 5, MEANDER_HEIGHT - 4);
    context.lineTo(x + 5, 4.5);
    context.lineTo(x + unit - 6, 4.5);
    context.stroke();
  }
  texture.refresh();
  return key;
}

function ensureCrestTexture(scene: Phaser.Scene, tone: CardTone): string {
  const key = `__avm.battle.settlement.crest.${tone}`;
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, CREST_SIZE, CREST_SIZE);
  if (!texture) return key;
  const context = texture.context;
  const half = CREST_SIZE / 2;
  context.clearRect(0, 0, CREST_SIZE, CREST_SIZE);
  const accent = cardAccent(tone);
  // 外环 + 内细环 + 四个刻度：像一枚印章的边。
  context.strokeStyle = rgbaColor(accent, 0.9);
  context.lineWidth = 2;
  context.beginPath();
  context.arc(half, half, half - 3, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = rgbaColor(accent, 0.45);
  context.lineWidth = 1;
  context.beginPath();
  context.arc(half, half, half - 9, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = rgbaColor(accent, 0.9);
  context.lineWidth = 2;
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    context.beginPath();
    context.moveTo(half + dx * (half - 9), half + dy * (half - 9));
    context.lineTo(half + dx * (half - 3), half + dy * (half - 3));
    context.stroke();
  }
  if (tone === 'danger') {
    // 失败：菱形只剩上半截，下半截是空的，一道斜裂纹贯穿 —— 「碎了」。
    context.strokeStyle = rgbaColor(accent, 0.95);
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(half - 15, half + 1);
    context.lineTo(half, half - 17);
    context.lineTo(half + 15, half + 1);
    context.stroke();
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(half - 15, half + 1);
    context.lineTo(half - 6, half + 12);
    context.moveTo(half + 15, half + 1);
    context.lineTo(half + 7, half + 11);
    context.stroke();
    context.beginPath();
    context.moveTo(half + 6, half - 12);
    context.lineTo(half - 2, half - 2);
    context.lineTo(half + 3, half + 4);
    context.lineTo(half - 4, half + 15);
    context.stroke();
  } else {
    // 胜利：实心四芒星。
    context.fillStyle = rgbaColor(accent, 0.95);
    context.beginPath();
    const outer = 19;
    const inner = 6;
    for (let index = 0; index < 8; index += 1) {
      const angle = (index * Math.PI) / 4 - Math.PI / 2;
      const radius = index % 2 === 0 ? outer : inner;
      const x = half + Math.cos(angle) * radius;
      const y = half + Math.sin(angle) * radius;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
  }
  texture.refresh();
  return key;
}

/** 卡头压边下面那条回纹带（`width: 'fill'` → 640 卡宽下 1:1 显示）。 */
function composeMeander(scene: Phaser.Scene, tone: CardTone): void {
  Image({ texture: ensureMeanderTexture(scene, tone), width: 'fill', height: MEANDER_HEIGHT });
}

/** 徽记：立在标题上方。返回 widget，调用方可以交给 `reveal()` 一起错峰出现。 */
function composeCrest(scene: Phaser.Scene, tone: CardTone): Widget {
  const nodes: { image: Widget | null } = { image: null };
  Row({ width: 'fill', justifyContent: 'center' }, () => {
    nodes.image = Image({
      texture: ensureCrestTexture(scene, tone),
      width: CREST_SIZE,
      height: CREST_SIZE,
    });
  });
  if (!nodes.image) throw new Error('composeCrest: 徽记没建出来');
  return nodes.image;
}

interface SettlementPlayback {
  readonly seen: boolean;
  readonly finish: () => void;
}

/** 只操作本卡表现。返回键在可快进时也只消费一次激活。 */
function settlementSkip(enabled: boolean) {
  const pending = ref(enabled);
  return {
    pending,
    panel: null as Widget | null,
    finish: null as (() => void) | null,
    consume(): boolean {
      if (!pending.value || !this.finish) return false;
      this.finish();
      return true;
    },
  };
}

type SettlementSkip = ReturnType<typeof settlementSkip>;

/** 经验块 + 升级块 + 生命一行。调用方负责「什么时候、放在哪」。 */
function composeSettlementBlock(
  view: SettlementView,
  refs: SettlementRefs,
  reveal: RevealNode,
  theme: ReturnType<typeof getTheme>,
  skip: SettlementSkip,
): void {
  const badge = view.expBadge;
  const experience = reveal(
    Panel({ width: 'fill', padding: 18, gap: 10, variant: 'surfaceAlt', radius: 8,
      interactive: skip.pending.value, name: 'settlement-exp', label: '完成经验动画' }, () => {
      Row(
        { width: 'fill', gap: 12, justifyContent: 'space-between', alignItems: 'center' },
        () => {
          Text(() => skip.pending.value ? `${view.expLabel} · 点按完成` : view.expLabel, { size: 'sm', tone: 'muted' });
          Row({ gap: 8, alignItems: 'center' }, () => {
            // 战败徽标单独一块，截图里要能一眼读到「仅 10%」。
            if (badge !== null) {
              Panel(
                {
                  padding: { top: 4, bottom: 4, left: 12, right: 12 },
                  variant: 'surface',
                  radius: 999,
                  border: true,
                },
                () => {
                  Text(badge, { size: 'xs', tone: view.kind === 'story' ? 'primary' : 'danger' });
                },
              );
            }
            refs.gainedNode.node = Text(() => `+${refs.gained.value}`, {
              size: 'lg',
              tone: 'primary',
              style: { fontStyle: 'bold' },
            });
          });
        },
      );
      Absolute({ width: 'fill', height: 12 }, () => {
        refs.expTrack.node = Rect({
          position: 'absolute',
          left: 0,
          top: 0,
          width: 'fill',
          height: 12,
          color: theme.colors.surfaceHover,
        });
        refs.expFill.node = Rect({
          position: 'absolute',
          left: 0,
          top: 0,
          width: 'fill',
          height: 12,
          color: theme.colors.primary,
        });
        refs.expFill.node.setScale(view.start.ratio, 1);
        // 流光：数字滚动时从左扫到右的一道亮块；默认不可见，不滚就不出现。
        // **不能写 `alpha: 0`**：`Rect` 的 `alpha` 会进 `Rectangle` 的 fillAlpha，之后再怎么 `setAlpha`
        // 都是全透明（AGENTS.md §5「Rectangle 的可见 alpha = object.alpha × fillAlpha」）。
        refs.glint.node = Rect({
          position: 'absolute',
          left: refs.glint.x,
          top: 0,
          width: GLINT_WIDTH,
          height: 12,
          color: theme.colors.text,
        });
        refs.glint.node.setAlpha(0);
      });
      Row({ width: 'fill', justifyContent: 'space-between' }, () => {
        Text(() => `Lv.${refs.level.value}`, { size: 'sm', tone: 'primary' });
        Text(() => `${refs.exp.value} / ${refs.need.value}`, { size: 'sm', tone: 'muted' });
      });
    }),
  );
  if (skip.pending.value) {
    skip.panel = experience;
    experience.onActivate = () => skip.consume();
  }
  for (const levelUp of view.levelUps) {
    reveal(
      Stack({ width: 'fill' }, () => {
        Panel({ width: 'fill', padding: 16, gap: 10, variant: 'surfaceAlt', radius: 8 }, () => {
          Row({ width: 'fill', gap: 8, justifyContent: 'center', alignItems: 'center' }, () => {
            refs.levelStars.push(Text('✦', { size: 'md', tone: 'primary' }));
            Text(levelUp.text, {
              size: 'lg',
              tone: 'primary',
              align: 'center',
              style: { fontStyle: 'bold' },
            });
          });
          const underline = Rect({ width: 'fill', height: 2, color: theme.colors.focusRing });
          underline.setAlpha(0);
          refs.levelUnderlines.push(underline);
          if (levelUp.chips.length > 0) {
            Row({ width: 'fill', gap: 8, wrap: true, justifyContent: 'center' }, () => {
              for (const chip of levelUp.chips) {
                Panel(
                  {
                    padding: { top: 6, bottom: 6, left: 14, right: 14 },
                    variant: 'surface',
                    radius: 999,
                    border: true,
                  },
                  () => {
                    Text(chip.text, { size: 'sm', tone: 'primary' });
                  },
                );
              }
            });
          }
        });
      }),
    );
  }
  reveal(
    Row({ width: 'fill', gap: 12, justifyContent: 'center', alignItems: 'center' }, () => {
      Text('生命', { size: 'sm', tone: 'muted' });
      Absolute({ width: 170, height: 10 }, () => {
        Rect({
          position: 'absolute',
          left: 0,
          top: 0,
          width: 170,
          height: 10,
          color: theme.colors.surfaceHover,
        });
        const hpFill = Rect({
          position: 'absolute',
          left: 0,
          top: 0,
          width: 170,
          height: 10,
          color: view.kind !== 'victory' ? theme.colors.success : theme.colors.danger,
        });
        hpFill.setScale(view.hp.ratio, 1);
      });
      Text(view.hpValueText, { size: 'md', tone: 'default' });
    }),
  );
}

/**
 * 掉落块（2026-12-16 任务 2）：一块 `surfaceAlt` 面板，逐行「名称 ×数量」。
 *
 * 只在**胜利**有掉落时建（战败报告里 `drops` 为空 → 整块不出现）。
 * 名称已经在 `src/rpg/drops.ts` 解析好（碎片走 `fragmentName()`，碎屑走物品名），
 * UI 不认识 id。
 */
function composeDropsBlock(
  view: SettlementView,
  reveal: RevealNode,
  theme: ReturnType<typeof getTheme>,
): void {
  if (view.drops.length === 0) return;
  reveal(
    Panel(
      { width: 'fill', padding: 16, gap: 8, variant: 'surfaceAlt', radius: 8, name: 'settlement-drops' },
      () => {
        Row({ width: 'fill', gap: 8, alignItems: 'center' }, () => {
          Rect({ width: 3, height: 18, color: theme.colors.focusRing });
          Text('掉落', { size: 'sm', tone: 'primary' });
          Rect({ grow: 1, height: 1, color: theme.colors.primary, alpha: 0.3 });
          Text(`◆ ${view.drops.length}`, { size: 'xs', tone: 'muted' });
        });
        for (const line of view.drops) {
          // 每行一枚碎片宝石：碎片按情绪/品格色，识能碎屑走金色（同一份主题色表）。
          const paint = dropIconFor(line);
          Row({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
            const icon = Image({ texture: paint.texture, width: 26, height: 26, fit: 'contain' });
            icon.image.setTint(paint.tint);
            Text(line.name, { size: 'sm' });
            Spacer({ grow: 1 });
            Text(`×${line.count}`, { size: 'sm', tone: 'primary' });
          });
        }
      },
    ),
  );
}

/** 升级高光：星标回弹 + 升级标题下金光扫过。`reduced` 下不建任何 tween。 */
function flashedLevel(
  scene: Phaser.Scene,
  reduced: boolean,
  timeline: VictoryTimeline,
  refs: SettlementRefs,
  motion: Phaser.Tweens.Tween[],
): void {
  if (reduced) return;
  for (const underline of refs.levelUnderlines) {
    scene.tweens.killTweensOf(underline);
    underline.setScale(0.08, 1);
    underline.setAlpha(1);
    motion.push(
      scene.tweens.add({
        targets: underline,
        scaleX: 1,
        duration: Math.max(1, Math.round(timeline.flashMs * 0.7)),
        ease: 'Cubic.easeOut',
      }),
    );
    motion.push(
      scene.tweens.add({
        targets: underline,
        alpha: 0,
        duration: Math.max(1, Math.round(timeline.flashMs * 0.8)),
        delay: Math.max(1, Math.round(timeline.flashMs * 0.6)),
        ease: 'Quad.easeIn',
      }),
    );
  }
  for (const star of refs.levelStars) {
    scene.tweens.killTweensOf(star);
    star.setScale(1);
    motion.push(
      scene.tweens.add({
        targets: star,
        scale: 1.7,
        duration: 150,
        yoyo: true,
        repeat: 1,
        ease: 'Quad.easeOut',
      }),
    );
  }
}

/**
 * 数值滚动：`reduced`、没有报告、或本次 0 经验时直接落终态（不滚）。
 *
 * 0 经验在失败结算里很常见（本场经验 < 10 → 10% 向下取整为 0），这条分支保证
 * 「0 经验不滚也不崩」——和 `test/battle-victory-wiring.test.ts` 的契约一致。
 */
function animateSettlementValues(params: {
  readonly scene: Phaser.Scene;
  readonly reduced: boolean;
  readonly timeline: VictoryTimeline;
  readonly view: SettlementView | null;
  readonly report: BattleVictoryReport | null;
  readonly playback?: SettlementPlayback;
  readonly skip: SettlementSkip;
  readonly revealed: readonly { node: Widget }[];
  readonly refs: SettlementRefs;
  readonly motion: Phaser.Tweens.Tween[];
}): void {
  const { scene, reduced, timeline, view, report, refs, motion } = params;
  if (!view) return;
  const showEnd = () => {
    refs.gained.value = view.expGained;
    refs.level.value = view.end.level;
    refs.exp.value = view.end.exp;
    refs.need.value = view.end.need;
    refs.expFill.node?.setScale(view.end.ratio, 1);
    refs.glint.node?.setAlpha(0);
    params.skip.pending.value = false;
    const panel = params.skip.panel;
    if (panel) {
      panel.onActivate = null;
      panel.focusable = false;
      panel.a11y = null;
      panel.disableInteractive();
    }
  };
  if (reduced || !report || view.expGained <= 0) {
    showEnd();
    return;
  }
  params.skip.finish = () => {
    for (const tween of motion) tween.stop();
    motion.length = 0;
    for (const { node } of params.revealed) node.setAlpha(1).setScale(1);
    for (const star of refs.levelStars) star.setScale(1);
    for (const line of refs.levelUnderlines) line.setAlpha(0);
    showEnd();
  };
  const source = report;
  let lastLevel = view.start.level;
  motion.push(
    scene.tweens.addCounter({
      from: 0,
      to: view.expGained,
      delay: timeline.baseDelayMs + timeline.counterDelayMs,
      duration: timeline.counterMs,
      ease: 'Cubic.easeOut',
      onUpdate: (tween) => {
        const shown = Math.round(tween.getValue() ?? 0);
        refs.gained.value = shown;
        const snapshot = expSnapshotAt(source.levelBefore, source.expBefore, shown);
        refs.level.value = snapshot.level;
        refs.exp.value = snapshot.exp;
        refs.need.value = snapshot.need;
        refs.expFill.node?.setScale(snapshot.ratio, 1);
        // 数字滚动的光效：一道亮块沿经验条从左扫到右，两端收成 0（不会在条外留残影）。
        const progress = tween.progress;
        const trackWidth = refs.expTrack.node?.width ?? 0;
        refs.glint.x.value = -GLINT_WIDTH + (trackWidth + GLINT_WIDTH) * progress;
        refs.glint.node?.setAlpha(0.55 * Math.sin(Math.PI * progress));
        if (snapshot.level > lastLevel) {
          lastLevel = snapshot.level;
          flashedLevel(scene, reduced, timeline, refs, motion);
        }
      },
      onComplete: () => {
        showEnd();
        params.playback?.finish();
        // 落定那一下 `+N` 弹一下（只动 scale，不碰布局）。
        const gainedNode = refs.gainedNode.node;
        if (gainedNode) {
          scene.tweens.killTweensOf(gainedNode);
          motion.push(
            scene.tweens.add({
              targets: gainedNode,
              scale: 1.18,
              duration: 130,
              yoyo: true,
              ease: 'Quad.easeOut',
            }),
          );
        }
      },
    }),
  );
}

/** 分块错峰淡入 + 标题浮起；`reduced` 下不设 alpha、不建 tween（直接终态）。 */
function revealSettlement(
  params: {
    readonly scene: Phaser.Scene;
    readonly reduced: boolean;
    readonly timeline: VictoryTimeline;
    readonly revealed: readonly { readonly node: Widget; readonly order: number }[];
    readonly titleNode: Widget | null;
    readonly motion: Phaser.Tweens.Tween[];
  },
): void {
  const { scene, reduced, timeline, revealed, titleNode, motion } = params;
  if (reduced) return;
  for (const item of revealed) {
    if (item.node === titleNode) continue;
    motion.push(
      scene.tweens.add({
        targets: item.node,
        alpha: 1,
        duration: timeline.fadeMs,
        delay: timeline.baseDelayMs + item.order * timeline.staggerMs,
        ease: 'Sine.easeOut',
      }),
    );
  }
  if (titleNode) {
    motion.push(
      scene.tweens.add({
        targets: titleNode,
        alpha: 1,
        scale: 1,
        duration: timeline.fadeMs + 90,
        delay: timeline.baseDelayMs + 2 * timeline.staggerMs,
        ease: 'Back.easeOut',
      }),
    );
  }
}

/**
 * 失败结算卡（2026-12-12 邮件 uid=257 升级）。
 *
 * 保留原来的标题 / 剧情文案 / hint / 按钮，新增结算区：经验（本场 10%）+ 经验条
 * 从战前滚到战后 + 升级块 + 「生命 已恢复至 X/X」。入场与节拍沿用胜利卡那一套
 * （`victoryTimeline`；`prefers-reduced-motion` 全部归 0），卡片从 0.92 浮起淡入
 * 交给 modal 转场，这里不手写 tween 时间。
 */
export function openBattleDefeat(
  mvvm: MVVMPlugin,
  options: {
    readonly playback?: SettlementPlayback;
    /** 动画宿主（modal 本身在同一个场景里）；reduced 下不会用到 tween。 */
    readonly scene: Phaser.Scene;
    readonly reduced: boolean;
    readonly preview: boolean;
    /** 预览也允许「回场景」（见胜利卡同名字段）。 */
    readonly allowReturn?: boolean;
    readonly presentation: ReturnType<typeof defeatPresentation>;
    readonly lines: readonly string[];
    /** 失败结算：经验（本场 10%）/ 升级 / 生命已恢复。预览里是只算不存的演示数据。 */
    readonly report?: BattleVictoryReport | null;
    readonly wakeLabel?: string;
    readonly onRestart: () => void;
    readonly onTitle: () => void;
    readonly onWake: () => void;
    readonly onClose: () => void;
  },
): ModalHandle {
  const theme = getTheme();
  const { presentation } = options;
  const story = presentation.kind === 'story';
  const tone = story ? 'primary' : 'danger';
  const trim = story ? 'gold' : 'danger';
  const view = options.report ? buildSettlementView(options.report, presentation.kind) : null;
  const timeline = victoryTimeline(options.reduced);
  const reduced = options.reduced;
  const motion: Phaser.Tweens.Tween[] = [];
  const refs = createSettlementRefs(view);
  const skip = settlementSkip(!reduced && options.playback?.seen === true && (view?.expGained ?? 0) > 0);

  const revealed: { readonly node: Widget; readonly order: number }[] = [];
  const reveal: RevealNode = <T extends Widget>(node: T): T => {
    if (!reduced) node.setAlpha(0);
    revealed.push({ node, order: revealed.length });
    return node;
  };
  let titleNode: Widget | null = null;

  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel(
        { width: 640, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 },
        () => {
          Column({ width: 'fill', gap: 0 }, () => {
            // 金殿只留金色回纹和剧情题签，不挂碎裂或胜利徽章。
            reveal(Panel({ width: 'fill', height: 6, variant: tone, radius: 0 }));
            // 压边下面一条回纹带（程序绘制），卡片底边再压一条：整张卡有一圈「印出来的边」。
            composeMeander(options.scene, trim);
            Column({ width: 'fill', padding: 28, gap: 14 }, () => {
              reveal(
                Row({ width: 'fill', gap: 10, justifyContent: 'center', alignItems: 'center' }, () => {
                  Rect({ width: 28, height: 2, color: theme.colors[tone] });
                  Text(presentation.caption, { size: 'xs', tone: 'muted', align: 'center' });
                  Rect({ width: 28, height: 2, color: theme.colors[tone] });
                }),
              );
              if (!story) reveal(composeCrest(options.scene, 'danger'));
              titleNode = reveal(
                Text(presentation.title, {
                  size: 'xl',
                  tone,
                  align: 'center',
                  style: { fontStyle: 'bold' },
                }),
              );
              if (!reduced) titleNode.setScale(0.94);
              const storyLines = options.lines;
              if (storyLines.length > 0) {
                reveal(Text(storyLines.join('\n'), { size: 'md', align: 'center', tone: 'default' }));
              }
              if (view) composeSettlementBlock(view, refs, reveal, theme, skip);
              if (presentation.kind === 'story') {
                reveal(Text(presentation.hint, { size: 'sm', tone: 'primary', align: 'center' }));
              }
              if (options.preview) {
                reveal(
                  Text('预览模式 · 结算不写入存档', {
                    size: 'xs',
                    tone: 'muted',
                    align: 'center',
                  }),
                );
              }
              reveal(
                Row({ width: 'fill', gap: 12, justifyContent: 'center' }, () => {
                  if (options.preview && options.allowReturn !== true) {
                    Button('重开战斗', {
                      variant: 'secondary',
                      size: 'md',
                      width: 200,
                      onClick: () => {
                        if (skip.consume()) return;
                        modal?.close();
                        options.onRestart();
                      },
                    });
                    Button('返回标题', {
                      variant: 'primary',
                      size: 'md',
                      width: 200,
                      onClick: () => {
                        if (skip.consume()) return;
                        modal?.close();
                        options.onTitle();
                      },
                    });
                  } else if (options.preview) {
                    // 探索预览里战败：回场景接着走（结算仍是内存演示，不写盘）。
                    Button('重开战斗', {
                      variant: 'secondary',
                      size: 'md',
                      width: 200,
                      onClick: () => {
                        if (skip.consume()) return;
                        modal?.close();
                        options.onRestart();
                      },
                    });
                    Button(options.wakeLabel ?? '回慈宁宫', {
                      variant: 'primary',
                      size: 'md',
                      width: 200,
                      onClick: () => {
                        if (skip.consume()) return;
                        modal?.close();
                        options.onWake();
                      },
                    });
                  } else {
                    Button(options.wakeLabel ?? '醒来', {
                      variant: 'primary',
                      size: 'lg',
                      width: 260,
                      onClick: () => {
                        if (skip.consume()) return;
                        modal?.close();
                        options.onWake();
                      },
                    });
                  }
                }),
              );
            });
            composeMeander(options.scene, trim);
          });
        },
      );
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      dismissible: false,
      name: 'ch01-battle-defeat',
      // 战败时别把舞台压到全黑：默认遮罩 0.5 叠在本来就暗的战场 + 暗角上，失败卡背后只剩一片黑。
      // 0.3 仍能把卡片托起来，但倒地的角色和地面还看得见。
      scrim: 0.3,
      transition: reduced
        ? false
        : {
            enter: { duration: 320, easing: 'outCubic', fromAlpha: 0, fromScale: 0.92 },
            exit: { duration: 160, easing: 'inCubic', toAlpha: 0, toScale: 0.98 },
          },
      onClose: () => {
        for (const tween of motion) tween.stop();
        motion.length = 0;
        options.onClose();
      },
    },
  );

  animateSettlementValues({
    scene: options.scene,
    reduced,
    timeline,
    view,
    report: options.report ?? null,
    refs,
    playback: options.playback,
    skip,
    revealed,
    motion,
  });
  revealSettlement({
    scene: options.scene,
    reduced,
    timeline,
    revealed,
    titleNode,
    motion,
  });
  return modal;
}

/**
 * 打赢后的收尾卡（2026-12-05 邮件 uid=239 美化版）。
 *
 * 「一场小赢」的结算：卡片从 0.92 浮起淡入（modal transition），内容分块错峰出现，
 * 经验数字/进度条从战前滚到战后，升级那一刻金色高光扫过升级块。
 * `prefers-reduced-motion`（或设置里的 reduced）下所有动画时长归 0，直接落终态。
 *
 * 信息一项不少：经验、升级、属性成长、当前生命、结算文案、回御膳房按钮。
 * 预览里的胜利仍给「重开 / 返回标题」，不把验收者扔回一张没打开的地图。
 *
 * 结算区与失败卡共用 `composeSettlementBlock` / `animateSettlementValues`，
 * 数值只走 `buildVictoryView`（= `buildSettlementView(report, 'victory')`）这一份。
 */
export function openBattleVictory(
  mvvm: MVVMPlugin,
  callbacks: {
    readonly playback?: SettlementPlayback;
    /** 动画宿主（modal 本身在同一个场景里）；reduced 下不会用到 tween。 */
    scene: Phaser.Scene;
    reduced: boolean;
    title: string;
    lines: readonly string[];
    /** 战斗结算：经验 / 升级 / 当前生命。预览里是只算不存的演示数据。 */
    report?: BattleVictoryReport | null;
    preview: boolean;
    /**
     * 预览也允许「回场景」（2026-12-19 复核）：从慈宁宫**探索预览**进战斗时，
     * 打完要能接着走，不能只剩「重开/返回标题」。只换按钮组，不改变 preview 的「不写盘」语义。
     */
    allowReturn?: boolean;
    returnLabel?: string;
    onReturn: () => void;
    onRestart: () => void;
    onTitle: () => void;
    onClose: () => void;
  },
): ModalHandle {
  const theme = getTheme();
  const view = callbacks.report ? buildVictoryView(callbacks.report) : null;
  const timeline = victoryTimeline(callbacks.reduced);
  const reduced = callbacks.reduced;
  const motion: Phaser.Tweens.Tween[] = [];
  const refs = createSettlementRefs(view);
  const skip = settlementSkip(!reduced && callbacks.playback?.seen === true && (view?.expGained ?? 0) > 0);

  /** 分块出现的顺序 = 创建顺序；reduced 下不设透明，直接是终态。 */
  const revealed: { readonly node: Widget; readonly order: number }[] = [];
  const reveal: RevealNode = <T extends Widget>(node: T): T => {
    if (!reduced) node.setAlpha(0);
    revealed.push({ node, order: revealed.length });
    return node;
  };
  let titleNode: Widget | null = null;

  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel(
        { width: 640, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 },
        () => {
          Column({ width: 'fill', gap: 0 }, () => {
            // 顶部一道鎏金压边：先出现，给「这张卡是奖励」定调。
            reveal(Panel({ width: 'fill', height: 6, variant: 'primary', radius: 0 }));
            // 压边下面一条回纹带（程序绘制），卡片底边再压一条。
            composeMeander(callbacks.scene, 'gold');
            Column({ width: 'fill', padding: 28, gap: 14 }, () => {
              reveal(
                Row({ width: 'fill', gap: 10, justifyContent: 'center', alignItems: 'center' }, () => {
                  Rect({ width: 28, height: 2, color: theme.colors.primary });
                  Text(callbacks.title, { size: 'xs', tone: 'muted', align: 'center' });
                  Rect({ width: 28, height: 2, color: theme.colors.primary });
                }),
              );
              reveal(composeCrest(callbacks.scene, 'gold'));
              titleNode = reveal(
                Text('战斗胜利', {
                  size: 'xl',
                  tone: 'primary',
                  align: 'center',
                  style: { fontStyle: 'bold' },
                }),
              );
              if (!reduced) titleNode.setScale(0.94);
              reveal(
                Row({ width: 'fill', justifyContent: 'center' }, () => {
                  Panel(
                    {
                      padding: { top: 8, bottom: 8, left: 18, right: 18 },
                      variant: 'surfaceAlt',
                      radius: 999,
                    },
                    () => {
                      Text('小 赢 一 把', { size: 'xs', tone: 'primary', align: 'center' });
                    },
                  );
                }),
              );
              if (view) composeSettlementBlock(view, refs, reveal, theme, skip);
              // 掉落只挂在胜利卡上（战败没有掉落；DESIGN-GROWTH §4.2）。
              if (view) composeDropsBlock(view, reveal, theme);
              if (callbacks.lines.length > 0) {
                reveal(
                  Text(callbacks.lines.join('\n'), {
                    size: 'md',
                    align: 'center',
                    tone: 'default',
                  }),
                );
              }
              if (callbacks.preview) {
                reveal(
                  Text('预览：奖励按本场战斗结算，不写入存档。', {
                    size: 'xs',
                    tone: 'muted',
                    align: 'center',
                  }),
                );
              }
              reveal(
                Row({ width: 'fill', gap: 12, justifyContent: 'center' }, () => {
                  if (callbacks.preview && callbacks.allowReturn !== true) {
                    Button('重开战斗', {
                      variant: 'secondary',
                      size: 'md',
                      width: 200,
                      onClick: () => {
                        if (skip.consume()) return;
                        modal?.close();
                        callbacks.onRestart();
                      },
                    });
                    Button('返回标题', {
                      variant: 'primary',
                      size: 'md',
                      width: 200,
                      onClick: () => {
                        if (skip.consume()) return;
                        modal?.close();
                        callbacks.onTitle();
                      },
                    });
                  } else if (callbacks.preview) {
                    // 探索预览进战斗：能回场景接着走（仍然不写盘，结算只在内存里）。
                    Button('重开战斗', {
                      variant: 'secondary',
                      size: 'md',
                      width: 200,
                      onClick: () => {
                        if (skip.consume()) return;
                        modal?.close();
                        callbacks.onRestart();
                      },
                    });
                    Button(callbacks.returnLabel ?? '回慈宁宫', {
                      variant: 'primary',
                      size: 'md',
                      width: 200,
                      onClick: () => {
                        if (skip.consume()) return;
                        modal?.close();
                        callbacks.onReturn();
                      },
                    });
                  } else {
                    Button(callbacks.returnLabel ?? '回御膳房', {
                      variant: 'primary',
                      size: 'lg',
                      width: 280,
                      onClick: () => {
                        if (skip.consume()) return;
                        modal?.close();
                        callbacks.onReturn();
                      },
                    });
                  }
                }),
              );
            });
            composeMeander(callbacks.scene, 'gold');
          });
        },
      );
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      dismissible: false,
      name: 'ch01-battle-victory',
      transition: reduced
        ? false
        : {
            enter: { duration: 320, easing: 'outCubic', fromAlpha: 0, fromScale: 0.92 },
            exit: { duration: 160, easing: 'inCubic', toAlpha: 0, toScale: 0.98 },
          },
      onClose: () => {
        for (const tween of motion) tween.stop();
        motion.length = 0;
        callbacks.onClose();
      },
    },
  );

  // ---- 入场与数值滚动（modal.open 之后才开始，此时 widget 已建好）
  animateSettlementValues({
    scene: callbacks.scene,
    reduced,
    timeline,
    view,
    report: callbacks.report ?? null,
    refs,
    playback: callbacks.playback,
    skip,
    revealed,
    motion,
  });
  revealSettlement({
    scene: callbacks.scene,
    reduced,
    timeline,
    revealed,
    titleNode,
    motion,
  });
  return modal;
}

/** 图文共用整卡热区。按下时和键盘聚焦时都绘制主题焦点框。 */
function attackCard(
  model: {
    name: string;
    icon: string;
    badge: string;
    desc: string;
    disabled: boolean;
    traits?: string;
  },
  select: () => void,
  recent = false,
): void {
  const { name, icon, badge, desc, disabled, traits } = model;
  const card = Panel({
    name, label: [name, badge, traits, desc].filter(Boolean).join('，'),
    width: 'fill', direction: 'horizontal', alignItems: 'center', padding: 18, gap: 18,
    variant: 'surfaceAlt', interactive: true, radius: 8,
  }, () => {
    const image = Image({ texture: icon, width: 64, height: 64 });
    if (traits) image.image.setTint(disabled ? AVM_THEME.colors.textMuted : AVM_THEME.colors.focusRing);
    Column({ width: 'fill', gap: 6 }, () => {
      Row({ width: 'fill', alignItems: 'center' }, () => {
        Text(name, { size: 'lg', tone: disabled ? 'muted' : recent ? 'primary' : 'default' });
        if (recent && !traits) Text(' · 上次', { size: 'sm', tone: disabled ? 'muted' : 'primary' });
        Spacer({ grow: 1 });
        if (traits && disabled) {
          const icon = Image({ texture: UI_ICON_KEYS.will, width: 28, height: 28 });
          icon.image.setTint(AVM_THEME.colors.focusRing).setName('will-shortage');
          if (!resolveReducedMotion()) {
            const blink = icon.scene.tweens.add({
              targets: icon.image, alpha: 0.3, duration: 180, yoyo: true, repeat: 1,
            });
            icon.once('destroy', () => blink.stop());
          }
        }
        Text(traits && disabled ? badge.replace(/^◆ /, '') : badge, {
          size: 'md', tone: disabled ? 'warning' : 'primary',
        });
      });
      if (traits) Text(recent ? `上次 · ${traits}` : traits, { size: 'sm', tone: disabled ? 'muted' : 'primary' });
      Text(desc, { size: 'sm', tone: disabled ? 'muted' : 'default', wrap: true });
    });
  });
  card.focusRingOnPointer = true;
  card.setEnabled(!disabled);
  card.onActivate = select;
}

/** 点「攻击」先选技能；一个技能也走这个窗口。目标在技能选好后再点敌人选择。 */
export function openBattleSkill(
  mvvm: MVVMPlugin,
  options: {
    readonly will: number;
    readonly skills: readonly BattleSkillCard[];
    readonly recent?: string | null;
    /** 攻击道具：和技能并列展示，但选中后走 attack-item，不算技能。 */
    readonly items?: readonly BattleItemOption[];
    readonly onSelect: (skillId: string) => void;
    readonly onSelectItem?: (itemId: ItemId) => void;
    readonly onClose: () => void;
  },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 648, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader('选择技能', { subtitle: `当前意志 ${options.will}　·　选好后点底栏技能图标取消` });
        Column({ width: 'fill', padding: 24, gap: Math.max(14, TOUCH?.gap ?? 0) }, () => {
          if (options.skills.length === 0) {
            Text('没有可用技能。', { size: 'sm', tone: 'muted', align: 'center' });
          }
          for (const skill of options.skills) {
            attackCard(skill, () => {
              modal?.close();
              options.onSelect(skill.id);
            }, options.recent === skill.id);
          }
          if (options.items?.length) {
            goldRule('fill');
            Row({ width: 'fill', gap: 10, alignItems: 'center', justifyContent: 'center' }, () => {
              Image({ texture: UI_ICON_KEYS.item, width: 30, height: 30 });
              Text('攻击道具', { size: 'md' });
            });
            for (const item of options.items) {
              attackCard({
                ...item,
                icon: ITEM_ICON_KEYS[item.id],
                badge: `×${item.count}`,
                disabled: item.count <= 0 || !options.onSelectItem,
              }, () => {
                modal?.close();
                options.onSelectItem?.(item.id);
              }, options.recent === `item:${item.id}`);
            }
          }
          goldRule('fill');
          Row({ width: 'fill', justifyContent: 'center' }, () => {
            iconButton('取消', UI_ICON_KEYS.back, {
              variant: 'secondary',
              size: 'md',
              width: 200,
              onClick: () => {
                modal?.close();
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
      name: 'ch01-battle-skill',
      onClose: options.onClose,
    },
  );
  return modal;
}


export interface BattleItemOption {
  readonly id: ItemId;
  readonly name: string;
  readonly desc: string;
  readonly count: number;
}

/** 战斗物品按钮：只列 `battle` 上下文的消耗品（不含攻击道具）。 */
export function openBattleItems(
  mvvm: MVVMPlugin,
  options: {
    /** 场景实例：有库存的那颗按钮是主按钮，图标要染 `onPrimary`。 */
    readonly scene: Phaser.Scene;
    readonly items: readonly BattleItemOption[];
    readonly onSelect: (itemId: string) => void;
    readonly onClose: () => void;
  },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 620, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader('战斗物品', { subtitle: '使用物品会消耗本回合；不是攻击，会回复 1 点意志。' });
        Column({ width: 'fill', padding: 24, gap: 12 }, () => {
          if (options.items.length === 0) {
            Text('没有可用的战斗物品。', { size: 'sm', tone: 'muted', align: 'center' });
          }
          for (const item of options.items) {
            const usable = item.count > 0;
            Column({ width: 'fill', gap: 4 }, () => {
              iconButton(
                `${item.name} ×${item.count}`,
                usable
                  ? tintedIcon(options.scene, UI_ICON_KEYS.item, AVM_THEME.colors.onPrimary)
                  : UI_ICON_KEYS.item,
                {
                  variant: usable ? 'primary' : 'secondary',
                  size: 'md',
                  width: 520,
                  disabled: !usable,
                  onClick: () => {
                    if (!usable) return;
                    modal?.close();
                    options.onSelect(item.id);
                  },
                },
              );
              Text(item.desc, { size: 'sm', tone: 'muted', wrap: true, maxLines: 2 });
            });
          }
          goldRule('fill');
          Row({ width: 'fill', justifyContent: 'center' }, () => {
            iconButton('取消', UI_ICON_KEYS.back, {
              variant: 'secondary',
              size: 'md',
              width: 200,
              onClick: () => {
                modal?.close();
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
      name: 'ch01-battle-items',
      onClose: options.onClose,
    },
  );
  return modal;
}

export type {
  BattleCodexEntry,
  BattleCodexSkill,
  BattleCodexStatus,
  BattleCodexStatusTable,
  BattleCodexUnit,
} from '../battle/codex-entries';

/** 图鉴句柄：多几个只读状态，验收脚本可以直接断言「现在是列表/详情/状态表、选的是哪条哪方」。 */
export interface BattleCodexHandle extends ModalHandle {
  readonly openDetail: (id: string) => void;
  readonly openStatusTable: () => void;
  readonly view: 'list' | 'detail' | 'status';
  readonly selectedId: string | null;
  readonly selectedSide: 'party' | 'enemy' | null;
}

/** 图鉴列表每行高（设计 px）：72 头像 + 上下 14 内边距 + 名/数值/招式三行。 */
const CODEX_ROW_HEIGHT = 136;
const CODEX_ROW_GAP = 12;
/** 「我方」「敌方」分组标题行高。 */
const CODEX_GROUP_HEAD_HEIGHT = 28;
const CODEX_HEAD = 72;
const CODEX_DETAIL_HEAD = 88;
/** 列表一屏最多露 4 整行；更多条目在 Scroll 里滚（视口按整项边界对齐，不切半行）。 */
const CODEX_LIST_VISIBLE_ROWS = 4;
const CODEX_LIST_MAX_HEIGHT =
  CODEX_GROUP_HEAD_HEIGHT * 2 + CODEX_ROW_HEIGHT * CODEX_LIST_VISIBLE_ROWS + CODEX_ROW_GAP * 5;
/** 详情滚动视口的估算：属性块 + 标题 + 每个技能块 + 当前状态块。 */
const CODEX_DETAIL_BASE_HEIGHT = 384;
const CODEX_DETAIL_SKILL_HEIGHT = 145;
const CODEX_DETAIL_STATUS_BASE = 76;
const CODEX_DETAIL_STATUS_LINE = 56;
const CODEX_DETAIL_UNKNOWN_HEIGHT = 500;
const CODEX_DETAIL_MAX_HEIGHT = 980;
/** 状态表滚动视口高度。 */
const CODEX_STATUS_VIEWPORT_HEIGHT = 920;

type CodexListItem =
  | { readonly kind: 'group'; readonly side: 'party' | 'enemy' }
  | { readonly kind: 'row'; readonly entry: BattleCodexEntry };

/** 列表项顺序：先「我方」组，再「敌方」组；同组保持装配顺序。 */
function codexListItems(entries: readonly BattleCodexEntry[]): CodexListItem[] {
  const items: CodexListItem[] = [];
  for (const side of ['party', 'enemy'] as const) {
    const sideEntries = entries.filter((entry) => entry.side === side);
    if (sideEntries.length === 0) continue;
    items.push({ kind: 'group', side });
    for (const entry of sideEntries) items.push({ kind: 'row', entry });
  }
  return items;
}

function codexListItemHeight(item: CodexListItem): number {
  return item.kind === 'group' ? CODEX_GROUP_HEAD_HEIGHT : CODEX_ROW_HEIGHT;
}

/** 视口高度：内容不超过上限时全露；超过时截在某一整项（分组头/整行）的底边，不切半行。 */
function codexListHeight(items: readonly CodexListItem[]): number {
  if (items.length === 0) return CODEX_ROW_HEIGHT;
  const contentHeight =
    items.reduce((sum, item) => sum + codexListItemHeight(item), 0) +
    (items.length - 1) * CODEX_ROW_GAP;
  if (contentHeight <= CODEX_LIST_MAX_HEIGHT) return Math.max(CODEX_ROW_HEIGHT, contentHeight);
  let total = 0;
  let boundary = 0;
  for (let index = 0; index < items.length; index += 1) {
    if (index > 0) total += CODEX_ROW_GAP;
    total += codexListItemHeight(items[index]!);
    if (total > CODEX_LIST_MAX_HEIGHT) break;
    boundary = total;
  }
  return Math.max(CODEX_ROW_HEIGHT, boundary);
}

function codexDetailViewportHeight(entry: BattleCodexEntry): number {
  if (!entry.known) return CODEX_DETAIL_UNKNOWN_HEIGHT;
  const skillCount = entry.skills.length;
  const skills = skillCount === 0 ? 60 : skillCount * CODEX_DETAIL_SKILL_HEIGHT;
  const statusCount = entry.instances.reduce(
    (sum, unit) => sum + unit.statuses.length,
    0,
  );
  const instanceHeads = entry.instances.length > 1 ? entry.instances.length * 50 : 0;
  const statusBlock =
    CODEX_DETAIL_STATUS_BASE + statusCount * CODEX_DETAIL_STATUS_LINE + instanceHeads;
  return Math.min(
    CODEX_DETAIL_MAX_HEIGHT,
    CODEX_DETAIL_BASE_HEIGHT + skills + statusBlock,
  );
}

/**
 * 图鉴的滚动窗口：**必须包在一个只装它的 Column 里**（Scroll 的局部 y = 0）。
 *
 * 实测（2026-12-28，真 Chromium 390×844）：`Scroll` 直接放在前置了文字/金线的 Column 里时，
 * 它的 WebGL 裁切相机按局部 y（本处 34）再偏移一次，内容整体下移、视口底边把最后一行切半。
 * 外包一层 0 位移 Column 后 Scroll 的局部 y 回到 0，裁切矩形与内容重新对齐。
 */
function codexScroll(
  options: { readonly name: string; readonly height: number },
  content: () => void,
): void {
  Column({ width: 'fill' }, () => {
    const scroll = Scroll({ height: options.height, width: 'fill', name: options.name }, content);
    // ScrollView 默认自己也是可聚焦控件；Tab 会先在它上面停一格、方向键又被视口吞掉。
    // 图鉴的键盘/手柄游走目标是**行**（滚动由聚焦行自动 reveal），所以把视口本身移出焦点集合。
    scroll.focusable = false;
  });
}

/** 头像 / 剪影 + 扫描框：未知怪用程序剪影，已知怪挂头像 key；两者同一框。 */
function codexHead(
  scene: Phaser.Scene,
  entry: BattleCodexEntry,
  size: number,
  unknownPortrait: string,
): void {
  const portrait = entry.known && entry.headKey ? entry.headKey : unknownPortrait;
  const head = Image({ texture: portrait, width: size, height: size });
  // 图鉴只标记扫描范围，不改头像尺寸；未知剪影和已知头像沿用同一框。
  const frame = scene.add.graphics().fillStyle(TRACK_SKY, 0.78);
  for (const x of [0, size]) {
    for (const y of [0, size]) {
      frame.fillRect(x ? size - 12 : 0, y ? size - 3 : 0, 12, 3);
      frame.fillRect(x ? size - 3 : 0, y ? size - 12 : 0, 3, 12);
    }
  }
  head.add(frame);
}

function codexAttributeCell(attr: BattleCodexAttribute, known: boolean): void {
  Column({ width: 'fill', gap: 2 }, () => {
    Text(attr.label, { size: 'xs', tone: 'muted' });
    Text(attr.value, { size: 'sm', tone: known ? 'primary' : 'muted' });
  });
}

/** 详情页里的一个技能块：名称 + 类型标签 + 完整描述（不截断，换行自适应）。 */
function codexSkillBlock(skill: BattleCodexSkill): void {
  const tag =
    skill.kind === 'passive'
      ? '被动'
      : skill.kind === 'buff'
        ? '辅助'
        : skill.kind === 'summon'
          ? '召唤'
          : null;
  Panel({ width: 'fill', padding: 14, gap: 6, variant: 'surfaceAlt', radius: 8 }, () => {
    Row({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
      Text(skill.name, { size: 'md', tone: 'primary' });
      if (tag !== null) Text(tag, { size: 'xs', tone: 'muted' });
      if (skill.level !== undefined && skill.level > 1) {
        Text(`Lv.${skill.level}`, { size: 'xs', tone: 'muted' });
      }
    });
    Text(skill.desc, { size: 'sm', tone: 'muted', wrap: true });
  });
}

/** 状态一行：▲/▼ + 名称（增益/减益）· 叠加分类 + 效果 + 剩余行动数；详情可附来源技能名。 */
function codexStatusLine(status: BattleCodexStatus, includeSkill: boolean): string {
  const mark = status.kind === 'buff' ? '▲' : '▼';
  const source = status.sourceName ?? status.sourceId;
  const skill = includeSkill ? `「${status.skillName}」` : '';
  return `${mark} ${status.name}（${status.kindLabel}）· ${status.stackableText}　${status.effectText}，还剩 ${status.remainingTurns} 次自己的行动 · 来源：${source}${skill}`;
}

/** 详情页「当前状态」：逐实例列出（同类型多只标 #n）；未知怪调用方已挡掉。 */
function codexEntryStatuses(entry: BattleCodexEntry): void {
  const units = codexVisibleInstances(entry);
  const total = units.reduce((sum, unit) => sum + unit.statuses.length, 0);
  if (total === 0) {
    Text('当前没有生效中的 buff / debuff。', { size: 'sm', tone: 'muted', wrap: true });
    return;
  }
  for (const unit of units) {
    if (unit.statuses.length === 0) continue;
    if (units.length > 1) Text(unit.label, { size: 'sm', tone: 'primary' });
    for (const status of unit.statuses) {
      Text(codexStatusLine(status, true), {
        size: 'sm',
        tone: status.kind === 'buff' ? 'primary' : 'danger',
        wrap: true,
      });
    }
  }
}

/** 状态表里的一个单位块：无状态给一行「无」，有状态逐条列出（来源只给单位名，不给未知怪技能名）。 */
function codexStatusTableUnit(unit: BattleCodexUnit): void {
  if (unit.statuses.length === 0) {
    Text(`${unit.label}　无`, { size: 'sm', tone: 'muted', wrap: true });
    return;
  }
  Panel({ width: 'fill', padding: 12, gap: 4, variant: 'surfaceAlt', radius: 8 }, () => {
    Row({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
      Text(unit.label, { size: 'sm', tone: 'primary' });
      Text(`HP ${unit.hp}/${unit.maxHp} · 暴击 ${unit.crit} · 闪避 ${unit.dodge}`, {
        size: 'xs',
        tone: 'muted',
      });
    });
    for (const status of unit.statuses) {
      Text(codexStatusLine(status, false), {
        size: 'sm',
        tone: status.kind === 'buff' ? 'primary' : 'danger',
        wrap: true,
      });
    }
  });
}

/**
 * 小白图鉴（2026-12-28 邮件 uid=285 列表 ↔ 详情；uid=287 我方 + 敌方 + 状态表）。
 *
 * 列表按「我方 / 敌方」分组，顶部有「状态表」入口；点条目进入详情看完整 7 项属性、
 * 每个技能的「名称 + 描述」与当前状态。未知怪（`known === false`）在列表和详情里都只有
 * 剪影与问号，真实属性/技能名/描述/状态不会下发到 UI（`codexAttributes` /
 * `codexVisibleSkills` / `codexVisibleInstances` 已挡住）。状态表与条目都在打开时按当前
 * `BattleState` 快照生成（`options.entries` / `options.statusTable`），不含上一场残留。
 */
export function openBattleCodex(
  mvvm: MVVMPlugin,
  options: {
    /** 场景实例：未知怪的程序剪影要一张 canvas 纹理。 */
    readonly scene: Phaser.Scene;
    readonly entries: readonly BattleCodexEntry[];
    /** 打开时按当前 BattleState 生成的状态表快照（双方当前生效 + 状态说明）。 */
    readonly statusTable: BattleCodexStatusTable;
    readonly onClose: () => void;
  },
): BattleCodexHandle {
  const view = ref<'list' | 'detail' | 'status'>('list');
  const selectedId = ref<string | null>(null);
  const entriesById = new Map(options.entries.map((entry) => [entry.id, entry] as const));
  const unknownPortrait = ensureUnknownSilhouette(options.scene);
  const selectedEntry = (): BattleCodexEntry | null =>
    entriesById.get(selectedId.value ?? '') ?? null;
  /** Branch 切换会重建整棵子树；下一帧重新收集可聚焦控件，别把焦点留在已销毁的行上。 */
  const refreshFocus = (): void => {
    mvvm.root.scene.events.once(Phaser.Scenes.Events.RENDER, () => mvvm.focus.refresh());
  };
  const openDetail = (id: string): void => {
    if (!entriesById.has(id)) return;
    audioDirector.playClick();
    selectedId.value = id;
    view.value = 'detail';
    refreshFocus();
  };
  const openStatusTable = (): void => {
    audioDirector.playClick();
    view.value = 'status';
    refreshFocus();
  };
  const backToList = (): void => {
    audioDirector.playClick();
    view.value = 'list';
    refreshFocus();
  };

  const renderList = (): void => {
    const items = codexListItems(options.entries);
    const partyCount = options.entries.filter((entry) => entry.side === 'party').length;
    const enemyEntries = options.entries.filter((entry) => entry.side === 'enemy');
    const knownEnemyCount = enemyEntries.filter((entry) => entry.known).length;
    Column({ width: 'fill', gap: 12, alignItems: 'stretch' }, () => {
      Text(
        `我方 ${partyCount} 人 · 敌方已看清 ${knownEnemyCount} / ${enemyEntries.length}　·　点条目查看详细属性与技能`,
        { size: 'xs', tone: 'muted', wrap: true },
      );
      if (items.length > 0) {
        codexScroll(
          { name: 'battle-codex-list', height: codexListHeight(items) },
          () => {
            Column({ width: 'fill', gap: CODEX_ROW_GAP, alignItems: 'stretch' }, () => {
              for (const item of items) {
                if (item.kind === 'group') {
                  Row(
                    { width: 'fill', height: CODEX_GROUP_HEAD_HEIGHT, alignItems: 'center', gap: 8 },
                    () => {
                      Text(item.side === 'party' ? '我方' : '敌方', {
                        size: 'sm',
                        tone: 'primary',
                      });
                      Text(
                        item.side === 'party'
                          ? '迎战单位 · 当前状态'
                          : '图鉴条目 · 未看清只显示剪影与问号',
                        { size: 'xs', tone: 'muted' },
                      );
                    },
                  );
                  continue;
                }
                const entry = item.entry;
                const summary = codexRowSummary(entry);
                const row = Panel(
                  {
                    name: `codex-row:${entry.id}`,
                    label: entry.known
                      ? `${entry.name}，${summary.stats}，${summary.skills}，点击查看详细属性与技能`
                      : `${entry.name}，尚未看清，点击查看`,
                    width: 'fill',
                    height: CODEX_ROW_HEIGHT,
                    padding: [0, 14],
                    direction: 'horizontal',
                    alignItems: 'center',
                    gap: 14,
                    variant: 'surfaceAlt',
                    radius: 8,
                    interactive: true,
                  },
                  () => {
                    codexHead(options.scene, entry, CODEX_HEAD, unknownPortrait);
                    Column({ width: 'fill', gap: 4 }, () => {
                      Row({ width: 'fill', gap: 8, alignItems: 'center' }, () => {
                        Text(entry.name, {
                          size: 'md',
                          tone: entry.known ? 'primary' : 'muted',
                        });
                        Text(entry.side === 'party' ? '我方' : '敌方', {
                          size: 'xs',
                          tone: 'muted',
                        });
                      });
                      Text(summary.stats, { size: 'sm', tone: 'muted', wrap: true, maxLines: 1 });
                      Text(summary.skills, { size: 'sm', tone: 'muted', wrap: true, maxLines: 1 });
                    });
                    Text('›', { size: 'lg', tone: 'muted' });
                  },
                );
                row.onActivate = () => openDetail(entry.id);
              }
            });
          },
        );
      } else {
        Text('还没有记录到怪物。', { size: 'sm', tone: 'muted' });
      }
      Button('状态表 · 双方 buff / debuff', {
        variant: 'secondary',
        size: 'md',
        width: 'fill',
        name: 'codex-status-open',
        onClick: openStatusTable,
      });
      goldRule('fill');
      Row({ width: 'fill', justifyContent: 'center' }, () => {
        // 「关闭」不挂图标：它是这张卡的确认键，不是某个动作。
        Button('关闭', {
          variant: 'secondary',
          size: 'md',
          width: 200,
          name: 'codex-close',
          onClick: () => {
            modal?.close();
          },
        });
      });
    });
  };

  const renderDetail = (): void => {
    const entry = selectedEntry();
    if (entry === null) {
      Text('没有选中条目。', { size: 'md', tone: 'muted' });
      return;
    }
    const known = entry.known;
    const attrs = codexAttributes(entry);
    const skills = codexVisibleSkills(entry);
    const pairs: [BattleCodexAttribute, BattleCodexAttribute | undefined][] = [];
    for (let i = 0; i < attrs.length; i += 2) pairs.push([attrs[i]!, attrs[i + 1]]);
    Column({ width: 'fill', gap: 12, alignItems: 'stretch' }, () => {
      Row({ width: 'fill', gap: 16, alignItems: 'center' }, () => {
        codexHead(options.scene, entry, CODEX_DETAIL_HEAD, unknownPortrait);
        Column({ width: 'fill', gap: 4 }, () => {
          Row({ width: 'fill', gap: 8, alignItems: 'center' }, () => {
            Text(entry.name, { size: 'lg', tone: known ? 'primary' : 'muted' });
            Text(entry.side === 'party' ? '我方' : '敌方', { size: 'xs', tone: 'muted' });
          });
          Text(
            entry.side === 'party'
              ? '我方 · 当前战斗属性与技能。'
              : known
                ? '完整属性与每个技能的说明都在下面。'
                : '尚未看清它的底细。',
            { size: 'sm', tone: 'muted', wrap: true },
          );
        });
      });
      goldRule('fill');
      codexScroll({ name: 'battle-codex-detail', height: codexDetailViewportHeight(entry) }, () => {
        Column({ width: 'fill', gap: 12, alignItems: 'stretch' }, () => {
          Panel({ width: 'fill', padding: 16, gap: 8, variant: 'surfaceAlt', radius: 8 }, () => {
            Text('详细属性', { size: 'xs', tone: 'muted' });
            for (const [left, right] of pairs) {
              Row({ width: 'fill', gap: 24, alignItems: 'start' }, () => {
                codexAttributeCell(left, known);
                if (right !== undefined) codexAttributeCell(right, known);
              });
            }
            if (known && entry.instances.some((unit) => unit.statuses.length > 0)) {
              Text('闪避 / 暴击为计入当前状态后的实时值。', {
                size: 'xs',
                tone: 'muted',
                wrap: true,
              });
            }
          });
          if (known) {
            goldRule('fill');
            Text(`技能 · ${skills.length > 0 ? `${skills.length} 项` : '无'}`, {
              size: 'md',
              tone: 'primary',
            });
            if (skills.length === 0) {
              Text(entry.side === 'party' ? '当前没有可用技能。' : '它没有可用的招式。', {
                size: 'sm',
                tone: 'muted',
              });
            }
            for (const skill of skills) codexSkillBlock(skill);
            goldRule('fill');
            Text('当前状态', { size: 'md', tone: 'primary' });
            codexEntryStatuses(entry);
          } else {
            goldRule('fill');
            Text('技能 ？？？', { size: 'md', tone: 'muted', wrap: true });
            Text('攻击它一次解锁，小白就能看清它的招式。', {
              size: 'sm',
              tone: 'muted',
              wrap: true,
            });
            goldRule('fill');
            Text('状态 ？？？', { size: 'md', tone: 'muted', wrap: true });
          }
        });
      });
      goldRule('fill');
      Row({ width: 'fill', gap: 12, justifyContent: 'center' }, () => {
        iconButton('返回列表', UI_ICON_KEYS.back, {
          variant: 'secondary',
          size: 'md',
          width: 240,
          name: 'codex-back-to-list',
          onClick: backToList,
        });
        Button('关闭', {
          variant: 'secondary',
          size: 'md',
          width: 200,
          name: 'codex-close',
          onClick: () => {
            modal?.close();
          },
        });
      });
    });
  };

  const renderStatus = (): void => {
    const table = options.statusTable;
    Column({ width: 'fill', gap: 12, alignItems: 'stretch' }, () => {
      Text('当前生效', { size: 'md', tone: 'primary' });
      if (table.activeCount === 0) {
        Text('当前没有生效中的 buff / debuff', { size: 'sm', tone: 'muted', wrap: true });
      }
      codexScroll(
        { name: 'battle-codex-status', height: CODEX_STATUS_VIEWPORT_HEIGHT },
        () => {
          Column({ width: 'fill', gap: 12, alignItems: 'stretch' }, () => {
            Text('我方', { size: 'sm', tone: 'primary' });
            if (table.party.length === 0) {
              Text('当前没有我方单位。', { size: 'sm', tone: 'muted' });
            }
            for (const unit of table.party) codexStatusTableUnit(unit);
            Text('敌方', { size: 'sm', tone: 'primary' });
            if (table.enemies.length === 0) {
              Text('当前没有存活敌人。', { size: 'sm', tone: 'muted' });
            }
            for (const unit of table.enemies) codexStatusTableUnit(unit);
            if (table.persistentBuffs.length > 0) {
              goldRule('fill');
              Text('持续效果', { size: 'md', tone: 'primary' });
              for (const buff of table.persistentBuffs) {
                Text(`▲ ${buff.name}　${buff.effect}，含本场还剩 ${buff.battlesLeft} 场。`, {
                  size: 'sm',
                  tone: 'muted',
                  wrap: true,
                });
              }
            }
            goldRule('fill');
            Text('状态说明表', { size: 'md', tone: 'primary' });
            for (const def of table.definitions) {
              Panel(
                { width: 'fill', padding: 14, gap: 6, variant: 'surfaceAlt', radius: 8 },
                () => {
                  Row({ width: 'fill', gap: 10, alignItems: 'center' }, () => {
                    Text(def.name, { size: 'md', tone: 'primary' });
                    Text(def.kindLabel, {
                      size: 'xs',
                      tone: def.kind === 'buff' ? 'primary' : 'danger',
                    });
                    Text(def.stackableText, { size: 'xs', tone: 'muted' });
                  });
                  Text(def.desc, { size: 'sm', tone: 'muted', wrap: true });
                },
              );
            }
          });
        },
      );
      goldRule('fill');
      Row({ width: 'fill', gap: 12, justifyContent: 'center' }, () => {
        iconButton('返回列表', UI_ICON_KEYS.back, {
          variant: 'secondary',
          size: 'md',
          width: 240,
          name: 'codex-back-to-list',
          onClick: backToList,
        });
        Button('关闭', {
          variant: 'secondary',
          size: 'md',
          width: 200,
          name: 'codex-close',
          onClick: () => {
            modal?.close();
          },
        });
      });
    });
  };

  let modal: BattleCodexHandle | null = null;
  const modalHandle = mvvm.modal.open(
    () => {
      Panel({ width: 640, padding: 0, gap: 0, variant: 'surface', radius: 10, elevation: 10 }, () => {
        cardHeader('小白图鉴', {
          ornament: 'scanner',
          subtitle: () => {
            if (view.value === 'list') return '攻击过它一次，小白就能看出底细。';
            if (view.value === 'status') return '双方当前生效 · 状态说明表';
            const entry = selectedEntry();
            if (entry?.side === 'party') return '我方 · 当前属性与技能';
            return entry?.known === true ? '详细属性 · 招式说明' : '尚未看清 · ？？？';
          },
        });
        Column({ width: 'fill', padding: 24, gap: 12 }, () => {
          Branch(() => view.value, {
            list: renderList,
            detail: renderDetail,
            status: renderStatus,
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      dismissible: true,
      name: 'ch01-battle-codex',
      onClose: options.onClose,
    },
  );
  modal = {
    openDetail,
    openStatusTable,
    id: modalHandle.id,
    widget: modalHandle.widget,
    content: modalHandle.content,
    get open(): boolean {
      return modalHandle.open;
    },
    dismissible: modalHandle.dismissible,
    close: (reason) => modalHandle.close(reason),
    get view() {
      return view.value;
    },
    get selectedId() {
      return selectedId.value;
    },
    get selectedSide() {
      return selectedEntry()?.side ?? null;
    },
  };
  // 战斗场景的相机可能带滚动：图鉴固定在 UI 屏幕层，不跟着世界滚走。
  modal.widget.setScrollFactor(0);
  return modal;
}

export function openBattleExit(
  mvvm: MVVMPlugin,
  callbacks: { onTitle: () => void; onClose: () => void },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 580, padding: 28, gap: 14, variant: 'surface' }, () => {
        Text('离开战斗？', { size: 'lg' });
        Text('进度已记在「继续游戏」里，下次会从战后接着走。', {
          size: 'sm',
          tone: 'muted',
        });
        Row({ width: 'fill', gap: 12, justifyContent: 'end' }, () => {
          Button('继续战斗', {
            variant: 'secondary',
            size: 'md',
            width: 180,
            onClick: () => {
              modal?.close();
            },
          });
          Button('返回标题', {
            variant: 'primary',
            size: 'md',
            width: 180,
            onClick: () => {
              modal?.close();
              callbacks.onTitle();
            },
          });
        });
      });
    },
    {
      // 退出确认是从菜单 / 返回键里弹出来的：同样不许自动聚焦（Space 会当场把「返回标题」点掉），
      // 入场 / 退场交给框架转场（`modalTransition()` 把游戏内「动效：减弱」也接进来）。
      ...MODAL_NO_AUTOFOCUS,
      transition: modalTransition(),
      dismissible: true,
      name: 'ch01-battle-exit',
      onClose: callbacks.onClose,
    },
  );
  return modal;
}

/** 纯展示，关闭后保留原来的选点、选敌和待落位状态。 */
export function openBattleStatus(
  mvvm: MVVMPlugin, title: string, lines: readonly string[], onClose: () => void,
): ModalHandle {
  const modal = mvvm.modal.open(() => {
    Panel({ width: 620, padding: 0, variant: 'surface', elevation: 10 }, () => {
      cardHeader(title);
      Column({ width: 'fill', padding: 24, gap: 14 }, () => {
        for (const line of lines) Text(line, { size: 'sm', wrap: true });
        goldRule('fill');
        iconButton('返回', UI_ICON_KEYS.back, {
          width: 220, size: 'md', alignSelf: 'center', onClick: () => modal.close(),
        });
      });
    });
  }, { ...MODAL_NO_AUTOFOCUS, transition: modalTransition(), dismissible: true, name: 'battle-status-help', onClose });
  return modal;
}

/** 只创建当前页的控件，打开时定位最新记录，翻页不重建模态或移动按钮。 */
export function openBattleLog(
  mvvm: MVVMPlugin, log: readonly BattleLogEntry[], onClose: () => void,
): ModalHandle {
  const view = ref(battleLogPage(log, Infinity));
  const go = (page: number) => {
    view.value = battleLogPage(log, page);
    // 翻页会反转首尾按钮的可用性。等绑定生效后重新收集可聚焦按钮。
    mvvm.root.scene.events.once(Phaser.Scenes.Events.RENDER, () => mvvm.focus.refresh());
  };
  const modal = mvvm.modal.open(() => {
    Panel({ width: 644, padding: 0, variant: 'surface', elevation: 10 }, () => {
      cardHeader('战斗记录', { subtitle: `本场共 ${log.length} 条` });
      Column({ width: 'fill', padding: 20, gap: 10 }, () => {
        for (let i = 0; i < Math.min(LOG_PAGE_SIZE, log.length); i++) {
          Text(() => view.value.lines[i] ?? '', { size: 'sm', height: 60, wrap: true });
        }
        goldRule('fill');
        Text(() => `第 ${view.value.page} / ${view.value.count} 页`, { alignSelf: 'center', size: 'sm' });
        Row({ width: 'fill', gap: TOUCH?.gap ?? 8 }, () => {
          const opts = { width: 'fill' as const, size: 'sm' as const, variant: 'secondary' as const };
          const first = () => view.value.page === 1;
          const last = () => view.value.page === view.value.count;
          Button('首页', { ...opts, disabled: first, onClick: () => go(1) });
          Button('上页', { ...opts, disabled: first, onClick: () => go(view.value.page - 1) });
          Button('返回', { ...opts, variant: 'primary', onClick: () => modal.close() });
          Button('下页', { ...opts, disabled: last, onClick: () => go(view.value.page + 1) });
          Button('末页', { ...opts, disabled: last, onClick: () => go(Infinity) });
        });
      });
    });
  }, { ...MODAL_NO_AUTOFOCUS, transition: modalTransition(), dismissible: true, name: 'battle-log-view', onClose });
  return modal;
}
