import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/app/director', () => ({
  enterModule: vi.fn(),
  isSceneTransitioning: vi.fn(() => false),
}));

import { enterModule } from '../src/app/director';
import { createSaveData } from '../src/app/save/schema';
import { restoreSaveFromScene } from '../src/app/save/load';
import { RUN_STORAGE_KEY } from '../src/app/run-store';
import { newCiningSnapshot } from '../src/app/cining-state';
import { previewRun } from '../src/rpg/run-state';
import { isTouchUi, resetInputModeCache } from '../src/app/input-mode';
import { buildKitchenEncounter } from '../src/battle/data/kitchen-encounter';
import { CH01_KITCHEN_BATTLE } from '../src/battle/data/ch01-kitchen';
import { KITCHEN_ENEMY_TEMPLATES } from '../src/battle/data/kitchen-battle';

/** 2026-12-24 第三轮全量审查与优化的回归护栏。 */
describe('第三轮优化 · 正确性', () => {
  it('buildKitchenEncounter：未知 kind 回退到残影，不死崩且 id 不重复', () => {
    const setup = buildKitchenEncounter({ chasers: 2, kinds: ['shade'] as never });
    const all = [...setup.enemies, ...(setup.reserve ?? [])];
    expect(all.length).toBeGreaterThan(0);
    // 第一只（来源 kind 未知）回退到残影；后续按既有规则补帮厨/残影，不能抛 TypeError。
    expect(setup.enemies[0]?.codexId).toBe('shade-phantom');
    expect(new Set(all.map((enemy) => enemy.id)).size).toBe(all.length);
  });

  it('静态御膳房编成与模板字段逐项一致（公共映射不漏字段）', () => {
    const template = KITCHEN_ENEMY_TEMPLATES.cook;
    expect(CH01_KITCHEN_BATTLE.enemies[0]).toMatchObject({
      id: 'cook-phantom-a',
      codexId: template.type,
      name: template.name,
      hp: template.hp,
      atk: template.atk,
      spd: template.spd,
      crit: template.crit,
      level: template.level,
      art: template.art,
      behavior: template.behavior,
    });
  });

  it('isTouchUi 缓存会在 (pointer: coarse) 变化时失效', () => {
    const listeners: Array<() => void> = [];
    let coarse = false;
    vi.stubGlobal('window', {
      navigator: { userAgent: 'Mozilla/5.0 (Macintosh)', maxTouchPoints: 0 },
      matchMedia: () => ({
        get matches() { return coarse; },
        addEventListener: (_event: string, listener: () => void) => listeners.push(listener),
      }),
    });
    resetInputModeCache();
    expect(isTouchUi()).toBe(false);
    coarse = true;
    for (const listener of listeners) listener();
    expect(isTouchUi()).toBe(true);
    resetInputModeCache();
    vi.unstubAllGlobals();
  });
});

