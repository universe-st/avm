/**
 * 宝箱表现层单测用的最小假 Phaser 场景。
 *
 * 不运行真实 Phaser；记录 `add.image/add.text` 创建的对象，提供可手动推进的
 * `FakeTweens` / `FakeTime`，用来验证 `ChestView` 的帧序与开箱表现，以及
 * `DormPickup` / `ExplorePickup` 的卡片升起、数量滚动、飞行与清理语义。只实现表现层实际用到的链式方法。
 */

export class FakeImage {
  x: number;
  y: number;
  originX = 0.5;
  originY = 0.5;
  depth = 0;
  visible = true;
  alpha = 1;
  active = true;
  destroyed = false;
  texture: { key: string };
  frame: { name: string } = { name: '__BASE' };
  tint: number | null = null;
  blendMode = 0;
  scrollFactor = 1;
  scaleX = 1;
  scaleY = 1;
  displayWidth = 0;
  displayHeight = 0;
  width = 256;
  height = 256;
  name = '';

  constructor(x: number, y: number, key: string) {
    this.x = x;
    this.y = y;
    this.texture = { key };
  }

  setName(name: string): this {
    this.name = name;
    return this;
  }

  get scale(): number {
    return this.scaleX;
  }

  set scale(value: number) {
    this.scaleX = value;
    this.scaleY = value;
  }

  setOrigin(x: number, y = x): this {
    this.originX = x;
    this.originY = y;
    return this;
  }

  setDepth(depth: number): this {
    this.depth = depth;
    return this;
  }

  setVisible(visible: boolean): this {
    this.visible = visible;
    return this;
  }

  setAlpha(alpha: number): this {
    this.alpha = alpha;
    return this;
  }

  setTexture(key: string, frame?: string | number): this {
    this.texture = { key };
    this.frame = { name: frame === undefined ? '__BASE' : String(frame) };
    return this;
  }

  setTint(tint: number): this {
    this.tint = tint;
    return this;
  }

  clearTint(): this {
    this.tint = null;
    return this;
  }

  setBlendMode(mode: number): this {
    this.blendMode = mode;
    return this;
  }

  setScrollFactor(factor: number): this {
    this.scrollFactor = factor;
    return this;
  }

  setScale(x: number, y?: number): this {
    this.scaleX = x;
    this.scaleY = y ?? x;
    return this;
  }

  setDisplaySize(width: number, height: number): this {
    this.displayWidth = width;
    this.displayHeight = height;
    return this;
  }

  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }

  destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.destroyed = true;
  }
}

export class FakeText {
  x: number;
  y: number;
  text: string;
  style: Record<string, unknown>;
  originX = 0.5;
  originY = 0.5;
  depth = 0;
  visible = true;
  alpha = 1;
  active = true;
  destroyed = false;
  scrollFactor = 1;
  scaleX = 1;
  scaleY = 1;
  name = '';
  width = 0;
  height = 0;

  constructor(x: number, y: number, text: string, style: Record<string, unknown> = {}) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.style = style;
  }

  setName(name: string): this {
    this.name = name;
    return this;
  }

  setText(text: string): this {
    this.text = text;
    return this;
  }

  setResolution(_value: number): this {
    return this;
  }

  setLetterSpacing(_value: number): this {
    return this;
  }

  setFixedSize(width: number, height: number): this {
    this.width = width;
    this.height = height;
    return this;
  }

  get scale(): number {
    return this.scaleX;
  }

  set scale(value: number) {
    this.scaleX = value;
    this.scaleY = value;
  }

  setOrigin(x: number, y = x): this {
    this.originX = x;
    this.originY = y;
    return this;
  }

  setDepth(depth: number): this {
    this.depth = depth;
    return this;
  }

  setVisible(visible: boolean): this {
    this.visible = visible;
    return this;
  }

  setAlpha(alpha: number): this {
    this.alpha = alpha;
    return this;
  }

  setScrollFactor(factor: number): this {
    this.scrollFactor = factor;
    return this;
  }

  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }

  destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.destroyed = true;
  }
}

