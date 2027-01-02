import { settings } from '../app/settings';

/**
 * 慈宁宫 · 机关专用音色（C6 音效；原露天环境床保留为可选能力）。
 *
 * 2026-12-20 邮件 uid=262「慈宁宫的雾气噪声去掉」：慈宁宫宫苑不再启动环境床
 * （`CiningGarden` 已移除 `startAmbience/stopAmbience` 调用），只剩 `cining-puzzles` 的机关短音。
 * 下面的环境床合成图（风/树叶噪声）**不删**，留给其它露天场景复用；本文件不得被宫苑再次自动启动。
 *
 * 为什么是合成而不是新素材
 * ------------------------
 * 露天风声、石榫、铜铃、接水这四类声音都属于「短、可参数化、听感更吃细节」的层，
 * 用 Web Audio 现场合成可以做到：不加资源文件、不动 `keys.ts` / `bundles.ts` / 资源署名、
 * 不需要外部计费生成、也没有第三方素材授权问题。
 *
 * 硬约束（与 `audio-director` 的分工）
 * ----------------------------------
 * - **绝不新建 AudioContext**：复用 Phaser `WebAudioSoundManager` 的那一个（`manager.context`），
 *   并接到 `manager.destination`（Phaser 的 `masterMuteNode`），所以全局静音 / 宿主路由仍然生效。
 *   不是 WebAudio 模式（HTML5 / 无音频）时整套静默降级，不抛错。
 * - **不登记循环表**：`audioDirector.playLoop()` 管的是 `Phaser.Sound` 实例；这里的节点不是。
 *   生命周期由本模块自己收：`scene.events.once('shutdown')` + `detach()` + `destroy()` 三处幂等。
 * - **不重复开**：同一个宿主重复 `attach()` / `startAmbience()` 只是改目标音量，不会叠第二张风声床；
 *   短音按 slot 节流（`SFX_GAP_MS`），并限制同时发声数（`VOICE_CAP`），避免机关连点堆节点。
 * - 音量走 `settings.sfx`（与其它 SFX 同一口径），`settings.muted` 与页面隐藏一律收成 0。
 *
 * 验收后门（DEV only）：`window.__avmCiningSfx` 记录最近一次触发 / 总量 / 环境床状态，
 * `window.__avmCiningSfx.probe()` 返回当前输出总线的峰值，用来证明「真的有采样在出声」。
 */

/** 风声床基准增益（再乘 `settings.sfx` 与调用方给的 level）。 */
const AMBIENCE_GAIN = 0.11;
/** 树叶层的相对量（越高越「沙沙」，压太低就只剩风。 */
const AMBIENCE_LEAF_GAIN = 0.3;
/** 变音量时的平滑时间（秒）：够快能跟上菜单静音，又不至于「咔」一下。 */
const LEVEL_RAMP_SECONDS = 0.18;
/** 同类短音的最小间隔（ms）：机关连点、状态观察重复触发都靠它去抖。 */
const SFX_GAP_MS = 90;
/** 同时发声上限：超了就丢弃新的一记，不排队、不堆节点。 */
const VOICE_CAP = 12;
/** 噪声缓冲长度（秒）；所有短音都从这一张缓冲切片，按 context 缓存一次。 */
const NOISE_SECONDS = 2;

/** 只有 WebAudio 模式的 SoundManager 才有的字段。 */
interface WebAudioManagerLike {
  readonly context?: AudioContext;
  readonly destination?: AudioNode;
}

/** `attach()` 需要的最小宿主接口（`Phaser.Scene` 结构上满足它）。 */
export interface CiningSoundHost {
  readonly sound: unknown;
  readonly events?: { once(event: string, listener: () => void): unknown };
}

/**
 * 音量归一（纯函数，单测覆盖）：`settings.sfx` × 调用方 scale，`muted` 直接 0。
 *
 * 与 `AudioDirector.playSfxAt` 的口径一致：相对音量再乘总音效音量，值域夹在 0–1。
 */
export function ciningSfxGain(sfx: number, muted: boolean, scale = 1): number {
  if (muted) return 0;
  const base = Number.isFinite(sfx) ? Math.min(1, Math.max(0, sfx)) : 0;
  const relative = Number.isFinite(scale) ? Math.max(0, scale) : 0;
  return Math.min(1, base * relative);
}

/**
 * 短音节流（纯函数，单测覆盖）：同一 slot 在 `minGapMs` 内只允许响一次。
 *
 * 时间倒退（测试/时钟重置）视为允许，避免节流表把声音永久锁死。
 */
export function allowCiningSfx(
  nowMs: number,
  lastAtMs: number | undefined,
  minGapMs = SFX_GAP_MS,
): boolean {
  if (lastAtMs === undefined) return true;
  const gap = nowMs - lastAtMs;
  if (!Number.isFinite(gap)) return true;
  return gap < 0 || gap >= minGapMs;
}

/** 环境床的目标电平夹取（纯函数，单测覆盖）。 */
export function clampCiningLevel(level: number): number {
  if (!Number.isFinite(level)) return 0;
  return Math.min(1, Math.max(0, level));
}

