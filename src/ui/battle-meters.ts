import Phaser from 'phaser';
import { Panel } from '@phaser-mvvm/widgets/compose';
import { bindValue } from '@phaser-mvvm/phaser';
import { resolveReducedMotion } from '../app/settings';
import { AVM_THEME } from '../theme/theme';
import { MOTION_TOKENS } from '../theme/avm-tokens';
import { lifeFrame, willFill } from './battle-status';

const colors = AVM_THEME.colors;

/** 每个槽独立绑定数值和时钟。切换对白销毁指令区时一并终止补间。 */
function meter(scene: Phaser.Scene, width: number, read: () => number,
  draw: (g: Phaser.GameObjects.Graphics, from: number, to: number, t: number) => void): void {
  const host = Panel({ width, height: 22, variant: 'plain', blockPointer: false });
  const g = new Phaser.GameObjects.Graphics(scene);
  host.add(g);
  let last = read();
  let tween: Phaser.Tweens.Tween | undefined;
  host.once('destroy', () => tween?.stop());
  bindValue(host, read, to => {
    tween?.stop();
    const from = last;
    last = to;
    if (from === to || resolveReducedMotion()) {
      draw(g.clear(), to, to, 1);
      return;
    }
    tween = scene.tweens.addCounter({
      from: 0, to: 1, duration: MOTION_TOKENS.breathMs / 2,
      onUpdate: clock => draw(g.clear(), from, to, clock.progress),
      onComplete: () => draw(g.clear(), to, to, 1),
    });
  });
}

export function lifeMeter(scene: Phaser.Scene, readRatio: () => number, width: number): void {
  meter(scene, width, readRatio, (g, from, to, t) => {
    const { solid, edge, healing } = lifeFrame(from, to, t);
    g.fillStyle(colors.background).fillRect(0, 3, width, 16);
    g.lineStyle(1, colors.borderStrong).strokeRect(0, 3, width, 16);
    g.fillStyle(healing ? colors.success : colors.focusRing).fillRect(2, 5, (width - 4) * edge, 12);
    g.fillStyle(colors.danger).fillRect(2, 5, (width - 4) * solid, 12);
    g.fillStyle(colors.text, 0.25).fillRect(2, 5, (width - 4) * solid, 2);
  });
}

export function willMeter(scene: Phaser.Scene, read: () => number, max: number): void {
  const step = max > 5 ? 16 : 20;
  meter(scene, max * step, read, (g, from, to, t) => {
    for (let i = 0; i < max; ++i) {
      const x = (i + 0.5) * step;
      const diamond = (r: number) => g.beginPath().moveTo(x, 11 - r).lineTo(x + r, 11)
        .lineTo(x, 11 + r).lineTo(x - r, 11).closePath();
      const fill = willFill(i, from, to, t);
      g.lineStyle(1.5, colors.primary);
      diamond(step / 2 - 2).strokePath();
      if (!fill) continue;
      g.fillStyle(fill === 1 ? colors.primary : to > from ? colors.success : colors.text);
      diamond((step / 2 - 2) * fill).fillPath();
    }
  });
}
