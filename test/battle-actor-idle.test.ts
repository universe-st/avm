import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BattleActorArt, BattleStrikeStrip } from '../src/actors/battle-actor';

interface FakeImage {
  key: string;
  x: number;
  y: number;
  alpha: number;
  scaleX: number;
  scaleY: number;
  angle: number;
  flipX: boolean;
  visible: boolean;
  texture: { key: string };
  setTexture(key: string, frame?: string | number): FakeImage;
  setFrame(frame: string | number): FakeImage;
  setScale(x: number, y?: number): FakeImage;
  setOrigin(x: number, y?: number): FakeImage;
  setPosition(x: number, y: number): FakeImage;
  setDepth(depth: number): FakeImage;
  setVisible(visible: boolean): FakeImage;
  setAlpha(alpha: number): FakeImage;
  setFlipX(flip: boolean): FakeImage;
  setTint(tint: number): FakeImage;
  setTintMode(mode: number): FakeImage;
  clearTint(): FakeImage;
  destroy(): void;
}

function fakeImage(key = ''): FakeImage {
  const image = {
    key,
    x: 0,
    y: 0,
    alpha: 1,
    scaleX: 1,
    scaleY: 1,
    angle: 0,
    flipX: false,
    visible: true,
    texture: { key },
    setTexture(next: string) {
      image.key = next;
      image.texture.key = next;
      return image;
    },
    setFrame() {
      return image;
    },
    setScale(x: number, y = x) {
      image.scaleX = x;
      image.scaleY = y;
      return image;
    },
    setOrigin() {
      return image;
    },
    setPosition(x: number, y: number) {
      image.x = x;
      image.y = y;
      return image;
    },
    setDepth() {
      return image;
    },
    setVisible(visible: boolean) {
      image.visible = visible;
      return image;
    },
    setAlpha(alpha: number) {
      image.alpha = alpha;
      return image;
    },
    setFlipX(flip: boolean) {
      image.flipX = flip;
      return image;
    },
    setTint() {
      return image;
    },
    setTintMode() {
      return image;
    },
    clearTint() {
      return image;
    },
    destroy() {},
  };
  return image as FakeImage;
}

const state = vi.hoisted(() => ({
  sprite: null as unknown as FakeImage,
  images: [] as FakeImage[],
  tweens: [] as Array<Record<string, unknown>>,
  events: [] as Array<{ callback: () => void; event: { remove: ReturnType<typeof vi.fn> } }>,
  delayed: [] as Array<() => void>,
  now: 1000,
  textures: new Map<string, unknown>(),
}));

vi.mock('phaser', () => ({ default: { TintModes: { FILL: 0 } } }));
vi.mock('../src/ui/fx-kit', () => ({
  addContactShadow: () => {
    const image = fakeImage('shadow');
    state.images.push(image);
    return image;
  },
  addSoftGlow: () => {
    const image = fakeImage('glow');
    state.images.push(image);
    return image;
  },
}));
vi.mock('../src/ui/cinematic', () => ({ GOLD: 0xffd166 }));
vi.mock('../src/theme/avm-tokens', () => ({ MOTION_TOKENS: { breathMs: 1500 } }));

const { BattleActor } = await import('../src/actors/battle-actor');

function fakeScene() {
  state.sprite = fakeImage();
  state.now = 1000;
  state.tweens.length = 0;
  state.events.length = 0;
  state.delayed.length = 0;
  return {
    textures: {
      exists: (key: string) => key !== 'missing',
      get: (key: string) => {
        let texture = state.textures.get(key);
        if (!texture) {
          texture = { has: () => true, add: vi.fn() };
          state.textures.set(key, texture);
        }
        return texture;
      },
    },
    add: {
      image: () => state.sprite,
    },
    time: {
      get now() {
        return state.now;
      },
      addEvent: (config: { callback: () => void }) => {
        const event = { remove: vi.fn() };
        state.events.push({ callback: config.callback, event });
        return event;
      },
      delayedCall: (_delay: number, callback: () => void) => {
        state.delayed.push(callback);
        return { remove: vi.fn() };
      },
    },
    tweens: {
      add: (config: Record<string, unknown>) => {
        state.tweens.push(config);
        return { remove: vi.fn() };
      },
      killTweensOf: vi.fn(),
    },
  };
}

