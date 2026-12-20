import { ref } from '@phaser-mvvm/core';
import type { MVVMPlugin } from '@phaser-mvvm/phaser';
import { Branch, Button, Column, Row, Slider, Text } from '@phaser-mvvm/widgets/compose';
import { resetSettings, settings } from '../app/settings';
import { audioDirector } from '../audio/audio-director';
import { bgmManager } from '../audio/bgm-manager';
import { TUTORIAL_IDS, TUTORIAL_TIPS } from '../story/tutorials';
import { getViewportPlan } from '../app/viewport';
import { TOUCH, touchLayout } from '../theme/touch-layout';
import { AVM_THEME } from '../theme/theme';
import { goldRule } from './card-kit';
import { buildControlSettings } from './control-settings';
import { openTutorialTip } from './tutorial-tip';

const tabs = [
  [['sound', '声音'], ['display', '显示'], ['story', '剧情']],
  [['controls', '操作'], ['battle', '战斗'], ['help', '辅助']],
] as const;
type Tab = typeof tabs[number][number][0] | 'goldenfinger';
const gap = TOUCH?.gap ?? 12;
const option = { width: 'fill', size: 'md', variant: 'secondary' } as const;

/**
 * 金手指面板（设置 →「金手指」）只在金手指版按需加载。
 *
 * `import('./goldenfinger-panel')` 写在 `__AVM_GOLDENFINGER__`（构建期常量）分支里：
 * 发布版被替换成 false 后整段被摇掉，不会为它生成 chunk；页面入口同样不存在。
 */
type GoldenPage = (mvvm: MVVMPlugin, preview: boolean) => void;
let goldenPage: GoldenPage | null = null;
let goldenLoading: Promise<void> | null = null;
function loadGoldenPage(): Promise<void> {
  if (__AVM_GOLDENFINGER__ && !goldenPage) {
    if (!goldenLoading) {
      goldenLoading = import('./goldenfinger-panel')
        .then((mod) => {
          goldenPage = mod.buildGoldenFinger;
        })
        .catch((error: unknown) => {
          goldenLoading = null;
          console.warn('[goldfinger] 加载金手指面板失败', error);
        });
    }
    return goldenLoading;
  }
  return Promise.resolve();
}

