import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  captureExploreEntryAnchor,
  exploreEntryAnchorAtTile,
  exploreEntryAnchorTarget,
  isExploreEntryAnchor,
} from '../src/world/explore-entry-anchor';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { CINING_ROOM } from '../src/map/rooms/ch01-cining';
import { tileCenter } from '../src/map/core/room';
import { facingToRadians } from '../src/map/core/vision';
import {
  KITCHEN_FROM_CINING_FACING,
  KITCHEN_FROM_CINING_TILE,
  CINING_KITCHEN_DOOR_TILE,
} from '../src/map/core/cining-kitchen-door';

const read = (path: string): string => readFileSync(path, 'utf8');
const kitchen = `${read('src/scenes/ch01-kitchen-scene.ts')}\n${read('src/explore/features/kitchen/kitchen-core.ts').replace(/\bprotected (?!override\b)/g, 'private ')}\n${read('src/explore/explore-scene.ts')}`;
const cining = `${read('src/scenes/ch01-cining-scene.ts')}\n${read('src/explore/explore-scene.ts')}`;
const anchorSrc = read('src/world/explore-entry-anchor.ts');

describe('探索「本次进入落点」纯函数（内存字段，不写盘）', () => {
  it('按实际被放下的脚底位置/朝向记录：从慈宁宫返回御膳房 = [15,6] 朝下', () => {
    const anchor = exploreEntryAnchorAtTile(
      CH01_KITCHEN_ROOM, KITCHEN_FROM_CINING_TILE, KITCHEN_FROM_CINING_FACING,
    );
    expect(KITCHEN_FROM_CINING_TILE).toEqual([15, 6]);
    expect(KITCHEN_FROM_CINING_FACING).toBe('down');
    expect(anchor.col).toBe(15);
    expect(anchor.row).toBe(6);
    expect(anchor.facing).toBe('down');
    expect(anchor.heading).toBeCloseTo(facingToRadians('down'), 10);
    const center = tileCenter(CH01_KITCHEN_ROOM, 15, 6);
    expect(anchor.x).toBe(center.x);
    expect(anchor.y).toBe(center.y);
    const target = exploreEntryAnchorTarget(anchor);
    expect(target.position).toEqual(center);
    expect(target.facing).toBe('down');
    expect(target.heading).toBeCloseTo(facingToRadians('down'), 10);
  });

  it('首次进入御膳房 = 柴房入口 room.spawn；首次进入慈宁宫 = 南门洞 [24,70] 朝上', () => {
    const kitchenSpawn = exploreEntryAnchorAtTile(
      CH01_KITCHEN_ROOM, CH01_KITCHEN_ROOM.spawn.at, CH01_KITCHEN_ROOM.spawn.facing,
    );
    expect(kitchenSpawn.col).toBe(CH01_KITCHEN_ROOM.spawn.at[0]);
    expect(kitchenSpawn.row).toBe(CH01_KITCHEN_ROOM.spawn.at[1]);
    expect([kitchenSpawn.col, kitchenSpawn.row]).toEqual([6, 55]);
    const ciningSpawn = exploreEntryAnchorAtTile(CINING_ROOM, CINING_ROOM.spawn.at, CINING_ROOM.spawn.facing);
    expect(CINING_KITCHEN_DOOR_TILE).toEqual([24, 70]);
    expect(ciningSpawn.col).toBe(24);
    expect(ciningSpawn.row).toBe(70);
    expect(ciningSpawn.facing).toBe('up');
  });

  it('任意世界坐标（战斗返场/读档落点）原样保留，不吸附到格心', () => {
    const feet = { x: 1234.5, y: 5678.25 };
    const anchor = captureExploreEntryAnchor(CH01_KITCHEN_ROOM, feet, 'left', 1.1);
    expect(anchor.x).toBe(1234.5);
    expect(anchor.y).toBe(5678.25);
    expect(anchor.facing).toBe('left');
    expect(anchor.heading).toBe(1.1);
    expect(exploreEntryAnchorTarget(anchor).position).toEqual(feet);
  });

  it('载荷守卫只接受完整落点；模块不写存档/localStorage', () => {
    const anchor = exploreEntryAnchorAtTile(CH01_KITCHEN_ROOM, [15, 6], 'down');
    expect(isExploreEntryAnchor(anchor)).toBe(true);
    expect(isExploreEntryAnchor({ ...anchor, facing: 'sideways' })).toBe(false);
    expect(isExploreEntryAnchor({ ...anchor, x: Number.NaN })).toBe(false);
    expect(isExploreEntryAnchor(null)).toBe(false);
    expect(anchorSrc).not.toContain('localStorage');
    expect(anchorSrc).not.toContain('saveToSlot');
    expect(anchorSrc).not.toContain('saveProgress');
  });
});

