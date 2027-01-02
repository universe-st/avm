/** 资源类型：M0 只需要图、音频、JSON；图集/序列帧后续加。 */
export type AssetKind = 'image' | 'audio' | 'json' | 'video';

export type BundleId =
  | 'core'
  | 'title'
  | 'ui'
  | 'ch.00'
  | 'cutscene.prologue'
  | 'ch.01'
  | 'ch01.char'
  | 'ch01.portraits'
  | 'ch01.kitchen'
  | 'ch01.stealth'
  | 'ch01.chase'
  | 'ch01.outdoor'
  | 'ch01.bgm'
  | 'battle.common'
  | 'battle.ch01'
  | 'battle.kitchen'
  | 'ch01.cining'
  | 'battle.cining'
  | 'ch01.kunning'
  | 'battle.kunning'
  | 'ch01.yangxin'
  | 'ch01.yangxin.cast'
  | 'audio.yangxin'
  | 'battle.yangxin'
  | 'cutscene.ch01opening'
  | 'cutscene.ch01phone'
  | 'cutscene.ch01palace'
  | 'cutscene.ch01palace.walk'
  | 'cutscene.ch01palace.sfx';

export interface AssetDef {
  /** 全局唯一；Phaser cache 的 key。 */
  readonly key: string;
  readonly kind: AssetKind;
  /** 相对站点根（Cordova 下就是 www/）的路径，例如 `assets/img/title/title_bg.png`。 */
  readonly url: string;
  /** 进度权重；缺省按 catalog 字节数算。 */
  readonly weight?: number;
  /** 默认 true；false 时加载失败只降级、不阻断。 */
  readonly required?: boolean;
  /** 给人看的名字，加载页显示。 */
  readonly label?: string;
  readonly tags?: readonly string[];
}

export interface BundleDef {
  readonly id: BundleId;
  readonly assets: readonly AssetDef[];
  readonly dependsOn?: readonly BundleId[];
  /** CI 体积门禁（KB）。 */
  readonly budgetKB?: number;
  /**
   * 常驻包：所有场景都可假设它已就绪，切换场景时永不释放。
   * 只给真正的全局资源用（基础纹理、点击音、通用 UI），章节/剧情/战斗包不要标。
   */
  readonly persistent?: boolean;
}

export type LoadShow = 'auto' | 'always' | 'never';

export interface LoadOptions {
  /** 是否显示加载页：auto 由耗时决定，always 立即显示，never 静默。 */
  readonly show?: LoadShow;
  /** 加载页副标题（例如「正在进入梦域」）。 */
  readonly label?: string;
  /** 加载页最短可见时长（毫秒）；省略时 always=520、auto=420。 */
  readonly holdMs?: number;
}

export interface LoadState {
  readonly phase: 'idle' | 'loading' | 'ready' | 'error';
  readonly bundles: readonly BundleId[];
  /** 0–1，按权重单调递增。 */
  readonly progress: number;
  /**
   * 下一进度里程碑（0–1）：当前“进行中”的加载任务完成时将达到的进度。
   * loading 期间满足 progress <= nextProgress <= 1；ready 时为 1。
   */
  readonly nextProgress: number;
  /** 当前里程碑任务完成/失败、游标换到下一件时递增；加载页据此重置渐进计时。 */
  readonly milestoneSeq: number;
  readonly currentKey: string | null;
  readonly currentLabel: string;
  readonly label: string;
  readonly loaded: number;
  readonly total: number;
  readonly bytesLoaded: number;
  readonly bytesTotal: number;
  readonly startedAt: number;
  readonly show: LoadShow;
  /** 加载页最短可见时长（毫秒）；0 表示用 LoaderScene 的默认值。 */
  readonly holdMs: number;
  readonly error: string | null;
}
