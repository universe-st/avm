import type Phaser from 'phaser';
import type { ModalHandle, MVVMPlugin, Widget } from '@phaser-mvvm/phaser';
import { getTheme } from '@phaser-mvvm/phaser';
import { ref } from '@phaser-mvvm/core';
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
  buildVictoryView,
  expSnapshotAt,
  victoryTimeline,
  type BattleVictoryReport,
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

export function openBattleDefeat(
  mvvm: MVVMPlugin,
  options: {
    readonly preview: boolean;
    readonly title?: string;
    readonly lines?: readonly string[];
    readonly hint?: string;
    readonly wakeLabel?: string;
    readonly onRestart: () => void;
    readonly onTitle: () => void;
    readonly onWake: () => void;
    readonly onClose: () => void;
  },
): ModalHandle {
  let modal: ModalHandle | null = null;
  modal = mvvm.modal.open(
    () => {
      Panel({ width: 640, padding: 32, gap: 14, variant: 'surface' }, () => {
        Text('战斗 · 战败', { size: 'xs', tone: 'muted', align: 'center' });
        Text(options.title ?? '剧情战 · 战败', { size: 'xl', tone: 'danger', align: 'center' });
        Divider({});
        Text((options.lines ?? CH01_BATTLE_BANNER.defeat).join('\n'), {
          size: 'md',
          align: 'center',
        });
        Text(options.hint ?? '这不是游戏结束。你只是被踢出了梦域。', {
          size: 'sm',
          tone: 'muted',
          align: 'center',
        });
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
        });
      });
    },
    {
      ...MODAL_NO_AUTOFOCUS,
      dismissible: false,
      name: 'ch01-battle-defeat',
      onClose: options.onClose,
    },
  );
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

  /** 分块出现的顺序 = 创建顺序；reduced 下不设透明，直接是终态。 */
  const revealed: { readonly node: Widget; readonly order: number }[] = [];
  const reveal = <T extends Widget>(node: T): T => {
    if (!reduced) node.setAlpha(0);
    revealed.push({ node, order: revealed.length });
    return node;
  };

  const gainedText = ref(view?.expGained ?? 0);
  const levelText = ref(view?.start.level ?? 0);
  const expText = ref(view?.start.exp ?? 0);
  const needText = ref(view?.start.need ?? 0);
  // 用对象装引用：闭包里赋值后，TS 不会把外侧的 `let` 窄化成 `null`。
  const parts: { expFill: Widget | null } = { expFill: null };
  const levelUnderlines: Widget[] = [];
  const levelStars: Widget[] = [];
  let titleNode: Widget | null = null;

  const flashLevel = (): void => {
    if (reduced) return;
    // 升级高光：星标放大回弹 + 升级标题下的一道金光从左扫到右。
    for (const underline of levelUnderlines) {
      callbacks.scene.tweens.killTweensOf(underline);
      underline.setScale(0.08, 1);
      underline.setAlpha(1);
      motion.push(
        callbacks.scene.tweens.add({
          targets: underline,
          scaleX: 1,
          duration: Math.max(1, Math.round(timeline.flashMs * 0.7)),
          ease: 'Cubic.easeOut',
        }),
      );
      motion.push(
        callbacks.scene.tweens.add({
          targets: underline,
          alpha: 0,
          duration: Math.max(1, Math.round(timeline.flashMs * 0.8)),
          delay: Math.max(1, Math.round(timeline.flashMs * 0.6)),
          ease: 'Quad.easeIn',
        }),
      );
    }
    for (const star of levelStars) {
      callbacks.scene.tweens.killTweensOf(star);
      star.setScale(1);
      motion.push(
        callbacks.scene.tweens.add({
          targets: star,
          scale: 1.7,
          duration: 150,
          yoyo: true,
          repeat: 1,
          ease: 'Quad.easeOut',
        }),
      );
    }
  };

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
              if (view) {
                // 经验：数字滚动 + 进度条；跨级时条回零再涨，高光由 levelUpAt 触发。
                reveal(
                  Panel({ width: 'fill', padding: 18, gap: 10, variant: 'surfaceAlt', radius: 8 }, () => {
                    Row(
                      { width: 'fill', gap: 12, justifyContent: 'space-between', alignItems: 'center' },
                      () => {
                        Text('获得经验', { size: 'sm', tone: 'muted' });
                        Text(() => `+${gainedText.value}`, {
                          size: 'lg',
                          tone: 'primary',
                          style: { fontStyle: 'bold' },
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
                      parts.expFill = Rect({
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        width: 'fill',
                        height: 12,
                        color: theme.colors.primary,
                      });
                      parts.expFill.setScale(view.start.ratio, 1);
                    });
                    Row({ width: 'fill', justifyContent: 'space-between' }, () => {
                      Text(() => `Lv.${levelText.value}`, { size: 'sm', tone: 'primary' });
                      Text(() => `${expText.value} / ${needText.value}`, {
                        size: 'sm',
                        tone: 'muted',
                      });
                    });
                  }),
                );
                for (const levelUp of view.levelUps) {
                  reveal(
                    Stack({ width: 'fill' }, () => {
                      Panel({ width: 'fill', padding: 16, gap: 10, variant: 'surfaceAlt', radius: 8 }, () => {
                        Row({ width: 'fill', gap: 8, justifyContent: 'center', alignItems: 'center' }, () => {
                          levelStars.push(Text('✦', { size: 'md', tone: 'primary' }));
                          Text(levelUp.text, {
                            size: 'lg',
                            tone: 'primary',
                            align: 'center',
                            style: { fontStyle: 'bold' },
                          });
                        });
                        const underline = Rect({
                          width: 'fill',
                          height: 2,
                          color: theme.colors.focusRing,
                        });
                        underline.setAlpha(0);
                        levelUnderlines.push(underline);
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
                        color: theme.colors.danger,
                      });
                      hpFill.setScale(view.hp.ratio, 1);
                    });
                    Text(`${view.hp.text.replace(/^生命 /u, '')}`, { size: 'md', tone: 'default' });
                  }),
                );
              }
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
  if (view) {
    if (reduced || !callbacks.report || view.expGained <= 0) {
      gainedText.value = view.expGained;
      levelText.value = view.end.level;
      expText.value = view.end.exp;
      needText.value = view.end.need;
      parts.expFill?.setScale(view.end.ratio, 1);
    } else {
      const report = callbacks.report;
      let lastLevel = view.start.level;
      motion.push(
        callbacks.scene.tweens.addCounter({
          from: 0,
          to: view.expGained,
          delay: timeline.baseDelayMs + timeline.counterDelayMs,
          duration: timeline.counterMs,
          ease: 'Cubic.easeOut',
          onUpdate: (tween) => {
            const shown = Math.round(tween.getValue() ?? 0);
            gainedText.value = shown;
            const snapshot = expSnapshotAt(report.levelBefore, report.expBefore, shown);
            levelText.value = snapshot.level;
            expText.value = snapshot.exp;
            needText.value = snapshot.need;
            parts.expFill?.setScale(snapshot.ratio, 1);
            if (snapshot.level > lastLevel) {
              lastLevel = snapshot.level;
              flashLevel();
            }
          },
          onComplete: () => {
            gainedText.value = view.expGained;
            levelText.value = view.end.level;
            expText.value = view.end.exp;
            needText.value = view.end.need;
            parts.expFill?.setScale(view.end.ratio, 1);
          },
        }),
      );
    }
  }
  if (!reduced) {
    for (const item of revealed) {
      if (item.node === titleNode) continue;
      motion.push(
        callbacks.scene.tweens.add({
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
        callbacks.scene.tweens.add({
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
