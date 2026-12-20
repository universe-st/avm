import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUNDLES } from '../src/assets/bundles';
import { BGM_TRACKS, type BgmId } from '../src/audio/bgm-tracks';
import {
  BGM_LOAD_TIMEOUT_MS,
  bgmItemLabel,
  bgmMenuItems,
  bgmMusicViewportRows,
  bgmSectionToggleLabel,
  bundlesForAssetKey,
  bundlesForTrack,
  createBgmMenu,
  type BgmMenuView,
} from '../src/audio/bgm-menu-model';

/**
 * 标题页「测试入口 → 音乐」区块的纯逻辑护栏（2026-12-07 邮件 248）。
 *
 * 用户原话：「在这个界面下面新增音乐，下面是游戏里出现过的音乐列表。点击可以播放。」
 * 这里守的是四件事：
 * 1. 列表**只从 `BGM_TRACKS` 生成**（不写第二份曲名，加曲子自动出现）；
 * 2. 播放前要 ensure 的 bundle 从 `BUNDLES` 反查（不手写 mp3 路径/包名）；
 * 3. 点哪首就 play 哪首，「播放中」标记只挂在当前曲目上；
 * 4. 加载失败/超时/关面板后迟到完成，都不能静默或「关掉之后突然响」。
 */

function assetKeysOf(bundleId: string): readonly string[] {
  const bundle = BUNDLES[bundleId as keyof typeof BUNDLES];
  return bundle ? bundle.assets.map((asset) => asset.key) : [];
}

