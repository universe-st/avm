import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * 邮件 uid=292「在梦境地图中新增『跟踪』操作」的接线护栏。
 *
 * 规则与几何在 `src/map/core/tracking.ts`（纯逻辑，test/tracking.test.ts 逐条测）；
 * 这里锁三张探索地图共用的接线口径：
 * - 公共 `ExploreScene`：每帧 syncTrack（硬暂停/世界忙/目标消失/转身丢失/入视野强制发现/HUD 显隐）、
 *   自动迈步走原 `applyMovementGuard` + `player.moveTo`、手动输入/出招/交互/潜行/对话/战斗/被逐/关停取消；
 * - `FieldEnemies`（慈宁宫 / 坤宁宫 / 数据地图）与 `KitchenSceneCore`（御膳房）提供同一组跟踪接口；
 * - HUD（探索公共 HUD + 御膳房 HUD）共用「跟踪 / 取消跟踪」文案与显隐真值；
 * - 御膳房只在常规自由探索幕（phase === 'explore'）提供跟踪，不碰跟随/应答/看飞机等剧本幕。
 */

const read = (path: string): string => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

const EXPLORE_SCENE = read('src/explore/explore-scene.ts');
const SCENE_TYPES = read('src/explore/scene-types.ts');
const TRACKING = read('src/map/core/tracking.ts');
const TRACKING_ACTION = read('src/ui/tracking-action.ts');
const EXPLORE_HUD = read('src/ui/explore-hud.ts');
const KITCHEN_HUD = read('src/ui/ch01-kitchen-hud.ts');
const CINING_HUD = read('src/ui/cining-hud.ts');
const KUNNING_HUD = read('src/ui/kunning-hud.ts');
const FIELD_ENEMIES = read('src/explore/features/enemies/field-enemies.ts');
const KITCHEN_CORE = read('src/explore/features/kitchen/kitchen-core.ts');
const PATROL = read('src/map/core/patrol.ts');
const CINING_SCENE = read('src/scenes/ch01-cining-scene.ts');
const KUNNING_SCENE = read('src/scenes/ch01-kunning-scene.ts');
const KUNNING_CORE = read('src/world/kunning-scene-core.ts');
const KITCHEN_SCENE = read('src/scenes/ch01-kitchen-scene.ts');
const DATA_MAP = read('src/explore/data-map-scene.ts');

