import type { BundleId } from '../assets/types';
import { SCENE_KEYS, type SceneKey } from './scene-keys';
import { YANGXIN_STAGE_REQUIRES } from '../maps/ch01-yangxin/assets';

/** 场景门禁同时服务普通场景与独立战斗场景。 */
export type ModuleKind = 'scene' | 'battle';

export type ModuleId =
  | 'title'
  | 'prologue'
  | 'placeholder'
  | 'ch01Opening'
  | 'ch01Dorm'
  | 'ch01Kitchen'
  | 'ch01Palace'
  | 'ch01Cining'
  | 'ch01Kunning'
  | 'ch01Yangxin'
  | 'battleYangxin'
  | 'battleCh01'
  | 'battleKitchen'
  | 'battleCining'
  | 'battleKunning';

export interface GameModule {
  readonly id: ModuleId;
  readonly kind: ModuleKind;
  /** Phaser scene key。 */
  readonly sceneKey: SceneKey;
  /** 进入前必须就绪的 bundle（依赖闭包由 AssetService 展开）。 */
  readonly requires: readonly BundleId[];
  /**
   * 加载页文案。内容场景一律 `show: 'always'`（由 `loadSceneResources` 固定），
   * 这里不提供降级开关，避免又出现「有的场景不显示加载页」。
   */
  readonly gate: {
    readonly title: string;
    /** 加载页最短可见时长；省略用 AssetService 默认值。 */
    readonly holdMs?: number;
  };
}

