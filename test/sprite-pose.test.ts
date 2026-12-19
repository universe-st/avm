import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SpritePose, type PoseTarget } from '../src/actors/sprite-pose';

function fakeSprite(): PoseTarget & {
  readonly calls: { texture: number; scale: number };
  lastKey: string;
  lastFrame: string | number | undefined;
  lastScale: number;
} {
  const target = {
    calls: { texture: 0, scale: 0 },
    lastKey: '',
    lastFrame: undefined as string | number | undefined,
    lastScale: 1,
    setTexture(key: string, frame?: string | number) {
      target.calls.texture += 1;
      target.lastKey = key;
      target.lastFrame = frame;
      return target;
    },
    setScale(scale: number) {
      target.calls.scale += 1;
      target.lastScale = scale;
      return target;
    },
  };
  return target;
}

describe('SpritePose', () => {
  it('同一姿态重复 apply 不重复 setTexture / setScale', () => {
    const sprite = fakeSprite();
    const pose = new SpritePose(sprite);
    pose.apply('walk_up', 3, 0.6);
    for (let i = 0; i < 60; i += 1) pose.apply('walk_up', 3, 0.6);
    expect(sprite.calls).toEqual({ texture: 1, scale: 1 });
  });

  it('只有帧变化时只换贴图帧，只有缩放变化时只 setScale', () => {
    const sprite = fakeSprite();
    const pose = new SpritePose(sprite);
    pose.apply('walk_up', 3, 0.6);
    pose.apply('walk_up', 4, 0.6);
    expect(sprite.calls).toEqual({ texture: 2, scale: 1 });
    expect([sprite.lastKey, sprite.lastFrame]).toEqual(['walk_up', 4]);
    pose.apply('walk_up', 4, 0.7);
    expect(sprite.calls).toEqual({ texture: 2, scale: 2 });
    expect(sprite.lastScale).toBe(0.7);
    pose.apply('still_up', undefined, 0.8);
    expect(sprite.calls).toEqual({ texture: 3, scale: 3 });
    expect([sprite.lastKey, sprite.lastFrame]).toEqual(['still_up', undefined]);
  });

  it('reset 后下一次 apply 强制写回（绕过缓存的串帧/外部换图后必须能恢复）', () => {
    const sprite = fakeSprite();
    const pose = new SpritePose(sprite);
    pose.apply('still_down', 0, 0.6);
    pose.apply('still_down', 0, 0.6);
    expect(sprite.calls).toEqual({ texture: 1, scale: 1 });
    // 模拟偷袭串帧直接改了 sprite 的贴图。
    sprite.setTexture('strike', 7);
    sprite.setScale(1);
    pose.apply('still_down', 0, 0.6); // 没 reset：缓存不知道外部改了
    expect(sprite.lastKey).toBe('strike');
    pose.reset();
    pose.apply('still_down', 0, 0.6);
    expect(sprite.calls).toEqual({ texture: 3, scale: 3 });
    expect([sprite.lastKey, sprite.lastFrame, sprite.lastScale]).toEqual(['still_down', 0, 0.6]);
  });
});

describe('探索演员接入 SpritePose 的护栏', () => {
  const slice = (file: string, start: string, end: string): string => {
    const source = readFileSync(file, 'utf8');
    const from = source.indexOf(start);
    const to = source.indexOf(end, from + start.length);
    expect(from).toBeGreaterThanOrEqual(0);
    expect(to).toBeGreaterThan(from);
    return source.slice(from, to);
  };

  it.each([
    ['src/actors/player-actor.ts', 'sync(): void {', 'destroy(): void {'],
    ['src/actors/cining-enemy.ts', 'updateAnimation(dtMs: number): void {', 'dissolve('],
    ['src/actors/kitchen-enemy.ts', 'updateAnimation(dtMs: number): void {', 'dissolve('],
    ['src/actors/pair-actor.ts', 'updateAnimation(dtMs: number): void {', 'setVisible('],
    ['src/actors/cining-disguise.ts', 'update(dtMs: number, position: MapPoint): void {', 'destroy(): void {'],
  ])('%s 的逐帧贴图同步只走幂等缓存，不直接 setTexture', (file, start, end) => {
    const source = readFileSync(file, 'utf8');
    expect(source).toContain('new SpritePose(');
    const body = slice(file, start, end);
    expect(body).toMatch(/pose(Cache)?\.apply\(/);
    expect(body).not.toContain('.setTexture(');
  });

  it('PlayerActor 偷袭串帧直接换图前会 reset，结束后能恢复常规姿态', () => {
    const source = readFileSync('src/actors/player-actor.ts', 'utf8');
    const show = source.slice(
      source.indexOf('  showStrikeFrame(key: string, frame: number, flipX: boolean): void {'),
      source.indexOf('  setCrouch('),
    );
    expect(show).toContain('this.poseCache?.reset();');
    const override = source.slice(
      source.indexOf('  setStrikeOverride(on: boolean): void {'),
      source.indexOf('  /** 串帧模式下直接指定'),
    );
    expect(override).toContain('this.poseCache?.reset();');
  });
});
