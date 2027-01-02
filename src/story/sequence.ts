import type { BgmId } from '../audio/bgm-tracks';
import type { Facing } from '../map/types';
import type { DialogueLine, EmotionKind } from './dialogue';

/** 剧情链的纯数据。演员与镜头节点是表现；不可略过的状态统一由 finish 收束。 */
export interface SequenceActor {
  readonly id: string;
  readonly point: string;
  readonly still: Readonly<Partial<Record<Facing, string>> & { down: string }>;
  readonly walk?: Readonly<Partial<Record<Facing, string>>>;
  readonly frames?: number;
  readonly scale: number;
  readonly foot: number;
  readonly facing?: Facing;
  readonly hidden?: boolean;
  readonly pace?: number;
  readonly whisper?: boolean;
}

export interface StagePosition {
  readonly point: string;
  /** 相对命名点的偏移，单位格。 */
  readonly dx?: number;
  readonly dy?: number;
  readonly ms?: number;
}

export interface SequenceCue {
  readonly camera?: StagePosition;
  readonly move?: readonly (StagePosition & { actor: string; face: Facing })[];
  readonly show?: readonly string[];
  readonly hide?: readonly string[];
  readonly tint?: { actor: string; color: number };
  readonly gesture?: { actor: string; emotion: EmotionKind };
  readonly fx?: 'flash' | 'jolt' | 'alarm' | 'glint' | 'shatter' | 'smoke' | 'shade' | 'lattice' | 'blade';
  readonly target?: string;
  readonly sfx?: string;
  readonly bgm?: BgmId | null;
  readonly form?: boolean;
  readonly clearFog?: boolean;
  readonly teleport?: string;
}

export interface SequenceSpeech {
  readonly lines: readonly DialogueLine[];
  readonly cues?: Readonly<Record<number, SequenceCue>>;
}

export interface SequenceChoice {
  readonly title: string;
  readonly items: readonly { readonly id: string; readonly label: string }[];
  readonly timeoutMs?: number;
  readonly branches?: Readonly<Record<string, SequenceSpeech>>;
}

export interface SequenceVideo {
  readonly key: string;
  readonly poster: string;
  readonly maxMs: number;
}

export type SequenceStep = SequenceSpeech | { choice: SequenceChoice } | { video: SequenceVideo }
  | { cue: SequenceCue; waitMs: number };

export interface StorySequence {
  readonly id: string;
  /** 首次入场、跨线、靠近、按键或由其它 feature 发信号；数组顺序决定优先级。 */
  readonly start?: { first: true } | { rect: readonly [number, number, number, number] }
    | { point: string; radius: number; label?: string } | { signal: string } | { preview: string };
  readonly seen?: string;
  readonly once?: boolean;
  readonly steps: readonly SequenceStep[];
  readonly revisit?: readonly SequenceStep[];
  readonly finish?: { readonly form?: boolean; readonly teleport?: string; readonly battle?: string };
}

export interface StorySequenceConfig {
  readonly actors?: readonly SequenceActor[];
  readonly sequences: readonly StorySequence[];
}