const dirKeys = { left: 'dir.left', right: 'dir.right' } as BattleActorArt['dirKeys'] & {
  left: string;
  right: string;
};
const strip: BattleStrikeStrip = {
  key: 'strike.strip',
  frameCount: 1,
  frameWidth: 100,
  frameHeight: 100,
  frameMs: 120,
  hitFrame: 0,
};

function art(): BattleActorArt {
  return {
    idleKey: 'idle.left',
    guardKey: 'idle.guard',
    attack: strip,
    dirKeys,
    facing: 'left',
    displayScale: 1,
    figureHeight: 100,
    scaleForFacing: (facing) => (facing === 'right' ? 0.8 : 1),
    shadowWidth: 40,
    placeholder: 'enemy',
  };
}

const feet = { x: 100, y: 200 };

beforeEach(() => {
  state.images.length = 0;
  state.textures.clear();
});

describe('BattleActor 待机与朝向', () => {
  it('reduced 下构造、换朝向、换姿态和攻击收尾都不创建呼吸循环', () => {
    const scene = fakeScene();
    const actor = new BattleActor(scene as never, art(), feet, { reduced: true, maxFeetY: 400 });
    actor.setFacing('right');
    actor.setPose('guard');
    actor.setPose('idle');
    actor.playStrike(strip, { reduced: true }, () => {}, () => {});
    state.delayed.forEach((callback) => callback());
    expect(state.tweens.filter((tween) => tween.repeat === -1)).toHaveLength(0);
  });

  it('常态只保留一条呼吸；同一朝向/姿态重复同步不重建补间', () => {
    const scene = fakeScene();
    const actor = new BattleActor(scene as never, art(), feet, { reduced: false, maxFeetY: 400 });
    expect(state.tweens.filter((tween) => tween.repeat === -1)).toHaveLength(1);
    actor.setFacing('left');
    actor.setPose('idle');
    expect(state.tweens.filter((tween) => tween.repeat === -1)).toHaveLength(1);
    actor.setFacing('right');
    expect(state.tweens.filter((tween) => tween.repeat === -1)).toHaveLength(2);
    actor.setFacing('right');
    expect(state.tweens.filter((tween) => tween.repeat === -1)).toHaveLength(2);
  });

  it('攻击帧条播完恢复当前朝向的贴图与缩放，而不是创建时朝向', () => {
    const scene = fakeScene();
    const actor = new BattleActor(scene as never, art(), feet, { reduced: false, maxFeetY: 400 });
    actor.setFacing('right');
    actor.playStrike(strip, { reduced: false }, () => {}, () => {});
    expect(state.sprite.key).toBe('strike.strip');
    state.events[0]!.callback();
    for (let tick = 0; tick < 4; tick += 1) {
      state.now += 50;
      state.events[0]!.callback();
    }
    expect(state.sprite.key).toBe('dir.right');
    expect(state.sprite.scaleX).toBe(0.8);
    expect(state.sprite.flipX).toBe(false);
  });

  it('AI 帧条的 scale 只在出招时乘到基准缩放，收势后回到当前朝向的 baseScale', () => {
    const scene = fakeScene();
    const actor = new BattleActor(scene as never, art(), feet, { reduced: false, maxFeetY: 400 });
    actor.setFacing('right'); // baseScale 0.8
    actor.playStrike({ ...strip, scale: 1.25 }, { reduced: false }, () => {}, () => {});
    expect(state.sprite.key).toBe('strike.strip');
    expect(state.sprite.scaleX).toBeCloseTo(1.0, 5); // 0.8 × 1.25
    state.events[0]!.callback();
    for (let tick = 0; tick < 4; tick += 1) {
      state.now += 50;
      state.events[0]!.callback();
    }
    expect(state.sprite.key).toBe('dir.right');
    expect(state.sprite.scaleX).toBe(0.8);
  });

  it('死亡后不再重启呼吸', () => {
    const scene = fakeScene();
    const actor = new BattleActor(scene as never, art(), feet, { reduced: false, maxFeetY: 400 });
    actor.die({ reduced: false, player: false });
    const before = state.tweens.filter((tween) => tween.repeat === -1).length;
    actor.setFacing('right');
    actor.setPose('idle');
    expect(state.tweens.filter((tween) => tween.repeat === -1).length).toBe(before);
  });
});