interface TweenEntry {
  config: Record<string, unknown>;
  targets: Array<Record<string, unknown>>;
  starts: Array<Record<string, number>>;
  removed: boolean;
  fired: boolean;
  listeners: Record<string, Array<() => void>>;
  handle: {
    remove: () => void;
    once: (event: string, fn: () => void) => void;
  };
}

const TWEEN_CONTROL_KEYS = new Set([
  'targets',
  'duration',
  'delay',
  'ease',
  'yoyo',
  'repeat',
  'onStart',
  'onUpdate',
  'onComplete',
  'onYoyo',
  'onRepeat',
]);

export class FakeTweens {
  readonly entries: TweenEntry[] = [];

  add(config: Record<string, unknown>): TweenEntry['handle'] {
    const rawTargets = config.targets;
    const targets = (Array.isArray(rawTargets) ? rawTargets : [rawTargets]) as Array<
      Record<string, unknown>
    >;
    const starts = targets.map((target) => {
      const snap: Record<string, number> = {};
      for (const key of Object.keys(config)) {
        if (TWEEN_CONTROL_KEYS.has(key)) continue;
        const value = target[key];
        if (typeof value === 'number') snap[key] = value;
      }
      return snap;
    });
    const entry: TweenEntry = {
      config,
      targets,
      starts,
      removed: false,
      fired: false,
      listeners: {},
      handle: {
        remove: () => {
          entry.removed = true;
        },
        once: (event, fn) => {
          (entry.listeners[event] ??= []).push(fn);
        },
      },
    };
    this.entries.push(entry);
    (config.onStart as (() => void) | undefined)?.();
    return entry.handle;
  }

  /** 把一条 tween 按给定进度写回目标（不触发 complete，除非 progress>=1）。 */
  private apply(entry: TweenEntry, progress: number): void {
    const p = Math.max(0, Math.min(1, progress));
    entry.targets.forEach((target, index) => {
      const snap = entry.starts[index] ?? {};
      for (const key of Object.keys(snap)) {
        const start = snap[key]!;
        const end = entry.config[key] as number;
        let value = start + (end - start) * p;
        if (entry.config.yoyo === true && p >= 0.999) value = start;
        target[key] = value;
      }
    });
    (entry.config.onUpdate as (() => void) | undefined)?.();
  }

  /** 把当前所有未完成 tween 推进到 progress（用于检查中间帧/飞行中状态）。 */
  advance(progress: number): void {
    for (const entry of this.entries) {
      if (entry.removed || entry.fired) continue;
      this.apply(entry, progress);
    }
  }

  /** 依次把所有（含链式新建的）tween 推进到终点并触发完成回调。 */
  finishAll(limit = 200): void {
    let guard = 0;
    for (;;) {
      const next = this.entries.find((entry) => !entry.removed && !entry.fired);
      if (!next) break;
      if (guard++ > limit) throw new Error('FakeTweens.finishAll 超过上限（可能死循环）');
      this.apply(next, 1);
      next.fired = true;
      (next.config.onComplete as (() => void) | undefined)?.();
      for (const fn of next.listeners.complete ?? []) fn();
    }
  }

  get activeCount(): number {
    return this.entries.filter((entry) => !entry.removed && !entry.fired).length;
  }
}

export class FakeTimer {
  removed = false;
  fired = false;
  constructor(
    readonly delay: number,
    readonly callback: () => void,
  ) {}

  remove(): void {
    this.removed = true;
  }
}

export class FakeTime {
  now = 0;
  readonly timers: FakeTimer[] = [];

  delayedCall(delay: number, callback: () => void): FakeTimer {
    const timer = new FakeTimer(delay, callback);
    this.timers.push(timer);
    return timer;
  }

  /** 按延迟升序（稳定）触发所有尚未移除/触发的 timer，含回调里新排的 timer。 */
  runAll(limit = 200): void {
    let guard = 0;
    for (;;) {
      const pending = this.timers
        .filter((timer) => !timer.removed && !timer.fired)
        .sort((a, b) => a.delay - b.delay);
      const timer = pending[0];
      if (!timer) break;
      if (guard++ > limit) throw new Error('FakeTime.runAll 超过上限（可能死循环）');
      timer.fired = true;
      this.now += timer.delay;
      timer.callback();
    }
  }

