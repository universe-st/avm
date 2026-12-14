import { BATTLE_SPEEDS } from '../battle/playback';
import type { MVVMPlugin } from '@phaser-mvvm/phaser';
import { cardHeader } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';
import { Button, Column, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { controlSettings } from '../app/settings';
import { audioDirector } from '../audio/audio-director';
import { TOUCH } from '../theme/touch-layout';

/** 标题与游戏菜单共用。手别按动作手命名，移动手始终在另一侧。 */
export function buildControlSettings(preview: boolean): void {
  const controls = controlSettings(preview);
  Column({ width: 'fill', gap: 18 }, () => {
    for (const [key, label, first, second] of [
      ['layout', '御膳房', ['column', '纵排'], ['arc', '半环']],
      ['hand', '动作手', ['right', '右手'], ['left', '左手']],
      ['stick', '摇杆', ['fixed', '固定'], ['floating', '浮动']],
      ['preselectTarget', '唯一目标', [false, '手选'], [true, '预选']],
      ['doubleTapAttack', '双击确认', [false, '关闭'], [true, '开启']],
    ] as const) {
      Row({ width: 'fill', alignItems: 'center', gap: TOUCH?.gap ?? 10 }, () => {
        Text(label, { width: 128, size: 'sm' });
        for (const [value, text] of [first, second]) {
          Button(() => controls[key] === value ? `● ${text}` : text, {
            name: typeof value === 'boolean' ? `control-${key}-${value}` : `control-${value}`,
            size: 'md', variant: 'secondary', width: 180,
            onClick: () => {
              audioDirector.playClick();
              Object.assign(controls, { [key]: value });
            },
          });
        }
      });
    }
    Row({ width: 'fill', alignItems: 'center', gap: TOUCH?.gap ?? 10 }, () => {
      Text('遭遇战', { width: 128, size: 'sm' });
      for (const speed of BATTLE_SPEEDS) {
        Button(() => `${controls.battleSpeed === speed ? '● ' : ''}×${speed}`, {
          name: `control-speed-${speed}`, width: 114, size: 'md', variant: 'secondary',
          onClick: () => {
            audioDirector.playClick();
            controls.battleSpeed = speed;
          },
        });
      }
    });
    Text(() => controls.hand === 'right' ? '左手移动，右侧操作与观察' : '右手移动，左侧操作与观察', { size: 'sm' });
    Text('浮动时在移动侧下方按住并拖动', { size: 'sm', tone: 'muted' });
    Text('预选仍需确认，双击只对已选敌人生效', { size: 'sm', tone: 'muted' });
    Text('加速时略过已看开场，首次技能原速', { size: 'sm', tone: 'muted' });
    Text(preview ? '立即生效 · 仅本次预览' : '立即生效 · 自动保存', { size: 'xs', tone: 'muted' });
  });
}

/** 标题设置内打开独立子页，避免挤压原有的声音和剧情选项。 */
export function openControlSettings(mvvm: MVVMPlugin, preview: boolean): void {
  const controls = mvvm.modal.open(() => {
    Panel({ width: 600, padding: 0, gap: 0, variant: 'surface' }, () => {
      cardHeader('操作设置');
      Column({ width: 'fill', padding: 26, gap: 20 }, () => {
        buildControlSettings(preview);
        Button('返回', { size: 'md', onClick: () => controls.close() });
      });
    });
  }, { ...MODAL_NO_AUTOFOCUS, transition: modalTransition(), dismissible: true });
}
