import { describe, expect, it } from 'vitest';
import { KitchenLook } from '../src/ui/kitchen-look';

const origin = { id: 2, x: 550, y: 600 };
const moved = { ...origin, x: 320, y: 510 };
const gaze = { x: -230, y: -90 };

describe('御膳房观察手势', () => {
  it('小幅抖动不抢移动朝向，滑过中线仍从原按点定向', () => {
    const look = new KitchenLook();
    look.begin(origin, 720, 'right');
    look.move({ ...origin, x: 565 });
    expect(look.sample(true, 'right')).toBeNull();
    look.move(moved);
    expect(look.sample(true, 'right')).toEqual(gaze);
    look.move(origin);
    expect(look.sample(false, 'right')).toEqual(gaze);
  });

  it('摇杆或鼠标的移动和释放都不能抢走触点，观察松手立即恢复随行', () => {
    const look = new KitchenLook();
    look.begin(origin, 720, 'right');
    for (const id of [0, 1]) {
      look.begin({ ...origin, id }, 720, 'right');
      look.move({ ...moved, id });
      look.release(id);
      expect(look.sample(false, 'right')).toBeNull();
    }
    look.move(moved);
    expect(look.sample(true, 'right')).toEqual(gaze);
    look.release(2);
    expect(look.sample(true, 'right')).toBeNull();
    look.move(moved);
    expect(look.sample(false, 'right')).toBeNull();
  });

  it('帧间短划静止只消费一次，触摸取消与重置丢弃未消费的方向', () => {
    const look = new KitchenLook();
    for (const reason of ['up', 'cancel', 'reset']) {
      look.begin(origin, 720, 'right');
      look.move(moved);
      look.release(2, reason === 'cancel');
      if (reason === 'reset') look.reset();
      expect(look.sample(false, 'right')).toEqual(reason === 'up' ? gaze : null);
      expect(look.sample(false, 'right')).toBeNull();
    }
  });

  it('单手扇形两侧空白都能起拖，同侧按键上方也能滑动观察', () => {
    for (const start of [origin, { ...origin, x: 170 }]) {
      const look = new KitchenLook();
      look.begin(start, 720, 'both');
      look.move({ ...start, x: start.x + 80, y: start.y - 90 });
      expect(look.sample(true, 'both')).toEqual({ x: 80, y: -90 });
      look.release(start.id);
    }
    // 从两侧都可切回单侧限制，旧手势必须丢弃。
    const look = new KitchenLook();
    look.begin(origin, 720, 'both');
    look.move(moved);
    expect(look.sample(true, 'right')).toBeNull();
  });

  it('换手后原手势失效，必须在另一半重新按下', () => {
    const look = new KitchenLook();
    look.begin(origin, 720, 'right');
    look.move(moved);
    expect(look.sample(true, 'left')).toBeNull();
    look.begin(origin, 720, 'left');
    look.move(moved);
    expect(look.sample(false, 'left')).toBeNull();
    look.begin(moved, 720, 'left');
    look.move(origin);
    expect(look.sample(false, 'left')).toEqual({ x: 230, y: 90 });
  });
});
