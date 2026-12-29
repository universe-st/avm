import type Phaser from 'phaser';
import type { FieldBag } from '../app/field-bag';
import type { KunningState } from '../app/kunning-state';
import type { PlayerActor } from '../actors/player-actor';
import type { VisionPolygon } from '../map/core/vision';
import type { Facing, MapPoint, RoomDef } from '../map/types';

export type { KunningState };

export interface KunningAction {
  readonly label: string;
  readonly at: MapPoint;
  readonly run: () => void;
  readonly id?: string;
  readonly priority?: number;
}

export interface KunningNormalBattleRequest {
  readonly chasers: number;
  readonly kinds?: readonly ('eunuch' | 'guard')[];
  readonly initiative?: 'party' | 'enemy' | null;
  readonly chase?: boolean;
  readonly clearedIds?: readonly string[];
  readonly point?: { readonly x: number; readonly y: number; readonly heading?: number };
}

export type KunningBattleRequest =
  | ({ readonly mode: 'normal' } & KunningNormalBattleRequest)
  | { readonly mode: 'gate' }
  | { readonly mode: 'boss' };

export interface KunningFogView {
  readonly polygon: VisionPolygon;
  readonly visible: ReadonlySet<string>;
  readonly explored: ReadonlySet<string>;
  readonly at: MapPoint;
  readonly facing: Facing;
  readonly heading: number;
}

export interface KunningContext {
  readonly scene: Phaser.Scene;
  room: RoomDef;
  readonly state: KunningState;
  readonly bag: FieldBag;
  readonly player: PlayerActor;
  readonly preview: boolean;
  readonly reduced: boolean;
  visible: Set<string>;
  visionRevision: number;
  readonly explored: Set<string>;
  notify(text: string): void;
  changed(): void;
  battle(request: KunningBattleRequest): boolean;
  isWorldPaused(): boolean;
  now(): number;
  readonly safeAreaTop?: () => number;
  debugTeleport?(col: number, row: number): void;
}
