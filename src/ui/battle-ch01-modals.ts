import type Phaser from 'phaser';
import type { ModalHandle, MVVMPlugin, Widget } from '@phaser-mvvm/phaser';
import { getTheme } from '@phaser-mvvm/phaser';
import { ref, type Ref } from '@phaser-mvvm/core';
import { MODAL_NO_AUTOFOCUS } from './modal-guard';
import {
  Absolute,
  Button,
  Column,
  Divider,
  Panel,
  Rect,
  Row,
  Stack,
  Text,
} from '@phaser-mvvm/widgets/compose';
import { CH01_BATTLE_BANNER } from '../story/ch01-dorm';
import {
  buildSettlementView,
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
 */
export function openBattleIntro(
  mvvm: MVVMPlugin,
  callbacks: {
    onClose: () => void;
    readonly badge?: string;
    readonly title?: string;
    readonly target?: string;
    readonly lines?: readonly string[];
    readonly ruleText?: string;
    readonly buttonLabel?: string;
  },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 620, padding: 30, gap: 12, variant: 'surface' }, () => {
        Text(callbacks.badge ?? 'PROTOCOL / CLEAR', { size: 'xs', tone: 'muted', align: 'center' });
        Text(callbacks.title ?? '矿场清除协议', { size: 'xl', tone: 'danger', align: 'center' });
        Divider({});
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
        Row({ width: 'fill', justifyContent: 'center' }, () => {
          Button(callbacks.buttonLabel ?? '迎战', {
            variant: 'primary',
            size: 'lg',
            width: 240,
            onClick: () => {
              modal?.close();
            },
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      dismissible: false,
      name: 'ch01-battle-intro',
      onClose: callbacks.onClose,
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
  readonly levelUnderlines: Widget[];
  readonly levelStars: Widget[];
}

function createSettlementRefs(view: SettlementView | null): SettlementRefs {
  return {
    gained: ref(view?.expGained ?? 0),
    level: ref(view?.start.level ?? 0),
    exp: ref(view?.start.exp ?? 0),
    need: ref(view?.start.need ?? 0),
    expFill: { node: null },
    levelUnderlines: [],
    levelStars: [],
  };
}

type RevealNode = <T extends Widget>(node: T) => T;

/** 经验块 + 升级块 + 生命一行。调用方负责「什么时候、放在哪」。 */
function composeSettlementBlock(
  view: SettlementView,
  refs: SettlementRefs,
  reveal: RevealNode,
  theme: ReturnType<typeof getTheme>,
): void {
  const badge = view.expBadge;
  reveal(
    Panel({ width: 'fill', padding: 18, gap: 10, variant: 'surfaceAlt', radius: 8 }, () => {
      Row(
        { width: 'fill', gap: 12, justifyContent: 'space-between', alignItems: 'center' },
        () => {
          Text(view.expLabel, { size: 'sm', tone: 'muted' });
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
                  Text(badge, { size: 'xs', tone: 'danger' });
                },
              );
            }
            Text(() => `+${refs.gained.value}`, {
              size: 'lg',
              tone: 'primary',
              style: { fontStyle: 'bold' },
            });
          });
        },
      );
      Absolute({ width: 'fill', height: 12 }, () => {
        Rect({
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
      });
      Row({ width: 'fill', justifyContent: 'space-between' }, () => {
        Text(() => `Lv.${refs.level.value}`, { size: 'sm', tone: 'primary' });
        Text(() => `${refs.exp.value} / ${refs.need.value}`, { size: 'sm', tone: 'muted' });
      });
    }),
  );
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
          color: view.kind === 'defeat' ? theme.colors.success : theme.colors.danger,
        });
        hpFill.setScale(view.hp.ratio, 1);
      });
      Text(view.hpValueText, { size: 'md', tone: 'default' });
    }),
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
  readonly refs: SettlementRefs;
  readonly motion: Phaser.Tweens.Tween[];
}): void {
  const { scene, reduced, timeline, view, report, refs, motion } = params;
  if (!view) return;
  if (reduced || !report || view.expGained <= 0) {
    refs.gained.value = view.expGained;
    refs.level.value = view.end.level;
    refs.exp.value = view.end.exp;
    refs.need.value = view.end.need;
    refs.expFill.node?.setScale(view.end.ratio, 1);
    return;
  }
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
        if (snapshot.level > lastLevel) {
          lastLevel = snapshot.level;
          flashedLevel(scene, reduced, timeline, refs, motion);
        }
      },
      onComplete: () => {
        refs.gained.value = view.expGained;
        refs.level.value = view.end.level;
        refs.exp.value = view.end.exp;
        refs.need.value = view.end.need;
        refs.expFill.node?.setScale(view.end.ratio, 1);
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
    /** 动画宿主（modal 本身在同一个场景里）；reduced 下不会用到 tween。 */
    readonly scene: Phaser.Scene;
    readonly reduced: boolean;
    readonly preview: boolean;
    readonly title?: string;
    readonly lines?: readonly string[];
    readonly hint?: string;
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
  const view = options.report ? buildSettlementView(options.report, 'defeat') : null;
  const timeline = victoryTimeline(options.reduced);
  const reduced = options.reduced;
  const motion: Phaser.Tweens.Tween[] = [];
  const refs = createSettlementRefs(view);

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
            // 顶部一道血色压边：与胜利卡的金色压边区分「这不是奖励」。
            reveal(Panel({ width: 'fill', height: 6, variant: 'danger', radius: 0 }));
            Column({ width: 'fill', padding: 28, gap: 14 }, () => {
              reveal(
                Row({ width: 'fill', gap: 10, justifyContent: 'center', alignItems: 'center' }, () => {
                  Rect({ width: 28, height: 2, color: theme.colors.danger });
                  Text('战斗 · 战败', { size: 'xs', tone: 'muted', align: 'center' });
                  Rect({ width: 28, height: 2, color: theme.colors.danger });
                }),
              );
              titleNode = reveal(
                Text(options.title ?? '剧情战 · 战败', {
                  size: 'xl',
                  tone: 'danger',
                  align: 'center',
                  style: { fontStyle: 'bold' },
                }),
              );
              if (!reduced) titleNode.setScale(0.94);
              // 剧情文案 / hint：原有信息一项不删。
              const storyLines = options.lines ?? CH01_BATTLE_BANNER.defeat;
              if (storyLines.length > 0) {
                reveal(Text(storyLines.join('\n'), { size: 'md', align: 'center', tone: 'default' }));
              }
              if (view) composeSettlementBlock(view, refs, reveal, theme);
              const hint = options.hint ?? '这不是游戏结束。你只是被踢出了梦域。';
              if (hint.trim() !== '') {
                reveal(Text(hint, { size: 'sm', tone: 'muted', align: 'center' }));
              }
              if (options.preview) {
                reveal(
                  Text('预览：经验按本场战败只发 10%，不写入存档。', {
                    size: 'xs',
                    tone: 'muted',
                    align: 'center',
                  }),
                );
              }
              reveal(
                Row({ width: 'fill', gap: 12, justifyContent: 'center' }, () => {
                  if (options.preview) {
                    Button('重开战斗', {
                      variant: 'secondary',
                      size: 'md',
                      width: 200,
                      onClick: () => {
                        modal?.close();
                        options.onRestart();
                      },
                    });
                    Button('返回标题', {
                      variant: 'primary',
                      size: 'md',
                      width: 200,
                      onClick: () => {
                        modal?.close();
                        options.onTitle();
                      },
                    });
                  } else {
                    Button(options.wakeLabel ?? '醒来', {
                      variant: 'primary',
                      size: 'lg',
                      width: 260,
                      onClick: () => {
                        modal?.close();
                        options.onWake();
                      },
                    });
                  }
                }),
              );
            });
          });
        },
      );
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      dismissible: false,
      name: 'ch01-battle-defeat',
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
    /** 动画宿主（modal 本身在同一个场景里）；reduced 下不会用到 tween。 */
    scene: Phaser.Scene;
    reduced: boolean;
    title: string;
    lines: readonly string[];
    /** 战斗结算：经验 / 升级 / 当前生命。预览里是只算不存的演示数据。 */
    report?: BattleVictoryReport | null;
    preview: boolean;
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
            Column({ width: 'fill', padding: 28, gap: 14 }, () => {
              reveal(
                Row({ width: 'fill', gap: 10, justifyContent: 'center', alignItems: 'center' }, () => {
                  Rect({ width: 28, height: 2, color: theme.colors.primary });
                  Text('战斗 · 解决', { size: 'xs', tone: 'muted', align: 'center' });
                  Rect({ width: 28, height: 2, color: theme.colors.primary });
                }),
              );
              titleNode = reveal(
                Text(callbacks.title, {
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
              if (view) composeSettlementBlock(view, refs, reveal, theme);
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
                  if (callbacks.preview) {
                    Button('重开战斗', {
                      variant: 'secondary',
                      size: 'md',
                      width: 200,
                      onClick: () => {
                        modal?.close();
                        callbacks.onRestart();
                      },
                    });
                    Button('返回标题', {
                      variant: 'primary',
                      size: 'md',
                      width: 200,
                      onClick: () => {
                        modal?.close();
                        callbacks.onTitle();
                      },
                    });
                  } else {
                    Button(callbacks.returnLabel ?? '回御膳房', {
                      variant: 'primary',
                      size: 'lg',
                      width: 280,
                      onClick: () => {
                        modal?.close();
                        callbacks.onReturn();
                      },
                    });
                  }
                }),
              );
            });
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
export interface BattleSkillOption {
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  /** 意志消耗。 */
  readonly cost?: number;
  /** 意志不足时置灰。 */
  readonly disabled?: boolean;
}

