import { describe, expect, it } from 'vitest';
import { BUNDLES, collectAssets, expandBundleIds } from '../src/assets/bundles';
import { CONTENT_SCENE_KEYS, SCENE_KEYS } from '../src/app/scene-keys';
import { MODULES } from '../src/app/modules';
import { STAGE_CATALOG } from '../src/dev/stage-catalog';
import { CHECKPOINTS, continueDestination } from '../src/app/progress';
import {
  BGM_TRACKS,
  SCENE_BGM,
  SCENE_HOLD,
  SCENE_SILENT,
  bindingTrackId,
  bgmVolume,
  missingSceneBindings,
  resolveSceneTrack,
  sceneTrack,
  withSceneBinding,
  type BgmId,
  type SceneBinding,
  type SceneBindingOverrides,
} from '../src/audio/bgm-tracks';
import { planBgmTransition, type BgmPlaybackState } from '../src/audio/bgm-plan';

const assetKeys = new Set(
  Object.values(BUNDLES).flatMap((bundle) => bundle.assets.map((asset) => asset.key)),
);

function playing(id: BgmId | null): BgmPlaybackState {
  return { currentId: id, hasInstance: id !== null, playing: id !== null, paused: false };
}

function paused(id: BgmId): BgmPlaybackState {
  return { currentId: id, hasInstance: true, playing: false, paused: true };
}