/** 记录调用的假依赖。 */
function fakeDeps(overrides: Partial<Parameters<typeof createBgmMenu>[0]> = {}) {
  const calls = {
    ensure: [] as (readonly string[])[],
    play: [] as BgmId[],
    stop: 0,
    restoreScene: 0,
  };
  const deps: Parameters<typeof createBgmMenu>[0] = {
    ensure: async (bundles) => {
      calls.ensure.push(bundles);
    },
    play: (id) => {
      calls.play.push(id);
      return id;
    },
    stop: () => {
      calls.stop += 1;
    },
    restoreScene: () => {
      calls.restoreScene += 1;
    },
    ...overrides,
  };
  return { deps, calls };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('音乐区块的清单与资源推导', () => {
  it('条目数 === BGM_TRACKS 条数，label 全部来自曲目真值', () => {
    const items = bgmMenuItems();
    const ids = Object.keys(BGM_TRACKS) as BgmId[];
    expect(items).toHaveLength(ids.length);
    expect(items.map((item) => item.id)).toEqual(ids);
    for (const item of items) {
      expect(item.label).toBe(BGM_TRACKS[item.id].label);
      expect(item.label.trim().length).toBeGreaterThan(0);
    }
  });

  it('每首曲子都有唯一紧凑标题，且由 BGM_TRACKS.label 自动派生（邮件 262：两列全量展示）', () => {
    const items = bgmMenuItems();
    const shortcuts = items.map((item) => item.shortLabel);
    expect(new Set(shortcuts).size).toBe(shortcuts.length);
    for (const item of items) {
      expect(item.shortLabel.length).toBeGreaterThan(0);
      expect(item.shortLabel.length).toBeLessThanOrEqual(item.label.length);
      if (item.label.includes('《')) expect(item.label).toContain(item.shortLabel);
    }
    // 2026-12-20：慈宁宫的宫苑曲必须在测试窗口清单里，且短标题就是《梁上君子 · 变调》。
    const cining = items.find((item) => item.id === 'ch01Outdoor');
    expect(cining).toBeDefined();
    expect(cining?.label).toBe(BGM_TRACKS.ch01Outdoor.label);
    expect(cining?.shortLabel).toBe('《梁上君子 · 变调》');
  });

  it('每首曲子都能从 BUNDLES 反查到所在 bundle，且该 bundle 里确实是这首音频', () => {
    for (const item of bgmMenuItems()) {
      const bundles = bundlesForTrack(item.id);
      expect(bundles.length, `${item.id} 没有登记资源`).toBeGreaterThan(0);
      const key = BGM_TRACKS[item.id].key;
      // 反查出来的每个包都必须真的声明了这个 key（不是随手返回一个包名）。
      for (const bundleId of bundles) {
        expect(assetKeysOf(bundleId)).toContain(key);
      }
      expect(bundlesForTrack(item.id)).toEqual(bundlesForAssetKey(key));
    }
  });

  it('几个关键曲子的包位与现状一致（标题包只带标题曲、御膳房曲子不进 ch01.bgm）', () => {
    expect(bundlesForTrack('title')).toEqual(['title']);
    expect(bundlesForTrack('ch01Dorm')).toEqual(['ch01.bgm']);
    expect(bundlesForTrack('ch01Battle')).toEqual(['ch01.bgm']);
    expect(bundlesForTrack('ch01Kitchen')).toEqual(['ch01.stealth']);
    expect(bundlesForTrack('ch01Victory')).toEqual(['battle.common']);
  });

  it('标题页之外的曲子都没在 title 包里（所以必须 ensure，不能直接 play）', () => {
    const titleBundleKeys = assetKeysOf('title');
    for (const item of bgmMenuItems()) {
      const inTitleBundle = titleBundleKeys.includes(BGM_TRACKS[item.id].key);
      expect(inTitleBundle, `${item.id} 在 title 包里的登记与预期不符`).toBe(item.id === 'title');
    }
  });
});

describe('「播放中」标记', () => {
  const idle: Pick<BgmMenuView, 'playingId' | 'loadingId'> = { playingId: null, loadingId: null };

  it('只有当前曲目带 ▶ 播放中，其余只显示曲名', () => {
    const items = bgmMenuItems();
    const current = items[2]?.id ?? 'title';
    const view = { playingId: current, loadingId: null };
    for (const item of items) {
      const label = bgmItemLabel(item.id, view);
      if (item.id === current) {
        expect(label).toContain('▶');
        expect(label).toContain('播放中');
      } else {
        expect(label).not.toContain('▶');
        expect(label).not.toContain('播放中');
        expect(label).toBe(BGM_TRACKS[item.id].label);
      }
    }
  });

  it('加载中的那条显示「加载中」，不显示「播放中」；停止后标记消失', () => {
    const items = bgmMenuItems();
    const loading = items[1]?.id ?? 'prologue';
    const label = bgmItemLabel(loading, { playingId: null, loadingId: loading });
    expect(label).toContain('加载中');
    expect(label).not.toContain('播放中');
    expect(bgmItemLabel(loading, idle)).toBe(BGM_TRACKS[loading].label);
  });

  it('两列按钮的紧凑文案：只显示《…》短标题，播放/加载用 ▶ / … 前缀（完整曲名留给状态行）', () => {
    for (const item of bgmMenuItems()) {
      expect(bgmItemLabel(item.id, idle, { compact: true })).toBe(item.shortLabel);
    }
    expect(
      bgmItemLabel('ch01Outdoor', { playingId: 'ch01Outdoor', loadingId: null }, { compact: true }),
    ).toBe('▶ 《梁上君子 · 变调》');
    expect(
      bgmItemLabel('ch01Outdoor', { playingId: null, loadingId: 'ch01Outdoor' }, { compact: true }),
    ).toBe('… 《梁上君子 · 变调》');
    // 默认（完整）模式口径不变：仍带「（播放中）」，状态行与旧测试继续可用。
    expect(bgmItemLabel('ch01Outdoor', { playingId: 'ch01Outdoor', loadingId: null })).toBe(
      '▶ 宫苑探索《梁上君子 · 变调》（播放中）',
    );
  });
});

describe('点击播放的行为', () => {
  it('点击调用 play 的 id 正确，且先 ensure 这首曲子所在的 bundle', async () => {
    const { deps, calls } = fakeDeps();
    const menu = createBgmMenu(deps);
    await menu.select('ch01Kitchen');

    expect(calls.ensure).toEqual([[...bundlesForTrack('ch01Kitchen')]]);
    expect(calls.play).toEqual(['ch01Kitchen']);
    expect(menu.view()).toEqual({
      playingId: 'ch01Kitchen',
      loadingId: null,
      notice: expect.stringContaining('正在播放'),
    });
  });

  it('打开面板时正在播的曲子已经是「播放中」（initialId）', () => {
    const { deps } = fakeDeps({ initialId: 'title' });
    const menu = createBgmMenu(deps);
    expect(menu.view().playingId).toBe('title');
    expect(bgmItemLabel('title', menu.view())).toContain('▶');
  });

  it('音乐区折叠按钮文案（uid=264）：默认收起显示「展开」，点开后显示「收起」，数量来自曲目表', () => {
    const items = bgmMenuItems();
    expect(bgmSectionToggleLabel(items.length, false)).toBe(`音乐 · 共 ${items.length} 首 · 展开`);
    expect(bgmSectionToggleLabel(items.length, true)).toBe(`音乐 · 共 ${items.length} 首 · 收起`);
    expect(bgmSectionToggleLabel(0, false)).toBe('音乐 · 共 0 首 · 展开');
    expect(bgmSectionToggleLabel(Number.NaN, true)).toBe('音乐 · 共 0 首 · 收起');
  });

  it('展开后可视行数：当前 12 首 × 2 列 = 6 行全部可见；更多曲子封顶 6 行、各自整行对齐', () => {
    const count = bgmMenuItems().length;
    expect(bgmMusicViewportRows(count, 2, 6)).toBe(Math.min(6, Math.ceil(count / 2)));
    expect(bgmMusicViewportRows(12, 2, 6)).toBe(6);
    expect(bgmMusicViewportRows(14, 2, 6)).toBe(6);
    expect(bgmMusicViewportRows(8, 2, 6)).toBe(4);
    expect(bgmMusicViewportRows(1, 2, 6)).toBe(1);
    expect(bgmMusicViewportRows(0, 2, 6)).toBe(1);
  });

  it('再点一次同一首 = 停止（不再 play），标记清空', async () => {
    const { deps, calls } = fakeDeps({ initialId: 'title' });
    const menu = createBgmMenu(deps);
    await menu.select('title');
    expect(calls.stop).toBe(1);
    expect(calls.play).toEqual([]);
    expect(menu.view().playingId).toBeNull();
    expect(menu.view().notice).toContain('已停止');
  });

  it('播放失败（play 返回的不是这首）时如实提示，不谎报播放中', async () => {
    const { deps } = fakeDeps({ play: () => 'title' });
    const menu = createBgmMenu(deps);
    await menu.select('ch01Dream');
    expect(menu.view().playingId).toBe('title');
    expect(menu.view().notice).toContain('缺失');
  });

  it('加载失败给出可见提示，且不会继续 play', async () => {
    const { deps, calls } = fakeDeps({
      ensure: async () => {
        throw new Error('boom');
      },
    });
    const menu = createBgmMenu(deps);
    await menu.select('ch01Crisis');
    expect(calls.play).toEqual([]);
    expect(menu.view().loadingId).toBeNull();
    expect(menu.view().notice).toContain('加载失败');
  });

  it('加载超时给出可见提示，且不会 play', async () => {
    vi.useFakeTimers();
    const { deps, calls } = fakeDeps({ ensure: () => new Promise<void>(() => {}) });
    const menu = createBgmMenu(deps);
    const pending = menu.select('ch01Dorm');
    expect(menu.view().loadingId).toBe('ch01Dorm');
    await vi.advanceTimersByTimeAsync(BGM_LOAD_TIMEOUT_MS + 1);
    await pending;
    expect(calls.play).toEqual([]);
    expect(menu.view().loadingId).toBeNull();
    expect(menu.view().notice).toContain('超时');
  });

  it('正在加载时再点别的条目被忽略（不会并发播放两首）', async () => {
    const gates: (() => void)[] = [];
    const { deps, calls } = fakeDeps({
      ensure: () =>
        new Promise<void>((resolve) => {
          gates.push(resolve);
        }),
    });
    const menu = createBgmMenu(deps);
    const first = menu.select('ch01Dorm');
    await menu.select('ch01Crisis');
    // 第二次点击没有触发新的加载（栅栏只有一个），最终也只播第一首。
    expect(gates).toHaveLength(1);
    gates.forEach((resolve) => resolve());
    await first;
    expect(calls.play).toEqual(['ch01Dorm']);
  });
});

describe('关面板', () => {
  it('关闭时重新应用场景绑定（标题页回到标题曲），不硬写曲目 id', () => {
    const { deps, calls } = fakeDeps({ initialId: 'title' });
    const menu = createBgmMenu(deps);
    menu.close();
    expect(calls.restoreScene).toBe(1);
  });

  it('跳舞台时可以不恢复（restore:false），避免多起一段没人听的淡入', () => {
    const { deps, calls } = fakeDeps();
    const menu = createBgmMenu(deps);
    menu.close({ restore: false });
    expect(calls.restoreScene).toBe(0);
  });

  it('加载途中关面板：迟到的加载完成不会突然开始播', async () => {
    const gate: { finish: (() => void) | null } = { finish: null };
    const { deps, calls } = fakeDeps({
      ensure: () =>
        new Promise<void>((resolve) => {
          gate.finish = resolve;
        }),
    });
    const menu = createBgmMenu(deps);
    const pending = menu.select('ch01Palace');
    menu.close({ restore: false });
    gate.finish?.();
    await pending;
    expect(calls.play).toEqual([]);
  });
});

describe('UI 不写第二份清单', () => {
  const source = readFileSync('src/ui/stage-list-modal.ts', 'utf8');

  it('曲目来自 bgm-menu-model，不写 mp3 路径/音频包名', () => {
    expect(source).toContain('bgmMenuItems');
    expect(source).toContain('bgmItemLabel(');
    expect(source).not.toContain('.mp3');
    expect(source).not.toContain('assets/audio');
    expect(source).not.toContain('ch01.stealth');
    // 手写曲名会立刻被这条拦住：曲名真值只在 BGM_TRACKS。
    for (const item of bgmMenuItems()) {
      expect(source, `${item.id} 的曲名被写进了 UI`).not.toContain(item.label);
    }
  });

  it('播放/停止/恢复都交给 bgmMenu 与 bgmManager，不在 UI 里各写一套', () => {
    expect(source).toContain('bgmMenu.select(');
    expect(source).toContain('bgmManager.applySceneBinding()');
    expect(source).toContain('assetService.ensure(');
  });

  it('音乐区默认折叠成按钮（uid=264），展开后全量渲染且整行对齐（uid=262 的 12 首可见不许回退）', () => {
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    // 不再有旧的固定 MUSIC_ROWS 内滚窗常量。
    expect(code).not.toContain('MUSIC_ROWS');
    expect(code).not.toContain('MUSIC_LIST_HEIGHT');
    // 默认折叠：musicOpen 初值 false；按钮文案走纯函数；折叠/展开用 Branch 重建曲目列表。
    expect(code).toMatch(/const musicOpen = ref\(false\)/);
    expect(code).toContain("name: 'stage-music-toggle'");
    expect(code).toContain('bgmSectionToggleLabel(tracks.length, musicOpen.value)');
    expect(code).toMatch(/musicOpen\.value = !musicOpen\.value/);
    expect(code).toContain("Branch(() => (musicOpen.value ? 'open' : 'closed')");
    expect(code).toContain('mvvm.focus.refresh()');
    // 两个 Scroll：场景目录 + 展开后的音乐列表（定高按整行计算，12 首 = 6 行全可见）。
    expect((code.match(/Scroll\(\{/g) ?? []).length).toBe(2);
    expect(code).toContain('bgmMusicViewportRows(tracks.length, MUSIC_COLUMNS, MUSIC_MAX_ROWS)');
    expect(code).toContain('const MUSIC_MAX_ROWS = 6;');
    expect(code).toContain('Grid(');
    expect(code).toContain('columns: MUSIC_COLUMNS');
    // 清单整表遍历，不截断、不分页——后续加新 BGM 自动多一行。
    expect(code).toContain('bgmMenuItems()');
    expect(code).toContain('for (const track of tracks)');
    expect(code).not.toMatch(/tracks\.slice\(/);
    // 紧凑标题仍通过 bgmItemLabel 的 compact 开关从 BGM_TRACKS 派生。
    expect(code).toMatch(/bgmItemLabel\([\s\S]*?compact:\s*true/);
    // 每个条目都有一条 shortLabel，且数量等于 BGM_TRACKS（含 ch01Outdoor）。
    const items = bgmMenuItems();
    expect(items).toHaveLength(Object.keys(BGM_TRACKS).length);
    expect(items.every((item) => item.shortLabel.length > 0)).toBe(true);
    expect(items.some((item) => item.id === 'ch01Outdoor')).toBe(true);
  });
});
