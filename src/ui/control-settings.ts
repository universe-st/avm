import { BATTLE_SPEEDS } from '../battle/playback';
import { Button, Column, Row, Text } from '@phaser-mvvm/widgets/compose';
import { controlSettings } from '../app/settings';
import { audioDirector } from '../audio/audio-director';
import { TOUCH } from '../theme/touch-layout';

/** 标题与游戏菜单共用。手别按动作手命名，移动手始终在另一侧。 */
export function buildControlSettings(preview: boolean, battle: boolean): void {
  const controls = controlSettings(preview);
  Column({ width: 'fill', gap: 18 }, () => {
    if (!battle) {
      Text('御膳房布局', { size: 'sm' });
      Row({ width: 'fill', alignItems: 'center', gap: TOUCH?.gap ?? 10 }, () => {
        for (const [value, text] of [['column', '纵排'], ['arc', '半环'], ['fan', '单手扇形']] as const) {
          Button(() => controls.layout === value ? `● ${text}` : text, {
            name: `control-${value}`,
            size: 'md', variant: 'secondary', width: 'fill',
            // 三选项并排后每格约 170 设计 px，「● 单手扇形」需要完整的字宽。
            padding: { left: 0, right: 0, top: 0, bottom: 0 },
            onClick: () => {
              audioDirector.playClick();
              controls.layout = value;
            },
          });
        }
      });
      Text('单手扇形：轮盘与按键同在操作手一侧', { size: 'sm', tone: 'muted' });
    }
    for (const [key, label, first, second] of [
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
          const selected = () => key === 'stick' && controls.layout === 'fan'
            ? value === 'fixed'
            : controls[key] === value;
          Button(() => selected() ? `● ${text}` : text, {
            name: typeof value === 'boolean' ? `control-${key}-${value}` : `control-${value}`,
            size: 'md', variant: 'secondary', width: 180,
            disabled: () => key === 'stick' && controls.layout === 'fan' && value === 'floating',
            onClick: () => {
              audioDirector.playClick();
              if (key === 'stick' && controls.layout === 'fan' && value === 'floating') return;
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
      Text(() => {
        if (controls.layout === 'fan') {
          return controls.hand === 'right'
            ? '右手同操轮盘与按键，两侧空白观察'
            : '左手同操轮盘与按键，两侧空白观察';
        }
        return controls.hand === 'right' ? '左手移动，右侧操作与观察' : '右手移动，左侧操作与观察';
      }, { size: 'sm' });
      Text(() => controls.layout === 'fan'
        ? '单手扇形固定轮盘，切回后恢复原摇杆'
        : '浮动时在移动侧下方按住并拖动', { size: 'sm', tone: 'muted' });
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
