import { DORM_STEPS, type DormStep } from '../story/dorm-guide';
import { normalizeReadStory } from '../story/story-playback';
import { parseSeenBattles, type BattleSpeed } from '../battle/playback';
import { reactive, watch } from '@phaser-mvvm/core';
import { isTutorialId, type TutorialId } from '../story/tutorials';

const GUIDE_STEPS = [
  'kitchen.map', 'kitchen.look', 'kitchen.sneak', 'kitchen.backstab', 'kitchen.attack',
  'menu.character', 'menu.skills', 'menu.heart',
  'battle.move', 'battle.guard', 'battle.attack', 'battle.landing', 'battle.order', 'battle.will',
  // 首次「梦域幻影 → 矿工」蚀变的四句对话（设备级，跨周目不再播）。
  'battle.minerInfiltration',
] as const;
type LearnedId = TutorialId | DormStep | typeof GUIDE_STEPS[number];

/** 逐字速度档位。`instant` = 整句一次显示，仍保留分页与手动推进。 */
export type TextSpeed = 'slow' | 'normal' | 'fast' | 'instant';

/**
 * 动效偏好。
 *
 * - `system`：跟随系统 `prefers-reduced-motion`（默认）；
 * - `reduced`：强制减弱（保留信息层，去掉位移/抖动/速度线）；
 * - `full`：强制完整动效（用户明确选择时尊重用户）。
 */
export type MotionPreference = 'system' | 'reduced' | 'full';

/** 探索操作区的排布：纵排 / 半环 / 单手扇形。 */
export type ControlLayout = 'column' | 'arc' | 'fan';

export interface ControlSettings {
  sensitivity: 'low' | 'normal' | 'high';
  layout: ControlLayout;
  hand: 'right' | 'left';
  stick: 'fixed' | 'floating';
  preselectTarget: boolean;
  doubleTapAttack: boolean;
  battleSpeed: BattleSpeed;
}

function normalizeControls(value?: Partial<ControlSettings>): ControlSettings {
  return {
    sensitivity: value?.sensitivity === 'low' || value?.sensitivity === 'high' ? value.sensitivity : 'normal',
    battleSpeed: value?.battleSpeed === 1.5 || value?.battleSpeed === 2 ? value.battleSpeed : 1,
    preselectTarget: value?.preselectTarget === true,
    doubleTapAttack: value?.doubleTapAttack === true,
    layout: value?.layout === 'arc' || value?.layout === 'fan' ? value.layout : 'column',
    hand: value?.hand === 'left' ? 'left' : 'right',
    stick: value?.stick === 'floating' ? 'floating' : 'fixed',
  };
}

export interface GameSettings {
  controls: ControlSettings;
  largeText: boolean;
  colorAssist: boolean;
  dormHints: boolean;
  shake: 'normal' | 'reduced' | 'off';
  autoSpeed: Exclude<TextSpeed, 'instant'>;
  /** BGM 音量 0–1。 */
  bgm: number;
  /** 音效音量 0–1。 */
  sfx: number;
  /** 全局静音。 */
  muted: boolean;
  haptics: boolean;
  /** 逐字速度。 */
  textSpeed: TextSpeed;
  /** 对话自动播放（地图对话与金殿过场共用）。 */
  autoAdvance: boolean;
  /** 动效偏好。 */
  motion: MotionPreference;
  /**
   * 已实际完成的操作。历史说明卡的已读标记不能证明玩家已操作。
   *
   * 与设备绑定、与存档无关：完成后新周目也不重复。
   * 取舍：教程属于上手引导，不是剧情状态——玩家已经会了的东西，重开一遍再挡在屏幕中间
   * 只会烦人（2026-12-11 邮件 uid=255 第 4 条；报告里写了这条判断）。
   * 旧版本没有这个字段，`parseSettings()` 归一化成空数组，不需要迁移脚本。
   */
  seenTutorials: string[];
  readStory: string[];
  seenBattles: string[];
}

export const SETTINGS_KEY = 'avm.settings.v1';

const DEFAULTS: GameSettings = {
  controls: normalizeControls(),
  largeText: false,
  colorAssist: false,
  dormHints: true,
  shake: 'normal',
  autoSpeed: 'normal',
  bgm: 0.6,
  sfx: 0.8,
  muted: false,
  haptics: false,
  textSpeed: 'normal',
  autoAdvance: false,
  motion: 'system',
  seenTutorials: [],
  readStory: [],
  seenBattles: [],
};

const TEXT_SPEEDS: readonly TextSpeed[] = ['slow', 'normal', 'fast', 'instant'];
const MOTIONS: readonly MotionPreference[] = ['system', 'reduced', 'full'];

const clamp01 = (v: unknown, fallback: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(1, Math.max(0, n));
};

function normalizeTextSpeed(value: unknown): TextSpeed {
  return TEXT_SPEEDS.includes(value as TextSpeed) ? (value as TextSpeed) : DEFAULTS.textSpeed;
}