describe('跟踪（邮件 uid=292）：公共 ExploreScene 接线', () => {
  it('每帧在 syncHud() 之后、早退与移动之前 syncTrack()', () => {
    expect(EXPLORE_SCENE).toContain('  canBackstabTracked,');
    expect(EXPLORE_SCENE).toContain('  TRACK_ATTACK_NOT_READY_NOTICE,');
    expect(EXPLORE_SCENE).toContain("from '../map/core/tracking'");
    expect(EXPLORE_SCENE).toContain("from '../ui/tracking-action'");
    expect(EXPLORE_SCENE).toContain('this.syncHud();\n    // 跟踪：状态收敛');
    expect(EXPLORE_SCENE).toContain('this.syncTrack();');
    expect(EXPLORE_SCENE.indexOf('this.syncHud();\n    // 跟踪：状态收敛')).toBeLessThan(EXPLORE_SCENE.indexOf('if (this.hardPaused()) {'));
  });

  it('syncTrack：硬暂停/世界忙/控制器不给快照/目标消失 → 取消；转身 → 立即丢失 + 入视野强制发现', () => {
    expect(EXPLORE_SCENE).toContain('if (this.hardPaused() || this.worldBusy) {\n      this.cancelTracking(\'state\');');
    expect(EXPLORE_SCENE).toContain("this.cancelTracking('target-lost');");
    expect(EXPLORE_SCENE).toContain('const sees = enemySeesPlayerAt(target, ctx.player, ctx.room, ctx.tileSize, ctx.playerHidden);');
    expect(EXPLORE_SCENE).toContain("this.cancelTracking('turned');\n          if (sees) this.forceDiscoverTrackTarget(target.id, ctx.player);");
    expect(EXPLORE_SCENE).toContain("this.cancelTracking('unreachable');");
    expect(EXPLORE_SCENE).toContain("this.cancelTracking('too-far');");
  });

  it('手动移动/摇杆/观察手势立即取消跟踪并照常走手动输入；自动驾驶仍走 applyMovementGuard + player.moveTo', () => {
    expect(EXPLORE_SCENE).toContain('if (this.trackTargetId !== null) {\n      if (moving || gaze) {\n        // 手动方向键 / 摇杆 / 观察手势');
    expect(EXPLORE_SCENE).toContain("this.cancelTracking('manual');");
    expect(EXPLORE_SCENE).toContain('this.moveByTracking(deltaMs);\n        return;');
    const moveBody = EXPLORE_SCENE.slice(
      EXPLORE_SCENE.indexOf('private moveByTracking(deltaMs: number): void {'),
      EXPLORE_SCENE.indexOf('/** 跟踪调试读数'),
    );
    expect(moveBody).toContain('this.applyMovementGuard(from, result.next, {');
    expect(moveBody).toContain('player.moveTo(guarded, facing, moved, deltaMs);');
    expect(moveBody).toContain('this.advanceFootsteps(distance);');
    expect(moveBody).toContain("this.cancelTracking('blocked');");
    expect(moveBody).toContain('TRACK_STUCK_CANCEL_MS');
  });

  it('安全状态切换：出招 / 交互 / 潜行键 / 对话 / 战斗请求与转场 / 被逐 / 传送 / 关停 都取消跟踪', () => {
    for (const reason of ['attack', 'interact', 'sneak', 'dialogue', 'battle', 'expel', 'teleport', 'shutdown']) {
      expect(EXPLORE_SCENE).toContain(`cancelTracking('${reason}')`);
    }
    expect(EXPLORE_SCENE).toContain('this.cancelTracking(\'battle\');\n    if (this.hardPaused()) return false;');
    expect(EXPLORE_SCENE).toContain('this.cancelTracking(\'dialogue\');\n    this.largeDialogue.value = settings.largeText;');
    // 跟踪中按攻击键只出跟踪目标的背刺：没到位时提示、不进战斗、保持跟踪
    expect(EXPLORE_SCENE).toContain('if (this.trackTargetId !== null) {');
    expect(EXPLORE_SCENE).toContain('!canBackstabTracked(tracked, this.player.position, this.room.tileSize)');
    expect(EXPLORE_SCENE).toContain('this.notify(TRACK_ATTACK_NOT_READY_NOTICE);');
    expect(EXPLORE_SCENE).toContain('this.performAttack();\n      this.cancelTracking(\'attack\');');
    // 非跟踪路径仍先取消跟踪再出手
    expect(EXPLORE_SCENE).toContain("this.cancelTracking('attack');\n    this.performAttack();");
  });

  it('跟踪目标同步给控制器：HUD 锁定反馈与攻击结算优先跟踪目标（不被旁边更近的敌人抢走）', () => {
    expect(EXPLORE_SCENE).toContain('protected syncTrackFocus(): void {');
    expect(EXPLORE_SCENE).toContain("this.trackSource()?.setTrackTarget?.(this.trackTargetId);");
    expect(SCENE_TYPES).toContain('readonly setTrackTarget?: (id: string | null) => void;');
    expect(FIELD_ENEMIES).toContain('setTrackTarget(id: string | null): void {');
    expect(FIELD_ENEMIES).toContain('private trackFocusId: string | null = null;');
    expect(FIELD_ENEMIES).toContain('if (this.trackFocusId !== null) {');
    expect(KITCHEN_CORE).toContain('protected override syncTrackFocus(): void {');
    expect(KITCHEN_CORE).toContain('this.trackFocusId = this.trackTargetId;');
    expect(KITCHEN_CORE).toContain('if (this.trackFocusId !== null) {');
  });

  it('桌面 T 键与 HUD 共用 toggleTracking；init() 复位、SHUTDOWN 摘键盘监听', () => {
    expect(EXPLORE_SCENE).toContain('keyboard.on(`keydown-${TRACK_ACTION_KEY}`, this.onTrackKey, this);');
    expect(EXPLORE_SCENE).toContain('keyboard.off(`keydown-${TRACK_ACTION_KEY}`, this.onTrackKey, this);');
    expect(EXPLORE_SCENE).toContain('private onTrackKey(event: KeyboardEvent): void {');
    expect(EXPLORE_SCENE).toContain('protected onTrackAction(): void {\n    audioDirector.playClick();\n    this.toggleTracking();');
    expect(EXPLORE_SCENE).toContain('this.trackTargetId = null;\n    this.trackTargetView = null;\n    this.trackPlan = null;');
  });

  it('探索敌人 HUD 视图可携带跟踪接口（FieldEnemies 结构等价）', () => {
    expect(SCENE_TYPES).toContain('readonly trackEnemies?: () => readonly TrackEnemyView[] | null;');
    expect(SCENE_TYPES).toContain('readonly trackPlayerHidden?: boolean;');
    expect(SCENE_TYPES).toContain('readonly forceDiscoverTrackTarget?: (id: string, player: MapPoint) => boolean;');
  });
});