/** 点「攻击」先选技能；一个技能也走这个窗口。目标在技能选好后再点敌人选择。 */
export function openBattleSkill(
  mvvm: MVVMPlugin,
  options: {
    readonly skills: readonly BattleSkillOption[];
    /** 攻击道具：和技能并列展示，但选中后走 attack-item，不算技能。 */
    readonly items?: readonly BattleItemOption[];
    readonly onSelect: (skillId: string) => void;
    readonly onSelectItem?: (itemId: string) => void;
    readonly onClose: () => void;
  },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 620, padding: 28, gap: 12, variant: 'surface' }, () => {
        Text('选择技能', { size: 'xl', tone: 'primary', align: 'center' });
        Text('选好技能后，点敌人选择目标', { size: 'md', align: 'center' });
        Divider({});
        if (options.skills.length === 0) {
          Text('没有可用技能。', { size: 'sm', tone: 'muted', align: 'center' });
        }
        for (const skill of options.skills) {
          Column({ width: 'fill', gap: 4 }, () => {
            Button(`${skill.name}${(skill.cost ?? 0) > 0 ? ` · 意志 ${skill.cost}` : ''}`, {
              variant: 'primary',
              size: 'md',
              width: 520,
              disabled: skill.disabled === true,
              onClick: () => {
                if (skill.disabled === true) return;
                modal?.close();
                options.onSelect(skill.id);
              },
            });
            Text(skill.desc, {
              size: 'sm',
              tone: 'muted',
              wrap: true,
              maxLines: 2,
            });
          });
        }
        if ((options.items ?? []).length > 0) {
          Divider({});
          Text('攻击道具', { size: 'md', tone: 'muted', align: 'center' });
          for (const item of options.items ?? []) {
            Column({ width: 'fill', gap: 4 }, () => {
              Button(`${item.name} ×${item.count}`, {
                variant: 'secondary',
                size: 'md',
                width: 520,
                disabled: item.count <= 0 || !options.onSelectItem,
                onClick: () => {
                  if (item.count <= 0 || !options.onSelectItem) return;
                  modal?.close();
                  options.onSelectItem(item.id);
                },
              });
              Text(item.desc, {
                size: 'sm',
                tone: 'muted',
                wrap: true,
                maxLines: 2,
              });
            });
          }
        }
        Row({ width: 'fill', justifyContent: 'center' }, () => {
          Button('取消', {
            variant: 'secondary',
            size: 'md',
            width: 200,
            onClick: () => {
              modal?.close();
            },
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      dismissible: true,
      name: 'ch01-battle-skill',
      onClose: options.onClose,
    },
  );
  return modal;
}


export interface BattleItemOption {
  readonly id: string;
  readonly name: string;
  readonly desc: string;
  readonly count: number;
}

/** 战斗物品按钮：只列 `battle` 上下文的消耗品（不含攻击道具）。 */
export function openBattleItems(
  mvvm: MVVMPlugin,
  options: {
    readonly items: readonly BattleItemOption[];
    readonly onSelect: (itemId: string) => void;
    readonly onClose: () => void;
  },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 620, padding: 28, gap: 12, variant: 'surface' }, () => {
        Text('战斗物品', { size: 'xl', tone: 'primary', align: 'center' });
        Text('使用物品会消耗本回合；不是攻击，会回复 1 点意志。', {
          size: 'sm',
          tone: 'muted',
          align: 'center',
        });
        Divider({});
        if (options.items.length === 0) {
          Text('没有可用的战斗物品。', { size: 'sm', tone: 'muted', align: 'center' });
        }
        for (const item of options.items) {
          Column({ width: 'fill', gap: 4 }, () => {
            Button(`${item.name} ×${item.count}`, {
              variant: item.count > 0 ? 'primary' : 'secondary',
              size: 'md',
              width: 520,
              disabled: item.count <= 0,
              onClick: () => {
                if (item.count <= 0) return;
                modal?.close();
                options.onSelect(item.id);
              },
            });
            Text(item.desc, { size: 'sm', tone: 'muted', wrap: true, maxLines: 2 });
          });
        }
        Row({ width: 'fill', justifyContent: 'center' }, () => {
          Button('取消', {
            variant: 'secondary',
            size: 'md',
            width: 200,
            onClick: () => {
              modal?.close();
            },
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      dismissible: true,
      name: 'ch01-battle-items',
      onClose: options.onClose,
    },
  );
  return modal;
}

export interface BattleCodexEntry {
  readonly id: string;
  readonly name: string;
  readonly known: boolean;
  readonly level: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly atk: number;
  readonly defense: number;
  readonly spd: number;
  readonly dodge: number;
  readonly crit: number;
  readonly skills: readonly string[];
}

/** 小白图鉴：已知怪给数值，未知怪只给问号。 */
export function openBattleCodex(
  mvvm: MVVMPlugin,
  options: {
    readonly entries: readonly BattleCodexEntry[];
    readonly onClose: () => void;
  },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 640, padding: 28, gap: 10, variant: 'surface' }, () => {
        Text('小白图鉴', { size: 'xl', tone: 'primary', align: 'center' });
        Text('攻击过它一次，小白就能看出底细。', {
          size: 'sm',
          tone: 'muted',
          align: 'center',
        });
        Divider({});
        for (const entry of options.entries) {
          Column({ width: 'fill', gap: 3 }, () => {
            Text(entry.name, {
              size: 'md',
              tone: entry.known ? 'primary' : 'muted',
            });
            if (entry.known) {
              Text(
                `Lv.${entry.level} · HP ${entry.hp}/${entry.maxHp} · 攻击 ${entry.atk} · 防御 ${entry.defense} · 速度 ${entry.spd} · 闪避 ${entry.dodge} · 暴击 ${entry.crit}`,
                { size: 'sm', tone: 'muted', wrap: true },
              );
              Text(`技能：${entry.skills.length > 0 ? entry.skills.join(' / ') : '—'}`, {
                size: 'sm',
                tone: 'muted',
                wrap: true,
                maxLines: 2,
              });
            } else {
              Text('HP ？？？ · 攻击 ？？？ · 防御 ？？？ · 速度 ？？？ · 闪避 ？？？', {
                size: 'sm',
                tone: 'muted',
                wrap: true,
              });
              Text('技能 ？？？', { size: 'sm', tone: 'muted' });
            }
          });
          Divider({});
        }
        Row({ width: 'fill', justifyContent: 'center' }, () => {
          Button('关闭', {
            variant: 'secondary',
            size: 'md',
            width: 200,
            onClick: () => {
              modal?.close();
            },
          });
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      dismissible: true,
      name: 'ch01-battle-codex',
      onClose: options.onClose,
    },
  );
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
      dismissible: true,
      name: 'ch01-battle-exit',
      onClose: callbacks.onClose,
    },
  );
  return modal;
}
