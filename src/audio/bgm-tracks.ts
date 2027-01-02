import {
  CONTENT_SCENE_KEYS,
  SCENE_KEYS,
  type ContentSceneKey,
} from '../app/scene-keys';
import { BATTLE_ASSET_KEYS, CH01_ASSET_KEYS } from '../assets/keys';

/**
 * BGM 曲目表与「场景 → 曲子」绑定（纯数据，不依赖 Phaser，便于单测）。
 *
 * 真正的播放/交叉淡化在 `bgm-manager.ts`，入场重播/场景内续播判定在 `bgm-plan.ts`；这里只回答
 * 「这个场景该放哪首」，并且**强制每个内容场景显式表态**（见 `SCENE_BGM`）。
 */
export interface BgmTrack {
  /** Phaser audio cache key，必须出现在 `bundles.ts` 的某个 bundle 里。 */
  readonly key: string;
  readonly label: string;
  readonly fadeInMs: number;
  readonly fadeOutMs: number;
}

export const BGM_TRACKS = {
  title: {
    key: 'audio.bgm.title',
    label: '标题曲《潜入》',
    fadeInMs: 1200,
    fadeOutMs: 700,
  },
  prologue: {
    key: 'audio.bgm.prologue',
    label: '开幕《星夜梦境》',
    fadeInMs: 1800,
    fadeOutMs: 900,
  },
  ch01Dorm: {
    key: CH01_ASSET_KEYS.audio.dormBgm,
    label: '校园日常《午后小憩》',
    fadeInMs: 1600,
    fadeOutMs: 900,
  },
  ch01Crisis: {
    key: CH01_ASSET_KEYS.audio.crisisBgm,
    label: '回忆《危机来临》',
    fadeInMs: 700,
    fadeOutMs: 1100,
  },
  /**
   * 梦域金殿《清除协议》（2026-12-28 用 Suno 重做，用户选定候选 A；123.2s、−16.0 LUFS）。
   *
   * 两处使用：①金殿过场太监裂皮那一拍由剧本 `play('ch01Dream', { hard: true })` 硬切进来；
   * ②第一场矿工战（`battle.ch01.first`）开场卡关闭 / 跳过开场后由 `battleEntryBgmId()` 选作
   * **入口 cue**（从 0 起播、整首循环）。其它战斗仍走 `battle-ch01` 的场景绑定《刺王杀驾》。
   */
  ch01Dream: {
    key: CH01_ASSET_KEYS.audio.dreamBgm,
    label: '梦域金殿《清除协议》',
    fadeInMs: 900,
    fadeOutMs: 700,
  },
  /**
   * 金殿过场的「开场牌面」：诙谐宫廷古风。
   *
   * 这一段是荒诞戏（梦里的小皇帝、楚公公喊护驾、两个太监像打手），配乐要先把
   * 「庄严的早朝」摆出来、再让它滑稽。裂皮变矿工那一下用 `play(id, { hard: true })`
   * 硬切回《清除协议》——喜剧 BGM 拖到恐怖揭示里会把吓点抹平。
   */
  ch01Palace: {
    key: CH01_ASSET_KEYS.audio.palaceBgm,
    label: '金殿过场《小皇帝的早朝》',
    fadeInMs: 700,
    fadeOutMs: 500,
  },
  /**
   * 御膳房潜入段《梁上君子》（2026-11-29 生成，古风中慢板、琵琶/古筝 + 轻鼓点）。
   *
   * 绑定在 `ch01-kitchen`：这一段是「猫着腰摸进去」的沙盒，需要一条能长时间循环、
   * 不抢对白/音效的潜入 bed。资源放在 `ch01.stealth`（只有御膳房加载，
   * 不为了这一首让寝室/金殿多下 2.3 MB）。
   */
  ch01Kitchen: {
    key: CH01_ASSET_KEYS.audio.kitchenBgm,
    label: '御膳房潜入《梁上君子》',
    fadeInMs: 900,
    fadeOutMs: 700,
  },
  /**
   * 御膳房「被发现」的追击曲（2026-11-29）。
   *
   * 不是场景绑定，是**场景内 cue**：`phase==='explore'` 且有人进入 chase 时
   * `bgmManager.play('ch01KitchenChase')`，甩掉 1.2s 后 `applySceneBinding()` 回潜行曲。
   * 交叉淡化要短（进 chase 的瞬间必须立刻变脸），所以 fadeIn 320 / fadeOut 420。
   */
  ch01KitchenChase: {
    key: CH01_ASSET_KEYS.audio.kitchenChaseBgm,
    label: '御膳房追击《梁上君子 · 追击》',
    fadeInMs: 320,
    fadeOutMs: 420,
  },
  /**
   * 宫苑室外探索《梁上君子 · 变调》（2026-12-19 定稿候选 B，用户指定）。
   *
   * 御膳房《梁上君子》的姊妹曲：保留拨弦走句、琵琶短促断奏与木鱼/梆子脚步，
   * 五声骨架整体上翻纯五度（G 宫 → D 宫），加古筝刮奏、云锣/磬长尾与隔院笛声，
   * 露天宫苑的开阔混响代替厨房的干近声场。**绑定 `ch01Cining` 与权力之梦后续室外地图**；
   * 资源在 `ch01.outdoor` 单曲小包（不进 `ch01.bgm` / `ch01.stealth`）。
   */
  ch01Outdoor: {
    key: CH01_ASSET_KEYS.audio.outdoorBgm,
    label: '宫苑探索《梁上君子 · 变调》',
    fadeInMs: 1200,
    fadeOutMs: 900,
  },
  /**
   * 第一章战斗曲《刺王杀驾》。
   *
   * `battle-ch01` 的场景绑定（御膳房遭遇战 / 慈宁宫遭遇战 / 沙盒）：节奏轻快激动的中国古风战斗曲。
   * **第一场矿工战（`battle.ch01.first`）不用本曲**——开场卡关闭后走入口 cue《清除协议》
   * （`battleEntryBgmId`，见 `src/battle/bgm.ts`）。
   * **每个战斗场景进入时都从 0 开始**（enterScene 会重建实例），两场之间不续播；
   * **开场卡期间不提前起播**：battle 场景 create 时不 enterScene，intro 关闭/跳过开场后才从 0 起播。
   */
  ch01Battle: {
    key: 'audio.bgm.ch01_battle',
    label: '第一章战斗《刺王杀驾》',
    fadeInMs: 900,
    fadeOutMs: 700,
  },
  /**
   * 坤宁宫蒋妃 Boss 战《小皇帝的心事》战斗重制版（2026-12-31，邮件 uid=294）。
   *
   * 用户反馈旧版（104 BPM、3/4 圆舞曲）「应该是战斗曲，但是没有战斗的节奏感」，
   * 重制为 152 BPM、4/4 的古风 Boss 战斗曲：大鼓/堂鼓/电子鼓点推进 + 弦乐/琵琶轮指/
   * 古筝扫弦 ostinato + 唢呐/铜管主题动机，保留小皇帝主题的宫廷五声骨架与俏皮机灵气质。
   * 成品 `public/assets/audio/bgm/ch01_kunning_boss.mp3`（113.736s，−16.3 LUFS，TP −4.1 dBFS）。
   * 仅 `battle.ch01.kunning.boss` 入口 cue 使用（见 `src/battle/bgm.ts`），不进 SCENE_BGM。
   */
  ch01KunningBoss: {
    key: 'audio.bgm.ch01_kunning_boss',
    label: '坤宁宫 Boss《小皇帝的心事》',
    fadeInMs: 420,
    fadeOutMs: 520,
  },
  // 养心殿现形镜头硬切；战斗入口 cue 从第一个鼓点重播，切回寝室恢复场景绑定。
  ch01EliteChu: {
    key: 'audio.bgm.ch01_elite_chu',
    label: '养心殿 Boss《精英清除协议》',
    fadeInMs: 100,
    fadeOutMs: 320,
  },
  /**
   * 战斗胜利结算《小赢一把》（2026-12-05，用户点名）。
   *
   * **不是场景绑定，是场景内 cue**：战斗场景在胜利那一刻 `bgmManager.play('ch01Victory')`，
   * 停掉战斗曲、进结算面板；回御膳房时场景重进，`enterScene` 按 `ch01Kitchen` 绑定从 0 起播。
   * 现代电子、活泼有律动，做成可循环短曲（见 docs/AUDIO-BGM.md §3.0.2）。
   * 不要写进 SCENE_BGM——否则读档/重进战斗也会从头放胜利曲。
   */
  ch01Victory: {
    key: 'audio.bgm.ch01_victory',
    label: '战斗胜利《小赢一把》',
    fadeInMs: 220,
    fadeOutMs: 420,
  },
  /**
   * 战斗失败结算《驱逐》（2026-12-12 邮件 uid=257，用户点名）。
   *
   * 用户原话：「失败结算也生成一个失败音乐，名为《驱逐》，电子乐风格，绝境中带着希望。」
   * **不是场景绑定，是场景内 cue**：战败判定那一刻 `bgmManager.play('ch01Defeat')`，
   * 战斗曲淡出、失败曲进来，随后弹失败结算卡；回御膳房/重开/回标题时由下一个场景的
   * `enterScene` 收掉（与胜利曲同一条路径，见 docs/AUDIO-BGM.md §3.0.3）。
   * 资源在 `battle.common`（两场战斗 + 沙盒都加载），不让探索场景背这 0.83 MB。
   * 不要写进 SCENE_BGM——否则读档/重进战斗也会从头放失败曲。
   */
  ch01Defeat: {
    key: BATTLE_ASSET_KEYS.bgm.defeat,
    label: '战斗失败《驱逐》',
    fadeInMs: 320,
    fadeOutMs: 500,
  },
} as const satisfies Record<string, BgmTrack>;