describe('BGM 场景绑定表', () => {
  it('CONTENT_SCENE_KEYS 里每个场景都有显式绑定（漏登记直接红）', () => {
    expect(missingSceneBindings()).toEqual([]);
    // 表里也不能有内容场景之外的残留 key。
    expect(Object.keys(SCENE_BGM).sort()).toEqual([...CONTENT_SCENE_KEYS].sort());
    for (const key of CONTENT_SCENE_KEYS) {
      const binding = resolveSceneTrack(key);
      expect(binding).toBeDefined();
      expect(['track', 'silence', 'hold']).toContain(binding?.kind);
    }
  });

  it('没有「没登记 → 静默沿用」：未知场景才返回 undefined', () => {
    for (const key of CONTENT_SCENE_KEYS) {
      expect(resolveSceneTrack(key)).toBeDefined();
    }
    expect(resolveSceneTrack(SCENE_KEYS.boot)).toBeUndefined();
    expect(resolveSceneTrack(SCENE_KEYS.loader)).toBeUndefined();
    expect(resolveSceneTrack('scene.nope')).toBeUndefined();
  });

  it('各场景的三态与曲目都写死了，不再依赖隐式沿用', () => {
    expect(resolveSceneTrack(SCENE_KEYS.title)).toEqual(sceneTrack('title'));
    expect(resolveSceneTrack(SCENE_KEYS.prologue)).toEqual(sceneTrack('prologue'));
    expect(resolveSceneTrack(SCENE_KEYS.placeholder)).toEqual(SCENE_SILENT);
    expect(resolveSceneTrack(SCENE_KEYS.ch01Opening)).toEqual(SCENE_HOLD);
    expect(resolveSceneTrack(SCENE_KEYS.ch01Dorm)).toEqual(sceneTrack('ch01Dorm'));
    expect(resolveSceneTrack(SCENE_KEYS.ch01Kitchen)).toEqual(sceneTrack('ch01Kitchen'));
    // 慈宁宫是露天宫苑：绑《梁上君子 · 变调》（2026-12-19 定稿候选 B），追击仍由场景内 cue 切。
    expect(resolveSceneTrack(SCENE_KEYS.ch01Cining)).toEqual(sceneTrack('ch01Outdoor'));
    expect(resolveSceneTrack(SCENE_KEYS.ch01Palace)).toEqual(sceneTrack('ch01Palace'));
    expect(resolveSceneTrack(SCENE_KEYS.battleCh01)).toEqual(sceneTrack('ch01Battle'));
    expect(resolveSceneTrack(SCENE_KEYS.cgStage)).toEqual(SCENE_HOLD);
    expect(resolveSceneTrack(SCENE_KEYS.battleSandbox)).toEqual(SCENE_HOLD);
  });

  it('绑定里出现的每个 id 都有曲目定义', () => {
    for (const binding of Object.values(SCENE_BGM)) {
      expect(binding).toBeDefined();
      if (binding?.kind !== 'track') continue;
      expect(BGM_TRACKS[binding.id].key).toBeTruthy();
    }
  });

  it('曲目 key 唯一，且都在 bundles 里登记过', () => {
    const ids = Object.keys(BGM_TRACKS) as BgmId[];
    const keys = ids.map((id) => BGM_TRACKS[id].key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(assetKeys.has(key)).toBe(true);
  });

  it('真实模块绑定的曲子必须在该场景的 requires 闭包里（表里有、场景没加载 = 静音 bug）', () => {
    for (const module of Object.values(MODULES)) {
      const binding = resolveSceneTrack(module.sceneKey);
      if (binding?.kind !== 'track') continue;
      const keys = collectAssets(module.requires).map((asset) => asset.key);
      expect(keys, `${module.id} 缺少 ${binding.id} 的音频`).toContain(
        BGM_TRACKS[binding.id].key,
      );
    }
  });

  it('舞台预览的 requires 也必须带上它绑定的曲子', () => {
    for (const stage of STAGE_CATALOG) {
      if (stage.status !== 'ready' || stage.kind === 'cg') continue;
      const binding = resolveSceneTrack(stage.sceneKey);
      if (binding?.kind !== 'track') continue;
      const keys = collectAssets(stage.requires).map((asset) => asset.key);
      expect(keys, `${stage.id} 缺少 ${binding.id} 的音频`).toContain(
        BGM_TRACKS[binding.id].key,
      );
    }
  });

  it('淡入淡出时长在可感知但不拖沓的区间内', () => {
    for (const track of Object.values(BGM_TRACKS)) {
      expect(track.fadeInMs).toBeGreaterThanOrEqual(80);
      expect(track.fadeOutMs).toBeGreaterThanOrEqual(80);
      expect(track.fadeInMs).toBeLessThanOrEqual(3000);
      expect(track.fadeOutMs).toBeLessThanOrEqual(3000);
    }
  });
});

describe('运行时改绑（resolveSceneTrack + overrides）', () => {
  it('改绑优先于默认表，且只影响被改的场景', () => {
    const overrides = withSceneBinding({}, SCENE_KEYS.ch01Dorm, sceneTrack('ch01Crisis'));
    expect(resolveSceneTrack(SCENE_KEYS.ch01Dorm, overrides)).toEqual(sceneTrack('ch01Crisis'));
    // 其它场景仍走默认表。
    expect(resolveSceneTrack(SCENE_KEYS.ch01Palace, overrides)).toEqual(sceneTrack('ch01Palace'));
    expect(resolveSceneTrack(SCENE_KEYS.ch01Kitchen, overrides)).toEqual(sceneTrack('ch01Kitchen'));
  });

  it('改绑跨场景持续生效，`null` 显式改回默认值', () => {
    const overrides: SceneBindingOverrides = withSceneBinding(
      {},
      SCENE_KEYS.ch01Dorm,
      sceneTrack('ch01Dream'),
    );
    // 模拟「进别的场景再回来」：解析函数每次都会读到同一份 override。
    expect(bindingTrackId(resolveSceneTrack(SCENE_KEYS.ch01Dorm, overrides))).toBe('ch01Dream');
    expect(bindingTrackId(resolveSceneTrack(SCENE_KEYS.battleCh01, overrides))).toBe('ch01Battle');

    const restored = withSceneBinding(overrides, SCENE_KEYS.ch01Dorm, null);
    expect(resolveSceneTrack(SCENE_KEYS.ch01Dorm, restored)).toEqual(sceneTrack('ch01Dorm'));
  });

  it('改绑不修改入参（纯函数）', () => {
    const empty: SceneBindingOverrides = {};
    const next = withSceneBinding(empty, SCENE_KEYS.title, SCENE_SILENT);
    expect(empty).toEqual({});
    expect(next).not.toBe(empty);
  });

  it('改绑可以写成静音 / 沿用三态中的任意一种', () => {
    const silent = withSceneBinding({}, SCENE_KEYS.ch01Kitchen, SCENE_SILENT);
    expect(resolveSceneTrack(SCENE_KEYS.ch01Kitchen, silent)).toEqual(SCENE_SILENT);
    const held = withSceneBinding({}, SCENE_KEYS.ch01Kitchen, SCENE_HOLD);
    expect(resolveSceneTrack(SCENE_KEYS.ch01Kitchen, held)).toEqual(SCENE_HOLD);
  });
});

describe('续播判定（planBgmTransition）', () => {
  it('场景入场：同曲也从头 start（用户 2026-11-22 口径）', () => {
    expect(
      planBgmTransition(playing('ch01Battle'), sceneTrack('ch01Battle'), { restart: true }),
    ).toEqual({ type: 'start', id: 'ch01Battle' });
    expect(
      planBgmTransition(paused('ch01Battle'), sceneTrack('ch01Battle'), { restart: true }),
    ).toEqual({ type: 'start', id: 'ch01Battle' });
  });

  it('场景内 cue/改绑同曲：continue，不无故重播', () => {
    const action = planBgmTransition(playing('ch01Dream'), sceneTrack('ch01Dream'));
    expect(action).toEqual({ type: 'continue' });
  });

  it('同一首但被暂停（切后台 pauseAll）：resume 同一个实例，不重新起播', () => {
    expect(planBgmTransition(paused('ch01Dream'), sceneTrack('ch01Dream'))).toEqual({
      type: 'resume',
    });
  });

  it('同一首但实例已经没了：才允许 start', () => {
    const lost: BgmPlaybackState = {
      currentId: 'ch01Dream',
      hasInstance: false,
      playing: false,
      paused: false,
    };
    expect(planBgmTransition(lost, sceneTrack('ch01Dream'))).toEqual({
      type: 'start',
      id: 'ch01Dream',
    });
  });

  it('不同首：交叉淡化（start 新曲）', () => {
    expect(planBgmTransition(playing('title'), sceneTrack('ch01Dorm'))).toEqual({
      type: 'start',
      id: 'ch01Dorm',
    });
    expect(planBgmTransition(playing(null), sceneTrack('ch01Dorm'))).toEqual({
      type: 'start',
      id: 'ch01Dorm',
    });
  });

  it('显式沿用 / 未登记场景：hold，不打断当前曲目', () => {
    expect(planBgmTransition(playing('title'), SCENE_HOLD)).toEqual({ type: 'hold' });
    expect(planBgmTransition(playing('title'), undefined)).toEqual({ type: 'hold' });
  });

  it('静音：淡出（stop 幂等）', () => {
    expect(planBgmTransition(playing('title'), SCENE_SILENT)).toEqual({ type: 'silence' });
    expect(planBgmTransition(playing(null), SCENE_SILENT)).toEqual({ type: 'silence' });
  });

  it('改绑后跨场景：同曲判定跟着改绑走', () => {
    // 场景绑《清除协议》，但运行时改成了《危机来临》→ 必须换曲。
    const overrides = withSceneBinding({}, SCENE_KEYS.ch01Kitchen, sceneTrack('ch01Crisis'));
    const binding = resolveSceneTrack(SCENE_KEYS.ch01Kitchen, overrides);
    expect(planBgmTransition(playing('ch01Dream'), binding)).toEqual({
      type: 'start',
      id: 'ch01Crisis',
    });
    // 改绑到与当前同一首 → 续播。
    const same = withSceneBinding({}, SCENE_KEYS.ch01Kitchen, sceneTrack('ch01Dream'));
    expect(planBgmTransition(playing('ch01Dream'), resolveSceneTrack(SCENE_KEYS.ch01Kitchen, same))).toEqual(
      { type: 'continue' },
    );
  });
});

describe('「继续游戏」检查点 → BGM（防回归）', () => {
  /** 检查点 → 模块 → 场景 key → 解析出的曲目。 */
  const expected: Record<(typeof CHECKPOINTS)[number], BgmId> = {
    'dorm.explore': 'ch01Dorm',
    'dorm.palace': 'ch01Palace',
    'dorm.after': 'ch01Dorm',
    'ch01.complete': 'ch01Dorm',
    'kitchen.explore': 'ch01Kitchen',
    // 旧档 `kitchen.done` 的继续目的地改为慈宁宫（ch01Cining），绑宫苑变奏曲
    // 《梁上君子 · 变调》（sceneTrack('ch01Outdoor')）。
    'kitchen.done': 'ch01Outdoor',
    'cining.explore': 'ch01Outdoor',
    'kunning.explore': 'ch01Outdoor',
    'kunning.done': 'ch01Outdoor',
    'yangxin.explore': 'ch01Outdoor',
    'yangxin.after': 'ch01Dorm',
    'yangxin.done': 'ch01Dorm',
  };

  it('每个检查点都有明确的曲目，标题曲绝不会被带进去', () => {
    for (const checkpoint of CHECKPOINTS) {
      const destination = continueDestination(checkpoint);
      const module = MODULES[destination.module];
      const binding = resolveSceneTrack(module.sceneKey);
      expect(binding).toBeDefined();
      expect(binding?.kind).toBe('track');
      expect(bindingTrackId(binding)).toBe(expected[checkpoint]);
      expect(bindingTrackId(binding)).not.toBe('title');
    }
  });

  it('从标题进入任一检查点：都会切曲（不是 hold / 静音）', () => {
    const fromTitle = playing('title');
    for (const checkpoint of CHECKPOINTS) {
      const destination = continueDestination(checkpoint);
      const binding: SceneBinding | undefined = resolveSceneTrack(
        MODULES[destination.module].sceneKey,
      );
      const action = planBgmTransition(fromTitle, binding);
      expect(action.type).toBe('start');
      if (action.type === 'start') {
        expect(action.id).toBe(expected[checkpoint]);
        expect(action.id).not.toBe('title');
      }
    }
  });
});

describe('bgmVolume', () => {
  it('静音时恒为 0', () => {
    expect(bgmVolume(true, 0.6)).toBe(0);
    expect(bgmVolume(true, 1)).toBe(0);
  });

  it('跟随设置里的音乐音量', () => {
    expect(bgmVolume(false, 0.6)).toBeCloseTo(0.6);
    expect(bgmVolume(false, 0.25)).toBeCloseTo(0.25);
  });

  it('钳制到 0–1，NaN 当 0', () => {
    expect(bgmVolume(false, 2)).toBe(1);
    expect(bgmVolume(false, -1)).toBe(0);
    expect(bgmVolume(false, Number.NaN)).toBe(0);
  });
});

describe('养心殿 · 探索、现形与抽离', () => {
  it('宫苑探索与精英战分开绑定，地图和战斗均加载自己的剧情音频', () => {
    expect(resolveSceneTrack(SCENE_KEYS.ch01Yangxin)).toEqual(sceneTrack('ch01Outdoor'));
    const map = collectAssets(MODULES.ch01Yangxin.requires).map((asset) => asset.key);
    const battle = collectAssets(MODULES.battleYangxin.requires).map((asset) => asset.key);
    expect(map).toEqual(expect.arrayContaining([
      BGM_TRACKS.ch01Palace.key, BGM_TRACKS.ch01EliteChu.key,
      'audio.sfx.yangxin_parry', 'audio.sfx.yangxin_shatter',
    ]));
    expect(battle).toEqual(expect.arrayContaining([
      BGM_TRACKS.ch01EliteChu.key, 'audio.sfx.yangxin_saw', 'audio.sfx.yangxin_extract',
    ]));
  });
});

describe('御膳房追击曲（2026-11-29）', () => {
  it('追击曲登记在 BGM_TRACKS，且 key 在御膳房场景的 requires 闭包里', () => {
    const track = BGM_TRACKS.ch01KitchenChase;
    expect(track.key).toBe('audio.bgm.ch01_kitchen_chase');
    const scope = expandBundleIds(MODULES.ch01Kitchen.requires);
    const keys = new Set(
      scope.flatMap((bundleId) => BUNDLES[bundleId].assets.map((asset) => asset.key)),
    );
    expect(keys.has(track.key)).toBe(true);
    // 潜行曲也还在同一个闭包里（切回时不能没声音）。
    expect(keys.has(BGM_TRACKS.ch01Kitchen.key)).toBe(true);
  });

  it('场景绑定仍然只有潜行曲（追击曲是场景内 cue，不是绑定）', () => {
    expect(resolveSceneTrack(SCENE_KEYS.ch01Kitchen)).toEqual(sceneTrack('ch01Kitchen'));
  });

  it('追击曲也在 battleKitchen 的 requires 闭包里（被追击进入战斗要放它）', () => {
    // 2026-12-12 邮件 uid=257：从御膳房被追上/主动打「!」进战斗时，战斗曲就是这首。
    // 闭包里没有它 → `BgmManager.play` 只 console.warn 然后静音，实机听起来像「战斗没音乐」。
    const track = BGM_TRACKS.ch01KitchenChase;
    const scope = expandBundleIds(MODULES.battleKitchen.requires);
    const keys = new Set(
      scope.flatMap((bundleId) => BUNDLES[bundleId].assets.map((asset) => asset.key)),
    );
    expect(keys.has(track.key)).toBe(true);
  });

  it('追击曲只登记在 ch01.chase 一个包里（搬出 ch01.stealth 后不许留副本）', () => {
    const key = BGM_TRACKS.ch01KitchenChase.key;
    const owners = Object.values(BUNDLES).filter((bundle) =>
      bundle.assets.some((asset) => asset.key === key),
    );
    expect(owners.map((bundle) => bundle.id)).toEqual(['ch01.chase']);
  });
});

describe('战斗失败曲《驱逐》（2026-12-12 邮件 uid=257）', () => {
  it('曲目登记在 BGM_TRACKS，资源在 battle.common', () => {
    const track = BGM_TRACKS.ch01Defeat;
    expect(track.key).toBe('audio.bgm.ch01_defeat');
    expect(track.label).toContain('驱逐');
    const keys = BUNDLES['battle.common'].assets.map((asset) => asset.key);
    expect(keys).toContain(track.key);
  });

  it('不是场景绑定：battle-ch01 仍然绑《刺王杀驾》', () => {
    expect(resolveSceneTrack(SCENE_KEYS.battleCh01)).toEqual(sceneTrack('ch01Battle'));
  });
});

describe('宫苑室外探索曲《梁上君子 · 变调》（2026-12-19，定稿候选 B）', () => {
  it('曲目登记在 BGM_TRACKS，且是慈宁宫与后续室外地图的绑定曲', () => {
    const track = BGM_TRACKS.ch01Outdoor;
    expect(track.key).toBe('audio.bgm.ch01_outdoor');
    expect(track.label).toContain('梁上君子 · 变调');
    expect(resolveSceneTrack(SCENE_KEYS.ch01Cining)).toEqual(sceneTrack('ch01Outdoor'));
  });

  it('资源只登记在 ch01.outdoor 一个包里', () => {
    const key = BGM_TRACKS.ch01Outdoor.key;
    const owners = Object.values(BUNDLES).filter((bundle) =>
      bundle.assets.some((asset) => asset.key === key),
    );
    expect(owners.map((bundle) => bundle.id)).toEqual(['ch01.outdoor']);
    expect(owners[0]!.assets[0]!.url).toBe('assets/audio/bgm/ch01_outdoor.mp3');
  });

  it('ch01Cining 的 requires 闭包含新曲；ch01Kitchen 不背这个包', () => {
    const ciningKeys = new Set(
      expandBundleIds(MODULES.ch01Cining.requires).flatMap((id) =>
        BUNDLES[id].assets.map((asset) => asset.key),
      ),
    );
    expect(ciningKeys.has(BGM_TRACKS.ch01Outdoor.key)).toBe(true);
    const kitchenScope = expandBundleIds(MODULES.ch01Kitchen.requires);
    expect(kitchenScope).not.toContain('ch01.outdoor');
  });

  it('御膳房仍绑《梁上君子》，不被宫苑变奏曲改掉', () => {
    expect(resolveSceneTrack(SCENE_KEYS.ch01Kitchen)).toEqual(sceneTrack('ch01Kitchen'));
  });
});
