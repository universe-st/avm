import { describe, expect, it, vi } from 'vitest';

/**
 * 2027-01-02 审查 P1-6 护栏：必填资源批次失败时回滚本批新增资源。
 *
 * 用 fake loader / cache / host 真跑 `AssetService.ensure()` / `releaseExcept()`：
 * - 同批其余文件成功、仅一个必填失败 → 本批新进 cache 的纹理/动画/音频全部撤销，
 *   `loadedBundles` 不新增，`loadedAssetKeys()` 为空且与 cache 一致；
 * - 重试成功后切到无关场景 `releaseExcept()` → 释放非保留 bundle，cache 与账本仍一致；
 * - 仅可选资源失败不回滚（降级放行）；后续批次失败不误删批前已加载的 bundle。
 */

vi.mock('phaser', () => ({
  default: {
    Loader: {
      Events: {
        FILE_COMPLETE: 'filecomplete',
        FILE_LOAD_ERROR: 'loaderror',
        COMPLETE: 'complete',
      },
    },
  },
}));

import { AssetService } from '../src/resource/asset-service';
import { collectAssets } from '../src/assets/bundles';

const FILE_COMPLETE = 'filecomplete';
const FILE_LOAD_ERROR = 'loaderror';
const COMPLETE = 'complete';

type Listener = (...args: unknown[]) => void;
type FakeKind = 'image' | 'audio' | 'json' | 'video';

interface FakeFile {
  kind: FakeKind;
  key: string;
  url: string;
}

/**
 * 最小 Phaser 资源宿主：
 * - `load` 注册文件并在 `start()` 时同步派发 FILE_COMPLETE / FILE_LOAD_ERROR / COMPLETE；
 * - 成功加载的图片会同时在 `anims` 里挂一条引用该纹理的动画（验证回滚/释放会先删动画）；
 * - 按「第 n 次 start」注入失败 key，模拟同批部分成功、一个必填失败。
 */
function makeFakeHost() {
  const caches = {
    textures: new Set<string>(),
    audio: new Set<string>(),
    json: new Set<string>(),
    video: new Set<string>(),
  };
  /** animKey → 引用的纹理 key。 */
  const anims = new Map<string, string>();
  const everLoaded = new Set<string>();
  const loadLog: Array<{ batch: number; key: string; ok: boolean }> = [];
  const listeners = new Map<string, Set<Listener>>();
  const failuresPerBatch: Array<Set<string>> = [];
  let queued: FakeFile[] = [];
  let batchCount = 0;

  const emit = (event: string, ...args: unknown[]): void => {
    for (const listener of [...(listeners.get(event) ?? [])]) listener(...args);
  };
  const cacheOf = (kind: FakeKind): Set<string> => {
    switch (kind) {
      case 'audio':
        return caches.audio;
      case 'json':
        return caches.json;
      case 'video':
        return caches.video;
      default:
        return caches.textures;
    }
  };

  const loader = {
    on(event: string, listener: Listener) {
      const set = listeners.get(event) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(event, set);
      return loader;
    },
    off(event: string, listener: Listener) {
      listeners.get(event)?.delete(listener);
      return loader;
    },
    image(key: string, url: string) {
      queued.push({ kind: 'image', key, url });
      return loader;
    },
    audio(key: string, url: string) {
      queued.push({ kind: 'audio', key, url });
      return loader;
    },
    json(key: string, url: string) {
      queued.push({ kind: 'json', key, url });
      return loader;
    },
    video(key: string, url: string) {
      queued.push({ kind: 'video', key, url });
      return loader;
    },
    isLoading: (): boolean => false,
    start() {
      const batch = batchCount;
      batchCount += 1;
      const failing = failuresPerBatch[batch] ?? new Set<string>();
      const files = queued;
      queued = [];
      for (const file of files) {
        if (failing.has(file.key)) {
          loadLog.push({ batch, key: file.key, ok: false });
          emit(FILE_LOAD_ERROR, { key: file.key });
          continue;
        }
        cacheOf(file.kind).add(file.key);
        everLoaded.add(file.key);
        if (file.kind === 'image') anims.set(`anim:${file.key}`, file.key);
        loadLog.push({ batch, key: file.key, ok: true });
        emit(FILE_COMPLETE, file.key, file.kind, { key: file.key });
      }
      emit(COMPLETE);
      return loader;
    },
  };

  const host = {
    load: loader,
    textures: {
      exists: (key: string): boolean => caches.textures.has(key),
      remove: (key: string): void => {
        caches.textures.delete(key);
      },
    },
    cache: {
      audio: {
        exists: (key: string): boolean => caches.audio.has(key),
        remove: (key: string): void => {
          caches.audio.delete(key);
        },
      },
      json: {
        exists: (key: string): boolean => caches.json.has(key),
        remove: (key: string): void => {
          caches.json.delete(key);
        },
      },
      video: {
        exists: (key: string): boolean => caches.video.has(key),
        remove: (key: string): void => {
          caches.video.delete(key);
        },
      },
    },
    anims: {
      getAnimsFromTexture: (textureKey: string): string[] =>
        [...anims.entries()].filter(([, texture]) => texture === textureKey).map(([animKey]) => animKey),
      remove: (animKey: string): void => {
        anims.delete(animKey);
      },
    },
  };

  return {
    host,
    everLoaded,
    loadLog,
    /** 设定第 index 次（从 0 起）`loader.start()` 时失败的 key。 */
    failBatch(index: number, keys: readonly string[]): void {
      failuresPerBatch[index] = new Set(keys);
    },
    cacheKeys(): string[] {
      return [...caches.textures, ...caches.audio, ...caches.json, ...caches.video].sort();
    },
    animKeys(): string[] {
      return [...anims.keys()].sort();
    },
    /** 引用了已不在 textures cache 里纹理的悬空动画（回滚/释放后必须为空）。 */
    danglingAnims(): string[] {
      return [...anims.entries()]
        .filter(([, texture]) => !caches.textures.has(texture))
        .map(([animKey]) => animKey)
        .sort();
    },
  };
}