export type BgmId = keyof typeof BGM_TRACKS;

/**
 * 场景音乐绑定的三态。
 *
 * - `track`：这个场景有自己的曲子，跨场景切过去；
 * - `silence`：这个场景明确静音，当前曲目淡出；
 * - `hold`：显式沿用进入这个场景前的曲目，不打断（CG 预览、战斗沙盒）。
 *
 * 三态都必须写出来：**没有**「没登记 = 沿用」这种默认值。
 */
export type SceneBinding =
  | { readonly kind: 'track'; readonly id: BgmId }
  | { readonly kind: 'silence' }
  | { readonly kind: 'hold' };

/** 写绑定表用的小工具，省掉 `{ kind: 'track', id: '…' }` 的重复。 */
export function sceneTrack(id: BgmId): SceneBinding {
  return { kind: 'track', id };
}

/** 明确静音的场景（当前曲目淡出）。 */
export const SCENE_SILENT: SceneBinding = { kind: 'silence' };

/** 明确沿用当前曲目的场景（不打断）。 */
export const SCENE_HOLD: SceneBinding = { kind: 'hold' };

/**
 * 场景 → 音乐绑定表。
 *
 * 类型是 `Record<ContentSceneKey, …>`：往 `CONTENT_SCENE_KEYS` 里加场景却忘了登记，
 * typecheck 会直接报错；`test/bgm.test.ts` 再兜一层运行时检查（红色门禁）。
 *
 * 改绑优先级：运行时 override（`BgmManager.bindScene`）> 这张表 > 无（非内容场景）。
 */
