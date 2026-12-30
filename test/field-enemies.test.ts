import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { EnemyFieldDef } from '../src/explore/types';
import type { CiningContext } from '../src/scenes/cining-context';
import type { KunningContext } from '../src/world/kunning-context';
import type {
  CiningEnemies,
  CiningEnemiesOptions,
  CiningEnemyEvent,
} from '../src/world/cining-enemies';
import type {
  KunningEnemies,
  KunningEnemiesOptions,
  KunningEnemyEvent,
} from '../src/world/kunning-enemies';
import {
  enemyAbilityFlags,
  resolveEnemyCapabilities,
} from '../src/explore/features/enemies/capabilities';
import {
  DEFAULT_DISGUISE_CONFIG,
  countdownBadgeLabel,
  disguiseCritical,
  eunuchSecondsBadgeLabel,
} from '../src/explore/features/enemies/disguise';
import { respawnClockState } from '../src/explore/features/enemies/respawn';
import { storyGuardPatrolDef } from '../src/explore/features/enemies/story-guards';
import type { FieldEnemiesState } from '../src/explore/features/enemies/types';
import { ciningSpecsFrom } from '../src/explore/features/enemies/cining-roles';

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), 'utf8');

const FIELD_SRC = read('src/explore/features/enemies/field-enemies.ts');
const CINING_WRAPPER = read('src/world/cining-enemies.ts');
const KUNNING_WRAPPER = read('src/world/kunning-enemies.ts');
const INDEX_SRC = read('src/explore/features/enemies/index.ts');

type Assert<T extends true> = T;

// 构造签名 / 事件类型 / 继承关系的编译期护栏：两份旧路径保持原语义面。
export type CiningCtorCheck = Assert<
  ConstructorParameters<typeof CiningEnemies> extends [CiningContext, CiningEnemiesOptions?] ? true : false
>;
export type KunningCtorCheck = Assert<
  ConstructorParameters<typeof KunningEnemies> extends [KunningContext, KunningEnemiesOptions?] ? true : false
>;
export type CiningEventsCheck = Assert<ReturnType<CiningEnemies['takeEvents']> extends CiningEnemyEvent[] ? true : false>;
export type KunningEventsCheck = Assert<ReturnType<KunningEnemies['takeEvents']> extends KunningEnemyEvent[] ? true : false>;
const EMPTY_FIELD: EnemyFieldDef = { patrols: [] } as unknown as EnemyFieldDef;

function stateWith(partial: Partial<FieldEnemiesState> = {}): FieldEnemiesState {
  return {
    cleared: [],
    hasKey: false,
    keyDrop: null,
    flowerRespawnMs: -1,
    respawnMs: {},
    jiangfeiForm: false,
    ...partial,
  };
}