describe('两场景接线：记录本次进入落点，满格不再对话、自动送回 last entry anchor', () => {
  it('御膳房：进入流程收敛后记录一次；走动/战斗返场不覆盖，下次进入重新记录', () => {
    expect(kitchen).toContain('this.entryAnchor = null;');
    expect(kitchen).toMatch(/this\.time\.delayedCall\(180, \(\) => \{[\s\S]*?this\.enterFromResolvedPhase\(\);/);
    const enter = kitchen.slice(
      kitchen.indexOf('  private enterFromResolvedPhase(): void {'),
      kitchen.indexOf('  private startFromPhase(): void {'),
    );
    expect(enter).toContain('this.startFromPhase();');
    expect(enter).toContain('this.recordEntryAnchor();');
    expect(enter).toContain('if (!this.player || this.entryAnchor) return;');
    expect(enter).toContain('captureExploreEntryAnchor(\n      this.room,\n      this.player.position,\n      this.player.facing,\n      this.headingRad,');
    // 从慈宁宫返回：resolveSpawnAt 先落 [15,6] 朝下，beginPostgame 同样落这里。
    const spawn = kitchen.slice(kitchen.indexOf('  private resolveSpawnAt()'), kitchen.indexOf('  private beginHidePreview()'));
    expect(spawn).toContain('if (this.postgame) return KITCHEN_FROM_CINING_TILE;');
    const postgame = kitchen.slice(kitchen.indexOf('  private beginPostgame(): void {'), kitchen.indexOf('  private returnToCining(): void {'));
    expect(postgame).toContain('KITCHEN_FROM_CINING_TILE');
    expect(postgame).toContain('KITCHEN_FROM_CINING_FACING');
    // 预览 fromCining=1 进入同一 postgame 分支（只改预览内存，不写盘）。
    expect(kitchen).toContain("if (stageBoolParam(context, 'fromCining', false)) this.postgame = true;");
    const catalog = read('src/dev/stage-catalog.ts');
    expect(catalog).toContain("{ name: 'fromCining'");
  });

  it('御膳房满格：expel 只做短转场 + 定时 reenter，不触发对话/不等点击', () => {
    const expel = kitchen.slice(kitchen.indexOf('  private expel(): void {'), kitchen.indexOf('  private updateExpelHint(): void {'));
    expect(expel).not.toContain('startDialogue');
    expect(expel).not.toContain('KITCHEN_NODES');
    expect(expel).toContain('this.expelReturnTimer = this.time.delayedCall(');
    expect(expel).toContain('this.reenter();');
    expect(kitchen).toContain('const EXPEL_RETURN_MS = 900;');
    expect(kitchen).toContain('const EXPEL_RETURN_REDUCED_MS = 160;');
    // 旧对话链与旧 HUD 按钮已删除。
    expect(kitchen).not.toContain('startExpelDialogue');
    expect(kitchen).not.toContain('KITCHEN_NODES.expelled');
    expect(kitchen).not.toContain('expelledFlag');
    expect(read('src/ui/ch01-kitchen-hud.ts')).not.toContain('跟小白说话');
    expect(read('src/ui/ch01-kitchen-hud.ts')).not.toContain('expelled: () =>');
    // 失去对话的「跟小白说话」按键入口：回车/交互在 expelled 期间直接忽略。
    expect(kitchen).toContain('if (this.phase === \'expelled\') return;');
    // 旧 startExpelDialogue 已不存在 → 不会在任何路径被调用。
    expect(kitchen.match(/startExpelDialogue/g) ?? []).toHaveLength(0);
  });

  it('御膳房 reenter：落 entryAnchor、清警觉、怪复位、宽限、恢复控制并继续探索', () => {
    const reenter = kitchen.slice(kitchen.indexOf('  private reenter(): void {'), kitchen.indexOf('  private beginExpelPreview(): void {'));
    expect(reenter).toContain('this.expelReturnTimer?.remove();');
    expect(reenter).toContain('const anchor = this.entryAnchor');
    expect(reenter).toContain('exploreEntryAnchorTarget(anchor);');
    expect(reenter).toContain('this.player?.moveTo(landing.position, landing.facing, false, 0);');
    expect(reenter).toContain('this.cameras.main.centerOn(landing.position.x, landing.position.y);');
    expect(reenter).toContain('this.headingRad = landing.heading;');
    expect(reenter).toContain('this.exposure = initialExposure();');
    expect(reenter).toContain('this.exposureValue.value = 0;');
    expect(reenter).toContain('for (const enemy of this.enemies) enemy.unit.reset();');
    expect(reenter).toContain('this.gazeGraceUntil = this.time.now + REENTRY_GRACE_MS;');
    expect(reenter).toContain("this.phase = 'explore';");
    expect(reenter).toContain('this.actionHidden.value = false;');
    expect(reenter).toContain('this.restoreControl();');
    expect(reenter).not.toContain('const checkpoint = this.room.spawn.at');
    expect(reenter).toContain('exploreEntryAnchorAtTile(this.room, this.room.spawn.at, this.room.spawn.facing)');
  });

  it('从慈宁宫返回御膳房时警觉满 → 落 [15,6]（纯函数 + 场景源码口径）', () => {
    // 场景：从慈宁宫返回 → postgame → resolveSpawnAt 返回 KITCHEN_FROM_CINING_TILE → recordEntryAnchor 记录它；
    // 满格 → expel 定时 → reenter 落 entryAnchor。【15,6】世界坐标 = tileCenter。
    const anchor = exploreEntryAnchorAtTile(CH01_KITCHEN_ROOM, KITCHEN_FROM_CINING_TILE, KITCHEN_FROM_CINING_FACING);
    const landing = exploreEntryAnchorTarget(anchor);
    const expected = tileCenter(CH01_KITCHEN_ROOM, 15, 6);
    expect(landing.position.x).toBe(expected.x);
    expect(landing.position.y).toBe(expected.y);
    expect(landing.facing).toBe('down');
    expect(anchor.col).toBe(15);
    expect(anchor.row).toBe(6);
    // 不是柴房入口。
    expect([anchor.col, anchor.row]).not.toEqual([6, 55]);
  });

  it('慈宁宫：applyEntryPosition 末尾按实际落点记录（首次/返场/读档/预览 spot 全覆盖）', () => {
    const apply = cining.slice(cining.indexOf('  protected override applyEntryPosition(): void {'), cining.indexOf('  protected override resolvePreviewSpot('));
    expect(apply).toContain('this.entryAnchor = captureExploreEntryAnchor(');
    expect(apply).toContain('player.position,');
    expect(apply).toContain('player.facing,');
    expect(apply).toContain('this.headingRad,');
    // 三个入口分支都在记录之前。
    expect(apply.indexOf('resolvePlayerRestore(')).toBeLessThan(apply.indexOf('this.entryAnchor = captureExploreEntryAnchor('));
    expect(apply.indexOf('const point = ret.point;')).toBeLessThan(apply.indexOf('this.entryAnchor = captureExploreEntryAnchor('));
    expect(apply.indexOf('else if (this.preview && this.previewSpot)')).toBeLessThan(apply.indexOf('this.entryAnchor = captureExploreEntryAnchor('));
    expect(cining).toContain('this.entryAnchor = null;');
  });

  it('慈宁宫满格 handleExpel：无对白、落本次进入点、白闪短提示、清警觉/怪复位/可继续', () => {
    const expelStart = cining.indexOf('  protected handleExpel(): void {');
    const expel = cining.slice(expelStart, cining.indexOf('  // ------------------------------------------------------------------ 引导对话', expelStart));
    expect(expel).toContain('const anchor = this.entryAnchor');
    expect(expel).toContain('exploreEntryAnchorTarget(anchor)');
    expect(expel).toContain('this.player.moveTo(landing.position, landing.facing, false, 0);');
    expect(expel).toContain('this.cameras.main.centerOn(landing.position.x, landing.position.y);');
    expect(expel).toContain('this.headingRad = landing.heading;');
    expect(expel).toContain('this.onExpelled();');
    expect(cining).toContain('this.enemies?.resumeAfterExpel();');
    expect(expel).toContain('this.expelling = false;');
    expect(expel).toContain('回到进入此地时的位置。');
    expect(expel).not.toContain('startDialogue');
    expect(expel).not.toContain('room.spawn.at[0]');
    expect(expel).not.toContain('南夹道入口');
    // 满格内部不再另发一条旧落点文案（由场景给准确提示）。
    expect(read('src/explore/features/enemies/field-enemies.ts')).not.toContain('你被送回了入口');
    // 调试后门：预览 setExposure（DEV-only 钩子）与快照字段。
    expect(cining).toContain('setExposure: (value: number): unknown => {');
    expect(cining).toContain('this.enemies?.setExposureForPreview(Number(value));');
    expect(cining).toContain('entryAnchor: this.entryAnchor ? { ...this.entryAnchor } : null,');
    expect(cining).toContain('alertBar: this.alertBar?.debug() ?? null,');
    expect(read('src/explore/features/enemies/field-enemies.ts')).toContain('setExposureForPreview(value: number): void {');
  });

  it('两场景调试快照都暴露 entryAnchor（验收断言落点不靠截图猜）', () => {
    expect(kitchen).toContain('entryAnchor: this.entryAnchor ? { ...this.entryAnchor } : null,');
    expect(kitchen).toContain('alertBar: this.alertBar?.debug() ?? null,');
    expect(cining).toContain('entryAnchor: this.entryAnchor ? { ...this.entryAnchor } : null,');
  });
});