export const SCENE_BGM: Readonly<Record<ContentSceneKey, SceneBinding>> = {
  [SCENE_KEYS.title]: sceneTrack('title'),
  [SCENE_KEYS.prologue]: sceneTrack('prologue'),
  // 占位页只是资源门禁用，明确静音收尾。
  [SCENE_KEYS.placeholder]: SCENE_SILENT,
  // 开场 CG 自带环境声，且可能在标题页单点预览：沿用当前曲目（正常流程里是开幕曲的尾巴），
  // 不硬切成静音。以后若要给 CG 单独配曲，只改这一行。
  [SCENE_KEYS.ch01Opening]: SCENE_HOLD,
  // 寝室默认放校园日常；开头「睡觉戏」由场景显式传 `SCENE_SILENT` 作入口 cue（只有呼噜声）。
  [SCENE_KEYS.ch01Dorm]: sceneTrack('ch01Dorm'),
  // 御膳房是潜入戏：复用《危机来临》的冷脉冲/心跳底子，进战斗切《刺王杀驾》并从 0 起播。
  [SCENE_KEYS.ch01Kitchen]: sceneTrack('ch01Kitchen'),
  // 慈宁宫是露天宫苑：2026-12-19 起绑《梁上君子 · 变调》（ch01Outdoor，定稿候选 B）。
  // 原《梁上君子》留给御膳房；追击仍由场景内 cue 切 `ch01KitchenChase`。
  // 权力之梦后续室外地图沿用这条绑定，资源在 `ch01.outdoor` 单曲小包。
  [SCENE_KEYS.ch01Cining]: sceneTrack('ch01Outdoor'),
  // 坤宁宫同样是露天宫苑：沿用《梁上君子 · 变调》（ch01Outdoor，资源在 ch01.outdoor 单曲小包）。
  // Boss 战走入口 cue《小皇帝的心事》（ch01KunningBoss），不进 SCENE_BGM。
  [SCENE_KEYS.ch01Kunning]: sceneTrack('ch01Outdoor'),
  [SCENE_KEYS.ch01Yangxin]: sceneTrack('ch01Outdoor'),
  // 金殿过场前半段是荒诞早朝，配诙谐宫廷古风；太监裂皮翻脸那一刻由剧本 cue 硬切
  // 到《清除协议》，随后进战斗切《刺王杀驾》并从 0 起播。
  [SCENE_KEYS.ch01Palace]: sceneTrack('ch01Palace'),
  [SCENE_KEYS.battleCh01]: sceneTrack('ch01Battle'),
  // CG 预览 / 战斗沙盒是调试入口，从标题点进去时不打断标题曲。
  [SCENE_KEYS.cgStage]: SCENE_HOLD,
  [SCENE_KEYS.battleSandbox]: SCENE_HOLD,
};