interface AmbientBed {
  readonly out: GainNode;
  readonly body: AudioBufferSourceNode;
  readonly leaves: AudioBufferSourceNode;
  readonly bodyLfo: OscillatorNode;
  readonly leafLfo: OscillatorNode;
  stopped: boolean;
}

interface Voice {
  readonly nodes: AudioNode[];
  readonly sources: AudioScheduledSourceNode[];
}

/**
 * 一个 AudioContext 上的合成图。所有节点都挂在 `sink`（Phaser 的 masterMuteNode）下。
 *
 * 构造时不建任何节点：真的用到才建，避免进慈宁宫就多出一串常驻节点。
 * 噪声缓冲按实例缓存一次；环境床只允许一张（`startBed` 幂等）。
 */
class CiningSoundGraph {
  private noiseBuffer: AudioBuffer | null = null;
  private bed: AmbientBed | null = null;
  /** stopBed() 淡出后延迟停源的 setTimeout 句柄 → 停源回调（dispose 时 clearTimeout 并立即补停）。 */
  private readonly bedStopTimers = new Map<ReturnType<typeof setTimeout>, () => void>();
  private analyser: AnalyserNode | null = null;
  private voices = 0;
  private disposed = false;
  /** 正在发声的一次性 voice 收尾函数：dispose 时全部立即停掉，不让尾音跨场景残留。 */
  private activeVoices = new Set<() => void>();

  constructor(
    private readonly context: AudioContext,
    private readonly sink: AudioNode,
  ) {}

  /** 当前存活的一次性发声数（调试用）。 */
  get voiceCount(): number {
    return this.voices;
  }

  /** 环境床是否在跑（调试用）。 */
  get bedActive(): boolean {
    return this.bed !== null;
  }

  /** DEV 验收：输出总线峰值（0–1）。没有 analyser（生产构建）时返回 0。 */
  peak(): number {
    const analyser = this.analyser;
    if (!analyser) return 0;
    const data = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(data);
    let max = 0;
    for (const sample of data) {
      const value = sample < 0 ? -sample : sample;
      if (value > max) max = value;
    }
    return max;
  }

  /** 起环境床（幂等）：已经在跑就只改电平。 */
  startBed(level: number): void {
    if (this.disposed) return;
    if (this.bed) {
      this.applyLevel(level);
      return;
    }
    const context = this.context;
    const now = context.currentTime + 0.02;

    const out = context.createGain();
    out.gain.setValueAtTime(0, now);
    out.connect(this.bus());

    // 风的主体：低频噪声经带通，中心频率被慢 LFO 推着走，听感是「一阵一阵」。
    const body = context.createBufferSource();
    body.buffer = this.noise();
    body.loop = true;
    const bodyFilter = context.createBiquadFilter();
    bodyFilter.type = 'bandpass';
    bodyFilter.frequency.value = 430;
    bodyFilter.Q.value = 0.55;
    const bodyGain = context.createGain();
    bodyGain.gain.value = 0.9;
    body.connect(bodyFilter).connect(bodyGain).connect(out);

    const bodyLfo = context.createOscillator();
    bodyLfo.type = 'sine';
    bodyLfo.frequency.value = 0.06;
    const bodyLfoGain = context.createGain();
    bodyLfoGain.gain.value = 150;
    bodyLfo.connect(bodyLfoGain).connect(bodyFilter.frequency);

    // 树叶：高频噪声 + 更慢的振幅呼吸，只占很小一层，压住风的「轰」感。
    const leaves = context.createBufferSource();
    leaves.buffer = this.noise();
    leaves.loop = true;
    const leafFilter = context.createBiquadFilter();
    leafFilter.type = 'highpass';
    leafFilter.frequency.value = 2400;
    leafFilter.Q.value = 0.7;
    const leafGain = context.createGain();
    leafGain.gain.value = AMBIENCE_LEAF_GAIN;
    leaves.connect(leafFilter).connect(leafGain).connect(out);

    const leafLfo = context.createOscillator();
    leafLfo.type = 'sine';
    leafLfo.frequency.value = 0.11;
    const leafLfoGain = context.createGain();
    leafLfoGain.gain.value = AMBIENCE_LEAF_GAIN * 0.55;
    leafLfo.connect(leafLfoGain).connect(leafGain.gain);

    const bed: AmbientBed = { out, body, leaves, bodyLfo, leafLfo, stopped: false };
    this.bed = bed;
    try {
      body.start(now);
      leaves.start(now);
      bodyLfo.start(now);
      leafLfo.start(now);
    } catch {
      // start 失败（极少见的 context 异常）就整床收掉，交给下一次 startBed 重来。
      this.stopBed();
      return;
    }
    this.applyLevel(level);
  }

  /** 改电平（带平滑；没有环境床时只是记下目标值）。 */
  setBedLevel(level: number): void {
    if (!this.bed) return;
    this.applyLevel(level);
  }

