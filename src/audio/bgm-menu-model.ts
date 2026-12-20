import { BUNDLES } from '../assets/bundles';
import type { BundleId } from '../assets/types';
import { BGM_TRACKS, type BgmId } from './bgm-tracks';

/**
 * 标题页「测试入口」里那个「音乐」区块的纯逻辑（不依赖 Phaser，可在 Node 单测）。
 *
 * 两条硬规矩（2026-12-07 邮件 248）：
 * 1. **列表只从 `BGM_TRACKS` 生成**——UI 里不许手写第二份曲名/清单，加一首曲子自动多一条；
 * 2. **不许手写 mp3 路径**——播放前要 ensure 哪个 bundle，从 `BUNDLES` 反查音频 key 反推；
 *    标题页只加载了 `title` 包，点别的曲子必须先 `AssetService.ensure()`。
 *
 * 交互口径（本文件是唯一判定，UI 只渲染）：
 * - 正在播放的那条显示 `▶ …（播放中）`，加载中的显示 `… （加载中）`，其余只显示曲名；
 * - **再点一次同一首 = 停止**（`stop()`），不是暂停；
 * - **关闭面板 = 重新应用当前场景绑定**（标题页 → 标题曲），不硬写 `'title'`：
 *   将来这个区块挪到别的场景也仍然自洽；
 * - 加载失败 / 超过 `BGM_LOAD_TIMEOUT_MS` 没回音，都要在面板里留下可见提示，不许静默。
 */

export interface BgmMenuItem {
  readonly id: BgmId;
  /** 完整曲名（含场景/用途前缀），用作状态行与无障碍文案。 */
  readonly label: string;
  /**
   * 测试窗口按钮上的紧凑标题：从 `label` 的《…》里自动截出（不手写第二份曲名）。
   * 两首曲子的《…》重名时退回完整 `label`，保证按钮仍然可区分。
   */
  readonly shortLabel: string;
}

/** 从完整曲名取《…》里的曲名；没有书名号就原样返回。 */
export function compactBgmLabel(label: string): string {
  const start = label.indexOf('《');
  const end = label.lastIndexOf('》');
  return start >= 0 && end > start ? label.slice(start, end + 1) : label;
}

/** 曲目清单：唯一真值是 `BGM_TRACKS`，顺序就是表里的书写顺序。 */
export function bgmMenuItems(): readonly BgmMenuItem[] {
  const items = (Object.keys(BGM_TRACKS) as BgmId[]).map((id) => {
    const label = BGM_TRACKS[id].label;
    return { id, label, shortLabel: compactBgmLabel(label) };
  });
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.shortLabel, (counts.get(item.shortLabel) ?? 0) + 1);
  // 重名的紧凑标题退回完整曲名，避免两首曲子抢同一个按钮文案。
  return items.map((item) =>
    (counts.get(item.shortLabel) ?? 0) > 1 ? { ...item, shortLabel: item.label } : item,
  );
}

const BGM_SHORT_LABELS: ReadonlyMap<BgmId, string> = new Map(
  bgmMenuItems().map((item) => [item.id, item.shortLabel]),
);

/** 某个资源 key 登记在哪些 bundle 里（正常只有一个；`BUNDLES` 是资源清单的唯一真值）。 */
export function bundlesForAssetKey(key: string): readonly BundleId[] {
  const ids = Object.keys(BUNDLES) as BundleId[];
  return ids.filter((id) => BUNDLES[id].assets.some((asset) => asset.key === key));
}

/**
 * 播放一首曲子前必须先 ensure 的 bundle。
 *
 * 从 `BGM_TRACKS[id].key` 反查 `BUNDLES` 得到——不要在 UI 里写 `ch01.bgm` 之类的包名，
 * 更不要写 mp3 路径：曲子换包/换文件时这里自动跟着走。
 */
export function bundlesForTrack(id: BgmId): readonly BundleId[] {
  return bundlesForAssetKey(BGM_TRACKS[id].key);
}

/** 面板里音乐区块的可变状态（UI 用 ref 镜像它，测试直接读）。 */
export interface BgmMenuView {
  /** 正在播放的曲目（停止后为 null）。 */
  readonly playingId: BgmId | null;
  /** 正在加载的曲目（没有加载时为 null；同一时刻最多一首）。 */
  readonly loadingId: BgmId | null;
  /** 给玩家看的一行提示；空字符串表示「没话说」，UI 用 `BGM_MENU_IDLE_NOTICE` 兜底。 */
  readonly notice: string;
}

/** 没有提示时的常态文案（也是交互说明）。 */
export const BGM_MENU_IDLE_NOTICE = '点击试听；再点一次停止。关闭面板会恢复标题曲。';

/**
 * 测试窗口音乐区折叠按钮的文案（2026-12-20 邮件 uid=264）。
 *
 * 默认收起时只显示这一条按钮（「音乐 · 共 N 首 · 展开」）；点开后展开全部曲目，
 * 按钮变成「… · 收起」。数量来自 `bgmMenuItems()`，不写死。
 */
export function bgmSectionToggleLabel(count: number, expanded: boolean): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  return `音乐 · 共 ${safe} 首 · ${expanded ? '收起' : '展开'}`;
}

/**
 * 展开后音乐列表的可视行数（按列数向上取整，封顶 maxRows）。
 *
 * 当前 12 首 × 2 列 = 6 行，`maxRows=6` 时 6 行全部直接可见；以后曲子更多，
 * 超出部分只在音乐区自己的 Scroll 里滚动，面板不会被撑出屏幕（390×844）。
 */