/** 运行时改绑表：只存被显式改过的场景，删掉 key 就回落到 `SCENE_BGM`。 */
export type SceneBindingOverrides = Partial<Record<ContentSceneKey, SceneBinding>>;

/**
 * 解析某个场景该用什么音乐。
 *
 * `undefined` 只可能出现在内容场景之外（boot/loader/未知 key）；管理器把它当作
 * 「保持当前曲目」，但内容场景永远走不到这个分支。
 */
export function resolveSceneTrack(
  sceneKey: string,
  overrides?: SceneBindingOverrides | null,
): SceneBinding | undefined {
  const key = sceneKey as ContentSceneKey;
  const override = overrides?.[key];
  if (override !== undefined) return override;
  return SCENE_BGM[key];
}

/**
 * 生成一份新的改绑表（不修改入参）。
 *
 * `binding === null` 表示撤销改绑、回落到 `SCENE_BGM` 里的默认值。
 */
export function withSceneBinding(
  overrides: SceneBindingOverrides,
  sceneKey: ContentSceneKey,
  binding: SceneBinding | null,
): SceneBindingOverrides {
  const next: SceneBindingOverrides = { ...overrides };
  if (binding === null) delete next[sceneKey];
  else next[sceneKey] = binding;
  return next;
}

/** 绑定里代表的曲目 id；`silence`/`hold`/未登记都返回 null。 */
export function bindingTrackId(binding: SceneBinding | undefined): BgmId | null {
  return binding?.kind === 'track' ? binding.id : null;
}

/** 所有内容场景都必须有显式绑定；供单测断言「表里没有漏」。 */
export function missingSceneBindings(): readonly string[] {
  const table: Readonly<Record<string, SceneBinding | undefined>> = SCENE_BGM;
  return CONTENT_SCENE_KEYS.filter((key) => table[key] === undefined);
}

/** 目标音量：静音时为 0，否则是设置里的音乐音量（钳制 0–1）。 */
export function bgmVolume(muted: boolean, bgm: number): number {
  const value = Number.isFinite(bgm) ? Math.min(1, Math.max(0, bgm)) : 0;
  return muted ? 0 : value;
}