function normalizeMotion(value: unknown): MotionPreference {
  return MOTIONS.includes(value as MotionPreference) ? (value as MotionPreference) : DEFAULTS.motion;
}

/**
 * 已读教程表：只留已知 id、去重、保持顺序。
 *
 * 脏值的来源是版本回退（旧版本不认新 id）与手改 localStorage；
 * 丢掉比留着一个永远不会被命中的字符串干净，也不会让数组无限长。
 */
function normalizeSeenTutorials(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen: string[] = [];
  for (const item of value) {
    if ((isTutorialId(item) || DORM_STEPS.includes(item) || GUIDE_STEPS.includes(item)) && !seen.includes(item)) seen.push(item);
  }
  return seen;
}

/**
 * 把 localStorage 里的原始字符串解析成完整设置。
 *
 * 旧版本只存 `bgm/sfx/muted`，缺的字段一律取默认值，所以升级不需要迁移脚本。
 * 纯函数，方便单测（不读 window）。
 */
export function parseSettings(raw: string | null, source: 'snapshot' | 'device' = 'snapshot'): GameSettings {
  if (!raw) return { ...DEFAULTS, controls: normalizeControls() };
  let parsed: Partial<GameSettings> & { guideVersion?: number };
  try {
    parsed = JSON.parse(raw) as Partial<GameSettings>;
  } catch {
    return { ...DEFAULTS, controls: normalizeControls() };
  }
  if (parsed === null || typeof parsed !== 'object') return { ...DEFAULTS, controls: normalizeControls() };
  // 旧配置取最接近原停留时间的档位，之后打字速度独立变化。
  const wait = parsed.autoSpeed === undefined
    ? (parsed.textSpeed === 'instant' ? 'fast' : parsed.textSpeed) : parsed.autoSpeed;
  return {
    controls: normalizeControls(parsed.controls),
    largeText: parsed.largeText === true,
    colorAssist: parsed.colorAssist === true,
    dormHints: parsed.dormHints !== false,
    shake: parsed.shake === 'reduced' || parsed.shake === 'off' ? parsed.shake : 'normal',
    autoSpeed: wait === 'slow' || wait === 'fast' ? wait : 'normal',
    bgm: clamp01(parsed.bgm, DEFAULTS.bgm),
    sfx: clamp01(parsed.sfx, DEFAULTS.sfx),
    muted: parsed.muted === true,
    haptics: parsed.haptics === true,
    textSpeed: normalizeTextSpeed(parsed.textSpeed),
    autoAdvance: parsed.autoAdvance === true,
    motion: normalizeMotion(parsed.motion),
    seenBattles: parseSeenBattles(parsed.seenBattles),
    // 只有旧设备数据的「展示过」需要失效。内存副本和预览是当前版本的快照。
    seenTutorials: source === 'device' && parsed.guideVersion !== 2 ? [] : normalizeSeenTutorials(parsed.seenTutorials),
    readStory: normalizeReadStory(parsed.readStory),
  };
}

function readStorage(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(SETTINGS_KEY);
  } catch {
    return null;
  }
}

function load(): GameSettings {
  return parseSettings(readStorage(), 'device');
}

function save(value: GameSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...value, guideVersion: 2 }));
  } catch {
    // 隐私模式/存储满：设置只在本次会话生效，不阻塞游戏。
  }
}

/** 只监听设备树。预览使用独立响应式副本，音频与剧情仍读同一活动绑定。 */
const deviceSettings = reactive<GameSettings>(load());
export let settings = deviceSettings;
let previewSettings: GameSettings | undefined;
/** 上次为预览同步时的设备设置快照：回到正式界面后设备设置若被改动，再进预览必须重建。 */
let previewDeviceRaw = '';
let activeIsPreview = false;

if (typeof window !== 'undefined') {
  watch(deviceSettings, () => save(deviceSettings), { deep: true });
}

function preferences(preview: boolean): GameSettings {
  if (!preview) return deviceSettings;
  if (!activeIsPreview) {
    const deviceRaw = JSON.stringify(deviceSettings);
    // 设备设置在正式界面改过 → 重新取设备值；没改过则保留同一预览会话里各舞台共享的修改。
    if (!previewSettings || deviceRaw !== previewDeviceRaw) {
      previewSettings = reactive(parseSettings(deviceRaw));
      previewDeviceRaw = deviceRaw;
    }
  }
  return previewSettings!;
}

/** 和 C07 使用同一个预览副本。即使从正式流程临时跳舞台也不污染设备。 */
export function hasReadStory(id: string, preview: boolean): boolean {
  return preferences(preview).readStory.includes(id);
}

export function markStoryRead(id: string, preview: boolean): void {
  const prefs = preferences(preview);
  if (!prefs.readStory.includes(id)) prefs.readStory = [...prefs.readStory.slice(-511), id];
}

/** 进入舞台时切到预览偏好，回到正式标题时切回设备偏好。 */
export function usePreviewSettings(preview: boolean): void {
  settings = preferences(preview);
  activeIsPreview = preview;
}

