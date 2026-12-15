import Phaser from 'phaser';
import { settings } from '../app/settings';
import { pulse } from '../app/feedback';
import { CH01_ASSET_KEYS } from '../assets/keys';
import { audioDirector } from '../audio/audio-director';
import { starPath } from './quest-marker';
import { SCREEN_LAYERS } from '../render/layers';
import { questProgress, type QuestView } from '../story/quests';
import { AVM_THEME } from '../theme/theme';
import { makeSceneText } from './cinematic';

/** 只在世界更新结束后读可操作快照。剧情内连跳几步，恢复操作时只报一次。 */
export class QuestFeedback {
  private before: readonly QuestView[] = [];
  private card?: Phaser.GameObjects.Container;
  private started = 0;

  constructor(private scene: Phaser.Scene, private reduced: boolean) {}

  sync(rows: readonly QuestView[], available: boolean, top: number): void {
    if (!available) {
      this.clear();
      return;
    }
    const progress = questProgress(this.before, rows);
    this.before = rows;
    if (progress) {
      this.clear();
      const { colors, motion } = AVM_THEME;
      const lines: Phaser.GameObjects.GameObject[] = [];
      const addLine = (caption: string, title: string, color: number): void => {
        const y = lines.length ? 74 : 32;
        lines.push(makeSceneText(this.scene, progress.completed && y === 32 ? 58 : 24, y, caption, { size: 21, color, originX: 0 }),
          makeSceneText(this.scene, 176, y, title, { size: 26, color: colors.text, originX: 0 }));
      };
      if (progress.completed) addLine('任务已完成', progress.completed, colors.primary);
      if (progress.current) addLine('◆ 任务更新', progress.current, colors.focusRing);
      const height = lines.length === 4 ? 106 : 64;
      const plate = this.scene.add.graphics().fillStyle(colors.surface, 0.96)
        .fillRoundedRect(0, 0, 480, height, 8).lineStyle(2, colors.borderStrong)
        .strokeRoundedRect(0, 0, 480, height, 8).fillStyle(colors.primary).fillRect(0, 12, 4, height - 24);
      this.card = this.scene.add.container(120, top + 298, [plate, ...lines])
        .setName('quest-progress').setDepth(SCREEN_LAYERS.questArrow - 1).setScrollFactor(0);
      if (progress.completed) {
        const star = this.scene.add.graphics().setPosition(36, 32).setName('quest-complete-star');
        star.fillStyle(colors.focusRing);
        starPath(star, 16, 7);
        star.fillPath();
        this.card.add(star);
        if (!this.reduced) this.scene.tweens.add({
          targets: star, alpha: { from: 0.35, to: 1 }, scale: { from: 0.55, to: 1 },
          duration: 380, ease: 'Back.Out',
        });
        pulse(24);
        if (!settings.muted && settings.sfx > 0) {
          audioDirector.playSfxAt(CH01_ASSET_KEYS.audio.namingConfirm, { volume: 0.58, rate: 1.45 });
        }
      }
      this.started = this.scene.time.now;
      if (!this.reduced) this.scene.tweens.add({
        targets: this.card, alpha: { from: 0, to: 1 }, y: top + 270, duration: motion.enter,
      });
    }
    if (!this.card) return;
    const age = this.scene.time.now - this.started;
    if (age < 1600) return;
    const t = Math.min(1, (age - 1600) / (2 * AVM_THEME.motion.exit));
    if (t === 1 || this.reduced) this.clear();
    else this.card.setScale(1 - t * 0.86).setAlpha(1 - t * t).setPosition(120 - t * 76, top + 270 - t * 178);
  }

  clear(): void {
    if (!this.card) return;
    this.scene.tweens.killTweensOf(this.card);
    this.scene.tweens.killTweensOf(this.card.list);
    this.card.destroy();
    this.card = undefined;
  }
}
