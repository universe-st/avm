/**
 * timed-response 的 Phaser 运行时：限时选项窗 + 计时器 + 读数 ref。
 *
 * 场景只提供窗口标题/选项/超时回调（剧情编排），打开/关闭/超时/倒计时读数都在这里。
 */
import type Phaser from 'phaser';
import { ref, type Ref } from '@phaser-mvvm/core';
import type { ModalHandle } from '@phaser-mvvm/phaser';
import { openStoryChoice } from '../../../ui/story-choice';
import { countdownRemainingMs } from './timed-response';

export interface TimedChoiceItem {
  readonly id: string;
  readonly label: string;
}

export interface TimedChoiceRequest {
  readonly kind: 'answer' | 'flight' | (string & {});
  readonly title: string;
  readonly hint: string;
  readonly items: readonly TimedChoiceItem[];
  readonly windowMs: number;
  readonly timeLimitLabel: string;
  readonly onPick: (id: string) => void;
  readonly onTimeout: () => void;
}

export interface TimedChoiceHost {
  readonly modal: unknown;
}

export class TimedResponseRuntime {
  /** 限时窗进度条读数（唯一写入点；所有提前 return 的分支也每帧收敛）。 */
  readonly remainingMs: Ref<number> = ref(0);
  private modal: ModalHandle | null = null;
  private timer: Phaser.Time.TimerEvent | null = null;
  private kind: string | null = null;
  private readonly scene: Phaser.Scene;
  private readonly host: TimedChoiceHost;

  constructor(scene: Phaser.Scene, host: TimedChoiceHost) {
    this.scene = scene;
    this.host = host;
  }

  /** 当前打开的模态（调试快照 / 暂停判定用）。 */
  get modalHandle(): ModalHandle | null {
    return this.modal;
  }

  /** 当前计时器（调试 / 测试用）。 */
  get timerHandle(): Phaser.Time.TimerEvent | null {
    return this.timer;
  }

  /** 某个窗口是否开着；不传 kind = 任意限时窗开着。 */
  isOpen(kind?: string): boolean {
    if (this.modal?.open !== true) return false;
    return kind === undefined || this.kind === kind;
  }

  /** 打开限时选项窗：首帧写满读数 → 建模态 → 建超时计时器。 */
  open(request: TimedChoiceRequest): void {
    this.clear();
    this.kind = request.kind;
    this.remainingMs.value = request.windowMs;
    this.modal = openStoryChoice(this.host as never, {
      title: request.title,
      hint: request.hint,
      items: request.items.map((item) => ({ id: item.id, label: item.label })),
      timeLimit: {
        totalMs: request.windowMs,
        remainingMs: () => this.remainingMs.value,
        label: request.timeLimitLabel,
      },
      onPick: (id) => {
        this.removeTimer();
        this.modal = null;
        this.kind = null;
        request.onPick(id);
      },
    });
    this.timer = this.scene.time.delayedCall(request.windowMs, () => {
      this.timer = null;
      if (!this.modal) return;
      this.modal.close();
      this.modal = null;
      this.kind = null;
      request.onTimeout();
    });
  }

  /** 主动关闭当前窗口（不触发 onTimeout）。 */
  close(): void {
    this.removeTimer();
    if (this.modal?.open === true) this.modal.close();
    this.modal = null;
    this.kind = null;
  }

  /** 每帧读数收敛：按当前打开的窗口选计时器，不读第二条时钟。 */
  syncCountdown(): void {
    const timer = this.isOpen() ? this.timer : null;
    this.remainingMs.value = countdownRemainingMs(timer);
  }

  /** 场景重置（不触发回调）。 */
  reset(): void {
    this.close();
    this.kind = null;
    this.remainingMs.value = 0;
  }

  destroy(): void {
    this.reset();
  }

  private removeTimer(): void {
    this.timer?.remove();
    this.timer = null;
  }

  private clear(): void {
    this.removeTimer();
    if (this.modal?.open === true) this.modal.close();
    this.modal = null;
    this.kind = null;
  }
}
