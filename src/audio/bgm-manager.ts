import type Phaser from 'phaser';
import { settings } from '../app/settings';
import type { ContentSceneKey } from '../app/scene-keys';
import { planBgmTransition, type BgmPlaybackState } from './bgm-plan';
import {
  BGM_TRACKS,
  bgmVolume,
  resolveSceneTrack,
  withSceneBinding,
  type BgmId,
  type SceneBinding,
  type SceneBindingOverrides,
  type BgmTrack,
} from './bgm-tracks';

/**
 * Phaser 的 Scene 对象会被 `restart()` 复用：同一对象再次进入场景时，
 * `record.scene === scene` 无法区分「同一次生命周期」与「shutdown 后的新一轮」。
 * 因此每条 fade 记录带上创建时的场景生命周期代次（每次 `enterScene` 递增）。
 */
interface FadeRecord {
  readonly tween: Phaser.Tweens.Tween;
  readonly scene: Phaser.Scene;
  readonly generation: number;
  /** 本次 fade 的唯一凭证：旧 tween 迟到回调时用于确认它仍是表里的当前记录。 */
  readonly token: symbol;
}

/** 只读调试快照；DEV 构建里通过 `window.__avmBgm.snapshot()` 拿。 */
export interface BgmDebugSnapshot {
  /** 当前宿主场景 key。 */
  readonly sceneKey: string | null;
  /** 当前曲目 id（静音/没播时为 null）。 */
  readonly currentId: BgmId | null;
  /** 当前声音实例编号；进入场景重播/换曲会变，场景内续播不变。 */
  readonly instanceId: number | null;
  readonly isPlaying: boolean;
  readonly isPaused: boolean;
  /** 管理器记账的当前音量（0–1）。 */
  readonly volume: number;
  /** 当前播放进度（毫秒）；读不到时为 -1。 */
  readonly positionMs: number;
  /** 当前曲目总时长（毫秒）；读不到时为 -1。 */
  readonly durationMs: number;
  /** 当前场景解析出来的绑定（含运行时改绑）。 */
  readonly binding: SceneBinding | null;
}

export interface BgmDebugApi {
  readonly snapshot: () => BgmDebugSnapshot;
  readonly currentId: () => BgmId | null;
  readonly instanceId: () => number | null;
  readonly isPlaying: () => boolean;
  readonly isPaused: () => boolean;
  readonly positionMs: () => number;
  readonly volume: () => number;
  readonly sceneKey: () => string | null;
  readonly binding: () => SceneBinding | null;
  readonly bindingOf: (sceneKey: string) => SceneBinding | null;
}

/**
 * BGM 管理器（执行层；「该不该重建实例」的判定在 `bgm-plan.ts`，场景绑定表在 `bgm-tracks.ts`）。
 *
 * 每个内容场景在 `create()` 里调用一次 `bgmManager.enterScene(this)`：
 *
 * - 绑定 `track`：切过去，旧曲淡出、新曲淡入（交叉淡化）；
 * - 绑定 `silence`：淡出到静音；
 * - 绑定 `hold`：保持当前曲目，不打断；
 * - **进入场景**：即使是同一首曲子也重建实例、从 0 开始（用户 2026-11-22 口径）；
 *   场景内的 cue / 改绑同曲才续播。`hold` 场景仍显式沿用。
 *
 * 跨场景的淡出必须由**新场景**的 tween 驱动：旧场景 shutdown 会连带销毁它的 tween，
 * 在旧场景里起淡化会让旧曲永远停在半音量。
 *
 * 另外：
 * - `play(id)` 是剧情 cue（对话 `bgm`、探索开始等）的即时切曲，不写改绑表；
 * - `bindScene(key, binding)` 是运行时改绑（如某检查点后寝室换曲），改绑跨场景生效，
 *   直到 `clearSceneBinding(key)` 显式改回。
 */