/** 标题和暂停菜单只决定初始页和退出方式，其余偏好与反馈完全共用。 */
export function buildSettings(mvvm: MVVMPlugin, preview: boolean, initial: Tab): void {
  const tab = ref<Tab | 'reset'>(initial);
  function choices<T extends string | boolean>(
    name: string, read: () => T, write: (value: T) => void, items: readonly (readonly [T, string])[],
  ): void {
    Row({ width: 'fill', gap }, () => {
      for (const [value, label] of items) {
        Button(() => read() === value ? `● ${label}` : label, {
          ...option, name: `${name}-${value}`,
          onClick: () => { write(value); audioDirector.playClick(); },
        });
      }
    });
  }
  function select(next: typeof tab.value): void {
    audioDirector.playClick();
    tab.value = next;
    mvvm.root.scene.events.once('render', () => mvvm.focus.refresh());
  }
  Column({ width: 'fill', gap }, () => {
    const tabButton = (id: Tab, label: string): void => {
      Button(() => (tab.value === id ? `● ${label}` : label), {
        ...option,
        name: `settings-${id}`,
        onClick: () => {
          // 2026-12-20 邮件 uid=264：金手指页只在金手指版存在，先加载面板模块再切页。
          if (__AVM_GOLDENFINGER__ && id === 'goldenfinger') {
            audioDirector.playClick();
            void loadGoldenPage().then(() => {
              if (!goldenPage) return;
              tab.value = 'goldenfinger';
              mvvm.root.scene.events.once('render', () => mvvm.focus.refresh());
            });
            return;
          }
          select(id);
        },
      });
    };
    for (const row of tabs) {
      Row({ width: 'fill', gap }, () => {
        for (const [id, label] of row) tabButton(id, label);
        // 金手指版第一排多一个「金手指」页；发布版连按钮文案都不存在。
        if (__AVM_GOLDENFINGER__ && row === tabs[0]) tabButton('goldenfinger', '金手指');
      });
    }
    goldRule('fill');
    const pages: Record<string, () => void> = {
      sound: () => {
        const target = TOUCH ?? touchLayout(getViewportPlan());
        const soundGap = Math.max(gap, target.gap);
        Column({ width: 'fill', gap: soundGap }, () => {
          for (const [key, label] of [['bgm', '背景音乐'], ['sfx', '音效']] as const) {
            Text(() => `${label}　${Math.round(settings[key] * 100)}%`, { size: 'sm' });
            Slider({
              name: `settings-${key}`, label, value: () => settings[key] * 100,
              width: 'fill', height: Math.max(target.min, AVM_THEME.controlHeight.md), step: 1, knobRadius: 14,
              onValueChange: value => key === 'bgm'
                ? bgmManager.setBgmVolume(value / 100) : audioDirector.setSfxVolume(value / 100),
            });
          }
          Row({ width: 'fill', gap: soundGap }, () => {
            Button(() => settings.muted ? '静音 · 已开启' : '静音 · 已关闭', {
              ...option, minHeight: target.min, name: 'settings-mute', onClick: () => {
                bgmManager.setMuted(!settings.muted);
                audioDirector.playClick();
              },
            });
            Button(() => settings.haptics ? '触觉反馈 · 开' : '触觉反馈 · 关', {
              ...option, minHeight: target.min, name: 'settings-haptics', onClick: () => { settings.haptics = !settings.haptics; },
            });
          });
        });
      },
      display: () => {
        Column({ width: 'fill', gap }, () => {
          Text('字号 · 新对话正文与新手指引', { size: 'md' });
          choices('large', () => settings.largeText, v => settings.largeText = v,
            [[false, '标准'], [true, '较大']]);
          Text('画面动效 · 场景特效重进后更新', { size: 'sm' });
          choices('motion', () => settings.motion, v => settings.motion = v,
            [['system', '随系统'], ['reduced', '减弱'], ['full', '完整']]);
          Text('震屏 · 系统或游戏减弱动效时停用', { size: 'sm' });
          choices('shake', () => settings.shake, v => settings.shake = v,
            [['normal', '正常'], ['reduced', '减弱'], ['off', '关闭']]);
        });
      },
      story: () => {
        Column({ width: 'fill', gap }, () => {
          Text('文字速度', { size: 'md' });
          choices('text', () => settings.textSpeed, v => settings.textSpeed = v,
            [['slow', '慢'], ['normal', '中'], ['fast', '快'], ['instant', '即显']]);
          Button(() => settings.autoAdvance ? '自动播放 · 开' : '自动播放 · 关', {
            ...option, name: 'settings-auto',
            onClick: () => { settings.autoAdvance = !settings.autoAdvance; audioDirector.playClick(); },
          });
          Text('自动翻页速度 · 调整打完字后的停留时间', { size: 'sm' });
          choices('wait', () => settings.autoSpeed, v => settings.autoSpeed = v,
            [['slow', '慢'], ['normal', '中'], ['fast', '快']]);
        });
      },
      controls: () => buildControlSettings(preview, false),
      battle: () => buildControlSettings(preview, true),
      help: () => {
        Column({ width: 'fill', gap }, () => {
          Row({ width: 'fill', gap }, () => {
            Button(() => `色彩辅助 · ${settings.colorAssist ? '开' : '关'}`, {
              ...option, name: 'settings-color', onClick: () => {
                settings.colorAssist = !settings.colorAssist;
                audioDirector.playClick();
              },
            });
            Button(() => settings.dormHints ? '操作引导 · 开' : '操作引导 · 关', {
              ...option, name: 'skip-dorm-guide', onClick: () => {
                settings.dormHints = !settings.dormHints;
                audioDirector.playClick();
              },
            });
          });
          Text('关闭操作引导可跳过教学，不会清除已完成的步骤', { size: 'sm', tone: 'muted' });
          Text('重新查看教程', { size: 'md' });
          for (const id of TUTORIAL_IDS) {
            Button(TUTORIAL_TIPS[id].title, {
              ...option, name: `review-${id}`, onClick: () => {
                audioDirector.playClick();
                openTutorialTip(mvvm, { id, preview });
              },
            });
          }
          Button('恢复默认设置', { ...option, variant: 'ghost', onClick: () => select('reset') });
        });
      },
      reset: () => {
        Column({ width: 'fill', gap }, () => {
          Text('恢复所有默认设置？', { size: 'md' });
          Text('保留存档、战斗记录和教程已读状态', { size: 'sm' });
          Row({ width: 'fill', gap }, () => {
            Button('取消', { ...option, onClick: () => select('help') });
            Button('确认恢复', { ...option, onClick: () => {
              resetSettings(preview);
              bgmManager.syncVolume();
              select('sound');
            } });
          });
        });
      },
    };
    if (__AVM_GOLDENFINGER__) {
      pages.goldenfinger = () => {
        if (goldenPage) goldenPage(mvvm, preview);
        else Text(preview ? '预览模式不写存档。' : '正在加载金手指面板…', { size: 'sm', tone: 'muted' });
      };
    }
    Branch(() => tab.value, pages);
    Text(preview ? '仅本次预览有效' : '更改自动保存到本机', { size: 'xs', tone: 'muted' });
  });
}
