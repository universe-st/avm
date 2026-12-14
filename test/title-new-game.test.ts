import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CHECKPOINT_LABELS,
  PROGRESS_KEY,
  loadProgress,
  serializeProgress,
  type ProgressV1,
} from '../src/app/progress';
import {
  NEW_GAME_CONFIRM_COPY,
  newGameConfirmBody,
  newGameNeedsConfirm,
  startNewGame,
  titleMenuLayout,
} from '../src/app/title-menu';
import { RUN_STORAGE_KEY, loadRunState, serializeRunState } from '../src/app/run-store';
import { starterRun, type RunStateV1 } from '../src/rpg/run-state';

/**
 * A03 · 标题页「继续游戏 / 新的游戏」契约。
 *
 * 两层护栏：
 * 1. 纯函数（布局 / 确认闸 / 新游戏落盘）的 Node 单测；
 * 2. `title-scene.ts` 的源码护栏：确认卡取消路径不 reset、确认后才进 prologue、
 *    预览由 `startNewGame()` 的 `preview` 选项挡住写盘。
 */

const PROGRESS: ProgressV1 = {
  version: 1,
  chapter: 'ch01',
  checkpoint: 'kitchen.explore',
  updatedAt: 1_767_000_000_000,
};

interface MemoryStorage {
  readonly data: Record<string, string>;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

function leveledRun(): RunStateV1 {
  const base = starterRun();
  return {
    ...base,
    party: base.party.map((member) => ({ ...member, level: 5, exp: 120, hp: 40 })),
    inventory: { phone: 1, spicy: 3 },
    flags: { itemUnlocked: true },
  };
}

const SOURCE = readFileSync('src/scenes/title-scene.ts', 'utf8');
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

describe('标题主菜单 · 布局', () => {
  it('无进度：主按钮「开始游戏」，继续游戏禁用并显示说明', () => {
    expect(titleMenuLayout(null)).toEqual({
      main: 'start',
      startLabel: '开始游戏',
      startVariant: 'primary',
      continueVariant: 'secondary',
      continueDisabled: true,
      showNoProgressHint: true,
      checkpointLabel: null,
    });
  });

  it('有进度：主按钮「继续游戏」，「开始游戏」降为「新的游戏」并显示检查点', () => {
    const layout = titleMenuLayout(PROGRESS);
    expect(layout).toEqual({
      main: 'continue',
      startLabel: '新的游戏',
      startVariant: 'secondary',
      continueVariant: 'primary',
      continueDisabled: false,
      showNoProgressHint: false,
      checkpointLabel: CHECKPOINT_LABELS['kitchen.explore'],
    });
    // 检查点文案直接复用 `progress.ts` 的唯一真值，不在场景里另写一份。
    expect(layout.checkpointLabel).toBe('御膳房 · 摸清通往传膳门的路');
  });

  it('确认闸只在已有进度时打开', () => {
    expect(newGameNeedsConfirm(null)).toBe(false);
    expect(newGameNeedsConfirm(PROGRESS)).toBe(true);
  });

  it('确认文案明确「周目重置、自动检查点清除」；没有手动槽时不暗示能找回', () => {
    expect(NEW_GAME_CONFIRM_COPY.resetBody).toContain('周目');
    expect(newGameConfirmBody(true)).toContain('手动存档槽不会被清除');
    expect(newGameConfirmBody(true)).toContain('之前保存的进度');
    expect(newGameConfirmBody(false)).toContain('当前没有手动存档');
    expect(newGameConfirmBody(false)).toContain('无法找回');
    expect(newGameConfirmBody(false)).not.toContain('读取存档');
    expect(NEW_GAME_CONFIRM_COPY.confirm).toBe('开始新的游戏');
    expect(NEW_GAME_CONFIRM_COPY.cancel).toBe('取消');
  });
});

describe('新游戏 · 落盘', () => {
  it('重置当前周目（等级/经验/背包）并清掉自动检查点，手动存档槽原样保留', () => {
    const slotRaw = JSON.stringify({ marker: 'manual-save-slot-1' });
    const progressRaw = serializeProgress('kitchen.explore', 1234);
    const storage = memoryStorage({
      [RUN_STORAGE_KEY]: serializeRunState(leveledRun()),
      [PROGRESS_KEY]: progressRaw,
      'avm.save.v1.slot1': slotRaw,
    });

    startNewGame({ storage });

    const run = loadRunState(storage);
    expect(run.party[0]?.level).toBe(1);
    expect(run.party[0]?.exp).toBe(0);
    expect(run.inventory).toEqual({ phone: 1 });
    expect(run.flags).toEqual({});
    // 序章退出后重开不能再拿旧检查点「继续游戏」。
    expect(loadProgress(storage)).toBeNull();
    expect(storage.data[PROGRESS_KEY]).toBeUndefined();
    // 手动存档槽不是「当前周目」的一部分，必须原样保留。
    expect(storage.data['avm.save.v1.slot1']).toBe(slotRaw);
  });

  it('预览模式确认后也不写盘、不清检查点（run / 手动槽 / 进度全部不变）', () => {
    const slotRaw = JSON.stringify({ marker: 'manual-save-slot-1' });
    const runRaw = serializeRunState(leveledRun());
    const progressRaw = serializeProgress('kitchen.explore', 1234);
    const storage = memoryStorage({
      [RUN_STORAGE_KEY]: runRaw,
      [PROGRESS_KEY]: progressRaw,
      'avm.save.v1.slot2': slotRaw,
    });
    const before = { ...storage.data };

    startNewGame({ preview: true, storage });

    expect(storage.data).toEqual(before);
    expect(loadProgress(storage)?.checkpoint).toBe('kitchen.explore');
  });
});

describe('标题场景 · 源码护栏', () => {
  it('场景不直接调 resetRunState：新游戏只有一个落盘点', () => {
    expect(CODE).not.toContain('resetRunState');
    expect(CODE).toContain('startNewGame({ preview: this.preview })');
  });

  it('主按钮按布局分流：有进度先「继续游戏」，无进度先「开始游戏」', () => {
    const branch = SOURCE.slice(SOURCE.indexOf('const start = () => pixelButton'), SOURCE.indexOf('if (menu.showNoProgressHint)'));
    expect(branch).toContain('const resume = () => pixelButton(TITLE_CONTINUE_LABEL');
    expect(branch).toContain('const start = () => pixelButton(menu.startLabel');
    expect(branch).toContain("const hasProgress = menu.main === 'continue'");
    expect(branch).toContain("Row({ width: 'fill' }, hasProgress ? resume : start)");
    expect(branch).toMatch(/if \(hasProgress\) start\(\);\s*else resume\(\);/);
    expect(branch).toContain('if (menu.checkpointLabel !== null)');
    expect(branch).toContain('disabled: menu.continueDisabled');
    // 文案与变体都来自纯函数，不在场景里写死「新的游戏」。
    expect(branch).not.toContain("'新的游戏'");
    expect(branch).toContain('variant: menu.continueVariant');
    expect(branch).toContain('variant: menu.startVariant');
  });

  it('开始按钮先过确认闸；无进度直接开始，有进度才弹卡', () => {
    const request = methodBody('private requestNewGame');
    expect(request).toContain('if (!newGameNeedsConfirm(progress))');
    expect(request).toContain('this.beginNewGame();');
    expect(request).toContain('this.openNewGameConfirm(hasManualSave);');
    // 两处分支共用唯一的开始按钮工厂，并把「有没有手动存档」带进确认文案。
    expect(SOURCE.match(/onClick: \(\) => this\.requestNewGame\(progress, canLoad\)/g)).toHaveLength(1);
  });

  it('确认后重置周目并进入 prologue；预览随 data 继续传递', () => {
    const begin = methodBody('private beginNewGame');
    expect(begin).toContain('startNewGame({ preview: this.preview })');
    expect(begin).toContain("enterModule(this, 'prologue'");
    expect(begin).toContain('preview: true');
  });

  it('确认卡复用 card-kit / modal-guard，取消只关窗、不 reset', () => {
    const open = methodBody('private openNewGameConfirm');
    expect(open).toContain('cardHeader(NEW_GAME_CONFIRM_COPY.title)');
    expect(open).toContain('Text(newGameConfirmBody(hasManualSave)');
    expect(open).toContain('Panel({ width: 600, padding: 0, gap: 0, variant: \'surface\'');
    expect(open).toContain('...MODAL_NO_AUTOFOCUS');
    expect(open).toContain('transition: modalTransition()');
    expect(open).toContain('dismissible: true');

    const cancelAt = open.indexOf('NEW_GAME_CONFIRM_COPY.cancel');
    const confirmAt = open.indexOf('NEW_GAME_CONFIRM_COPY.confirm');
    expect(cancelAt).toBeGreaterThanOrEqual(0);
    expect(confirmAt).toBeGreaterThan(cancelAt);
    const cancel = open.slice(cancelAt, confirmAt);
    expect(cancel).toContain('modal?.close()');
    expect(cancel).not.toContain('beginNewGame');
    expect(cancel).not.toContain('startNewGame');

    const confirm = open.slice(confirmAt);
    expect(confirm).toContain('this.beginNewGame()');
  });

  it('scene shutdown 会关掉确认卡（场景实例复用）', () => {
    const shutdown = methodBody('shutdown(): void');
    expect(shutdown).toContain('this.newGameModal?.open === true');
    expect(shutdown).toContain('this.newGameModal.close()');
    expect(shutdown).toContain('this.newGameModal = null');
  });
});

function methodBody(signature: string): string {
  const start = SOURCE.indexOf(signature);
  expect(start, `找不到方法：${signature}`).toBeGreaterThanOrEqual(0);
  const open = SOURCE.indexOf('{', start);
  let depth = 0;
  for (let index = open; index < SOURCE.length; index += 1) {
    const char = SOURCE[index];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return SOURCE.slice(open, index + 1);
    }
  }
  throw new Error(`方法未闭合：${signature}`);
}
