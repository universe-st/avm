import { ref } from '@phaser-mvvm/core';
import type { MVVMPlugin } from '@phaser-mvvm/phaser';
import { Button, Column, Grid, Row, Slider, Text } from '@phaser-mvvm/widgets/compose';
import { AVM_THEME } from '../theme/theme';
import { audioDirector } from '../audio/audio-director';
import { loadRunState } from '../app/run-store';
import {
  GOLDENFINGER_PREVIEW_NOTICE,
  persistGoldenFingerRun,
} from '../app/goldenfinger-store';
import { readAllSlots, readSlot } from '../app/save/save-store';
import { readActiveSlot } from '../app/save/active-slot';
import { ITEM_DEFS, ITEM_ORDER } from '../rpg/items';
import { LEVEL_CAP, expToNext } from '../rpg/level';
import {
  characterOf,
  itemCount,
  maxHpForCharacter,
  statsForRun,
  type RunStateV1,
} from '../rpg/run-state';
import {
  GOLDENFINGER_MONEY_MAX,
  setRunExp,
  setRunHp,
  setRunItemCount,
  setRunLevel,
  setRunMoney,
} from '../rpg/goldenfinger';
import { characterUiInfo } from './rpg-menu-model';

/**
 * 设置 →「金手指」页：修改当前周目的角色进度（2026-12-20 邮件 uid=264）。
 *
 * 只在金手指版加载：`settings-panel.ts` 在 `__AVM_GOLDENFINGER__` 为真时才动态 import 本模块，
 * 发布版构建里这个文件不会生成 chunk，也没有任何入口能到达。
 *
 * - 修改都走 `src/rpg/goldenfinger.ts` 的不可变规约（等级/经验/HP/零钱/背包），
 *   派生属性（攻击/防御/暴击/最大生命）仍由 `statsForRun()` / `maxHpForCharacter()` 现算；
 * - 每次修改立即 `persistGoldenFingerRun()`：写当前周目 `avm.run.v1`，并同步最近使用的可读手动槽；
 * - 预览模式（`preview === true`）控件禁用、不写任何存储（硬规则 14）；
 * - 控件全部是主题控件（Slider / Button），禁用态与按压动效沿用既有规范（支持 reduced motion）。
 */