  /** 停环境床（幂等）：淡出后断开所有节点。 */
  stopBed(): void {
    const bed = this.bed;
    if (!bed) return;
    this.bed = null;
    bed.stopped = true;
    const now = this.context.currentTime;
    try {
      bed.out.gain.cancelScheduledValues(now);
      bed.out.gain.setTargetAtTime(0, now, 0.05);
    } catch {
      // 参数已经不可用（context 关闭），后面照旧 stop/disconnect。
    }
    const stopNodes = (): void => {
      for (const node of [bed.body, bed.leaves, bed.bodyLfo, bed.leafLfo]) {
        try {
          node.stop();
        } catch {
          // 已经停过。
        }
      }
      try {
        bed.out.disconnect();
      } catch {
        // 已断开。
      }
    };
    // 已 dispose（上下文即将/已经关闭）时立刻停源，不留悬挂定时器。
    if (this.disposed) {
      stopNodes();
      return;
    }
    // 淡出窗口结束后再停源；用 setTimeout 而不是 scene.time，避免宿主场景先 shutdown。
    const timer = setTimeout(() => {
      this.bedStopTimers.delete(timer);
      stopNodes();
    }, 180);
    this.bedStopTimers.set(timer, stopNodes);
  }

  /**
   * 石榫转动（石狮底盘）。
   *
   * 2026-12-20 邮件 uid=263「石狮子转动时应该有音效」：原实现只有 58–96Hz 闷响 +
   * 222Hz 带通噪声，手机扬声器几乎放不出来（实测输出峰值 ~0.04–0.13）。现在补上
   * 中高频的「石面磨过石槽」与石落清响，四层：石头撞击（带通噪声）、低频托底（下滑正弦）、
   * 石磨（1150→520Hz 带通噪声扫频）、砂砾（窄带噪声）。`aligned` 时多一层空腔余音 ——
   * 对位的狮子「坐进槽里」，听感更实、更亮。
   */
  stoneTenon(options: { aligned?: boolean; volume?: number } = {}): void {
    const scale = ciningSfxGain(settings.sfx, settings.muted, options.volume ?? 0.42);
    if (scale <= 0.001 || this.disposed) return;
    const context = this.context;
    const t = context.currentTime + 0.01;
    const bus = this.busFor(scale);
    if (!bus) return;

    // 1) 撞击：0.2s 噪声切片过中频带通，6ms 起音、170ms 指数衰减。
    const burst = context.createBufferSource();
    burst.buffer = this.noise();
    const burstFilter = context.createBiquadFilter();
    burstFilter.type = 'bandpass';
    burstFilter.frequency.value = options.aligned === true ? 520 : 430;
    burstFilter.Q.value = 1.0;
    const burstGain = context.createGain();
    burstGain.gain.setValueAtTime(0, t);
    burstGain.gain.linearRampToValueAtTime(0.95, t + 0.006);
    burstGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.18);
    burst.connect(burstFilter).connect(burstGain).connect(bus.node);
    burst.start(t, 0.31, 0.2);

    // 2) 闷响：96 → 58Hz，石头压在石槽上的「咚」（托底，不单独承担可听度）。
    const thump = context.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(96, t);
    thump.frequency.exponentialRampToValueAtTime(58, t + 0.18);
    const thumpGain = context.createGain();
    thumpGain.gain.setValueAtTime(0, t);
    thumpGain.gain.linearRampToValueAtTime(0.32, t + 0.012);
    thumpGain.gain.exponentialRampToValueAtTime(0.0006, t + 0.24);
    thump.connect(thumpGain).connect(bus.node);
    thump.start(t);
    thump.stop(t + 0.26);

