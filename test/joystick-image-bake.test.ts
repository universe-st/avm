import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const code = readFileSync('src/ui/joystick.ts', 'utf8');

describe('摇杆底座/帽烘焙为贴图（性能护栏）', () => {
  it('base/knob 是 Image 而不是每帧重新三角化的 Graphics', () => {
    expect(code).toContain('private readonly base: Phaser.GameObjects.Image;');
    expect(code).toContain('private readonly knob: Phaser.GameObjects.Image;');
    expect(code).not.toContain('private readonly base: Phaser.GameObjects.Graphics;');
    expect(code).not.toContain('private readonly knob: Phaser.GameObjects.Graphics;');
  });

  it('按「模式 × 按下态」缓存贴图，绘制走 paintBase/paintKnob，运行时只切 key/换位置', () => {
    expect(code).toContain('private baseTexture(active: boolean): string {');
    expect(code).toContain('private knobTexture(active: boolean): string {');
    expect(code).toContain('g.generateTexture(key, size, size);');
    expect(code).toContain('private paintBase(base: Phaser.GameObjects.Graphics, cx: number, cy: number, active: boolean): void {');
    expect(code).toContain('private paintKnob(knob: Phaser.GameObjects.Graphics, cx: number, cy: number, active: boolean): void {');
    expect(code).toContain('if (this.base.texture.key !== key) this.base.setTexture(key);');
    expect(code).toContain('if (this.knob.texture.key !== key) this.knob.setTexture(key);');
    // 临时 Graphics 不入显示列表，避免每帧多渲染一个对象
    expect(code).toContain('new Phaser.GameObjects.Graphics(this.scene)');
    expect(code).not.toContain('scene.add.graphics().setVisible(false)');
  });

  it('destroy 释放烘焙贴图；保留禁用只变暗（不消失）与点击区判定', () => {
    expect(code).toContain('for (const key of this.textures) {');
    expect(code).toContain('if (this.scene.textures.exists(key)) this.scene.textures.remove(key);');
    expect(code).toContain('this.base.setVisible(true).setAlpha(enabled ? 1 : 0.4);');
    expect(code).toContain('this.knob.setVisible(true).setAlpha(enabled ? 1 : 0.32);');
    expect(code).toContain('containsPointer(pointer: Phaser.Input.Pointer): boolean');
  });
});
