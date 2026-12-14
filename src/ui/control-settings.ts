import { BATTLE_SPEEDS } from '../battle/playback';
import { Button, Column, Row, Text } from '@phaser-mvvm/widgets/compose';
import { controlSettings } from '../app/settings';
import { audioDirector } from '../audio/audio-director';
import { TOUCH } from '../theme/touch-layout';

/** 标题与游戏菜单共用。手别按动作手命名，移动手始终在另一侧。 */
export function buildControlSettings(preview: boolean, battle: boolean): void {
  const controls = controlSettings(preview);
  Column({ width: 'fill', gap: 18 }, () => {
    for (const [key, label, first, second] of [
      ['layout', '御膳房', ['column', '纵排'], ['arc', '半环']],
      ['hand', '动作手', ['right', '右手'], ['left', '左手']],
      ['stick', '摇杆', ['fixed', '固定'], ['floating', '浮动']],
      ['preselectTarget', '唯一目标', [false, '手选'], [true, '预选']],
      ['doubleTapAttack', '双击确认', [false, '关闭'], [true, '开启']],
    ] as const) {
      const battleOption = key === 'preselectTarget' || key === 'doubleTapAttack';
      if (battle !== battleOption) continue;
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
    if (!battle) {
      Row({ width: 'fill', alignItems: 'center', gap: TOUCH?.gap ?? 10 }, () => {
        Text('灵敏度', { width: 128, size: 'sm' });
        for (const [value, label] of [['low', '低'], ['normal', '中'], ['high', '高']] as const) {
          Button(() => controls.sensitivity === value ? `● ${label}` : label, {
            name: `control-${value}`, width: 114, size: 'md', variant: 'secondary',
            onClick: () => { controls.sensitivity = value; audioDirector.playClick(); },
          });
        }
      });
      Text(() => controls.hand === 'right' ? '左手移动，右侧操作与观察' : '右手移动，左侧操作与观察', { size: 'sm' });
      Text('浮动时在移动侧下方按住并拖动', { size: 'sm', tone: 'muted' });
      return;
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
    Text('预选仍需确认，双击只对已选敌人生效', { size: 'sm', tone: 'muted' });
    Text('加速时略过已看开场，首次技能原速', { size: 'sm', tone: 'muted' });
  });
}