    // 3) 石磨：带通噪声从 1150Hz 扫到 520Hz，0.3s 收尾 —— 手机外放也能听到「转」的质感。
    const slide = context.createBufferSource();
    slide.buffer = this.noise();
    const slideFilter = context.createBiquadFilter();
    slideFilter.type = 'bandpass';
    slideFilter.frequency.setValueAtTime(1150, t + 0.015);
    slideFilter.frequency.exponentialRampToValueAtTime(520, t + 0.26);
    slideFilter.Q.value = 0.8;
    const slideGain = context.createGain();
    slideGain.gain.setValueAtTime(0, t + 0.015);
    slideGain.gain.linearRampToValueAtTime(0.34, t + 0.05);
    slideGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.32);
    slide.connect(slideFilter).connect(slideGain).connect(bus.node);
    slide.start(t + 0.015, 0.12, 0.33);

    // 4) 砂砾：+45ms 的一记窄带噪声，给出「磨」的颗粒感。
    const grit = context.createBufferSource();
    grit.buffer = this.noise();
    const gritFilter = context.createBiquadFilter();
    gritFilter.type = 'bandpass';
    gritFilter.frequency.value = 900;
    gritFilter.Q.value = 2.2;
    const gritGain = context.createGain();
    gritGain.gain.setValueAtTime(0, t + 0.045);
    gritGain.gain.linearRampToValueAtTime(0.24, t + 0.055);
    gritGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.17);
    grit.connect(gritFilter).connect(gritGain).connect(bus.node);
    grit.start(t + 0.045, 0.72, 0.14);

    const nodes: AudioNode[] = [
      burst, burstFilter, burstGain, thump, thumpGain,
      slide, slideFilter, slideGain, grit, gritFilter, gritGain,
    ];
    const sources: AudioScheduledSourceNode[] = [burst, thump, slide, grit];

    if (options.aligned === true) {
      // 5) 对位余音：210Hz 短腔体 + 一记 780Hz 石落清响，比撞击长，像石头落进凹槽。
      const cavity = context.createOscillator();
      cavity.type = 'sine';
      cavity.frequency.setValueAtTime(210, t + 0.02);
      const cavityGain = context.createGain();
      cavityGain.gain.setValueAtTime(0, t + 0.02);
      cavityGain.gain.linearRampToValueAtTime(0.16, t + 0.04);
      cavityGain.gain.exponentialRampToValueAtTime(0.0004, t + 0.42);
      cavity.connect(cavityGain).connect(bus.node);
      cavity.start(t + 0.02);
      cavity.stop(t + 0.44);
      const clack = context.createOscillator();
      clack.type = 'sine';
      clack.frequency.setValueAtTime(780, t + 0.03);
      const clackGain = context.createGain();
      clackGain.gain.setValueAtTime(0, t + 0.03);
      clackGain.gain.linearRampToValueAtTime(0.14, t + 0.042);
      clackGain.gain.exponentialRampToValueAtTime(0.0004, t + 0.3);
      clack.connect(clackGain).connect(bus.node);
      clack.start(t + 0.03);
      clack.stop(t + 0.32);
      nodes.push(cavityGain, clackGain);
      sources.push(cavity, clack);
    }

    this.finishVoice({ nodes, sources }, 620, bus);
  }

  /**
   * 宝箱开启（2026-12-20 邮件 uid=263）：御膳房 15 箱 / 慈宁宫 20 箱共用。
   *
   * 三层：箱盖弹开的木石闷响（带通噪声 + 下滑正弦）、锁扣轻响、三颗上行的清亮音
   * （880 → 1174.7 → 1568Hz，刻意放在手机扬声器最敏感的频段，不靠低频）。
   * 纯短音、不建循环、不改 `VOICE_CAP` 口径；静音/零音量时直接不算一次触发。
   */
  chestOpen(options: { volume?: number } = {}): void {
    const scale = ciningSfxGain(settings.sfx, settings.muted, options.volume ?? 0.5);
    if (scale <= 0.001 || this.disposed) return;
    const context = this.context;
    const t = context.currentTime + 0.01;
    const bus = this.busFor(scale);
    if (!bus) return;
    const nodes: AudioNode[] = [];
    const sources: AudioScheduledSourceNode[] = [];

    // 1) 盖板弹开：「咔」的带通噪声（620Hz，Q 1.1）+ 下滑正弦托底。
    const pop = context.createBufferSource();
    pop.buffer = this.noise();
    const popFilter = context.createBiquadFilter();
    popFilter.type = 'bandpass';
    popFilter.frequency.value = 620;
    popFilter.Q.value = 1.1;
    const popGain = context.createGain();
    popGain.gain.setValueAtTime(0, t);
    popGain.gain.linearRampToValueAtTime(0.8, t + 0.006);
    popGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
    pop.connect(popFilter).connect(popGain).connect(bus.node);
    pop.start(t, 0.18, 0.16);
    nodes.push(pop, popFilter, popGain);
    sources.push(pop);

    const thunk = context.createOscillator();
    thunk.type = 'sine';
    thunk.frequency.setValueAtTime(180, t);
    thunk.frequency.exponentialRampToValueAtTime(96, t + 0.16);
    const thunkGain = context.createGain();
    thunkGain.gain.setValueAtTime(0, t);
    thunkGain.gain.linearRampToValueAtTime(0.3, t + 0.01);
    thunkGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.22);
    thunk.connect(thunkGain).connect(bus.node);
    thunk.start(t);
    thunk.stop(t + 0.24);
    nodes.push(thunkGain);
    sources.push(thunk);

    // 2) 锁扣：+40ms 的一记窄带「嗒」。
    const latch = context.createBufferSource();
    latch.buffer = this.noise();
    const latchFilter = context.createBiquadFilter();
    latchFilter.type = 'bandpass';
    latchFilter.frequency.value = 1800;
    latchFilter.Q.value = 3.0;
    const latchGain = context.createGain();
    latchGain.gain.setValueAtTime(0, t + 0.04);
    latchGain.gain.linearRampToValueAtTime(0.22, t + 0.048);
    latchGain.gain.exponentialRampToValueAtTime(0.0004, t + 0.12);
    latch.connect(latchFilter).connect(latchGain).connect(bus.node);
    latch.start(t + 0.04, 0.6, 0.1);
    nodes.push(latchFilter, latchGain);
    sources.push(latch);

    // 3) 三颗上行的「获得」提示音（固定音符，不掷随机）。
    const notes: readonly { readonly at: number; readonly freq: number; readonly gain: number; readonly decay: number }[] = [
      { at: 0.1, freq: 880, gain: 0.2, decay: 0.34 },
      { at: 0.19, freq: 1174.66, gain: 0.18, decay: 0.38 },
      { at: 0.28, freq: 1568, gain: 0.16, decay: 0.5 },
    ];
    for (const note of notes) {
      const start = t + note.at;
      // 基音 + 一个很轻的八度泛音：像小铜片/木片，而不是电子蜂鸣。
      for (const [ratio, level] of [[1, 1], [2, 0.22]] as const) {
        const osc = context.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = note.freq * ratio;
        const gain = context.createGain();
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(note.gain * level, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0003, start + note.decay);
        osc.connect(gain).connect(bus.node);
        osc.start(start);
        osc.stop(start + note.decay + 0.02);
        nodes.push(gain);
        sources.push(osc);
      }
    }

    this.finishVoice({ nodes, sources }, 1000, bus);
  }

  /**
   * 铜铃（铜制小铃铛）：非谐分音 + 两路轻微失谐的拍频。
   *
   * 分音比取 1 / 2.01 / 2.79 / 4.05 / 5.42（青铜钟的典型非谐排布），
   * 高次分音衰减更快，所以听起来是「叮——」而不是一串纯音。
   */
  bronzeBell(options: { volume?: number; rate?: number } = {}): void {
    const scale = ciningSfxGain(settings.sfx, settings.muted, options.volume ?? 0.28);
    if (scale <= 0.001 || this.disposed) return;
    const context = this.context;
    const t = context.currentTime + 0.01;
    const bus = this.busFor(scale);
    if (!bus) return;
    const rate = Number.isFinite(options.rate) ? Math.min(2, Math.max(0.5, options.rate ?? 1)) : 1;
    const base = 660 * rate;
    const partials: readonly { readonly ratio: number; readonly gain: number; readonly decay: number }[] = [
      { ratio: 1, gain: 0.5, decay: 1.5 },
      { ratio: 2.01, gain: 0.24, decay: 1.05 },
      { ratio: 2.79, gain: 0.15, decay: 0.78 },
      { ratio: 4.05, gain: 0.08, decay: 0.52 },
      { ratio: 5.42, gain: 0.05, decay: 0.4 },
    ];
    const nodes: AudioNode[] = [];
    const sources: AudioScheduledSourceNode[] = [];
    for (const partial of partials) {
      for (const detune of [-4, 4]) {
        const osc = context.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = base * partial.ratio;
        osc.detune.value = detune;
        const gain = context.createGain();
        const level = partial.gain * 0.5;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(level, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0003, t + partial.decay);
        osc.connect(gain).connect(bus.node);
        osc.start(t);
        osc.stop(t + partial.decay + 0.02);
        nodes.push(gain);
        sources.push(osc);
      }
    }
    this.finishVoice({ nodes, sources }, 1700, bus);
  }

  /**
   * 接水 / 通水：一记水头撞进槽体的「哗」，带三记上滑水滴。
   *
   * 桥升起与四狮对位都走它，`rate` 只改音高不改时值 —— 不要用 rate 变时长，
   * 那会让「接水」听起来像两段不同的音效。
   */
  waterIntake(options: { volume?: number; rate?: number } = {}): void {
    const scale = ciningSfxGain(settings.sfx, settings.muted, options.volume ?? 0.3);
    if (scale <= 0.001 || this.disposed) return;
    const context = this.context;
    const t = context.currentTime + 0.01;
    const bus = this.busFor(scale);
    if (!bus) return;
    const rate = Number.isFinite(options.rate) ? Math.min(2, Math.max(0.5, options.rate ?? 1)) : 1;
    const nodes: AudioNode[] = [];
    const sources: AudioScheduledSourceNode[] = [];

    // 1) 水头：噪声经带通从 900Hz 扫到 240Hz，40ms 起音、520ms 收尾。
    const flow = context.createBufferSource();
    flow.buffer = this.noise();
    const flowFilter = context.createBiquadFilter();
    flowFilter.type = 'bandpass';
    flowFilter.frequency.setValueAtTime(900 * rate, t);
    flowFilter.frequency.exponentialRampToValueAtTime(240 * rate, t + 0.46);
    flowFilter.Q.value = 0.9;
    const flowGain = context.createGain();
    flowGain.gain.setValueAtTime(0, t);
    flowGain.gain.linearRampToValueAtTime(0.55, t + 0.04);
    flowGain.gain.exponentialRampToValueAtTime(0.0006, t + 0.52);
    flow.connect(flowFilter).connect(flowGain).connect(bus.node);
    flow.start(t, 0.05, 0.55);
    nodes.push(flow, flowFilter, flowGain);
    sources.push(flow);

    // 2) 溅起：短促高通噪声，给「撞」的那一下。
    const splash = context.createBufferSource();
    splash.buffer = this.noise();
    const splashFilter = context.createBiquadFilter();
    splashFilter.type = 'highpass';
    splashFilter.frequency.value = 1500 * rate;
    const splashGain = context.createGain();
    splashGain.gain.setValueAtTime(0, t);
    splashGain.gain.linearRampToValueAtTime(0.3, t + 0.006);
    splashGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.16);
    splash.connect(splashFilter).connect(splashGain).connect(bus.node);
    splash.start(t, 0.4, 0.18);
    nodes.push(splash, splashFilter, splashGain);
    sources.push(splash);

    // 3) 三记上滑水滴：固定偏移（可复现，不掷随机）。
    const drops: readonly { readonly at: number; readonly from: number; readonly to: number }[] = [
      { at: 0.09, from: 680, to: 980 },
      { at: 0.21, from: 820, to: 1240 },
      { at: 0.34, from: 540, to: 760 },
    ];
    for (const drop of drops) {
      const osc = context.createOscillator();
      osc.type = 'sine';
      const start = t + drop.at;
      osc.frequency.setValueAtTime(drop.from * rate, start);
      osc.frequency.exponentialRampToValueAtTime(drop.to * rate, start + 0.07);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.1, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0004, start + 0.1);
      osc.connect(gain).connect(bus.node);
      osc.start(start);
      osc.stop(start + 0.12);
      nodes.push(gain);
      sources.push(osc);
    }

    this.finishVoice({ nodes, sources }, 620, bus);
  }

  /** 断开全部节点（场景切换/宿主销毁）。 */
  dispose(): void {
    if (this.disposed) return;
    for (const cleanup of [...this.activeVoices]) cleanup();
    this.activeVoices.clear();
    this.disposed = true;
    this.stopBed();
    for (const [timer, stopNodes] of this.bedStopTimers) {
      clearTimeout(timer);
      stopNodes();
    }
    this.bedStopTimers.clear();
    try {
      this.analyser?.disconnect();
    } catch {
      // 已断开。
    }
    this.analyser = null;
  }

  // ------------------------------------------------------------------ 内部

  /** 输出总线：所有一次性发声都走自己的小增益（音量在入口处算好），再进 analyser/sink。 */
  private busFor(scale: number): { readonly node: GainNode } | null {
    if (this.voices >= VOICE_CAP) return null;
    const context = this.context;
    const node = context.createGain();
    node.gain.value = scale;
    const analyser = this.outputAnalyser();
    if (analyser) node.connect(analyser);
    else node.connect(this.sink);
    return { node };
  }

  /**
   * 环境床自己的总线：它常驻，所以单独一条，不用 `busFor()`（那条带 VOICE_CAP 与计数）。
   */
  private bus(): AudioNode {
    const analyser = this.outputAnalyser();
    if (!analyser) return this.sink;
    const node = this.context.createGain();
    node.connect(analyser);
    return node;
  }

  /** DEV 才建 analyser（验收要读峰值）；生产构建不占节点。 */
  private outputAnalyser(): AnalyserNode | null {
    if (!import.meta.env.DEV) return null;
    if (this.analyser) return this.analyser;
    try {
      const analyser = this.context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.connect(this.sink);
      this.analyser = analyser;
      return analyser;
    } catch {
      return null;
    }
  }

  /** 一次性发声的收尾：源结束/超时后断开并还名额（失败也不留计数）。 */
  private finishVoice(voice: Voice, lifetimeMs: number, bus: { readonly node: GainNode }): void {
    this.voices += 1;
    let done = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const cleanup = (): void => {
      if (done) return;
      done = true;
      this.activeVoices.delete(cleanup);
      if (timer !== null) clearTimeout(timer);
      timer = null;
      this.voices = Math.max(0, this.voices - 1);
      for (const source of voice.sources) {
        try {
          source.stop();
        } catch {
          // 已经停过。
        }
      }
      for (const node of [bus.node, ...voice.nodes]) {
        try {
          node.disconnect();
        } catch {
          // 已断开。
        }
      }
    };
    this.activeVoices.add(cleanup);
    // 等**全部**源都结束才清理：数组最后一项不一定是最后结束的音源（铜铃首分音 1.5s、末项约 0.4s），
    // 只盯末项会把长尾提前掐断。再挂一个兜底定时器，防止某些实现 onended 不触发。
    let remaining = voice.sources.length;
    for (const source of voice.sources) {
      source.addEventListener('ended', () => {
        remaining -= 1;
        if (remaining <= 0) cleanup();
      }, { once: true });
    }
    if (remaining <= 0) cleanup();
    else timer = setTimeout(cleanup, lifetimeMs);
  }

  /** 噪声缓冲：每个 context 只造一次（2s 单声道，白噪足够，后级都有滤波）。 */
  private noise(): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const context = this.context;
    const length = Math.max(1, Math.floor(context.sampleRate * NOISE_SECONDS));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    // 固定种子的 LCG：同一页面内噪声可复现，不用 Math.random（测试/录像对比更稳）。
    let seed = 0x6d2b79f5;
    for (let index = 0; index < length; index += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[index] = (seed / 0xffffffff) * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private applyLevel(level: number): void {
    const bed = this.bed;
    if (!bed) return;
    const now = this.context.currentTime;
    const target = Math.max(0, AMBIENCE_GAIN * level);
    try {
      bed.out.gain.cancelScheduledValues(now);
      bed.out.gain.setTargetAtTime(target, now, LEVEL_RAMP_SECONDS / 3);
    } catch {
      // context 关闭时参数不可写，忽略。
    }
  }
}