  get pending(): number {
    return this.timers.filter((timer) => !timer.removed && !timer.fired).length;
  }
}


/** 最小 Graphics 替身：`DormPickup` 只链式调样式与圆角矩形，不读回像素。 */
export class FakeGraphics {
  active = true;
  destroyed = false;
  depth = 0;
  name = '';

  fillStyle(..._args: unknown[]): this {
    return this;
  }

  lineStyle(..._args: unknown[]): this {
    return this;
  }

  fillRoundedRect(..._args: unknown[]): this {
    return this;
  }

  strokeRoundedRect(..._args: unknown[]): this {
    return this;
  }

  fillRect(..._args: unknown[]): this {
    return this;
  }

  clear(): this {
    return this;
  }

  setDepth(depth: number): this {
    this.depth = depth;
    return this;
  }

  setName(name: string): this {
    this.name = name;
    return this;
  }

  destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.destroyed = true;
  }
}

/** 最小 Container 替身：记录子物件、x/y/显隐/深度/滚动因子。 */
export class FakeContainer {
  x: number;
  y: number;
  depth = 0;
  visible = true;
  active = true;
  destroyed = false;
  scrollFactor = 1;
  name = '';
  alpha = 1;
  readonly list: unknown[];

  constructor(x: number, y: number, children: unknown[] = []) {
    this.x = x;
    this.y = y;
    this.list = children;
  }

  setName(name: string): this {
    this.name = name;
    return this;
  }

  setDepth(depth: number): this {
    this.depth = depth;
    return this;
  }

  setScrollFactor(factor: number): this {
    this.scrollFactor = factor;
    return this;
  }

  setVisible(visible: boolean): this {
    this.visible = visible;
    return this;
  }

  setAlpha(alpha: number): this {
    this.alpha = alpha;
    return this;
  }

  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }

  setScale(_scale: number): this {
    return this;
  }

  destroy(): void {
    if (!this.active) return;
    this.active = false;
    this.destroyed = true;
  }
}

export class FakeScene {
  readonly images: FakeImage[] = [];
  readonly texts: FakeText[] = [];
  readonly containers: FakeContainer[] = [];
  readonly graphicsList: FakeGraphics[] = [];
  readonly tweens = new FakeTweens();
  readonly time = new FakeTime();
  /** 记录运行时注册的 sheet 子帧（key → 帧名集合）。 */
  readonly textureFrames = new Map<string, Set<string>>();
  readonly textures = {
    get: (key: string) => {
      const frames = this.textureFrames.get(key) ?? new Set<string>(['__BASE']);
      this.textureFrames.set(key, frames);
      return {
        has: (name: string) => frames.has(name),
        add: (name: string, _sourceIndex: number, _x: number, _y: number, _w: number, _h: number) => {
          frames.add(name);
          return { name };
        },
      };
    },
  };
  readonly cameras = {
    main: {
      zoom: 1,
      scrollX: 0,
      scrollY: 0,
      getWorldPoint: (x: number, y: number) => ({ x: this.cameras.main.scrollX + x, y: this.cameras.main.scrollY + y }),
    },
  };
  readonly add = {
    image: (x: number, y: number, key: string): FakeImage => {
      const image = new FakeImage(x, y, key);
      this.images.push(image);
      return image;
    },
    text: (x: number, y: number, text: string, style?: Record<string, unknown>): FakeText => {
      const label = new FakeText(x, y, text, style);
      this.texts.push(label);
      return label;
    },
    graphics: (): FakeGraphics => {
      const graphics = new FakeGraphics();
      this.graphicsList.push(graphics);
      return graphics;
    },
    container: (x: number, y: number, children: unknown[] = []): FakeContainer => {
      const container = new FakeContainer(x, y, children);
      this.containers.push(container);
      return container;
    },
  };
}