export const MODULES: Record<ModuleId, GameModule> = {
  title: {
    id: 'title',
    kind: 'scene',
    sceneKey: SCENE_KEYS.title,
    requires: ['core', 'title'],
    gate: { title: '正在进入梦域' },
  },
  placeholder: {
    id: 'placeholder',
    kind: 'scene',
    sceneKey: SCENE_KEYS.placeholder,
    requires: ['ch.00'],
    gate: { title: '正在载入序章' },
  },
  prologue: {
    id: 'prologue',
    kind: 'scene',
    sceneKey: SCENE_KEYS.prologue,
    requires: ['core', 'cutscene.prologue'],
    gate: { title: '正在开启序章' },
  },
  ch01Opening: {
    id: 'ch01Opening',
    kind: 'scene',
    sceneKey: SCENE_KEYS.ch01Opening,
    requires: ['core', 'cutscene.ch01opening'],
    gate: { title: '正在进入寝室' },
  },
  ch01Dorm: {
    id: 'ch01Dorm',
    kind: 'scene',
    sceneKey: SCENE_KEYS.ch01Dorm,
    // 入梦/起身表演要用金殿那套 whoosh/rumble/cloth/kneel 做占位音效；它们本来就在
    // 下一个场景的包里，预先带上，免得表演中途静音（代价约 340KB）。
    requires: [
      'core',
      'ui',
      'ch.01',
      'ch01.portraits',
      'cutscene.ch01phone',
      'cutscene.ch01palace.sfx',
    ],
    gate: { title: '正在进入第一章 · 寝室' },
  },
  ch01Kitchen: {
    id: 'ch01Kitchen',
    kind: 'scene',
    sceneKey: SCENE_KEYS.ch01Kitchen,
    requires: [
      'core',
      'ui',
      'ch01.portraits',
      'ch01.char',
      'ch01.kitchen',
      'ch01.stealth',
      // 追击曲单拎成小包：探索里的 chase cue 与「被追击进入战斗」的战斗曲共用同一份。
      'ch01.chase',
      'ch01.bgm',
    ],
    gate: { title: '正在进入御膳房' },
  },
  ch01Palace: {
    id: 'ch01Palace',
    kind: 'scene',
    sceneKey: SCENE_KEYS.ch01Palace,
    requires: [
      'core',
      'ui',
      'ch01.portraits',
      'cutscene.ch01palace',
      'cutscene.ch01palace.walk',
      'cutscene.ch01palace.sfx',
      'ch01.bgm',
    ],
    gate: { title: '正在进入梦域 · 金殿' },
  },
  /**
   * 慈宁宫（皇城首区）探索场景。
   *
   * 资源闭包：`ch01.cining`（C6 的宫苑地景/装饰/水面，资源随场景走）+
   * `ch01.outdoor`（宫苑探索曲《梁上君子 · 变调》）+ `ch01.char`（主角站走）+
   * `ch01.kitchen`（太监/禁军/老麦复用）+ `ch01.stealth`（主角潜行/背刺素材、脚步与偷袭音）+
   * `ch01.portraits`（邮件 uid=275 慈宁宫开幕：周全与太监半身立绘）+ 
   * `ch01.chase`（追击曲）。白雾是运行时 canvas，不占资源包。
   */
  ch01Cining: {
    id: 'ch01Cining',
    kind: 'scene',
    sceneKey: SCENE_KEYS.ch01Cining,
    requires: [
      'core',
      'ui',
      'ch01.char',
      'ch01.portraits',
      'ch01.kitchen',
      'ch01.stealth',
      'ch01.chase',
      'ch01.outdoor',
      'ch01.bgm',
      'ch01.cining',
    ],
    gate: { title: '正在进入慈宁宫' },
  },
  battleCh01: {
    id: 'battleCh01',
    kind: 'battle',
    sceneKey: SCENE_KEYS.battleCh01,
    // 战斗 v2：玩家战斗素材在 battle.common，矿工八向/金殿舞台在 battle.ch01。
    // 不再依赖 cutscene.ch01palace —— 战斗舞台有自己的 720×1280 图，过场立绘不进战斗。
    requires: ['core', 'ch01.portraits', 'battle.common', 'battle.ch01', 'ch01.bgm'],
    gate: { title: '正在进入梦域金殿' },
  },
  battleKitchen: {
    id: 'battleKitchen',
    kind: 'battle',
    // 与 battleCh01 共用同一个战斗场景；只是资源闭包不同（御厨八向来自 ch01.kitchen）。
    sceneKey: SCENE_KEYS.battleCh01,
    // `ch01.chase`：被追击进入战斗时战斗曲是《梁上君子 · 追击》——闭包里没有它就会静音。
    requires: ['core', 'ch01.portraits', 'battle.common', 'battle.kitchen', 'ch01.chase', 'ch01.bgm'],
    gate: { title: '正在进入御膳房 · 遭遇' },
  },
  /**
   * 慈宁宫遭遇战：与 `battleCh01` 共用战斗场景，资源闭包额外带 `battle.cining`
   * （庭院战斗底图；缺图时战斗场景回退纯色）。怪种类/编制由战斗侧数据决定，
   * 探索场景只透传 `chasers/kinds/initiative/chase`。
   */
  battleCining: {
    id: 'battleCining',
    kind: 'battle',
    sceneKey: SCENE_KEYS.battleCh01,
    requires: [
      'core',
      'ch01.portraits',
      'battle.common',
      'battle.kitchen',
      'ch01.chase',
      'ch01.bgm',
      'battle.cining',
    ],
    gate: { title: '正在进入慈宁宫 · 遭遇' },
  },
  /**
   * 坤宁宫（第一章第四节）探索场景。
   *
   * 资源闭包：`ch01.kunning`（20 块底图 + 10 立物 + 手谕特写 + 蒋妃 8 向行走 + 4 条探索 SFX）+
   * `ch01.outdoor`（宫苑探索曲《梁上君子 · 变调》）+ `ch01.char`（周全站走）+ `ch01.kitchen`（太监/金吾卫
   * 与太监伪装行走）+ `ch01.stealth`（潜行/背刺/脚步/偷袭音）+ `ch01.portraits`（周全/小白/太监/蒋妃）+
   * `cutscene.ch01palace`（3-B 闪回里郑卿（回忆）的立绘与金吾卫立绘）+ `ch01.chase`（追击曲）。
   */
  ch01Kunning: {
    id: 'ch01Kunning',
    kind: 'scene',
    sceneKey: SCENE_KEYS.ch01Kunning,
    requires: [
      'core',
      'ui',
      'ch01.char',
      'ch01.portraits',
      'cutscene.ch01palace',
      'ch01.kitchen',
      'ch01.stealth',
      'ch01.chase',
      'ch01.outdoor',
      'ch01.bgm',
      'ch01.cining',
      'ch01.kunning',
    ],
    gate: { title: '正在进入坤宁宫' },
  },
  /**
   * 坤宁宫三场战斗（普通遭遇 / 养心殿偏门突围 / 蒋妃 Boss）共用 `battle-ch01` 场景。
   * 额外资源：`battle.kunning`（坤宁宫前庭舞台 + 蒋妃八向/技能帧条/头像 + Boss 曲《小皇帝的心事》）。
   */
  battleKunning: {
    id: 'battleKunning',
    kind: 'battle',
    sceneKey: SCENE_KEYS.battleCh01,
    requires: [
      'core',
      'ch01.portraits',
      'battle.common',
      'battle.kitchen',
      'ch01.chase',
      'ch01.bgm',
      'ch01.kunning',
      'battle.kunning',
    ],
    gate: { title: '正在进入坤宁宫 · 遭遇' },
  },
  ch01Yangxin: {
    id: 'ch01Yangxin', kind: 'scene', sceneKey: SCENE_KEYS.ch01Yangxin,
    requires: YANGXIN_STAGE_REQUIRES,
    gate: { title: '正在进入养心殿' },
  },
  battleYangxin: {
    id: 'battleYangxin', kind: 'battle', sceneKey: SCENE_KEYS.battleCh01,
    requires: [
      'core', 'ch01.portraits', 'cutscene.ch01palace', 'battle.common', 'battle.kitchen',
      'ch01.bgm', 'audio.yangxin', 'battle.yangxin',
    ],
    gate: { title: '正在进入丹陛玉院' },
  },
};
