import { ref } from '@phaser-mvvm/core';
import type { MVVMPlugin } from '@phaser-mvvm/phaser';
import { Branch, Button, Column, Row, Slider, Text } from '@phaser-mvvm/widgets/compose';
import { resetSettings, settings } from '../app/settings';
import { audioDirector } from '../audio/audio-director';
import { bgmManager } from '../audio/bgm-manager';
import { TUTORIAL_IDS, TUTORIAL_TIPS } from '../story/tutorials';
import { TOUCH } from '../theme/touch-layout';
import { AVM_THEME } from '../theme/theme';
import { goldRule } from './card-kit';
import { buildControlSettings } from './control-settings';
import { openTutorialTip } from './tutorial-tip';

const tabs = [
  [['sound', '声音'], ['display', '显示'], ['story', '剧情']],
  [['controls', '操作'], ['battle', '战斗'], ['help', '辅助']],
] as const;
type Tab = typeof tabs[number][number][0];
const gap = TOUCH?.gap ?? 12;
const option = { width: 'fill', size: 'md', variant: 'secondary' } as const;

/** 标题和暂停菜单只决定初始页和退出方式，其余偏好与反馈完全共用。 */
export function buildSettings(mvvm: MVVMPlugin, preview: boolean, initial: Tab): void {
  const tab = ref<Tab | 'reset'>(initial);
  function select(next: typeof tab.value): void {
    audioDirector.playClick();
    tab.value = next;
    mvvm.root.scene.events.once('render', () => mvvm.focus.refresh());
  }
  Column({ width: 'fill', gap }, () => {
    for (const row of tabs) {
      Row({ width: 'fill', gap }, () => {
        for (const [id, label] of row) {
          Button(() => tab.value === id ? `● ${label}` : label, {
            ...option, name: `settings-${id}`, onClick: () => select(id),
          });
        }
      });
    }
    goldRule('fill');
    Branch(() => tab.value, {
      sound: () => {
        Column({ width: 'fill', gap }, () => {
          for (const [key, label] of [['bgm', '背景音乐'], ['sfx', '音效']] as const) {
            Text(() => `${label}　${Math.round(settings[key] * 100)}%`, { size: 'sm' });
            Slider({
              name: `settings-${key}`, label, value: () => settings[key] * 100,
              width: 'fill', height: AVM_THEME.controlHeight.md, step: 1, knobRadius: 14,
              onValueChange: value => key === 'bgm'
                ? bgmManager.setBgmVolume(value / 100) : audioDirector.setSfxVolume(value / 100),
            });
          }
          Button(() => settings.muted ? '静音 · 已开启' : '静音 · 已关闭', {
            ...option, name: 'settings-mute', onClick: () => {
              bgmManager.setMuted(!settings.muted);
              audioDirector.playClick();
            },
          });
        });
      },
      display: () => {
        Column({ width: 'fill', gap }, () => {
          Text('画面动效', { size: 'md' });
          for (const [value, label] of [['system', '跟随系统'], ['reduced', '减弱动效'], ['full', '完整动效']] as const) {
            Button(() => settings.motion === value ? `● ${label}` : label, {
              ...option, name: `motion-${value}`,
              onClick: () => { settings.motion = value; audioDirector.playClick(); },
            });
          }
          Text('新播放的动效生效，场景特效重进后更新', { size: 'sm', tone: 'muted' });
        });
      },
      story: () => {
        Column({ width: 'fill', gap }, () => {
          Text('文字速度', { size: 'md' });
          Row({ width: 'fill', gap }, () => {
            for (const [value, label] of [['slow', '慢'], ['normal', '中'], ['fast', '快'], ['instant', '即显']] as const) {
              Button(() => settings.textSpeed === value ? `● ${label}` : label, {
                ...option, name: `text-${value}`,
                onClick: () => { settings.textSpeed = value; audioDirector.playClick(); },
              });
            }
          });
          Button(() => settings.autoAdvance ? '自动播放 · 开' : '自动播放 · 关', {
            ...option, name: 'settings-auto',
            onClick: () => { settings.autoAdvance = !settings.autoAdvance; audioDirector.playClick(); },
          });
          Text('新对话生效，自动翻页随文字速度调整', { size: 'sm', tone: 'muted' });
        });
      },
      controls: () => buildControlSettings(preview, false),
      battle: () => buildControlSettings(preview, true),
      help: () => {
        Column({ width: 'fill', gap }, () => {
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
    });
    Text(preview ? '仅本次预览有效' : '更改自动保存到本机', { size: 'xs', tone: 'muted' });
  });
}
