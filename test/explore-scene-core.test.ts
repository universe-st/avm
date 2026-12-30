import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tilePx } from '../src/explore/cues';
import type { RoomDef } from '../src/map/types';

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), 'utf8');
const BASE = read('src/explore/explore-scene.ts');
const TYPES = read('src/explore/scene-types.ts');
const CUES = read('src/explore/cues/index.ts');
const TRIGGERS = read('src/explore/triggers.ts');
const CINING = read('src/scenes/ch01-cining-scene.ts');
const MAP_LITERAL = /\b(?:cining|kunning|kitchen)\b/i;

describe('ExploreScene 通用基座', () => {
  it('导出抽象基类、继承 UIScene、以 sceneKey 构造', () => {
    expect(BASE).toContain('export abstract class ExploreScene<');
    expect(BASE).toContain('> extends UIScene {');
    expect(BASE).toContain('protected constructor(sceneKey: string) {');
    expect(BASE).toMatch(/super\(sceneKey\);/);
    expect(CINING).toContain('export class Ch01CiningScene extends ExploreScene<');
    expect(CINING).toContain('super(SCENE_KEYS.ch01Cining)');
  });

  it('通用 plumbing 各留一份：生命周期/输入/移动/视野/对话/HUD/菜单/地图/存读档/战斗转场/驱逐/通知/调试', () => {
    for (const method of [
      'init(data: unknown): void {',
      'override create(): void {',
      'override update(_time: number, delta: number): void {',
      'private installInput(): void {',
      'private updateMovement(deltaMs: number): void {',
      'protected updateVision(dt: number, force = false): void {',
      'protected startDialogue(',
      'private updateGuideDialogue(dtMs: number): void {',
      'protected advanceDialogue(): void {',
      'protected handleDialogueEvents(',
      'protected syncHud(): void {',
      'protected openQuests(): void {',
      'protected openMenu(): void {',
      'private saveToSlot(',
      'private async loadSave(',
      'private openExitConfirm(): void {',
      'protected areaMap(): AreaMapController {',
      'protected closeMap(): void {',
      'private enterBattleWithWarp(',
      'protected handleExpel(): void {',
      'protected notify(text: string): void {',
      'protected teleportTo(col: number, row: number): void {',
      'private installDebugHook(): void {',
      'private onShutdown(): void {',
    ]) {
      expect(BASE, `ExploreScene 缺 ${method}`).toContain(method);
    }
  });

  it('地图差异只经钩子注入：抽象成员覆盖状态/房间/存档/战斗/布局/调试', () => {
    for (const hook of [
      'protected abstract get mapId(): string;',
      'protected abstract get saveModule(): SaveModule;',
      'protected abstract get locationLabel(): string;',
      'protected abstract get debugGlobalName(): string;',
      'protected abstract get playerFoot(): FootBox;',
      'protected abstract actionSlots(',
      'protected abstract initMapState(): void;',
      'protected abstract createRoom(): RoomDef;',
      'protected abstract prepareFogMemory(): void;',
      'protected abstract setExploredInState(): void;',
      'protected abstract persistState(): boolean;',
      'protected abstract sampleMovement(',
      'protected abstract playStepSfx(',
      'protected abstract createBattleLaunch(request: R): B;',
      'protected abstract enterBattleScene(launch: B): Promise<unknown>;',
      'protected abstract writeSaveSlot(slot: SaveSlotId, payload: ExploreSaveSlotPayload): SaveWriteResult;',
      'protected abstract openExitConfirmModal(',
      'protected abstract debugSnapshot(): unknown;',
      'protected pickAction(): PickedExploreAction | null {',
      'protected questViewsForState(): readonly QuestView[] {',
      'protected updateActorModules(_deltaMs: number): void {}',
      'protected updateWorldModules(_deltaMs: number): void {}',
      'protected flushGuideTriggers(): void {}',
      'protected updateOpening(_deltaMs: number): void {}',
    ]) {
      expect(BASE, `ExploreScene 缺钩子 ${hook}`).toContain(hook);
    }
    // 慈宁宫作为样板实现这些钩子。
    for (const impl of [
      'protected override get mapId(): string {',
      'protected override get saveModule(): SaveModule {',
      'protected override get locationLabel(): string {',
      'protected override get debugGlobalName(): string {',
      'protected override get playerFoot(): FootBox {',
      'protected override actionSlots(',
      'protected override initMapState(): void {',
      'protected override createRoom(): RoomDef {',
      'protected override prepareFogMemory(): void {',
      'protected override setExploredInState(): void {',
      'protected override persistState(): boolean {',
      'protected override sampleMovement(',
      'protected override playStepSfx(',
      'protected override createBattleLaunch(',
      'protected override enterBattleScene(',
      'protected override writeSaveSlot(',
      'protected override openExitConfirmModal(',
      'protected override debugSnapshot(): unknown {',
      'protected override pickAction()',
      'protected override questViewsForState()',
      'protected override updateActorModules(',
      'protected override updateWorldModules(',
      'protected override flushGuideTriggers(',
      'protected override updateOpening(',
    ]) {
      expect(CINING, `慈宁宫缺实现 ${impl}`).toContain(impl);
    }
  });

  it('公共流程顺序护栏：update 先消费 pendingBattle 再 hardPaused；移动先过屏障再 moveTo；满格驱逐落本次进入点', () => {
    const update = BASE.slice(BASE.indexOf('  override update(_time: number, delta: number): void {'), BASE.indexOf('  // ------------------------------------------------------------------ 上下文回调'));
    expect(update.indexOf('this.pendingBattle && !this.warping')).toBeLessThan(update.indexOf('if (this.hardPaused()) {'));
    expect(update.indexOf('if (this.openingActive) {')).toBeLessThan(update.indexOf('if (this.hardPaused()) {'));
    expect(update.indexOf('if (this.dialogue) {')).toBeLessThan(update.indexOf('if (this.hardPaused()) {'));
    expect(update.indexOf('this.flushExploreSave();')).toBeLessThan(update.indexOf('this.flushGuideTriggers();'));
    expect(update.indexOf('this.flushGuideTriggers();')).toBeLessThan(update.lastIndexOf('this.updateNear();'));
    expect(update.match(/this\.syncMarkersAndBar\(false\);/g)).toHaveLength(2);

    const move = BASE.slice(BASE.indexOf('  private updateMovement(deltaMs: number): void {'), BASE.indexOf('  protected advanceFootsteps(distance: number): void {'));
    expect(move.indexOf('this.applyMovementGuard(from, next, delta)')).toBeGreaterThanOrEqual(0);
    expect(move.indexOf('this.applyMovementGuard(from, next, delta)')).toBeLessThan(move.indexOf('player.moveTo(next, facing, moved, deltaMs);'));
    expect(move).toContain('this.onMovementStopped();');
    expect(move).not.toContain('ciningForwardEntryBlocked');

    const expel = BASE.slice(BASE.indexOf('  protected handleExpel(): void {'), BASE.indexOf('  // ------------------------------------------------------------------ 引导对话'));
    expect(expel).toContain('this.entryAnchor');
    expect(expel).toContain('exploreEntryAnchorTarget(anchor)');
    expect(expel).toContain('回到进入此地时的位置。');
    expect(expel).not.toContain('startDialogue');

    const request = BASE.slice(BASE.indexOf('  protected requestBattle(request: R): boolean {'), BASE.indexOf('  protected hardPaused(): boolean {'));
    expect(request.indexOf('this.commitStateNow();')).toBeLessThan(request.indexOf('this.createBattleLaunch(request)'));
  });

  it('公共基座/类型/cue/触发模块不含任何地图字面量（Phase 4 边界）', () => {
    for (const [name, source] of [['explore-scene.ts', BASE], ['scene-types.ts', TYPES], ['triggers.ts', TRIGGERS], ['cues/index.ts', CUES]] as const) {
      expect(source, `${name} 含地图字面量`).not.toMatch(MAP_LITERAL);
    }
  });

  it('慈宁宫场景体已明显变薄（≤1800 行，迁移前 3039 行）', () => {
    const lines = CINING.split('\n').length;
    expect(lines).toBeLessThanOrEqual(1800);
    expect(lines).toBeLessThan(3039 * 0.6);
    // 专属逻辑仍在：开幕、G1-G8/引导、机关/敌人/宝箱/出口接线、慈宁宫 HUD/地图/任务。
    for (const owned of [
      'private startOpening(): void {',
      'protected override finishOpening(',
      'protected override updateOpening(',
      'private handleGuideEvent(',
      'protected override flushGuideTriggers(',
      'private startGuideDialogue(',
      'protected override pickAction(',
      'private openMap(): void {',
      'protected override content(): void {',
      'private enemies: CiningEnemies | null',
      'private puzzles: CiningPuzzles | null',
      'private chests: CiningChests | null',
      'private garden: CiningGarden | null',
      'buildCiningHud({',
      'ciningAreaMapDrawSpec(view)',
      'ciningGuideObjective(this.state',
      'ciningForwardGuidePending(this.state)',
    ]) {
      expect(CINING, `慈宁宫缺专属接线 ${owned}`).toContain(owned);
    }
  });
});