export class BgmManager {
  private scene: Phaser.Scene | null = null;
  private sceneKey: string | null = null;
  private currentId: BgmId | null = null;
  private current: Phaser.Sound.BaseSound | null = null;
  private currentInstanceId: number | null = null;
  private instanceSeq = 0;
  /** 场景生命周期代次：每次 `enterScene` 都开启新一轮（同 Scene 对象 restart 亦然）。 */
  private lifecycleGeneration = 0;
  /** 当前挂在宿主场景上的 shutdown 钩子；重新进入时先摘掉旧的，避免同对象重复挂监听。 */
  private shutdownHook: { readonly scene: Phaser.Scene; readonly listener: () => void } | null = null;
  private readonly fades = new Map<Phaser.Sound.BaseSound, FadeRecord>();
  /**
   * 每条声音当前音量的记账值。
   *
   * 不读 `sound.volume`：WebAudio 的 gain 在读之前要等一个渲染量子，刚 add/play 时读到的
   * 是节点默认的 1，淡入会从满音量「淡出」到目标音量；所有写入都经过 `applyVolume`，
   * 读的时候只信任这本账。
   */
  private readonly volumes = new Map<Phaser.Sound.BaseSound, number>();
  /** 运行时改绑（优先于 `SCENE_BGM`）；只在被显式改过的场景上留 key。 */
  private overrides: SceneBindingOverrides = {};
  private unlockHooked = false;

  /** 当前曲目 id（调试用；没在播时为 null）。 */
  get currentBgmId(): BgmId | null {
    return this.currentId;
  }

  /** 当前曲目实例（测试/调试用）。 */
  get currentSound(): Phaser.Sound.BaseSound | null {
    return this.current;
  }

  /** 当前宿主场景 key（调试用）。 */
  get currentSceneKey(): string | null {
    return this.sceneKey;
  }

  /**
   * 场景入口：绑定宿主场景，并按「入口 cue（可选）> 运行时改绑 > 场景绑定表」切曲。
   *
   * `entryCue` 只用于同一个场景内「开场段音乐不同」的情况（寝室睡觉戏要静场）；
   * 常规跨场景的音乐差异一律改 `SCENE_BGM`。
   */
  enterScene(scene: Phaser.Scene, entryCue?: SceneBinding): void {
    this.attach(scene);
    this.sceneKey = scene.scene.key;
    // 场景入场一律重建当前曲目实例：每个场景的 BGM 都从 0 开始（用户 2026-11-22 口径）。
    this.applyBinding(entryCue ?? this.sceneBinding(scene.scene.key), { restart: true });
  }

  /**
   * 运行时改绑：立刻生效（如果改的就是当前场景），并在后续每次进入该场景时继续生效，
   * 直到 `clearSceneBinding()`。
   */
  bindScene(sceneKey: ContentSceneKey, binding: SceneBinding): void {
    this.overrides = withSceneBinding(this.overrides, sceneKey, binding);
    if (this.sceneKey === sceneKey) this.applyBinding(binding);
  }

  /** 撤销运行时改绑，回落到 `SCENE_BGM` 里的默认值。 */
  clearSceneBinding(sceneKey: ContentSceneKey): void {
    this.overrides = withSceneBinding(this.overrides, sceneKey, null);
    if (this.sceneKey === sceneKey) this.applyBinding(resolveSceneTrack(sceneKey, this.overrides));
  }

  /** 查某个场景当前生效的绑定（含改绑）；内容场景之外返回 undefined。 */
  sceneBinding(sceneKey: string): SceneBinding | undefined {
    return resolveSceneTrack(sceneKey, this.overrides);
  }

  /**
   * 重新解析**当前场景**的绑定并执行。
   *
   * 给「同一个场景内换阶段」用（寝室开场静场 → 进入探索要切回绑定曲）。
   * 不要在这里写死曲目 id：写死会把运行时改绑打回默认值。
   */
  applySceneBinding(): void {
    if (!this.sceneKey) return;
    this.applyBinding(this.sceneBinding(this.sceneKey));
  }

  /** 剧情 cue / 场景内阶段切曲：立即执行一个绑定，不写改绑表。 */
  play(id: BgmId, options: { readonly hard?: boolean } = {}): void {
    if (options.hard === true) {
      this.start(id, true);
      return;
    }
    this.applyBinding({ kind: 'track', id });
  }