/**
 * 预览模式（舞台预览 / 验收截图）里"已看过"的内存兜底。
 *
 * 预览**不许写存档**（硬规则 14），但这个会话里仍然要遵守「同一次会话不重复弹」；
 * 所以预览路径只写这个 Set：`hasSeenTutorial()` 读它、`settings.seenTutorials` 一个字不动，
 * 页面一刷新就回到"没看过"（截图脚本每次都从干净状态开始，正好）。
 */
const previewSeenTutorials = new Set<LearnedId>();

/** 这条新手指引看过没有（设置里存过，或本次预览会话里弹过）。 */
export function hasSeenTutorial(id: LearnedId, preview = false): boolean {
  return (preview && previewSeenTutorials.has(id)) || settings.seenTutorials.includes(id);
}

/**
 * 记住一条新手指引已经看过。
 *
 * `preview: true` 时只写内存（不碰 `settings`，也就不会触发 localStorage 写入）。
 * 仅在目标动作成功后调用；展示、超时、切场景和设置回看均不算完成。
 */
export function markTutorialSeen(id: LearnedId, options: { readonly preview?: boolean } = {}): void {
  if (options.preview === true) {
    previewSeenTutorials.add(id);
    return;
  }
  if (settings.seenTutorials.includes(id)) return;
  // 换一个新数组再赋值：响应式代理的深监听照常触发，也不会和读的一方共享引用。
  settings.seenTutorials = [...settings.seenTutorials, id];
}

/**
 * 清掉"这次会话里预览过的教程"（只影响内存）。
 *
 * 目前只有单测用：预览集合是模块级的，测试之间必须能回到干净状态。
 */
export function resetPreviewSeenTutorials(): void {
  previewSeenTutorials.clear();
}

/** 预览历史只活在本页，正式游戏不会读取预览记录。 */
let previewBattles: string[] = [];
export function seenBattles(preview: boolean): readonly string[] {
  return preview ? previewBattles : settings.seenBattles;
}

export function rememberBattle(preview: boolean, ...keys: string[]): void {
  const seen = seenBattles(preview);
  const next = parseSeenBattles([...seen, ...keys]);
  if (next.length === seen.length) return;
  if (preview) previewBattles = next;
  else settings.seenBattles = next;
}

/** 预览跨舞台共用内存副本，永不挂到自动保存的响应式树上。 */
export function controlSettings(preview: boolean): ControlSettings {
  return preferences(preview).controls;
}

/**
 * 恢复默认设置。
 *
 * **不动 `seenTutorials`**：那是"玩家已经学会的操作"记录，不是偏好；
 * 点「重置音效/动效」不该让新手卡片全部重新弹一遍。
 */
export function resetSettings(preview = false): void {
  const target = preferences(preview);
  Object.assign(target.controls, DEFAULTS.controls);
  for (const key of ['bgm', 'sfx', 'muted', 'haptics', 'textSpeed', 'autoAdvance', 'motion',
    'autoSpeed', 'largeText', 'shake', 'colorAssist', 'dormHints'] as const) {
    Object.assign(target, { [key]: DEFAULTS[key] });
  }
}

/** 逐字间隔倍率：slow 1.6×、normal 1×、fast 0.55×、instant 0。 */
export function textSpeedFactor(speed: TextSpeed): number {
  switch (speed) {
    case 'slow':
      return 1.6;
    case 'fast':
      return 0.55;
    case 'instant':
      return 0;
    default:
      return 1;
  }
}

/**
 * 自动播放的阅读停留：字越多等越久，但夹在 0.9–2.85 秒；
 * 再乘速度倍率（instant 用 0.6 倍，避免整页瞬间翻过去来不及看）。
 */
export function autoAdvanceDelay(chars: number, speed: TextSpeed): number {
  const count = Number.isFinite(chars) ? Math.max(0, Math.floor(chars)) : 0;
  const base = Math.min(2600, Math.max(700, count * 60));
  const factor = speed === 'instant' ? 0.6 : textSpeedFactor(speed);
  return Math.round((base + 250) * factor);
}

/** 系统是否要求减弱动效（不依赖 Phaser，便于在 Node 里测试）。 */
export function systemPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** 设置与系统偏好的合成结果；场景每次创建特效时都应重新取。 */
export function resolveReducedMotion(): boolean {
  if (settings.motion === 'reduced') return true;
  if (settings.motion === 'full') return false;
  return systemPrefersReducedMotion();
}

/** 相机震屏与局部失败横震共用强度。即使画面选择完整动效，也尊重系统的减弱请求。 */
export function shakeScale(): number {
  if (settings.shake === 'off' || settings.motion === 'reduced' || systemPrefersReducedMotion()) return 0;
  return settings.shake === 'reduced' ? 0.35 : 1;
}

export function shakeCamera(camera: { shake(ms: number, intensity: number): unknown }, ms: number, intensity: number): void {
  const scale = shakeScale();
  if (scale) camera.shake(ms, intensity * scale);
}
