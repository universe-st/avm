import { ref } from '@phaser-mvvm/core';
import type { ModalHandle, MVVMPlugin } from '@phaser-mvvm/phaser';
import { Button, Column, Panel, Row, Text } from '@phaser-mvvm/widgets/compose';
import { hasReadStory, markStoryRead } from '../app/settings';
import { FastForward, storyId } from '../story/story-playback';
import { TOUCH } from '../theme/touch-layout';
import { cardHeader } from './card-kit';
import { MODAL_NO_AUTOFOCUS, modalTransition } from './modal-guard';

/** 一次 begin 对应一个能独立结束的段落，选项与后续段都不继承快进。 */
export class StoryControls {
  readonly read = ref(false);
  readonly fast = ref(false);
  private clock = new FastForward();
  private id = '';
  private preview = false;
  private important = false;
  private modal: ModalHandle | null = null;

  /** 只读 Compose 的按压状态。松手、移出、取消由输入路由判定，场景不再挂第二套监听。 */
  skipButton?: { readonly pressed: boolean };

  get blocked(): boolean { return this.modal !== null || this.skipButton?.pressed === true; }

  begin(scene: string, script: readonly unknown[], preview: boolean, important = true): void {
    this.reset();
    this.id = storyId(scene, script);
    this.preview = preview;
    this.important = important;
    this.read.value = hasReadStory(this.id, preview);
  }

  complete(): void {
    if (this.id) markStoryRead(this.id, this.preview);
    this.reset();
  }

  reset(): void {
    this.id = '';
    this.fast.value = false;
    this.read.value = false;
    const modal = this.modal;
    this.modal = null;
    modal?.close('scene');
  }

  toggle(): void {
    if (!this.read.value || this.blocked) return;
    this.fast.value = !this.fast.value;
    this.clock = new FastForward();
  }

  due(dt: number): boolean {
    return this.fast.value && !this.blocked && this.clock.tick(dt);
  }

  request(mvvm: MVVMPlugin, skip: () => void, resume?: () => void): void {
    if (!this.id || this.blocked || mvvm.modal.top) return;
    const commit = () => {
      this.reset(); // 跳过不算读完。金殿 skip() 也发 complete，先撤掉本段标记。
      skip();
    };
    if (!this.important || this.read.value) return commit();
    let confirmed = false;
    const modal = mvvm.modal.open(() => {
      Panel({ width: 580, padding: 0, gap: 0, variant: 'surface' }, () => {
        cardHeader('跳过这段剧情？');
        Column({ width: 'fill', padding: 24, gap: 24 }, () => {
          Text('这段剧情还没读完。遇到选择时会停下来。', { size: 'md', width: 'fill', wrap: true });
          Row({ width: 'fill', gap: TOUCH?.gap ?? 12 }, () => {
            Button('继续阅读', { width: 'fill', size: 'md', variant: 'primary', onClick: () => modal.close() });
            Button('确认跳过', { width: 'fill', size: 'md', variant: 'secondary', onClick: () => {
              confirmed = true;
              modal.close();
            } });
          });
        });
      });
    }, {
      ...MODAL_NO_AUTOFOCUS, name: 'story-skip', dismissible: true, transition: modalTransition(),
      onClose: (reason) => {
        if (this.modal !== modal) return;
        this.modal = null;
        if (reason === 'scene') return;
        // 关闭模态会把焦点送回「跳过」，下一次 Enter 应只推进当前页。
        const focused = mvvm.focus.focusedWidget;
        if (focused) mvvm.focus.blur(focused);
        if (confirmed) commit();
        else resume?.();
      },
    });
    this.modal = modal;
    modal.widget.setScrollFactor(0);
  }
}