/** 引擎里记一份「最近触发」，验收脚本读它（与 `__avmSfx` 同思路）。 */
interface SfxTrace {
  last: string;
  count: number;
  at: number;
  ambient: { active: boolean; level: number };
  voices: number;
  contextState: string;
}

/**
 * 慈宁宫音效引擎（单例）。
 *
 * 短音可以在任何时刻直接调（会自己 `attach` 一次，拿不到 WebAudio 就静默）。
 * 环境床（`startAmbience` / `setAmbienceLevel` / `stopAmbience`）作为可选能力保留给其它场景，
 * 慈宁宫宫苑自 2026-12-20 起不再调用（`docs/AUDIO-BGM.md` §3.0.5）。
 */
export class CiningSoundEngine {
  private context: AudioContext | null = null;
  private sink: AudioNode | null = null;
  private graph: CiningSoundGraph | null = null;
  private host: CiningSoundHost | null = null;
  private desiredLevel = 0;
  private appliedLevel = -1;
  private ambientRequested = false;
  private visible = true;
  private readonly lastAt = new Map<string, number>();
  private visibilityBound = false;
  private trace: SfxTrace | null = null;

  /** 当前宿主上下文是否可用（调试/验收用）。 */
  get ready(): boolean {
    return this.graph !== null;
  }

