import { execFileSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { BUNDLES } from '../src/assets/bundles';
import { CINING_ASSET_KEYS } from '../src/assets/keys';
import { newCiningState } from '../src/app/cining-state';
import {
  CINING_LION_PRESSES, CINING_LION_TARGET, ciningLionAlignedFlags, rotateCiningLion,
} from '../src/map/core/cining-puzzle';
import { CINING_POINTS, CINING_WATERWORKS } from '../src/map/rooms/ch01-cining';
import { CiningLionTurn, LION_FRAME_COUNT, LION_TURN, lionChannelEnds, lionHeading } from '../src/world/cining-lion-turn';
import { CiningLionVisual } from '../src/world/cining-lion-art';
import { CINING_FOG } from '../src/world/cining-fog';
import { characterDepth } from '../src/render/layers';

vi.mock('phaser', () => ({ default: { Textures: { FilterMode: { NEAREST: 0 } } } }));

const { stepMs, framesPerStep } = LION_TURN;
const frameMs = stepMs / framesPerStep;

describe('慈宁宫 · 石狮竖轴转向', () => {
  it('正式图集在探索包中，解码全部帧验证脚底、朝向、抠像、首尾与过渡帧非重复', () => {
    const records = BUNDLES['ch01.cining'].assets.filter((a) => a.key === CINING_ASSET_KEYS.map.lionTurn);
    expect(records.map((a) => a.url)).toEqual(['assets/img/map/ch01/cining/lion-turn.webp']);
    const result = JSON.parse(execFileSync('python3', ['tools/make-cining-lion-turn.py', '--check'], { encoding: 'utf8' }));
    expect(result.size).toEqual([LION_TURN.columns * LION_TURN.size, LION_FRAME_COUNT / LION_TURN.columns * LION_TURN.size]);
    expect(result.feet).toEqual([LION_TURN.foot, LION_TURN.foot]);
    expect(result.greenPixels).toBe(0);
    expect([0, 1, 2, 3].map((d) => result.picks[d * framesPerStep])).toEqual([23, 36, 52, 8]);
    expect(new Set(result.picks).size).toBe(48);
  });

  it('连转西→北→东→南→西，中途延长目标时不瞬移、跳过整步或反转，抵达才通水', () => {
    const turn = new CiningLionTurn();
    turn.setState(3, false);
    turn.rotateTo(0, true, false);
    turn.update(3 * frameMs, false);
    const before = turn.frame;
    for (const dir of [1, 2, 3]) {
      turn.rotateTo(dir, dir === 3, false);
      expect(turn.frame).toBe(before);
      expect(turn.flowing).toBe(false);
    }
    const seen = [turn.frame];
    for (let i = 0; i < 96 && !turn.flowing; i++) {
      turn.update(frameMs / 2, false);
      if (turn.frame !== seen.at(-1)) seen.push(turn.frame);
      if (turn.frame !== 36) expect(turn.flowing).toBe(false);
    }
    expect(seen).toEqual(Array.from({ length: 46 }, (_, i) => (39 + i) % 48));
    expect(turn.flowing).toBe(true);
    turn.rotateTo(0, false, false);
    expect(turn.flowing).toBe(false);
  });

  it('读档 / 重入 / 减弱动效都清掉旧余程，恢复后不会补播', () => {
    const turn = new CiningLionTurn();
    turn.setState(1, true);
    turn.rotateTo(2, false, false);
    turn.update(stepMs / 2, false);
    expect(turn.frame).toBe(18);
    turn.setState(3, true);
    turn.update(3 * stepMs, false);
    expect([turn.frame, turn.flowing]).toEqual([36, true]);
    turn.rotateTo(0, false, true);
    expect([turn.frame, turn.flowing]).toEqual([0, false]);
    turn.rotateTo(1, true, false);
    turn.update(12, true);
    turn.update(1000, false);
    expect([turn.frame, turn.flowing]).toEqual([12, true]);
  });

  it('真实坐标的四段水流从出水狮到下一尊，槽两端顺序不影响方向；1/3/2/2 后锁定', () => {
    const state = newCiningState();
    const turns = state.lions.map((dir) => {
      const turn = new CiningLionTurn();
      turn.setState(dir, false);
      return turn;
    });
    const point = ([x, y]: readonly [number, number]) => ({ x, y });
    for (const { from, to, tiles } of CINING_WATERWORKS) {
      const base = point(CINING_POINTS.lions[from]!);
      const dest = point(CINING_POINTS.lions[to]!);
      const first = point(tiles[0]!);
      const last = point(tiles.at(-1)!);
      const [outlet, bowl] = lionChannelEnds(base, first, last);
      expect(lionChannelEnds(base, last, first)).toEqual([outlet, bowl]);
      const turn = turns[from]!;
      expect(turn.flowing).toBe(false);
      for (let i = 0; i < CINING_LION_PRESSES[from]!; i++) {
        const result = rotateCiningLion(state, from);
        if (!result.ok) throw new Error(result.reason);
        turn.rotateTo(result.rotation.to, result.rotation.aligned, false);
        turn.update(stepMs - 1, false);
        expect(turn.flowing).toBe(false);
        turn.update(1, false);
        expect(turns.map((t) => t.flowing)).toEqual(ciningLionAlignedFlags(state.lions));
      }
      const heading = lionHeading(turn.frame / framesPerStep);
      expect(outlet.x - base.x).toBeCloseTo(heading.x);
      expect(outlet.y - base.y).toBeCloseTo(heading.y);
      expect(dest.x - bowl.x).toBeCloseTo(heading.x);
      expect(dest.y - bowl.y).toBeCloseTo(heading.y);
    }
    expect(state.lions).toEqual(CINING_LION_TARGET);
    expect(rotateCiningLion(state, 0)).toEqual({ ok: false, reason: 'lions-locked' });
  });

  it('Phaser 对象：四向逐帧对齐指针，不转基座/狮身；雾态、脚底深度、重入切片与销毁', () => {
    const texture = { has: vi.fn(() => false), add: vi.fn(), setFilter: vi.fn() };
    const sprite = { setOrigin: vi.fn().mockReturnThis(), setFrame: vi.fn() };
    const base = { setDisplaySize: vi.fn().mockReturnThis(), setRotation: vi.fn().mockReturnThis() };
    const group = {
      visible: false, alpha: -1, add: vi.fn(), destroy: vi.fn(),
      setDepth: vi.fn().mockReturnThis(), setScale: vi.fn().mockReturnThis(),
      setVisible(value: boolean) { this.visible = value; return this; },
      setAlpha(value: number) { this.alpha = value; return this; },
    };
    const draw = {
      clear: vi.fn().mockReturnThis(), lineStyle: vi.fn().mockReturnThis(), fillStyle: vi.fn().mockReturnThis(),
      fillTriangle: vi.fn().mockReturnThis(), strokeTriangle: vi.fn().mockReturnThis(),
      strokeCircle: vi.fn().mockReturnThis(), lineBetween: vi.fn().mockReturnThis(),
    };
    const scene = {
      textures: { get: () => texture }, add: {
        container: () => group, graphics: () => draw,
        image: (_x: number, _y: number, key: string) => key === CINING_ASSET_KEYS.map.lionTurn ? sprite : base,
      },
    } as unknown as Phaser.Scene;
    const visible = new Set<string>();
    const explored = new Set<string>();
    let near = false;
    const options = { scene, base: { x: 1968, y: 1872 }, cell: [20, 19] as const, visible, explored,
      nearAndKnown: () => near, tileSize: 96, targetAngle: Math.PI / 2 };
    const lion = new CiningLionVisual(options);
    expect(texture.add).toHaveBeenCalledTimes(48);
    expect(texture.add).toHaveBeenLastCalledWith(47, 0, 7 * 176, 5 * 176, 176, 176);
    expect(group.setDepth).toHaveBeenCalledWith(characterDepth(1872 + 12, 72 * 96));
    expect([group.visible, group.alpha]).toEqual([false, 0]);
    near = true;
    lion.update(0, false);
    expect([group.visible, group.alpha]).toEqual([true, 1]);
    near = false;
    explored.add('20,19');
    lion.update(0, false);
    expect([group.visible, group.alpha]).toEqual([true, 1 - CINING_FOG.exploredAlpha]);
    visible.add('20,19');
    lion.setState(0, false);
    for (let i = 0; i < 48; i++) {
      if (i % 12 === 0) lion.rotateTo((i / 12 + 1) % 4, i === 0, false);
      lion.update(frameMs, false);
      const frame = (i + 1) % 48;
      expect(sprite.setFrame).toHaveBeenLastCalledWith(frame);
      const [x, y] = draw.fillTriangle.mock.calls.at(-1)!;
      expect(x / Math.hypot(x, y)).toBeCloseTo(Math.sin(frame * Math.PI / 24));
      expect(y / Math.hypot(x, y)).toBeCloseTo(-Math.cos(frame * Math.PI / 24));
      expect(lion.flowing).toBe(frame === 12);
    }
    expect([group.visible, group.alpha]).toEqual([true, 1]);
    expect(base.setRotation).toHaveBeenCalledExactlyOnceWith(Math.PI / 2);
    lion.destroy();
    expect(group.destroy).toHaveBeenCalledOnce();
    texture.has.mockReturnValue(true);
    new CiningLionVisual(options).destroy();
    expect(texture.add).toHaveBeenCalledTimes(48);
  });
});