describe('跟踪（邮件 uid=292）：两套巡逻/偷袭控制器同一组接口', () => {
  it('FieldEnemies（慈宁宫 / 坤宁宫 / 数据地图）：快照、原口径藏身、原巡逻单元强制发现', () => {
    expect(FIELD_ENEMIES).toContain('trackEnemies(): readonly TrackEnemyView[] | null {');
    expect(FIELD_ENEMIES).toContain('if (!this.alive || this.busy || this.ctx.isWorldPaused()) return null;');
    expect(FIELD_ENEMIES).toContain('if (this.yieldActive || disguiseActive(this.disguise)) return null;');
    expect(FIELD_ENEMIES).toContain('get trackPlayerHidden(): boolean {');
    expect(FIELD_ENEMIES).toContain('|| this.graceMs > 0');
    expect(FIELD_ENEMIES).toContain('forceDiscoverTrackTarget(id: string, player: MapPoint): boolean {');
    expect(FIELD_ENEMIES).toContain('const entry = this.liveEnemyById.get(id);');
    expect(FIELD_ENEMIES).toContain('entry.unit.discoverPlayer(player);');
    // 与 stepPatrols 的视野口径同源
    expect(FIELD_ENEMIES).toContain('const canSee = posture > 0 && this.graceMs <= 0;');
  });

  it('御膳房 KitchenSceneCore：只在常规自由探索幕（phase === explore）提供；伪装/躲藏/演出/出招一律不提供', () => {
    expect(KITCHEN_CORE).toContain('protected override trackEnemies(): readonly TrackEnemyView[] | null {');
    expect(KITCHEN_CORE).toContain("this.phase !== 'explore'");
    expect(KITCHEN_CORE).toContain('|| this.hidden !== null');
    expect(KITCHEN_CORE).toContain('|| this.disguised');
    expect(KITCHEN_CORE).toContain('|| this.stealthDisguised');
    expect(KITCHEN_CORE).toContain('|| this.encountering');
    expect(KITCHEN_CORE).toContain('|| this.strikePlaying');
    expect(KITCHEN_CORE).toContain('protected override trackPlayerHidden(): boolean {\n    return this.hidden !== null || this.disguised || this.stealthDisguised;');
    expect(KITCHEN_CORE).toContain('protected override forceDiscoverTrackTarget(id: string, player: MapPoint): boolean {');
    expect(KITCHEN_CORE).toContain('enemy.unit.discoverPlayer(player);');
  });

  it('PatrolUnit：discoverPlayer 直接进入 chase + alert=1（感叹号状态），provoke 复用同终点', () => {
    expect(PATROL).toContain('discoverPlayer(target: MapPoint): void {');
    expect(PATROL).toContain("this.phaseValue = 'chase';\n    this.alertValue = 1;\n    this.lastSeen = { x: target.x, y: target.y };");
    expect(PATROL).toContain('provoke(target: MapPoint): void {\n    this.discoverPlayer(target);\n  }');
    // 不直接送进战斗：发现方法里不设置 caught / 不调战斗
    const discover = PATROL.slice(
      PATROL.indexOf('discoverPlayer(target: MapPoint): void {'),
      PATROL.indexOf('get snapshot(): PatrolSnapshot'),
    );
    expect(discover).not.toContain('caughtValue = true');
    expect(discover).not.toContain('battle');
  });
});