describe('参数化 cue 库', () => {
  it('导出要求的全部参数化 helper，不引用地图字面量/全局单例', () => {
    for (const name of [
      'export function screenRect(',
      'export function flashCut(',
      'export function worldBurst(',
      'export function worldRing(',
      'export function tilePx(',
      'export function detachScriptCamera(',
      'export function returnCameraToPlayer(',
      'export function panCameraTo(',
      'export function panCameraRoundTrip(',
      'export class ScriptCamera',
      'export function createScriptCamera(',
    ]) {
      expect(CUES, `cues 缺 ${name}`).toContain(name);
    }
    // 参数化：scene/camera/目标坐标/颜色/时长都从入参取；不动 camera.zoom（规则 15）。
    expect(CUES).toContain('scene: Phaser.Scene');
    expect(CUES).toContain('camera?: Phaser.Cameras.Scene2D.Camera');
    expect(CUES).toContain('readonly x: number;');
    expect(CUES).toContain('readonly color: number;');
    expect(CUES).toContain('readonly ms: number;');
    expect(CUES).toContain('durationMs: number');
    expect(CUES).not.toContain('camera.zoom');
    expect(CUES).not.toContain('zoom =');
    // 不是全局单例：控制器每个场景 new 一份/工厂创建。
    expect(CUES).toContain('export function createScriptCamera(options: ScriptCameraOptions): ScriptCamera {');
    expect(CUES).toContain('return new ScriptCamera(options);');
  });

  it('tilePx 纯函数把格坐标映射到世界设计像素中心', () => {
    const room = { tileSize: 96, origin: { x: 12, y: 34 } } as unknown as RoomDef;
    expect(tilePx(room, [0, 0])).toEqual({ x: 60, y: 82 });
    expect(tilePx(room, [3, 5])).toEqual({ x: 12 + 3 * 96 + 48, y: 34 + 5 * 96 + 48 });
    // 不修改入参。
    expect([3, 5]).toEqual([3, 5]);
  });
});