describe('FieldEnemies 通用底座', () => {
  it('底座只在一处实现 update / attack / 巡逻 / 暴露 / 视锥 / 徽章 / 重刷主体', () => {
    expect(INDEX_SRC).toContain("export * from './field-enemies';");
    for (const method of [
      'update(dtMs: number): void {',
      'attack(): void {',
      'private stepPatrols(',
      'private stepExposure(',
      'private updateBadge(): void {',
      'private updateCones(dt: number): void {',
      'private tickRespawns(dt: number): void {',
      'private tickFlowerRespawn(dt: number): void {',
      'private respawnFlower(): void {',
      'private syncYieldState(dt: number): void {',
      'private updateGuards(dt: number): void {',
      'private buildStoryGuards(): void {',
      'private updateVisibilityOnly(dt: number): void {',
      'private rebuildLive(): void {',
      'private reconcileLive(',
      'pickup(): FieldEnemyAction | null {',
      'startEcho(): void {',
      'private finishBackstabEcho(',
      'private finishBackstabLive(',
      'private beginDisguiseIdentity(',
      'private updateEcho(dt: number): void {',
    ]) {
      expect(FIELD_SRC, `FieldEnemies 缺主体方法 ${method}`).toContain(method);
    }
    // 复用 PatrolUnit / vision / stealth / ExploreAttackController，不另写判定。
    expect(FIELD_SRC).toContain('new PatrolUnit(');
    expect(FIELD_SRC).toContain('resolveEngagement(');
    expect(FIELD_SRC).toContain('isAngleInCone(');
    expect(FIELD_SRC).toContain('hasLineOfSight(');
    expect(FIELD_SRC).toContain('new ExploreAttackController(');
  });

  it('两份专属类都是薄包装：extends FieldEnemies，不再自带主体逻辑', () => {
    for (const [name, src] of [
      ['cining-enemies.ts', CINING_WRAPPER],
      ['kunning-enemies.ts', KUNNING_WRAPPER],
    ] as const) {
      expect(src, `${name} 未继承通用底座`).toContain('extends FieldEnemies<');
      expect(src.split('\n').length, `${name} 过厚，疑似又写回主体`).toBeLessThan(180);
      expect(src).not.toContain('private stepPatrols');
      expect(src).not.toContain('private stepExposure');
      expect(src).not.toContain('private updateBadge');
      expect(src).not.toContain('private updateCones');
      expect(src).not.toMatch(/\n\s*update\s*\(/);
      expect(src).not.toMatch(/\n\s*attack\s*\(\s*\)\s*:\s*void\s*\{/);
      expect(src).not.toContain('new PatrolUnit');
      expect(src).not.toContain('new CiningEnemyActor');
      expect(src).not.toContain('CiningEchoWalker');
      expect(src).not.toContain('planCiningRoomReconcile');
    }
  });

  it('构造签名与旧路径导出（选项 / 事件类型）保持', () => {
    expect(CINING_WRAPPER).toContain('constructor(ctx: CiningContext, options: CiningEnemiesOptions = {})');
    expect(CINING_WRAPPER).toContain('super(ctx as unknown as FieldEnemiesContext<CiningBattleRequest>, ciningEnemiesConfig(options))');
    expect(CINING_WRAPPER).toContain('export interface CiningEnemiesOptions');
    expect(CINING_WRAPPER).toContain('export type CiningEnemyEvent');
    expect(KUNNING_WRAPPER).toContain('constructor(ctx: KunningContext, options: KunningEnemiesOptions = {})');
    expect(KUNNING_WRAPPER).toContain('super(ctx as unknown as FieldEnemiesContext<KunningBattleRequest>, kunningEnemiesConfig(options))');
    expect(KUNNING_WRAPPER).toContain('export interface KunningEnemiesOptions');
    expect(KUNNING_WRAPPER).toContain('export type KunningEnemyEvent');
  });
});

describe('FieldEnemies 能力开关配置', () => {
  it('两图差异全部落在各自 wrapper 的配置里（不互相串能力）', () => {
    // 慈宁宫：10 秒善变采用倒计时电子屏 + 全活怪背刺得伪装；只有掌花太监 30 秒重刷；
    // 掌花身份 / 持钥铜钥 / 漏窗重映开启；换房按签名归约。
    expect(CINING_WRAPPER).toContain("attackStyle: 'single'");
    expect(CINING_WRAPPER).toContain('respawn: { mode: \'single\' }');
    expect(CINING_WRAPPER).toContain('flowerIdentity: CINING_FLOWER_IDENTITY');
    expect(CINING_WRAPPER).toContain('keyCarrier: CINING_KEY_CARRIER');
    expect(CINING_WRAPPER).toContain('echo: CINING_ECHO');
    expect(CINING_WRAPPER).toContain('reconcileRoomChange: true');
    expect(CINING_WRAPPER).toContain('width: 112');
    expect(CINING_WRAPPER).toContain('label: countdownBadgeLabel');
    expect(CINING_WRAPPER).toContain("criticalTextColor: '#ffd79a'");
    expect(CINING_WRAPPER).not.toContain('storyGuards:');
    expect(CINING_WRAPPER).not.toContain('yield:');
    expect(CINING_WRAPPER).not.toContain('backstabGivesDisguise:');

    // 坤宁宫：太监 10 秒伪装（金吾卫背刺走战斗）；全巡逻 30 秒重刷；养心殿偏门 2 哨兵；
    // 蒋妃让路 + 攻击隐藏；伪装/让路期间不画视锥、暂停时仍收敛可见性。
    expect(KUNNING_WRAPPER).toContain("attackStyle: 'group'");
    expect(KUNNING_WRAPPER).toContain("mode: 'normal'");
    expect(KUNNING_WRAPPER).toContain("mode: 'all'");
    expect(KUNNING_WRAPPER).toContain('notice: KUNNING_RESPAWN_NOTICE');
    expect(KUNNING_WRAPPER).toContain('backstabGivesDisguise: (kind) => kunningBackstabGivesDisguise(kind)');
    expect(KUNNING_WRAPPER).toContain('width: 118');
    expect(KUNNING_WRAPPER).toContain('label: eunuchSecondsBadgeLabel');
    expect(KUNNING_WRAPPER).toContain('guards: KUNNING_STORY_GUARDS');
    expect(KUNNING_WRAPPER).toContain("markText: '停步让路'");
    expect(KUNNING_WRAPPER).toContain("guardMarkText: '躬身让路'");
    expect(KUNNING_WRAPPER).toContain("notice: '巡逻的幻影与金吾卫纷纷停步垂首，让开了路。'");
    expect(KUNNING_WRAPPER).toContain('skipHiddenTargets: true');
    expect(KUNNING_WRAPPER).toContain('visibilityWhilePaused: true');
    expect(KUNNING_WRAPPER).toContain('underWatchIgnoresDisguise: true');
    expect(KUNNING_WRAPPER).toContain('hideConesWhileYieldingOrDisguised: true');
    expect(KUNNING_WRAPPER).not.toContain('flowerIdentity:');
    expect(KUNNING_WRAPPER).not.toContain('keyCarrier:');
    expect(KUNNING_WRAPPER).not.toContain('echo: CINING_ECHO');
  });

  it('能力关闭时各分支有明确护栏（不会误触发另一张图的机制）', () => {
    expect(FIELD_SRC).toContain('if (!this.capabilities.disguise) return null;');
    expect(FIELD_SRC).toContain('if (!this.capabilities.echo) return false;');
    expect(FIELD_SRC).toContain('if (!this.capabilities.echo) return null;');
    expect(FIELD_SRC).toContain('if (!this.alive || !this.capabilities.echo || this.echo !== null) return;');
    expect(FIELD_SRC).toContain('if (!this.capabilities.keyCarrier) return null;');
    expect(FIELD_SRC).toContain('if (!this.capabilities.keyCarrier) return;');
    expect(FIELD_SRC).toContain('if (!this.capabilities.disguise) return;');
    expect(FIELD_SRC).toContain('if (!this.capabilities.flowerIdentity) return false;');
    expect(FIELD_SRC).toContain('if (!this.capabilities.flowerIdentity) return;');
    expect(FIELD_SRC).toContain("if (this.options.respawn?.mode === 'all') this.tickRespawns(dt);");
    expect(FIELD_SRC).toContain("if (this.options.battle.attackStyle === 'group') {");
    expect(FIELD_SRC).toContain('if (!yieldCfg || !this.capabilities.yield) {');
    expect(FIELD_SRC).toContain('if (!config) return;');
  });

  it('EnemyFieldDef.abilities 可开关能力，显式配置与数据包开关取并集', () => {
    const field = {
      patrols: [],
      abilities: [
        { kind: 'disguise' },
        { kind: 'respawn' },
        { kind: 'yield' },
        { kind: 'story-guards' },
        { kind: 'flower-identity' },
        { kind: 'key-carrier' },
        { kind: 'echo' },
        { kind: 'future-unknown-ability' },
      ],
    } as unknown as EnemyFieldDef;
    expect(enemyAbilityFlags(field)).toEqual({
      disguise: true,
      respawn: true,
      yield: true,
      storyGuards: true,
      flowerIdentity: true,
      keyCarrier: true,
      echo: true,
    });
    expect(enemyAbilityFlags(EMPTY_FIELD)).toEqual({
      disguise: false,
      respawn: false,
      yield: false,
      storyGuards: false,
      flowerIdentity: false,
      keyCarrier: false,
      echo: false,
    });
    expect(resolveEnemyCapabilities(EMPTY_FIELD, { disguise: {}, keyCarrier: {} })).toEqual({
      disguise: true,
      respawn: false,
      yield: false,
      storyGuards: false,
      flowerIdentity: false,
      keyCarrier: true,
      echo: false,
    });
    expect(resolveEnemyCapabilities(field, { disguise: undefined })).toEqual(enemyAbilityFlags(field));
    expect(resolveEnemyCapabilities(undefined, {})).toEqual(enemyAbilityFlags(EMPTY_FIELD));
  });
});

describe('FieldEnemies 能力纯规则', () => {
  it('伪装电子屏文案：慈宁宫两位倒计时 / 坤宁宫「太监 Ns」，最后 3 秒临界', () => {
    expect(countdownBadgeLabel(10_000)).toBe('10');
    expect(countdownBadgeLabel(9_001)).toBe('10');
    expect(countdownBadgeLabel(1)).toBe('01');
    expect(countdownBadgeLabel(0)).toBe('00');
    expect(eunuchSecondsBadgeLabel(10_000)).toBe('太监 10s');
    expect(eunuchSecondsBadgeLabel(9_001)).toBe('太监 10s');
    expect(eunuchSecondsBadgeLabel(1)).toBe('太监 1s');
    expect(eunuchSecondsBadgeLabel(0)).toBe('太监 0s');
    expect(disguiseCritical(3_001)).toBe(false);
    expect(disguiseCritical(3_000)).toBe(true);
    expect(disguiseCritical(0)).toBe(false);
    expect(DEFAULT_DISGUISE_CONFIG.badge.width).toBe(112);
    expect(DEFAULT_DISGUISE_CONFIG.badge.glow).toBe(true);
    expect(DEFAULT_DISGUISE_CONFIG.labelFor('any', 'eunuch')).toBeNull();
  });

  it('respawnClockState 指向同一份 cleared / respawnMs（不拷贝、不换引用）', () => {
    const state = stateWith({ cleared: ['guard-1'], respawnMs: { 'guard-1': 12_345 } });
    const clock = respawnClockState(state);
    expect(clock.cleared).toBe(state.cleared);
    expect(clock.respawnMs).toBe(state.respawnMs);
  });

  it('剧情哨兵沿用金吾卫站桩定义（speed 0 / 80° / 4.5 格），不进入普通巡逻表', () => {
    const def = storyGuardPatrolDef({
      id: 'story.yangxin.a',
      kind: 'guard',
      label: '金吾卫',
      at: [3, 4],
      facing: 'left',
    });
    expect(def).toEqual({
      id: 'story.yangxin.a',
      kind: 'guard',
      label: '金吾卫',
      path: [[3, 4]],
      speed: 0,
      pauseMs: 0,
      scanDeg: 0,
      vision: { fovDeg: 80, rangeTiles: 4.5 },
    });
  });

  it('旧 map/core 纯规则导出路径仍可复用（ciningSpecsFrom → 角色规格）', () => {
    expect(ciningSpecsFrom([])).toEqual([]);
    expect(Array.isArray(ciningSpecsFrom(undefined))).toBe(true);
  });
});