export function buildGoldenFinger(_mvvm: MVVMPlugin, preview: boolean): void {
  const run = ref<RunStateV1>(loadRunState());
  const activeSlot = readActiveSlot();
  const activeReadable = activeSlot !== null && readSlot(activeSlot).status === 'ok';
  const anyReadable = readAllSlots().some((summary) => summary.status === 'ok');

  const initialHint = preview
    ? GOLDENFINGER_PREVIEW_NOTICE
    : activeReadable
      ? `修改会立即写入当前周目，并同步最近使用的第 ${activeSlot} 槽。`
      : anyReadable
        ? '未找到最近使用的存档槽：修改只写入当前周目；读档或保存一次后会记录当前槽。'
        : '还没有手动存档：修改会写入当前周目；开始游戏并在菜单中存档后会带上这些数值。';
  const notice = ref(initialHint);

  const char = () => characterOf(run.value);
  const maxHp = () => maxHpForCharacter(run.value, char());
  const stats = () => statsForRun(run.value, char());

  const commit = (next: RunStateV1): void => {
    if (preview) {
      notice.value = GOLDENFINGER_PREVIEW_NOTICE;
      return;
    }
    if (next === run.value) return;
    run.value = next;
    notice.value = persistGoldenFingerRun(next, { preview }).message;
  };

  const sliderHeight = AVM_THEME.controlHeight.sm;
  const smallButton = { variant: 'ghost', size: 'sm', height: sliderHeight } as const;

  Column({ width: 'fill', gap: 8 }, () => {
    Text(
      () =>
        `${characterUiInfo(char().id).name}　Lv.${char().level}　经验 ${char().exp}/${expToNext(char().level)}　HP ${char().hp}/${maxHp()}`,
      { size: 'sm' },
    );
    Text(
      () =>
        `攻击 ${stats().atk} · 防御 ${stats().defense} · 暴击 ${stats().crit} · 速度 ${stats().spd}（由等级与心图派生）`,
      { size: 'xs', tone: 'muted', wrap: true },
    );

    Text(() => `等级　Lv.${char().level} / ${LEVEL_CAP}`, { size: 'sm' });
    Slider({
      name: 'gf-level',
      label: '等级',
      value: () => char().level,
      min: 1,
      max: LEVEL_CAP,
      step: 1,
      width: 'fill',
      height: sliderHeight,
      knobRadius: 14,
      disabled: preview,
      onValueChange: (value) => {
        commit(setRunLevel(run.value, char().id, value));
      },
    });

    Text(() => `经验　${char().exp} / ${expToNext(char().level)}（当前等级内）`, { size: 'sm' });
    Slider({
      name: 'gf-exp',
      label: '经验',
      value: () => char().exp,
      min: 0,
      max: () => Math.max(0, expToNext(char().level) - 1),
      step: 1,
      width: 'fill',
      height: sliderHeight,
      knobRadius: 14,
      disabled: preview,
      onValueChange: (value) => {
        commit(setRunExp(run.value, char().id, value));
      },
    });

    Text(() => `当前 HP　${char().hp} / ${maxHp()}`, { size: 'sm' });
    Slider({
      name: 'gf-hp',
      label: '当前 HP',
      value: () => char().hp,
      min: 1,
      max: () => maxHp(),
      step: 1,
      width: 'fill',
      height: sliderHeight,
      knobRadius: 14,
      disabled: preview,
      onValueChange: (value) => {
        commit(setRunHp(run.value, char().id, value));
      },
    });

    Row({ width: 'fill', justifyContent: 'space-between', alignItems: 'center' }, () => {
      Text(() => `零钱　${run.value.money}`, { size: 'sm' });
      Row({ gap: 8 }, () => {
        Button('+1000', {
          ...smallButton,
          width: 120,
          name: 'gf-money-1000',
          disabled: preview,
          onClick: () => {
            audioDirector.playClick();
            commit(setRunMoney(run.value, run.value.money + 1000));
          },
        });
        Button('+10000', {
          ...smallButton,
          width: 120,
          name: 'gf-money-10000',
          disabled: preview,
          onClick: () => {
            audioDirector.playClick();
            commit(setRunMoney(run.value, run.value.money + 10_000));
          },
        });
        Button('清零', {
          ...smallButton,
          width: 96,
          name: 'gf-money-zero',
          disabled: preview,
          onClick: () => {
            audioDirector.playClick();
            commit(setRunMoney(run.value, 0));
          },
        });
      });
    });
    Slider({
      name: 'gf-money',
      label: '零钱',
      value: () => run.value.money,
      min: 0,
      max: GOLDENFINGER_MONEY_MAX,
      step: 1,
      width: 'fill',
      height: sliderHeight,
      knobRadius: 14,
      disabled: preview,
      onValueChange: (value) => {
        commit(setRunMoney(run.value, value));
      },
    });

    Text('背包道具（0–99）', { size: 'sm', tone: 'muted' });
    Grid({ width: 'fill', columns: 2, columnGap: 8, rowGap: 6 }, () => {
      for (const id of ITEM_ORDER) {
        Row({ width: 'fill', gap: 4, alignItems: 'center' }, () => {
          Text(ITEM_DEFS[id].name, { size: 'sm', grow: 1 });
          Button('−', {
            ...smallButton,
            width: 52,
            name: `gf-item-${id}-dec`,
            disabled: preview,
            onClick: () => {
              audioDirector.playClick();
              commit(setRunItemCount(run.value, id, itemCount(run.value, id) - 1));
            },
          });
          Text(() => String(itemCount(run.value, id)), { size: 'sm', width: 30, align: 'center' });
          Button('+', {
            ...smallButton,
            width: 52,
            name: `gf-item-${id}-inc`,
            disabled: preview,
            onClick: () => {
              audioDirector.playClick();
              commit(setRunItemCount(run.value, id, itemCount(run.value, id) + 1));
            },
          });
        });
      }
    });

    Text(() => notice.value, { size: 'xs', tone: 'muted', wrap: true });
  });
}
