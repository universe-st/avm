import Phaser from 'phaser';
import type { MapPoint, RoomDef } from '../map/types';
import { tileCenter } from '../map/core/room';
import { addSoftGlow } from '../ui/fx-kit';
import {
  KITCHEN_ATMOSPHERE_DEPTH,
  KITCHEN_HEARTHS,
  KITCHEN_LANTERN,
  KITCHEN_MOTES,
  kitchenMoteAt,
  kitchenMoteSpecs,
  type KitchenMote,
  type KitchenMotePose,
} from './kitchen-atmosphere-plan';

export {
  KITCHEN_ATMOSPHERE_DEPTH,
  KITCHEN_HEARTHS,
  KITCHEN_LANTERN,
  KITCHEN_MOTES,
  kitchenGlowPulse,
  kitchenMoteAt,
  kitchenMotePose,
  kitchenMoteSpecs,
  type KitchenHearth,
  type KitchenMote,
  type KitchenMotePose,
} from './kitchen-atmosphere-plan';

export class KitchenAtmosphere {
  private readonly hearths: Phaser.GameObjects.Image[] = [];
  private readonly lantern: Phaser.GameObjects.Image | null = null;
  private readonly motes: Phaser.GameObjects.Image[] = [];
  private readonly moteSpecs: readonly KitchenMote[];
  private readonly pose: KitchenMotePose = { dx: 0, dy: 0, alpha: 0 };
  private readonly reduced: boolean;

  constructor(scene: Phaser.Scene, room: RoomDef, reduced: boolean) {
    this.reduced = reduced;
    for (const hearth of KITCHEN_HEARTHS) {
      const center = tileCenter(room, hearth.tile[0], hearth.tile[1]);
      const glow = addSoftGlow(scene, {
        x: center.x,
        y: center.y,
        radius: hearth.radius,
        color: hearth.color,
        alpha: hearth.alpha,
        falloff: hearth.falloff,
        breatheMs: hearth.breatheMs,
        reduced,
        depth: KITCHEN_ATMOSPHERE_DEPTH.hearth,
      }).setBlendMode(Phaser.BlendModes.SCREEN);
      this.hearths.push(glow);
    }
    const playerStart = room.spawn ? tileCenter(room, room.spawn.at[0], room.spawn.at[1]) : { x: 0, y: 0 };
    this.lantern = addSoftGlow(scene, {
      x: playerStart.x,
      y: playerStart.y - KITCHEN_LANTERN.lift,
      radius: KITCHEN_LANTERN.radius,
      color: KITCHEN_LANTERN.color,
      alpha: KITCHEN_LANTERN.alpha,
      falloff: KITCHEN_LANTERN.falloff,
      breatheMs: KITCHEN_LANTERN.breatheMs,
      reduced,
      depth: KITCHEN_ATMOSPHERE_DEPTH.lantern,
    }).setBlendMode(Phaser.BlendModes.SCREEN);

    this.moteSpecs = reduced ? [] : kitchenMoteSpecs();
    for (const spec of this.moteSpecs) {
      const mote = addSoftGlow(scene, {
        x: playerStart.x,
        y: playerStart.y,
        radius: spec.size,
        color: KITCHEN_MOTES.color,
        alpha: 0,
        falloff: 1.5,
        reduced: true,
        depth: KITCHEN_ATMOSPHERE_DEPTH.mote,
      }).setBlendMode(Phaser.BlendModes.ADD);
      this.motes.push(mote);
    }
  }

  /** 每帧跟随主角：提灯与浮尘都以主角为锚；`tMs` 用场景 update 的绝对时间。 */
  update(tMs: number, player: MapPoint | null): void {
    if (!player) return;
    this.lantern?.setPosition(player.x, player.y - KITCHEN_LANTERN.lift);
    if (this.motes.length === 0) return;
    for (let i = 0; i < this.motes.length; i += 1) {
      const spec = this.moteSpecs[i];
      const mote = this.motes[i];
      if (!spec || !mote) continue;
      kitchenMoteAt(spec, tMs, this.pose);
      mote.setPosition(player.x + this.pose.dx, player.y + this.pose.dy).setAlpha(this.pose.alpha);
    }
  }

  /** 只读快照（验收/单测）。 */
  debug(): { hearths: number; hearthIds: readonly string[]; lantern: boolean; motes: number; reduced: boolean } {
    return {
      hearths: this.hearths.length,
      hearthIds: KITCHEN_HEARTHS.map((h) => h.id),
      lantern: this.lantern !== null,
      motes: this.motes.length,
      reduced: this.reduced,
    };
  }

  destroy(): void {
    for (const hearth of this.hearths) hearth.destroy();
    this.hearths.length = 0;
    this.lantern?.destroy();
    for (const mote of this.motes) mote.destroy();
    this.motes.length = 0;
  }
}