describe('跟踪（邮件 uid=292）：三图锚点 / HUD 唯一真值', () => {
  it('公共探索 HUD 与御膳房 HUD 都渲染「跟踪 / 取消跟踪」键，位置在操作盒上方（不占三键槽位）', () => {
    for (const src of [EXPLORE_HUD, KITCHEN_HUD]) {
      expect(src).toContain("from './tracking-action'");
      expect(src).toContain('trackingActionVisible(');
      expect(src).toContain('trackingActionLabel(');
      expect(src).toContain('TRACK_ACTION_WIDTH');
      expect(src).toContain('readonly trackActive?: Ref<boolean>;');
      expect(src).toContain('readonly trackAvailable?: Ref<boolean>;');
      expect(src).toContain('readonly onTrack?: () => void;');
      expect(src).toContain("width: TRACK_ACTION_WIDTH,");
      expect(src).toContain('height: slots.sneak.height,');
    }
    expect(EXPLORE_HUD).toContain('name: `${controlPrefix}-key-track`');
    expect(KITCHEN_HUD).toContain("name: 'kitchen-key-track'");
    // 跟踪键 Row 在 sneakHint Text 之前、Absolute 操作盒之前（Column 流式布局，隐藏时 collapse）
    for (const src of [EXPLORE_HUD, KITCHEN_HUD]) {
      const trackRowAt = src.indexOf('visible: () => trackingActionVisible(');
      expect(trackRowAt).toBeGreaterThan(0);
      expect(trackRowAt).toBeLessThan(src.indexOf('Absolute({ name:', trackRowAt));
      expect(src).toContain("trackIcon.setTexture(active ? UI_ICON_KEYS.back : UI_ICON_KEYS.move);");
    }
    expect(CINING_HUD).toContain('readonly trackActive?: Ref<boolean>;');
    expect(KUNNING_HUD).toContain('readonly trackActive?: Ref<boolean>;');
  });

  it('三张地图的 HUD 装配与调试快照都接入跟踪（慈宁宫 / 坤宁宫 / 御膳房 / 数据地图）', () => {
    for (const src of [CINING_SCENE, KUNNING_SCENE, KITCHEN_SCENE, DATA_MAP]) {
      expect(src).toContain('trackActive: this.trackActive,');
      expect(src).toContain('trackAvailable: this.trackAvailable,');
      expect(src).toContain('onTrack: () => this.onTrackAction(),');
    }
    expect(CINING_SCENE).toContain('track: this.trackDebug(),');
    expect(DATA_MAP).toContain('track: this.trackDebug(),');
    expect(KUNNING_CORE).toContain('track: this.trackDebug(),');
    expect(KITCHEN_CORE).toContain('track: this.trackDebug(),');
    expect(KITCHEN_SCENE).toContain('this.onTrackAction()');
  });

  it('纯逻辑模块无 Phaser / 无随机 / 无新依赖', () => {
    for (const src of [TRACKING, TRACKING_ACTION]) {
      expect(src).not.toContain("from 'phaser'");
      expect(src).not.toContain('Math.random');
    }
  });
});