  /** 淡出并释放当前曲目。 */
  stop(fadeMs?: number): void {
    const previous = this.current;
    const id = this.currentId;
    this.current = null;
    this.currentId = null;
    this.currentInstanceId = null;
    if (!previous) return;
    this.fadeOutAndDestroy(previous, fadeMs ?? (id ? BGM_TRACKS[id].fadeOutMs : 800));
  }

  /** 音量/静音变化后，把当前曲目拉回目标音量。 */
  syncVolume(durationMs = 160): void {
    if (!this.current) return;
    this.fadeTo(this.current, bgmVolume(settings.muted, settings.bgm), durationMs);
  }

  setBgmVolume(value: number): void {
    settings.bgm = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
    this.syncVolume(120);
  }

  setMuted(muted: boolean): void {
    settings.muted = muted;
    this.syncVolume(160);
  }

  /**
   * 浏览器要求「用户手势后才能出声」时，解锁的一瞬间把当前曲目重新播一遍，
   * 否则曲目可能停在「已调度但听不见」的状态。
   */
  unlock(): void {
    const manager = this.scene?.sound;
    (manager as unknown as { unlock?: () => void } | undefined)?.unlock?.();
    const sound = this.current;
    if (!sound) return;
    if (sound.isPaused) sound.resume();
    else if (!sound.isPlaying) sound.play();
    this.syncVolume(600);
  }

  /** 场景无关地释放所有声音（目前只给测试/热重载用）。 */
  dispose(): void {
    const sounds = new Set<Phaser.Sound.BaseSound>([...this.fades.keys()]);
    if (this.current) sounds.add(this.current);
    for (const sound of sounds) {
      this.fades.get(sound)?.tween.stop();
      sound.stop();
      sound.destroy();
    }
    this.shutdownHook?.scene.events.off(SCENE_SHUTDOWN_EVENT, this.shutdownHook.listener);
    this.shutdownHook = null;
    this.lifecycleGeneration += 1;
    this.fades.clear();
    this.volumes.clear();
    this.current = null;
    this.currentId = null;
    this.currentInstanceId = null;
    this.scene = null;
    this.sceneKey = null;
    this.overrides = {};
    this.unlockHooked = false;
  }

  /** 只读调试快照（DEV 构建暴露为 `window.__avmBgm`）。 */
  debugSnapshot(): BgmDebugSnapshot {
    const sound = this.current;
    return {
      sceneKey: this.sceneKey,
      currentId: this.currentId,
      instanceId: this.currentInstanceId,
      isPlaying: sound?.isPlaying === true,
      isPaused: sound?.isPaused === true,
      volume: sound ? (this.volumes.get(sound) ?? 0) : 0,
      positionMs: sound ? readSeekMs(sound) : -1,
      durationMs: sound ? readDurationMs(sound) : -1,
      binding: this.sceneKey ? (this.sceneBinding(this.sceneKey) ?? null) : null,
    };
  }

  /** Playwright / 控制台用的只读句柄。 */
  debugApi(): BgmDebugApi {
    return {
      snapshot: () => this.debugSnapshot(),
      currentId: () => this.currentId,
      instanceId: () => this.currentInstanceId,
      isPlaying: () => this.current?.isPlaying === true,
      isPaused: () => this.current?.isPaused === true,
      positionMs: () => (this.current ? readSeekMs(this.current) : -1),
      volume: () => (this.current ? (this.volumes.get(this.current) ?? 0) : 0),
      sceneKey: () => this.sceneKey,
      binding: () => (this.sceneKey ? (this.sceneBinding(this.sceneKey) ?? null) : null),
      bindingOf: (sceneKey) => this.sceneBinding(sceneKey) ?? null,
    };
  }

  private applyBinding(
    binding: SceneBinding | undefined,
    options: { readonly restart?: boolean } = {},
  ): void {
    const action = planBgmTransition(this.playbackState(), binding, options);
    switch (action.type) {
      case 'hold':
        return;
      case 'silence':
        this.stop();
        return;
      case 'start':
        this.start(action.id);
        return;
      case 'continue':
        this.keepCurrent();
        return;
      case 'resume':
        this.resumeCurrent();
        return;
    }
  }

  /** 场景内同曲 cue/改绑：实例与进度都不动，只把音量收敛到目标值。 */
  private keepCurrent(): void {
    if (!this.current) return;
    this.syncVolume(400);
  }