  /** 环境床是否在响（调试/验收用）。 */
  get ambientActive(): boolean {
    return this.graph?.bedActive === true;
  }

  /** 绑宿主场景：取 Phaser 的 AudioContext 与 destination，并挂 SHUTDOWN 收尾（幂等）。 */
  attach(host: CiningSoundHost): void {
    // 共享 AudioContext 可能被音频管理器关闭/重建：closed 的图不能复用，必须重新取上下文。
    if (this.host === host && this.graph && this.context && this.context.state !== 'closed') return;
    // 换宿主（场景重建）时先把上一条床收掉，避免两个场景各留一份风声。
    this.stopAmbience();
    this.disposeGraph();
    this.host = host;
    const manager = readManager(host);
    if (!manager?.context) {
      this.context = null;
      this.sink = null;
      return;
    }
    this.context = manager.context;
    this.sink = manager.destination ?? manager.context.destination;
    this.graph = new CiningSoundGraph(this.context, this.sink);
    this.appliedLevel = -1;
    this.bindVisibility();
    host.events?.once('shutdown', () => {
      if (this.host !== host) return;
      this.stopAmbience();
      this.disposeGraph();
      this.host = null;
    });
  }

  /**
   * 起（或改）环境床；重复调用不会叠第二张。返回是否真的挂上了。
   *
   * 两种调用形态都支持：
   * - `startAmbience(scene, { level })`：顺手 attach 这个场景；
   * - `startAmbience(level)`：宿主已经 attach 过。
   */
  startAmbience(levelOrHost?: number | CiningSoundHost, options?: { readonly level?: number }): boolean {
    if (levelOrHost !== undefined && typeof levelOrHost === 'object') this.attach(levelOrHost);
    const level =
      typeof levelOrHost === 'number' ? levelOrHost : (options?.level ?? 0.7);
    const graph = this.ensureGraph();
    if (!graph) return false;
    this.ambientRequested = true;
    this.desiredLevel = clampCiningLevel(level);
    this.applyLevel();
    return true;
  }