export function bgmMusicViewportRows(trackCount: number, columns: number, maxRows: number): number {
  const cols = Math.max(1, Math.floor(columns));
  const cap = Math.max(1, Math.floor(maxRows));
  const count = Math.max(0, Math.floor(Number.isFinite(trackCount) ? trackCount : 0));
  return Math.max(1, Math.min(cap, Math.ceil(count / cols)));
}

/** 加载超时上限：超过就告诉玩家，而不是让按钮一直停在「加载中」。 */
export const BGM_LOAD_TIMEOUT_MS = 15_000;

/**
 * 一条曲目按钮上的文案。播放标记只可能出现在当前曲目上。
 *
 * - 默认返回完整曲名（状态行/旧版长列表文案）；
 * - `compact: true` 给测试窗口的两列按钮用：只显示《…》短标题，播放/加载用前缀 ▶ / … 标记，
 *   「（播放中）/（加载中）」由下方状态行给出——两列按钮的半宽装不下完整前缀 + 完整曲名。
 */
export function bgmItemLabel(
  id: BgmId,
  view: Pick<BgmMenuView, 'playingId' | 'loadingId'>,
  options: { readonly compact?: boolean } = {},
): string {
  const compact = options.compact === true;
  const label = compact ? (BGM_SHORT_LABELS.get(id) ?? BGM_TRACKS[id].label) : BGM_TRACKS[id].label;
  if (view.loadingId === id) return compact ? `… ${label}` : `… ${label}（加载中）`;
  if (view.playingId === id) return compact ? `▶ ${label}` : `▶ ${label}（播放中）`;
  return label;
}

export interface BgmMenuDeps {
  /** 只加载不播放；失败要 reject（`AssetService.ensure` 的必填资源失败会 reject）。 */
  readonly ensure: (bundles: readonly BundleId[]) => Promise<void>;
  /**
   * 立刻切到这首，返回**实际**在播的曲目。
   *
   * 资源缺失时 `bgmManager.play()` 只 warn 不抛，`currentId` 还是上一首（或 null），
   * 所以 UI 必须用返回值校正「播放中」标记，不能想当然地认为点了就一定在放。
   */
  readonly play: (id: BgmId) => BgmId | null;
  readonly stop: () => void;
  /** 面板关闭后恢复当前场景绑定的曲子（标题页就是标题曲）。 */
  readonly restoreScene: () => void;
  /** 打开面板那一刻正在播的曲子。 */
  readonly initialId?: BgmId | null;
  readonly timeoutMs?: number;
  readonly onChange?: (view: BgmMenuView) => void;
}

export interface BgmMenu {
  readonly view: () => BgmMenuView;
  /** 点一条曲目：播放 / 停止（同一首再点）/ 忽略（正在加载）。 */
  readonly select: (id: BgmId) => Promise<void>;
  /**
   * 关面板。`restore: false` 用于「点完直接跳场景」的路径（新场景自己会 enterScene，
   * 这里再恢复一次只会多一段没人听的淡入）。
   */
  readonly close: (options?: { readonly restore?: boolean }) => void;
}

export function createBgmMenu(deps: BgmMenuDeps): BgmMenu {
  const timeoutMs = deps.timeoutMs ?? BGM_LOAD_TIMEOUT_MS;
  let view: BgmMenuView = {
    playingId: deps.initialId ?? null,
    loadingId: null,
    notice: '',
  };
  let closed = false;

  const setView = (patch: Partial<BgmMenuView>): void => {
    view = { ...view, ...patch };
    deps.onChange?.(view);
  };

  const labelOf = (id: BgmId): string => BGM_TRACKS[id].label;

  const select = async (id: BgmId): Promise<void> => {
    if (closed) return;
    // 一次只加载一首：加载中点别的条目直接忽略（按钮侧也会置灰）。
    if (view.loadingId !== null) return;

    if (view.playingId === id) {
      deps.stop();
      setView({ playingId: null, notice: `已停止：${labelOf(id)}` });
      return;
    }

    const bundles = bundlesForTrack(id);
    if (bundles.length === 0) {
      setView({ playingId: view.playingId, notice: `${labelOf(id)}没有登记音频资源，无法播放。` });
      return;
    }

    setView({ loadingId: id, notice: `正在加载：${labelOf(id)}…` });

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), timeoutMs);
    });
    const load = deps.ensure(bundles).then(
      () => 'loaded' as const,
      () => 'failed' as const,
    );

    const result = await Promise.race([load, timeout]);
    if (timer !== undefined) clearTimeout(timer);
    // 等待期间面板被关掉：不要「关掉之后突然响起一首」，也不要继续改已经销毁的 UI。
    if (closed) return;

    if (result === 'timeout') {
      setView({ loadingId: null, notice: `${labelOf(id)}加载超时，请稍后再试。` });
      return;
    }
    if (result === 'failed') {
      setView({ loadingId: null, notice: `${labelOf(id)}加载失败，无法播放。` });
      return;
    }

    const actual = deps.play(id);
    if (actual === id) {
      setView({ loadingId: null, playingId: id, notice: `正在播放：${labelOf(id)}` });
      return;
    }
    // 资源登记在，但 cache 里没有（文件缺失/解码失败）：管理器保持原曲。
    setView({
      loadingId: null,
      playingId: actual,
      notice: `${labelOf(id)}音频缺失，无法播放。`,
    });
  };

  return {
    view: () => view,
    select,
    close: (options: { readonly restore?: boolean } = {}) => {
      if (closed) return;
      closed = true;
      if (options.restore !== false) deps.restoreScene();
    },
  };
}