  /** 场景内同曲但被暂停（例如切后台 pauseAll）：从暂停点继续；入场重播走 `start`。 */
  private resumeCurrent(): void {
    const sound = this.current;
    if (!sound) return;
    if (sound.isPaused) sound.resume();
    else if (!sound.isPlaying) sound.play();
    this.syncVolume(400);
  }

  /**
   * 起一首曲子。
   *
   * `hard` 用于「一个画面就翻脸」的戏（金殿太监裂皮）：旧曲**不做淡出**、当场掐掉，
   * 新曲 160ms 内起来——切点必须落在冲击帧上，600ms 的淡出会把惊吓抹平。
   */
  private start(id: BgmId, hard = false): void {
    const scene = this.scene;
    if (!scene) return;
    const track: BgmTrack = BGM_TRACKS[id];
    if (!scene.cache.audio.exists(track.key)) {
      // 缺资源不阻断流程：没有音乐也要能继续看剧情。
      console.warn(`[bgm] 缺少音频资源：${track.key}`);
      return;
    }

    const previous = this.current;
    const sameTrack = previous !== null && this.currentId === id;
    if (previous) {
      // 同曲重播（进场景/硬切）必须直接掐掉旧实例：若走淡出，新旧两轨会同时响、像回声。
      if (hard || sameTrack) {
        this.killFade(previous);
        this.volumes.delete(previous);
        previous.stop();
        previous.destroy();
      } else {
        this.fadeOutAndDestroy(previous, track.fadeOutMs);
      }
    }

    const sound = scene.sound.add(track.key, { loop: true, volume: 0 });
    this.current = sound;
    this.currentId = id;
    this.instanceSeq += 1;
    this.currentInstanceId = this.instanceSeq;
    // 先把声音真正播起来，再显式归零：Phaser 的 Sound 在未播放时 `volume`
    // 读的是节点默认值 1，tween 若在这之前取起点，就会从满音量「淡出」到目标音量。
    sound.play();
    this.applyVolume(sound, 0);
    this.fadeTo(sound, bgmVolume(settings.muted, settings.bgm), hard ? 160 : track.fadeInMs);
    this.hookUnlock(scene);
  }

  private playbackState(): BgmPlaybackState {
    const sound = this.current;
    return {
      currentId: this.currentId,
      hasInstance: sound !== null,
      playing: sound?.isPlaying === true,
      paused: sound?.isPaused === true,
    };
  }

  private attach(scene: Phaser.Scene): void {
    // `enterScene` = 新一轮生命周期：即使 Phaser restart 复用了同一个 Scene 对象，
    // 上一轮 shutdown 已经停掉旧 tween（onComplete 不会再来），记录必须按代次清掉。
    this.lifecycleGeneration += 1;
    this.scene = scene;

    // 旧生命周期 / 旧场景的 tween 已随 shutdown 失效，记账里的记录随之作废：
    // - 属于当前曲目的记录：停旧 tween、删记录，保留声音，交给后续 start/stop 接管；
    // - 属于正在淡出的旧曲目的记录：停旧 tween 并直接收尾（stop + destroy），别让它卡在半音量循环。
    for (const [sound, record] of [...this.fades]) {
      if (record.generation === this.lifecycleGeneration) continue;
      this.fades.delete(sound);
      record.tween.stop();
      if (sound === this.current) continue;
      this.volumes.delete(sound);
      sound.stop();
      sound.destroy();
    }

    if (this.current && !this.fades.has(this.current)) {
      this.fadeTo(this.current, bgmVolume(settings.muted, settings.bgm), 400);
    }

    if (this.shutdownHook) {
      this.shutdownHook.scene.events.off(SCENE_SHUTDOWN_EVENT, this.shutdownHook.listener);
      this.shutdownHook = null;
    }
    const generation = this.lifecycleGeneration;
    const onShutdown = (): void => {
      if (this.scene !== scene || this.lifecycleGeneration !== generation) return;
      this.shutdownHook = null;
      // 旧场景停了：tween 已经没有宿主，但声音是 game 级的，继续由下一个场景接管。
      this.scene = null;
      this.sceneKey = null;
    };
    scene.events.once(SCENE_SHUTDOWN_EVENT, onShutdown);
    this.shutdownHook = { scene, listener: onShutdown };
  }