  /** 每帧更新环境强度（0–1）；变化小于 0.5% 不重复写参数。 */
  setAmbienceLevel(level: number): void {
    this.desiredLevel = clampCiningLevel(level);
    if (this.ambientRequested) this.applyLevel();
  }

  /** 停环境床（幂等）。 */
  stopAmbience(): void {
    this.ambientRequested = false;
    this.graph?.stopBed();
    this.appliedLevel = -1;
    this.record('ambient-stop', 0);
  }

  /** 石狮石榫。 */
  stoneTenon(options: { aligned?: boolean; volume?: number } = {}): boolean {
    const level = ciningSfxGain(settings.sfx, settings.muted, options.volume ?? 0.42);
    // 静音/零音量直接算「没播」，也不占节流名额：解除静音后第一下仍然要响。
    if (level <= 0.001) return false;
    const graph = this.ensureGraph();
    if (!graph) return false;
    if (!this.gate('stone')) return false;
    graph.stoneTenon(options);
    this.record(options.aligned === true ? 'stone-aligned' : 'stone', level);
    return true;
  }

  /** 宝箱开启（御膳房 / 慈宁宫共用；每口箱一次）。 */
  chestOpen(options: { volume?: number } = {}): boolean {
    const level = ciningSfxGain(settings.sfx, settings.muted, options.volume ?? 0.5);
    // 静音/零音量直接算「没播」，也不占节流名额：解除静音后第一下仍然要响。
    if (level <= 0.001) return false;
    const graph = this.ensureGraph();
    if (!graph) return false;
    // 独立 slot：与石狮 / 铃 / 水互不抢占节流；同箱连点 90ms 内只响一次且 ChestView 本身幂等。
    if (!this.gate('chest')) return false;
    graph.chestOpen(options);
    this.record('chest', level);
    return true;
  }

