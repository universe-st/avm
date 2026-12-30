/**
 * tutorial-steps：教学/引导步骤选择、提示文案与已看/漏看记忆。
 *
 * 纯选择逻辑 + 运行时壳（不直接碰 Phaser；Spotlight 仅类型引用）。
 * 场景提供当前游玩状态（edges）与每步的 Spotlight 展示胶水（presenter）。
 */
import type { ExploreFeature, FeatureContext, FeatureRuntime } from '../../types';
import type { Spotlight } from '../../../ui/spotlight';
import {
  kitchenInstruction,
  kitchenLesson,
  type KitchenStep,
} from '../../../story/kitchen-tutorial';
import { hasSeenTutorial, markTutorialSeen } from '../../../app/settings';
import type { AttackFeedbackState } from '../../../ui/attack-target';
import { configObject, minimalRuntime } from './config';

export interface TutorialStepsFeatureConfig {
  readonly steps: readonly string[];
}

export function parseTutorialStepsConfig(raw: unknown): TutorialStepsFeatureConfig {
  const input = configObject(raw, 'tutorial-steps');
  if (!Array.isArray(input.steps) || input.steps.length === 0) {
    throw new Error('tutorial-steps: steps 必须是非空字符串数组');
  }
  const seen = new Set<string>();
  const steps: string[] = [];
  for (const step of input.steps) {
    if (typeof step !== 'string' || step.trim().length === 0) {
      throw new Error('tutorial-steps: steps 元素必须是非空字符串');
    }
    if (seen.has(step)) throw new Error(`tutorial-steps: steps 重复 "${step}"`);
    seen.add(step);
    steps.push(step);
  }
  return { steps };
}

/** 场景当前状态（只读）——决定现在是否该弹、该弹哪一步。 */
export interface TutorialStepEdges {
  readonly hintsEnabled: () => boolean;
  readonly postgame: () => boolean;
  readonly phase: () => string;
  readonly hidden: () => boolean;
  readonly stealthDisguised: () => boolean;
  readonly canOpenQuests: () => boolean;
  readonly modalOpen: () => boolean;
  readonly opening: () => boolean;
  readonly moved: () => boolean;
  readonly sneakReady: () => boolean;
  readonly attackState: () => AttackFeedbackState;
  readonly chasing: () => boolean;
  readonly preview: () => boolean;
  readonly touchUi: () => boolean;
  readonly lookSide: () => 'left' | 'right' | 'both';
}

/** 场景提供的每步 Spotlight 展示胶水（含每步的交互键盘/遮罩）。 */
export interface TutorialStepPresenter {
  show(
    guide: Spotlight,
    id: KitchenStep,
    text: string,
    finish: () => void,
    onMissing: () => void,
  ): void;
  restoreControl(): void;
}

export class TutorialStepsRuntime {
  lesson: KitchenStep | null = null;
  readonly missing = new Set<KitchenStep>();
  private guide: Spotlight | null = null;
  private readonly edges: TutorialStepEdges;
  private readonly presenter: TutorialStepPresenter;

  constructor(edges: TutorialStepEdges, presenter: TutorialStepPresenter) {
    this.edges = edges;
    this.presenter = presenter;
  }

  attach(guide: Spotlight): void {
    this.guide = guide;
  }

  get active(): boolean {
    return this.guide?.active === true;
  }

  /** 引导只在自由探索中出现；世界暂停时也保留战后目光宽限（绝对时间）。 */
  get blocking(): boolean {
    return this.active;
  }

  hide(): void {
    this.guide?.hide();
  }

  /** 每帧调用：满足条件时选下一步教学并展示。 */
  offer(): void {
    const guide = this.guide;
    if (
      !guide ||
      !this.edges.hintsEnabled() ||
      this.edges.postgame() ||
      this.edges.phase() !== 'explore' ||
      this.edges.hidden() ||
      this.edges.stealthDisguised() ||
      !this.edges.canOpenQuests() ||
      this.edges.modalOpen()
    ) {
      return;
    }
    const id = kitchenLesson(
      {
        opening: this.edges.opening(),
        moved: this.edges.moved(),
        nearWall: this.edges.sneakReady(),
        attack: this.edges.attackState(),
        chasing: this.edges.chasing(),
      },
      (step) => this.missing.has(step) || hasSeenTutorial(step, this.edges.preview()),
    );
    if (!id) return;
    this.lesson = id;
    const text = kitchenInstruction(id, this.edges.touchUi(), this.edges.lookSide());
    const end = (completed: boolean): void => {
      if (completed) markTutorialSeen(id, { preview: this.edges.preview() });
      else this.missing.add(id);
      this.lesson = null;
      guide.hide();
      this.presenter.restoreControl();
    };
    this.presenter.show(guide, id, text, () => end(true), () => end(false));
    this.presenter.restoreControl();
  }

  reset(): void {
    this.hide();
    this.lesson = null;
    this.missing.clear();
    this.guide?.destroy();
    this.guide = null;
  }

  destroy(): void {
    this.reset();
  }
}

export const tutorialStepsFeature: ExploreFeature<TutorialStepsFeatureConfig> = {
  id: 'tutorial-steps',
  title: '教学步骤提示',
  parseConfig: parseTutorialStepsConfig,
  create(ctx: FeatureContext, cfg: TutorialStepsFeatureConfig): FeatureRuntime {
    return minimalRuntime(ctx, 'tutorial-steps', () => ({ steps: [...cfg.steps] }));
  },
};