  private hookUnlock(scene: Phaser.Scene): void {
    const manager = scene.sound;
    if (!manager.locked || this.unlockHooked) return;
    this.unlockHooked = true;
    manager.once('unlocked', () => {
      this.unlockHooked = false;
      this.unlock();
    });
  }

  private fadeTo(sound: Phaser.Sound.BaseSound, volume: number, durationMs: number): void {
    this.killFade(sound);
    const scene = this.scene;
    if (!scene) {
      this.applyVolume(sound, volume);
      return;
    }
    const generation = this.lifecycleGeneration;
    const token = Symbol('bgm-fade');
    const isCurrentRecord = (): boolean => this.fades.get(sound)?.token === token;
    const state = { volume: this.volumes.get(sound) ?? 0 };
    const tween = scene.tweens.add({
      targets: state,
      volume,
      duration: Math.max(MIN_FADE_MS, durationMs),
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        if (!isCurrentRecord()) return;
        this.applyVolume(sound, state.volume);
      },
      onComplete: () => {
        // 旧代次 / 已被替换的 tween 迟到回调：不能覆盖新淡化的音量，也不能删掉新记录。
        if (!isCurrentRecord()) return;
        this.applyVolume(sound, volume);
        this.fades.delete(sound);
      },
    });
    this.fades.set(sound, { tween, scene, generation, token });
  }

  private fadeOutAndDestroy(sound: Phaser.Sound.BaseSound, durationMs: number): void {
    this.killFade(sound);
    const destroy = (): void => {
      this.fades.delete(sound);
      this.volumes.delete(sound);
      sound.stop();
      sound.destroy();
    };
    const scene = this.scene;
    if (!scene) {
      destroy();
      return;
    }
    const generation = this.lifecycleGeneration;
    const token = Symbol('bgm-fade-out');
    const isCurrentRecord = (): boolean => this.fades.get(sound)?.token === token;
    const state = { volume: this.volumes.get(sound) ?? 0 };
    const tween = scene.tweens.add({
      targets: state,
      volume: 0,
      duration: Math.max(MIN_FADE_MS, durationMs),
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        if (!isCurrentRecord()) return;
        this.applyVolume(sound, state.volume);
      },
      onComplete: () => {
        if (!isCurrentRecord()) return;
        destroy();
      },
    });
    this.fades.set(sound, { tween, scene, generation, token });
  }

  private applyVolume(sound: Phaser.Sound.BaseSound, volume: number): void {
    this.volumes.set(sound, volume);
    setSoundVolume(sound, volume);
  }

  private killFade(sound: Phaser.Sound.BaseSound): void {
    const record = this.fades.get(sound);
    if (!record) return;
    record.tween.stop();
    this.fades.delete(sound);
  }
}

/** 淡入淡出的最短时长，避免 0ms 的 tween 在切场景瞬间堆积。 */
const MIN_FADE_MS = 80;

/** 与 `Phaser.Scenes.Events.SHUTDOWN` 同值；写成字面量避免为取一个常量在 Node 单测里加载整个 Phaser。 */
const SCENE_SHUTDOWN_EVENT = 'shutdown';

/** BaseSound 的 `volume` 是 WebAudioSound 的访问器；类型里没暴露，运行时可用。 */
function setSoundVolume(sound: Phaser.Sound.BaseSound, volume: number): void {
  (sound as unknown as { volume: number }).volume = volume;
}

/** WebAudioSound 的 `seek`（秒）在类型里没暴露；读不到返回 -1。 */
function readSeekMs(sound: Phaser.Sound.BaseSound): number {
  const seek = (sound as unknown as { seek?: number }).seek;
  if (typeof seek !== 'number' || !Number.isFinite(seek)) return -1;
  return Math.round(seek * 1000);
}

function readDurationMs(sound: Phaser.Sound.BaseSound): number {
  const duration = (sound as unknown as { duration?: number }).duration;
  if (typeof duration !== 'number' || !Number.isFinite(duration)) return -1;
  return Math.round(duration * 1000);
}

export const bgmManager = new BgmManager();