describe('第三轮优化 · 同场景读档失败回滚', () => {
  const memory = new Map<string, string>();
  const localStorageStub = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
  };

  beforeEach(() => {
    memory.clear();
    vi.stubGlobal('localStorage', localStorageStub);
    vi.mocked(enterModule).mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('同场景 restart 同步抛错时把周目与游玩时钟逐字节还原', async () => {
    memory.set(RUN_STORAGE_KEY, '{"version":1,"original":true}');
    memory.set('avm.playTime.v1', '{"playTimeMs":1234}');
    const base = previewRun();
    const save = createSaveData({
      slot: 1,
      module: 'ch01Kitchen',
      objective: '测试读档',
      bgmId: null,
      dorm: { talkedZheng: false, phoneFound: false },
      player: { x: 120, y: 140, facing: 'down' },
      run: { ...base, maps: { cining: newCiningSnapshot() } },
      now: 1_763_000_000_000,
    });
    const scene = {
      scene: {
        key: 'ch01-kitchen',
        start: vi.fn(),
        restart: vi.fn(() => { throw new Error('restart failed'); }),
      },
      events: { once: vi.fn() },
    };
    await expect(restoreSaveFromScene(scene as never, save)).rejects.toThrow('restart failed');
    expect(memory.get(RUN_STORAGE_KEY)).toBe('{"version":1,"original":true}');
    expect(memory.get('avm.playTime.v1')).toBe('{"playTimeMs":1234}');
  });
});

describe('第三轮优化 · 源码接线护栏', () => {
  const read = (path: string): string => readFileSync(path, 'utf8');

  it('寝室/金殿键盘推进有长按重复门与 Compose 模态门', () => {
    const dorm = read('src/scenes/ch01-dorm-scene.ts');
    const palace = read('src/scenes/ch01-palace-scene.ts');
    const dormAdvance = dorm.slice(dorm.indexOf('private onAdvanceKey'), dorm.indexOf('private onScenePointerDown'));
    expect(dormAdvance).toContain('if (event.repeat) return;');
    expect(dormAdvance).toContain('this.mvvm.modal.top !== null || this.exitModal?.open === true');
    expect(dorm).toMatch(/private advanceDialogue\(\): void \{[\s\S]*?this\.mvvm\.modal\.top !== null \|\| this\.exitModal\?\.open === true/);
    const palaceKey = palace.slice(palace.indexOf('private onAdvanceKey'), palace.indexOf('private onPointerDown'));
    expect(palaceKey).toContain('if (event.repeat) return;');
    expect(palaceKey).toContain('this.mvvm.modal.top !== null');
    expect(palace).toMatch(/private advance\(\): void \{[\s\S]*?if \(this\.mvvm\.modal\.top !== null\) return;/);
  });

  it('发布版不静态拖入预览专用场景：stage-runner 按需动态注册', () => {
    const main = read('src/main.ts');
    expect(main).not.toMatch(/^import\s+\{[^}]*CgStageScene/m);
    expect(main).not.toMatch(/^import\s+\{[^}]*BattleSandboxScene/m);
    const runner = read('src/dev/stage-runner.ts');
    expect(runner).toContain("import('../scenes/cg-stage-scene')");
    expect(runner).toContain("import('../scenes/battle-sandbox-scene')");
    expect(runner).toContain('game.scene.add(SCENE_KEYS.cgStage, CgStageScene, false)');
  });

  it('御膳房警觉条/追兵提示与视野/任务视图按签名缓存', () => {
    const kitchen = read('src/scenes/ch01-kitchen-scene.ts');
    const cining = `${read('src/scenes/ch01-cining-scene.ts')}\n${read('src/explore/explore-scene.ts')}`;
    const alertBar = read('src/ui/explore-alert-bar.ts');
    expect(alertBar).toContain('graphics.visible && key === this.key');
    expect(kitchen).toContain('bar.sync({');
    expect(kitchen).toContain('if (key === this.chaseHintsKey) return;');
    expect(kitchen).toContain('this.visionMemoExplored === this.explored.size');
    expect(cining).toContain('this.visionMemoExplored === this.explored.size');
    expect(kitchen).toContain('if (key === this.questViewsKey) return this.questViewsCache;');
  });

  it('标题测试入口动态 import 有单飞闩与场景令牌；CG/背景缺图状态可恢复', () => {
    const title = read('src/scenes/title-scene.ts');
    expect(title).toContain('if (this.stageListOpening || this.stageListModal?.open === true) return;');
    expect(title).toContain('token !== this.stageListToken || !this.scene.isActive()');
    const cg = read('src/ui/cg-overlay.ts');
    expect(cg).toContain('if (this.image) this.hide();');
    const cinematic = read('src/ui/cinematic.ts');
    expect(cinematic.indexOf('!this.scene.textures.exists(key)')).toBeLessThan(cinematic.indexOf('this.currentKey = key;', cinematic.indexOf('show(key: string')));
  });

  it('剧情选项一次性闸 / 黑场 rig 可复用 / HUD 逐帧写入缓存 / toast 卸载清理', () => {
    const choice = read('src/ui/story-choice.ts');
    expect(choice).toContain('let picked = false;');
    expect(choice).toContain('if (picked) return;');
    const dark = read('src/ui/dark-pressure.ts');
    expect(dark).toContain('if (this.objects.length === 0) this.buildLayers();');
    expect(dark).toContain('private disposeTimer');
    const hud = read('src/ui/hud-kit.ts');
    expect(hud).toContain('if (visible === lastVisible) return;');
    expect(hud).toContain('if (alpha === lastAlpha) return;');
    const reading = read('src/ui/dialogue-reading.ts');
    expect(reading).toContain('if (next !== lastShade)');
    const stageHud = read('src/dev/stage-hud.ts');
    const unmount = stageHud.slice(stageHud.indexOf('export function unmountStageHud'));
    expect(unmount).toContain('toast?.remove();');
    expect(unmount).toContain('window.clearTimeout(toastTimer);');
  });
});