type AttachScene = Parameters<AssetService['attach']>[0];

function makeServiceWithFakeHost() {
  const fake = makeFakeHost();
  const service = new AssetService();
  service.attach(fake.host as unknown as AttachScene);
  return { fake, service };
}

describe('AssetService · 必填失败回滚本批新增资源（P1-6）', () => {
  it('同批其余成功、一个必填失败：cache/anims 回滚到加载前且账本为空；重试成功后切无关场景释放一致', async () => {
    const { fake, service } = makeServiceWithFakeHost();
    const titleAssets = collectAssets(['title']);
    const titleKeys = titleAssets.map((asset) => asset.key);
    expect(titleKeys).toContain('img.title.bg');
    expect(titleKeys).toContain('img.title.logo');
    expect(titleKeys.length).toBeGreaterThan(10);

    // 第 1 次：必填 img.title.bg 失败；同批 img.title.logo（必填）与其余资源均成功落 cache。
    fake.failBatch(0, ['img.title.bg']);
    await expect(service.ensure(['title'])).rejects.toThrow(/img\.title\.bg/);
    expect(fake.everLoaded.has('img.title.logo')).toBe(true);
    expect(fake.everLoaded.has('img.title.bg')).toBe(false);
    expect(fake.cacheKeys()).toEqual([]);
    expect(fake.animKeys()).toEqual([]);
    expect(fake.danglingAnims()).toEqual([]);
    expect(service.loadedBundleIds()).toEqual([]);
    expect(service.loadedAssetKeys()).toEqual([]);
    expect(service.state.value.phase).toBe('error');
    expect(service.state.value.error).toContain('img.title.bg');
    expect(service.isReady(['title'])).toBe(false);

    // 第 2 次（重试）：全部成功。
    await service.ensure(['title']);
    expect(service.state.value.phase).toBe('ready');
    expect(service.state.value.error).toBeNull();
    expect([...service.loadedBundleIds()].sort()).toEqual(['core', 'title', 'ui']);
    expect(fake.cacheKeys()).toEqual([...titleKeys].sort());
    expect([...service.loadedAssetKeys()].sort()).toEqual(fake.cacheKeys());
    expect(fake.danglingAnims()).toEqual([]);
    expect(service.isReady(['title'])).toBe(true);

    // 切到无关场景：只释放 title（core/ui 常驻保留），cache 与账本保持一致。
    const plan = await service.releaseExcept(['ch.00']);
    expect(plan.bundles).toEqual(['title']);
    expect(plan.assets.map((asset) => asset.key).sort()).toEqual([
      'audio.bgm.title',
      'img.title.bg',
      'img.title.dream',
      'img.title.layers',
      'img.title.logo',
    ]);
    expect([...service.loadedBundleIds()].sort()).toEqual(['core', 'ui']);
    const coreAssets = collectAssets(['core']);
    const coreKeys = coreAssets.map((asset) => asset.key).sort();
    expect(fake.cacheKeys()).toEqual(coreKeys);
    expect([...service.loadedAssetKeys()].sort()).toEqual(fake.cacheKeys());
    expect(fake.cacheKeys().some((key) => key.startsWith('img.title.') || key === 'audio.bgm.title')).toBe(false);
    expect(fake.animKeys()).toEqual(
      coreAssets
        .filter((asset) => asset.kind === 'image')
        .map((asset) => `anim:${asset.key}`)
        .sort(),
    );
    expect(fake.danglingAnims()).toEqual([]);
  });

  it('仅可选资源失败不阻断：其余资源入账，loadedAssetKeys 与 cache 一致', async () => {
    const { fake, service } = makeServiceWithFakeHost();
    fake.failBatch(0, ['img.title.dream']); // required: false
    await service.ensure(['title']);
    expect(service.state.value.phase).toBe('ready');
    expect(fake.everLoaded.has('img.title.dream')).toBe(false);
    expect([...service.loadedBundleIds()].sort()).toEqual(['core', 'title', 'ui']);
    const expectedKeys = collectAssets(['title'])
      .filter((asset) => asset.key !== 'img.title.dream')
      .map((asset) => asset.key)
      .sort();
    expect(fake.cacheKeys()).toEqual(expectedKeys);
    expect([...service.loadedAssetKeys()].sort()).toEqual(fake.cacheKeys());
    expect(fake.danglingAnims()).toEqual([]);
  });

  it('后续批次必填失败只回滚本批新增：批前已加载的 bundle 与 cache 不受影响', async () => {
    const { fake, service } = makeServiceWithFakeHost();

    // 批前先加载序章（ch.00）：core/ui/ch.00 入账。
    await service.ensure(['ch.00']);
    const baselineBundles = [...service.loadedBundleIds()].sort();
    const baselineCache = fake.cacheKeys();
    const baselineAnims = fake.animKeys();
    expect(baselineBundles).toEqual(['ch.00', 'core', 'ui']);
    expect(baselineCache).toContain('img.ch00.bg');

    // 第二批 cutscene.prologue：5 项成功（含 4 张必填图），仅必填 img.prologue.war 失败。
    fake.failBatch(1, ['img.prologue.war']);
    await expect(service.ensure(['cutscene.prologue'])).rejects.toThrow(/img\.prologue\.war/);
    expect(fake.everLoaded.has('img.prologue.sky')).toBe(true);
    expect(fake.everLoaded.has('audio.bgm.prologue')).toBe(true); // 同批可选资源曾成功落 cache
    expect(fake.cacheKeys()).toEqual(baselineCache);
    expect(fake.animKeys()).toEqual(baselineAnims);
    expect([...service.loadedBundleIds()].sort()).toEqual(baselineBundles);
    expect([...service.loadedAssetKeys()].sort()).toEqual(fake.cacheKeys());
    expect(fake.danglingAnims()).toEqual([]);
    expect(service.loadedAssetKeys()).not.toContain('img.prologue.sky');
    expect(service.loadedAssetKeys()).not.toContain('audio.bgm.prologue');

    // 重试成功后再切回 ch.00：prologue 释放干净，ch.00 + 常驻 core 完整保留。
    await service.ensure(['cutscene.prologue']);
    expect(fake.cacheKeys()).toContain('img.prologue.sky');
    await service.releaseExcept(['ch.00']);
    expect(fake.cacheKeys()).toEqual(baselineCache);
    expect(fake.cacheKeys().some((key) => key.startsWith('img.prologue.') || key === 'audio.bgm.prologue')).toBe(false);
    expect([...service.loadedBundleIds()].sort()).toEqual(baselineBundles);
    expect([...service.loadedAssetKeys()].sort()).toEqual(fake.cacheKeys());
    expect(fake.animKeys()).toEqual(baselineAnims);
    expect(fake.danglingAnims()).toEqual([]);
  });
});
