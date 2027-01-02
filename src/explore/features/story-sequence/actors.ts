import type Phaser from 'phaser';
import type { Facing, MapPoint } from '../../../map/types';
import { worldToTile } from '../../../map/core/room';
import { facingFromVector } from '../../../map/core/collision';
import { characterDepth, LAYERS } from '../../../render/layers';
import type { SequenceActor, StagePosition } from '../../../story/sequence';
import { tileKey } from '../../state';
import type { FeatureContext, FeatureStage } from '../../types';

interface Motion {
  readonly from: MapPoint;
  readonly to: MapPoint;
  readonly duration: number;
  readonly face: Facing;
  elapsed: number;
}

interface Actor {
  readonly spec: SequenceActor;
  readonly image: Phaser.GameObjects.Image;
  readonly shadow: Phaser.GameObjects.Ellipse;
  readonly whisper?: Phaser.GameObjects.Graphics;
  readonly home: MapPoint;
  enabled: boolean;
  pacing: boolean;
  cycle: number;
  facing: Facing;
}

export class SequenceCast {
  private readonly cast = new Map<string, Actor>();
  private readonly moves = new Map<string, Motion>();
  clear = false;

  constructor(private readonly stage: FeatureStage, private readonly ctx: FeatureContext, specs: readonly SequenceActor[]) {
    const { scene } = stage;
    for (const spec of specs) {
      const home = this.position(spec.point);
      const image = scene.add.image(home.x, home.y, spec.still.down).setOrigin(0.5, spec.foot)
        .setScale(spec.scale).setVisible(false).setName(`story-actor:${spec.id}`);
      const shadow = scene.add.ellipse(home.x, home.y, image.displayWidth * 0.65, 18, 0x251318, 0.28).setVisible(false);
      let whisper: Phaser.GameObjects.Graphics | undefined;
      if (spec.whisper) {
        whisper = scene.add.graphics().setVisible(false).setDepth(LAYERS.effects);
        whisper.fillStyle(0x25191c, 0.92).fillRoundedRect(-36, -21, 72, 39, 18).fillTriangle(-8, 15, 5, 15, -5, 29);
        whisper.fillStyle(0xffdf9b);
        for (const x of [-15, 0, 15]) whisper.fillCircle(x, 0, 4);
      }
      this.cast.set(spec.id, { spec, home, image, shadow, whisper, enabled: !spec.hidden,
        pacing: !!spec.pace, facing: spec.facing ?? 'down', cycle: 0 });
    }
  }

  position(point: string): MapPoint {
    if (point === 'player') return this.stage.player.position;
    const at = this.cast.get(point)?.image ?? this.ctx.points[point];
    if (!at) throw new Error(`缺少剧情点位 ${point}`);
    return { x: at.x, y: at.y };
  }

  destination(m: StagePosition): MapPoint {
    const at = this.ctx.points[m.point] ?? this.position(m.point);
    const tile = this.stage.room.tileSize;
    return { x: at.x + tile * (m.dx ?? 0), y: at.y + tile * (m.dy ?? 0) };
  }

  move(id: string, m: StagePosition, face: Facing): void {
    const a = this.cast.get(id);
    if (a) a.pacing = false;
    const to = this.destination(m);
    const duration = this.stage.reduced ? 0 : m.ms ?? 0;
    if (duration > 0) this.moves.set(id, { from: this.position(id), to, duration, elapsed: 0, face });
    else {
      this.moves.delete(id);
      this.place(id, to, face, false, 0);
    }
  }

  private place(id: string, p: MapPoint, face: Facing, walking: boolean, dt: number): void {
    if (id === 'player') this.stage.player.moveTo(p, face, walking, dt);
    const a = this.cast.get(id);
    if (!a) return;
    a.facing = face;
    a.image.setPosition(p.x, p.y);
  }

  show(id: string, enabled: boolean): void {
    const a = this.cast.get(id);
    if (a) a.enabled = enabled;
  }

  tint(id: string, color: number): void { this.cast.get(id)?.image.setTint(color); }

  head(id: string): MapPoint {
    const a = this.cast.get(id);
    if (!a) return this.stage.player.headPoint;
    return { x: a.image.x, y: a.image.y - a.image.displayHeight * a.spec.foot };
  }

  tick(dt: number): void {
    const { room, visible } = this.stage;
    for (const [id, m] of this.moves) {
      m.elapsed += dt;
      const t = Math.min(1, m.elapsed / m.duration);
      const dx = m.to.x - m.from.x;
      const dy = m.to.y - m.from.y;
      const dir = facingFromVector(dx, dy, m.face);
      this.place(id, { x: m.from.x + dx * t, y: m.from.y + dy * t }, t >= 1 ? m.face : dir, t < 1, dt);
      if (t >= 1) this.moves.delete(id);
    }
    for (const a of this.cast.values()) {
      const { spec, image, shadow, whisper } = a;
      const tile = worldToTile(room, image);
      const shown = a.enabled && (this.clear || (!!tile && visible.has(tileKey(tile.col, tile.row))));
      image.setVisible(shown);
      shadow.setVisible(shown && spec.foot > 0.8);
      whisper?.setVisible(shown);
      if (!shown) continue;
      a.cycle += dt;
      let walking = this.moves.has(spec.id);
      if (a.pacing && spec.pace && !this.stage.reduced) {
        const distance = spec.pace * room.tileSize;
        const leg = Math.max(680, distance * 10);
        const period = leg + 480;
        const forward = Math.floor((a.cycle + leg / 2) / period) % 2 === 0;
        const elapsed = (a.cycle + leg / 2) % period;
        const t = Math.min(1, elapsed / leg);
        image.x = a.home.x + distance * (forward ? 2 * t - 1 : 1 - 2 * t);
        walking = elapsed < leg;
        a.facing = !walking ? 'down' : forward ? 'right' : 'left';
      }
      const sheet = walking ? spec.walk?.[a.facing] : undefined;
      if (sheet && spec.frames && this.stage.scene.textures.exists(sheet)) {
        const texture = this.stage.scene.textures.get(sheet);
        if (texture.frameTotal <= 1) {
          const { width, height } = texture.getSourceImage();
          const w = width / spec.frames;
          for (let i = 0; i < spec.frames; i++) texture.add(i, 0, i * w, 0, w, height);
        }
        const frame = Math.floor(a.cycle / 64) % spec.frames;
        if (image.texture.key !== sheet || Number(image.frame.name) !== frame) image.setTexture(sheet, frame);
      } else {
        const idle = spec.still[a.facing] ?? spec.still.down;
        if (image.texture.key !== idle || image.frame.name !== '__BASE') image.setTexture(idle);
      }
      const depth = characterDepth(image.y, room.size[1] * room.tileSize);
      if (image.depth !== depth) image.setDepth(depth);
      shadow.setPosition(image.x, image.y);
      if (shadow.depth !== depth - 1) shadow.setDepth(depth - 1);
      whisper?.setPosition(image.x, this.head(spec.id).y - 32);
      if (spec.foot <= 0.8 && !this.stage.reduced) image.y = a.home.y + Math.sin(a.cycle / 360) * 6;
    }
  }

  settle(): void {
    for (const [id, m] of this.moves) this.place(id, m.to, m.face, false, 0);
    this.moves.clear();
  }

  destroy(): void {
    this.moves.clear();
    for (const a of this.cast.values()) {
      a.image.destroy(); a.shadow.destroy(); a.whisper?.destroy();
    }
    this.cast.clear();
  }
}