  /** 铜铃（门铃/出口铃）。 */
  bronzeBell(options: { volume?: number; rate?: number } = {}): boolean {
    const level = ciningSfxGain(settings.sfx, settings.muted, options.volume ?? 0.28);
    if (level <= 0.001) return false;
    const graph = this.ensureGraph();
    if (!graph) return false;
    if (!this.gate('bell')) return false;
    graph.bronzeBell(options);
    this.record('bell', level);
    return true;
  }

  /** 接水/通水。 */
  waterIntake(options: { volume?: number; rate?: number } = {}): boolean {
    const level = ciningSfxGain(settings.sfx, settings.muted, options.volume ?? 0.3);
    if (level <= 0.001) return false;
    const graph = this.ensureGraph();
    if (!graph) return false;
    if (!this.gate('water')) return false;
    graph.waterIntake(options);
    this.record('water', level);
    return true;
  }

  /** 验收用探测：输出总线峰值 + 状态快照。 */
  probe(): { peak: number; state: string; ambient: boolean; level: number; voices: number } {
    return {
      peak: this.graph?.peak() ?? 0,
      state: this.context?.state ?? 'none',
      ambient: this.ambientActive,
      level: this.appliedLevel < 0 ? 0 : this.appliedLevel,
      voices: this.graph?.voiceCount ?? 0,
    };
  }

  /** 场景/游戏销毁时的最终收尾（幂等；比 SHUTDOWN 更彻底）。 */
  destroy(): void {
    this.stopAmbience();
    this.disposeGraph();
    this.host = null;
    this.lastAt.clear();
    this.trace = null;
    if (typeof window !== 'undefined') {
      delete (window as unknown as { __avmCiningSfx?: unknown }).__avmCiningSfx;
    }
  }

  // ------------------------------------------------------------------ 内部

  /** 短音节流：同一 slot 在 `SFX_GAP_MS` 内只响一次。 */
  private gate(slot: string): boolean {
    const now = Date.now();
    const last = this.lastAt.get(slot);
    if (!allowCiningSfx(now, last)) return false;
    this.lastAt.set(slot, now);
    return true;
  }

  /** 没有 attach 过宿主时补一次 attach（调用方可能先发声、后绑定）。 */
  private ensureGraph(): CiningSoundGraph | null {
    if (this.graph && this.context && this.context.state !== 'closed') return this.graph;
    if (this.host) this.attach(this.host);
    if (!this.graph) return null;
    // 自动播放策略：context 还锁着就尝试恢复一次（用户手势后 Phaser 也会 unlock）。
    if (this.context?.state === 'suspended') void this.context.resume().catch(() => undefined);
    return this.graph;
  }

  private applyLevel(): void {
    if (!this.graph) return;
    // muted / 页面隐藏时目标为 0，但「请求的强度」保留，恢复时不用调用方再喊一次。
    const target = settings.muted || !this.visible ? 0 : this.desiredLevel * clampCiningLevel(settings.sfx);
    const bedRunning = this.graph.bedActive;
    if (bedRunning && this.appliedLevel >= 0 && Math.abs(target - this.appliedLevel) < 0.005) return;
    this.appliedLevel = target;
    // `startBed()` 幂等：床已经在跑就只改电平；还没起（含 stop 过）就按目标电平起重。
    if (this.ambientRequested) this.graph.startBed(target);
    else this.graph.setBedLevel(target);
    this.record('ambient-level', target);
  }

  private disposeGraph(): void {
    this.graph?.dispose();
    this.graph = null;
    this.context = null;
    this.sink = null;
  }

  private bindVisibility(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      this.visible = !document.hidden;
      if (this.ambientRequested) this.applyLevel();
    });
  }

  /** DEV 验收后门：`__avmCiningSfx`。生产构建只做空操作。 */
  private record(slot: string, level: number): void {
    if (!import.meta.env.DEV || typeof window === 'undefined') return;
    const previous = this.trace;
    this.trace = {
      last: slot,
      count: (previous?.count ?? 0) + 1,
      at: Date.now(),
      ambient: { active: this.ambientActive, level },
      voices: this.graph?.voiceCount ?? 0,
      contextState: this.context?.state ?? 'none',
    };
    const target = window as unknown as { __avmCiningSfx?: unknown };
    target.__avmCiningSfx = this.trace;
    // probe 用函数形式挂上去，验收脚本直接 await 调用。
    (this.trace as unknown as { probe?: () => unknown }).probe = () => this.probe();
  }
}

/** 从宿主读 Phaser 的 WebAudioSoundManager（HTML5/NoAudio 模式返回 null）。 */
function readManager(host: CiningSoundHost): WebAudioManagerLike | null {
  const manager = host.sound as WebAudioManagerLike | null | undefined;
  if (!manager || typeof manager !== 'object') return null;
  const context = manager.context;
  if (!context || typeof (context as AudioContext).createGain !== 'function') return null;
  return manager;
}

export const ciningSfx = new CiningSoundEngine();
