import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * 御膳房「打完一场回来还能再打」的结构护栏。
 *
 * 2026-11-29 用户实测：战斗结束回到御膳房之后，再遇怪**不触发战斗**，
 * 而且人被扔回柴房出生点。根因是两个字段挂在场景实例上却没人复位：
 * - `encountering` 一旦置 true，`beginEncounter` 就永远早退；
 * - `clearedEnemies` 一直累加，下次从标题重进时那只怪也不会再刷。
 *
 * 静态护栏只能证明「接线还在」，真正的行为要靠 `kernel`/实机脚本验；
 * 但这两个 bug 都是「少一行复位」型的，源码断言足够拦住返祖。
 */
const SOURCE = readFileSync(
  resolve(process.cwd(), 'src/scenes/ch01-kitchen-scene.ts'),
  'utf8',
) + '\n' + readFileSync(resolve(process.cwd(), 'src/explore/features/kitchen/kitchen-core.ts'), 'utf8')
  .replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable(');
const BATTLE_SOURCE = readFileSync(
  resolve(process.cwd(), 'src/scenes/battle-ch01-scene.ts'),
  'utf8',
);
const BASE_SOURCE = readFileSync(
  resolve(process.cwd(), 'src/explore/explore-scene.ts'),
  'utf8',
);

function blockOf(startPattern: string, endPattern: string): string {
  const start = SOURCE.indexOf(startPattern);
  expect(start, `找不到：${startPattern}`).toBeGreaterThanOrEqual(0);
  const end = SOURCE.indexOf(endPattern, start);
  expect(end, `找不到：${endPattern}`).toBeGreaterThan(start);
  return SOURCE.slice(start, end);
}

describe('御膳房遭遇战的生命周期', () => {
  it('init() 每次进入都复位 encountering / clearedEnemies', () => {
    const init = blockOf('  override init(data: unknown): void {', '  protected override get mapId()');
    expect(init).toMatch(/this\.encountering = false/);
    expect(init).toMatch(/this\.clearedEnemies\.clear\(\)/);
  });

  it('resetState() 复位 encountering，但**不许**清 retry 状态', () => {
    const reset = blockOf('  private resetState(): void {', '  protected override createWorldModules(): void {');
    expect(reset).toMatch(/this\.encountering = false/);
    // 2026-11-29 实机 bug：create() 先 resetState() 再 startFromPhase，
    // resetState 里清 retryPoint/clearedEnemies 会把 init() 读进来的「遇敌点 / 已清怪」擦掉
    // → 打完一场被扔回御膳房入口、被打死的怪复活。
    expect(reset).not.toMatch(/this\.retryPoint = null/);
    expect(reset).not.toMatch(/this\.clearedEnemies\.clear\(\)/);
  });

  it('retry 状态只在 init() 里清（每次进入都先清，不会继承上一轮）', () => {
    const init = blockOf('  override init(data: unknown): void {', '    if (isStageLaunchContext(data)) {');
    expect(init).toMatch(/this\.clearedEnemies\.clear\(\)/);
    expect(init).toMatch(/this\.retryPoint = null/);
  });

  it('进战斗时把遇敌点一起传给战斗场景，回来不落出生点', () => {
    const begin = blockOf('  private beginEncounter(', '  private beginPairDialogue(');
    expect(begin).toMatch(/point/);
    expect(begin).toMatch(/heading: this\.headingRad/);
    expect(begin).toMatch(/returnTo: 'kitchen'/);
    // 战斗编制：追击数 × 2 由战斗侧算，这里只传追击数。
    expect(begin).toMatch(/chasers:/);
    expect(begin).toMatch(/initiative/);
  });

  it('战斗回来优先落遇敌点，并给一段不涨警觉的宽限', () => {
    const world = blockOf('  protected override applyEntryPosition(): void {', '  protected override hardPaused(): boolean {');
    expect(world).toMatch(/this\.retryPoint/);
    const start = blockOf('  private startFromPhase(): void {', '  private applyPreviewKnobs(): void {');
    expect(start).toMatch(/gazeGraceUntil = this\.time\.now \+ REENTRY_GRACE_MS/);
  });

  it('背刺成功走演出但**不进战斗**：变成对方的样子 10 秒（邮件 255 第 5 条）', () => {
    const attack = blockOf('  private onAttack(): void {', '  private removeClearedEnemy(');
    // 唯一判定在纯逻辑模块里。
    expect(attack).toMatch(/resolveEngagement\(/);
    // stealth 分支：怪从地图消失 + 换上被刺者的样子，然后 return（不 beginEncounter）。
    expect(attack).toMatch(/this\.removeClearedEnemy\(target\)/);
    expect(attack).toMatch(/this\.beginStealthDisguise\(target\.battleKind\)/);
    expect(attack).toMatch(/if \(stealth\) \{[\s\S]*?return;/);
    // 战斗分支仍走公共出招演出（冲刺/串帧在 ExploreAttackController 里），但不播「崩解」（人还要打）。
    expect(attack).toMatch(/this\.attackFx\?\.play\(/);
    expect(attack).toMatch(/if \(stealth\) target\.dissolve/);
    const controller = readFileSync('src/world/explore-attack-controller.ts', 'utf8');
    expect(controller).toContain('setStrikeOverride(true)');
    expect(controller).toContain('showStrikeFrame(CH01_Q_BACKSTAB.key');
    // 剧本秒杀（草堆老肯）必须仍走 doTakedown，不能变成普通攻击。
    expect(attack).toMatch(/this\.doTakedown\(\)/);
  });

  it('被追上 = 敌方先手，不再按「在不在玩家视野里」分支（邮件 255 第 5 条第 4 款）', () => {
    const patrols = blockOf('  private updatePatrols(dt: number): void {', '  /** 喊人：');
    expect(patrols).toMatch(/initiative: 'enemy'/);
    expect(patrols).not.toMatch(/contactInitiative/);
    expect(patrols).not.toMatch(/isOutsidePlayerView/);
  });

  it('已清怪扛过失败重开与读档（邮件 255 第 5 条）', () => {
    // 失败重开把本次运行清掉的巡逻一起带回去（逗号分隔）。
    expect(SOURCE).toContain("cleared: [...this.clearedEnemies].join(',')");
    // init() 按逗号拆开（战斗回来仍只有一个 id，两种都认）。
    expect(SOURCE).toContain("data.cleared.split(',')");
    // 存档写 flags['kitchen.cleared']，读档补回 clearedEnemies。
    expect(SOURCE).toContain("'kitchen.cleared'");
    expect(SOURCE).toContain("this.restore?.flags['kitchen.cleared']");
  });

  it('警觉满格回到本次进入落点（不是固定地图入口/检查点；邮件 uid=286）', () => {
    const reenter = blockOf('  private reenter(): void {', '  private beginExpelPreview(): void {');
    expect(reenter).toMatch(/const anchor = this\.entryAnchor/);
    expect(reenter).toContain('exploreEntryAnchorTarget(anchor)');
    expect(reenter).toContain('this.player?.moveTo(landing.position, landing.facing, false, 0);');
    expect(reenter).not.toMatch(/this\.gateOpen\s*\?/);
    expect(SOURCE).toContain('this.entryAnchor = captureExploreEntryAnchor(');
  });

  it('追踪幕被巡逻看见：先播发现者台词，再判负，绝不进战斗', () => {
    const patrols = blockOf('  private updatePatrols(dt: number): void {', '  /** 喊人：');
    expect(patrols).toMatch(/this\.isTrackingAct/);
    expect(patrols).toMatch(/this\.failSpotted\(trackingSpotterForKind\(enemy\.battleKind\)\)/);
    const failSpotted = blockOf(
      '  private failSpotted(spotter: TrackingSpotter): void {',
      '  private fail(cause: KitchenFailure, checkpoint: KitchenCheckpoint): void {',
    );
    expect(failSpotted).toMatch(/trackingCheckpointFor\(phase\)/);
    expect(failSpotted).toMatch(/this\.fail\(\{ spotter \}, checkpoint\)/);
    expect(failSpotted).not.toMatch(/beginEncounter/);
  });

  it('行踪暴露重试携带原检查点、清怪记录和预览标记', () => {
    const retry = blockOf('  private fail(cause: KitchenFailure, checkpoint: KitchenCheckpoint): void {', '  private clearActionHud');
    expect(retry).toContain('openKitchenFailCard(');
    expect(retry).toContain('retry: checkpoint');
    expect(retry).toContain('preview: this.preview');
    expect(retry).toContain('this.clearedEnemies');
    expect(retry).not.toContain('this.expel()');
  });

  it('警觉度满格走驱逐：短转场后自动送回，不弹对话、不走失败卡（邮件 uid=286）', () => {
    const patrols = blockOf('  private updatePatrols(dt: number): void {', '  /** 喊人：');
    expect(patrols).toMatch(/this\.expel\(\)/);
    const expel = blockOf('  private expel(): void {', '  private updateExpelHint(): void {');
    expect(expel).toMatch(/this\.phase = 'expelled'/);
    expect(expel).not.toMatch(/openKitchenFailCard/);
    expect(expel).not.toMatch(/startDialogue/);
    expect(expel).toContain('this.expelReturnTimer = this.time.delayedCall(');
    expect(expel).toContain('this.reenter();');
    expect(SOURCE).not.toContain('startExpelDialogue');
    expect(SOURCE).not.toContain('KITCHEN_NODES.expelled');
  });
});

describe('战斗侧：回来要带遇敌点', () => {
  it('胜利/战败回御膳房都带 point（遇敌点）', () => {
    /**
     * 2026-12-19 慈宁宫 C3 把「胜利/失败各写一份返场 payload」收进了一个 `returnToOrigin(victory)`：
     * 两份手写 payload 是「加第三个 arena 就漏一处」的来源（慈宁宫就是这么被判出来的）。
     * 覆盖没有削弱，反而更死：胜利与失败都必须走同一个出口，且那个出口的御膳房分支必须带 point。
     */
    const victory = BATTLE_SOURCE.slice(
      BATTLE_SOURCE.indexOf('private showVictoryOverlay'),
      BATTLE_SOURCE.indexOf('private showDefeatOverlay'),
    );
    const defeat = BATTLE_SOURCE.slice(
      BATTLE_SOURCE.indexOf('private showDefeatOverlay'),
      BATTLE_SOURCE.indexOf('private openMenu'),
    );
    expect(victory).toContain('this.returnToOrigin(true);');
    expect(defeat).toContain('this.returnToOrigin(false);');
    const helper = BATTLE_SOURCE.slice(
      BATTLE_SOURCE.indexOf('private returnToOrigin'),
      BATTLE_SOURCE.indexOf('private showVictoryOverlay'),
    );
    expect(helper).toContain("enterModule(this, 'ch01Kitchen'");
    expect(helper).toMatch(/point: this\.launchPoint/);
    // 返场目标由 arena 决定：御膳房回厨房，不能被慈宁宫分支吃掉。
    expect(helper).toContain("if (this.launchReturnTo === 'kitchen' || this.isKitchen)");
  });

  it('动态遭遇由 buildKitchenEncounter 生成，而不是复用写死的双怪', () => {
    // `as KitchenEncounterInput`：`encounter` 字段是「御膳房 | 慈宁宫」的联合，收窄后才交给建造器。
    expect(BATTLE_SOURCE).toMatch(/buildKitchenEncounter\(launch\.encounter as KitchenEncounterInput\)/);
    // 预览旋钮：enemies / initiative。
    expect(BATTLE_SOURCE).toMatch(/stageParam\(context, 'enemies'\)/);
  });
});

describe('怪物行走动画（2026-11-29 用户实测）', () => {
  it('updateAnimation 不许再因为「是厨系」而跳过行走帧', () => {
    const enemy = readFileSync(
      resolve(process.cwd(), 'src/actors/kitchen-enemy.ts'),
      'utf8',
    );
    const body = enemy
      .slice(
        enemy.indexOf('updateAnimation(dtMs: number): void {'),
        enemy.indexOf('/**', enemy.indexOf('updateAnimation(dtMs: number): void {') + 10),
      )
      // 注释里会提到旧写法，先去掉注释再断言。
      .replace(/^\s*\/\/.*$/gm, '');
    // 旧写法 `if (!moved || this.cook)` 会让会追人的厨子直接平移过去。
    expect(body).not.toMatch(/\|\|\s*this\.cook/);
    expect(body).toMatch(/if \(!moved\)/);
  });
});

describe('探索记忆与地图入口（2026-11-29）', () => {
  it('explored 必须来自房间记忆，不许在 resetState 里 new 一个空集合', () => {
    const reset = blockOf('  private resetState(): void {', '  protected override createWorldModules(): void {');
    const prepare = blockOf('  protected override prepareFogMemory(): void {', '  protected override setExploredInState(): void {');
    expect(prepare).toMatch(/this\.explored = fogMemoryFor\(this\.room\.id\)\.tiles/);
    expect(reset).not.toMatch(/this\.explored = new Set/);
  });

  it('SHUTDOWN 先把探索遮罩存进记忆再销毁纹理', () => {
    const shutdown = blockOf('  protected override destroyMapModules(): void {', '  private get hidden(): string | null {');
    const save = shutdown.indexOf('rememberFogMask(');
    const destroy = shutdown.indexOf('this.exploredCanvas = null;');
    expect(save).toBeGreaterThanOrEqual(0);
    expect(destroy).toBeGreaterThan(save);
  });

  it('只有「从头进本节」才清空探索记忆（战斗回来/读档/从慈宁宫返回保留）', () => {
    const init = blockOf('  override init(data: unknown): void {', '  protected override get mapId()');
    expect(init).toMatch(/if \(!this\.retried && !this\.restore && !this\.postgame\) clearFogMemory\(CH01_KITCHEN_ROOM\.id\)/);
  });

  it('HUD 有地图入口，且场景真的把它接到 openMap', () => {
    const hud = readFileSync(resolve(process.cwd(), 'src/ui/ch01-kitchen-hud.ts'), 'utf8');
    expect(hud).toMatch(/readonly onMap: \(\) => void/);
    expect(hud).toMatch(/onMap: model\.onMap/);
    expect(SOURCE).toMatch(/onMap: \(\) => \{[\s\S]{0,120}?this\.openMap\(\);/);
    // 地图按钮是开关：开着再点就关（真机曾出现「关不掉」，这里锁住第二条关闭路径）。
    expect(SOURCE).toMatch(/if \(this\.mapOpen\) this\.closeMap\(\);/);
  });

  it('地图预览走公共 drawAreaMap：只画已探索格、未探索整格涂黑（场景不再复制画布代码）', () => {
    expect(SOURCE).toContain("from '../ui/area-map'");
    expect(BASE_SOURCE).toContain('new AreaMapController(');
    expect(SOURCE).not.toMatch(/buildMapPreview/);
    const mapSection = blockOf('  protected override areaMap(): AreaMapController {', '  protected override get mapOpen(): boolean {');
    expect(mapSection).not.toMatch(/createCanvas|drawImage|getSourceImage|fillRect\(/);
    const areaMap = readFileSync(resolve(process.cwd(), 'src/ui/area-map.ts'), 'utf8');
    const draw = readFileSync(resolve(process.cwd(), 'src/ui/area-map-draw.ts'), 'utf8');
    const model = readFileSync(resolve(process.cwd(), 'src/ui/area-map-model.ts'), 'utf8');
    expect(draw).toMatch(/if \(explored\.has\(tileKey\(col, row\)\)\) continue;/);
    expect(draw).toContain('ctx.fillRect(col * tile, row * tile, tile + 0.5, tile + 0.5)');
    expect(draw).toContain('AREA_MAP_PALETTE.background');
    expect(model).toContain("background: '#05060a'");
    expect(areaMap).toContain('drawAreaMap(scene, spec.draw, spec.textureKey)');
    // 御膳房仍提供自己的整图底图与分区数据（行为不变）。
    const open = blockOf('  private openMap(', '  protected override closeMap(): void {');
    expect(open).toContain('terrain: { single: CH01_KITCHEN_ASSET_KEYS.map.kitchen }');
    expect(open).toContain('zones: KITCHEN_ZONES');
    expect(open).toMatch(/explored: this\.explored/);
  });
});

describe('地图是可关闭的原生层（2026-11-29 真机「关不掉」返修）', () => {
  it('不再用 Compose 模态画地图（真机上只剩空框、关不掉）；改用公共 AreaMapController 原生屏幕层', () => {
    expect(SOURCE).not.toMatch(/openKitchenMapModal/);
    expect(BASE_SOURCE).toMatch(/protected areaMapCtl: AreaMapController \| null = null/);
    expect(SOURCE).toContain('new AreaMapController({');
    const areaMap = readFileSync(resolve(process.cwd(), 'src/ui/area-map.ts'), 'utf8');
    expect(areaMap).toContain('setDepth(SCREEN_LAYERS.stamp + 2)');
    expect(areaMap).toContain('scene.add.rectangle(');
    expect(areaMap).toContain('AREA_MAP_SCRIM.color, AREA_MAP_SCRIM.alpha');
    expect(areaMap).toContain('.setScrollFactor(0)');
  });

  it('至少三条关闭路径：点任意处 / 返回键 / 地图按钮再点一次', () => {
    const areaMap = readFileSync(resolve(process.cwd(), 'src/ui/area-map.ts'), 'utf8');
    const pointer = areaMap.slice(areaMap.indexOf('  private onPointerDown(): void {'), areaMap.indexOf('  close(): void {'));
    expect(areaMap).toContain("scene.input.on('pointerdown', this.onPointerDown, this)");
    expect(areaMap).toContain("scene.input.off('pointerdown', this.onPointerDown, this)");
    expect(pointer).toContain('if (this.options.isPointerCloseBlocked?.() === true) return;');
    expect(pointer).toContain('this.close()');
    expect(pointer).toContain('this.options.scene.time.now < this.ignoreUntil');
    // 御膳房：首次看地图的教学聚光打开期间，点击只推进聚光不关地图。
    expect(SOURCE).toContain('isPointerCloseBlocked: () => this.tutorial?.active === true');
    const back = blockOf('  protected override onBack(): boolean {', '  private resetState(): void {');
    expect(back).toMatch(/if \(this\.mapOpen\) \{[\s\S]{0,80}?this\.closeMap\(\);/);
    // 地图按钮开关：开着再点就关。
    expect(SOURCE).toMatch(/if \(this\.mapOpen\) this\.closeMap\(\);/);
  });

  it('打开地图会收掉底部操作条并暂停世界', () => {
    const open = blockOf('  private openMap(', '  protected override closeMap(): void {');
    expect(open).toMatch(/this\.actionHidden\.value = true/);
    expect(open).toContain('this.joystick?.setEnabled(false)');
    expect(open).toContain('this.areaMap().open({');
    const model = readFileSync(resolve(process.cwd(), 'src/ui/area-map-model.ts'), 'utf8');
    const areaMap = readFileSync(resolve(process.cwd(), 'src/ui/area-map.ts'), 'utf8');
    expect(model).toContain('export const AREA_MAP_IGNORE_POINTER_MS = 160;');
    expect(areaMap).toContain('scene.time.now + (this.options.ignorePointerMs ?? AREA_MAP_IGNORE_POINTER_MS)');
    // 关闭后恢复底部操作条并还控制权（场景 onClosed 回调）。
    expect(SOURCE).toMatch(/onClosed: \(\) => \{\s*this\.actionHidden\.value = false;\s*this\.restoreControl\(\);/);
  });
});

describe('控制权借还（2026-11-29 锅盖卡人）', () => {
  it('每段对话收尾都必须把控制权还回来（finishDialogue 里 done?.() 之后调 restoreControl）', () => {
    const finish = blockOf('  private finishKitchenDialogue(): void {', '  /**\n   * 「现在能不能动」的唯一判定。');
    const doneAt = finish.indexOf('done?.();');
    const restoreAt = finish.indexOf('this.restoreControl();');
    expect(doneAt).toBeGreaterThanOrEqual(0);
    expect(restoreAt).toBeGreaterThan(doneAt);
  });

  it('restoreControl 是全场景唯一的「能不能动」判定，且列出了所有压着控制权的状态', () => {
    const restore = BASE_SOURCE.slice(BASE_SOURCE.indexOf('protected hardPaused(): boolean'), BASE_SOURCE.indexOf('private setSneak('))
      + blockOf('  protected override hardPaused(): boolean {', '  protected override get worldBusy()')
      + blockOf('  protected override get worldBusy(): boolean {', '  protected override questViewsForState()')
      + blockOf('  private restoreControl(): void {', '  private failSpotted(');
    for (const gate of [
      'this.ended',
      'this.dialogue !== null',
      'this.cardVisible',
      'this.warping',
      'this.strikePlaying',
      'this.encountering',
      'this.hidden !== null',
      'this.mapOpen',
      'this.menuModal?.open === true',
      "this.phase === 'expelled'",
      "this.phase === 'done'",
      "this.phase === 'failed'",
    ]) {
      expect(restore).toContain(gate);
    }
    expect(restore).toMatch(/this\.joystick\.syncEnabled\(!blocked\)/);
  });

  it('startDialogue 不许自己关摇杆（必须走统一判定，否则缓存/开关会失同步）', () => {
    const start = blockOf('  protected override startDialogue(', '  protected override handleDialogueEvents(');
    expect(start).not.toMatch(/joystick\?\.setEnabled/);
    expect(start).toMatch(/this\.restoreControl\(\)/);
  });

  it('update 每帧先收敛控制权（任何提前 return 都不会把摇杆留在禁用态）', () => {
    // 必须在任何早退（菜单/卡片/结局）之前收敛一次：签名后的第一句就是它。
    expect(SOURCE).toMatch(
      /override update\(time: number, delta: number\): void \{\s*(?:\/\/[^\n]*\n\s*)*this\.restoreControl\(\);/,
    );
  });
});
