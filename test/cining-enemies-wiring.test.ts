import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CiningEnemies } from '../src/world/cining-enemies';
import type { CiningEnemiesApi } from '../src/scenes/cining-context';

/**
 * C3 慈宁宫敌人模块的结构护栏（Node 环境不跑 Phaser，行为由纯逻辑单测 + 实机截图覆盖）。
 *
 * 这里拦的是「少一行 / 走错门」型回归：背刺不进战斗、掉落走慈宁宫表、
 * 钥匙落点先写进周目状态再 changed、重映不发收益、非可视不画怪/锥。
 */

const WORLD = readFileSync(resolve(process.cwd(), 'src/explore/features/enemies/field-enemies.ts'), 'utf8');
const ACTOR = readFileSync(resolve(process.cwd(), 'src/actors/cining-enemy.ts'), 'utf8');
const DISGUISE = readFileSync(resolve(process.cwd(), 'src/actors/cining-disguise.ts'), 'utf8');

/** 类型级：`CiningEnemies` 必须能当 C2 的 `CiningEnemiesApi` 用（契约不兼容这里先红）。 */
type Assert<T extends true> = T;
const apiCompat: Assert<CiningEnemies extends CiningEnemiesApi ? true : false> = true;
const puzzleSurface: Assert<
  CiningEnemies extends {
    readonly disguiseId: string | null;
    readonly flowerIdentity: boolean;
    readonly echoAvailable: boolean;
    startEcho(): void;
  } ? true : false
> = true;

function blockOf(source: string, startPattern: string, endPattern: string): string {
  const start = source.indexOf(startPattern);
  expect(start, `找不到：${startPattern}`).toBeGreaterThanOrEqual(0);
  const end = source.indexOf(endPattern, start + startPattern.length);
  expect(end, `找不到（在 ${startPattern} 之后）：${endPattern}`).toBeGreaterThan(start);
  return source.slice(start, end);
}

describe('C3 接口面（C2 / C4 契约）', () => {
  it('类型层可赋值给 C2 的 CiningEnemiesApi 与 C4 的只读面', () => {
    expect(apiCompat).toBe(true);
    expect(puzzleSurface).toBe(true);
  });

  it('公开方法齐全：update / attack / pickup / startEcho / destroy / debug', () => {
    for (const sig of [
      '  update(dtMs: number): void {',
      '  attack(): void {',
      '  pickup(): FieldEnemyAction | null {',
      '  startEcho(): void {',
      '  destroy(): void {',
      '  debug(): unknown {',
    ]) {
      expect(WORLD, `缺 ${sig.trim()}`).toContain(sig);
    }
  });

  it('只读字段齐全：disguiseId / flowerIdentity / echoAvailable / attackLabel / busy / exposure', () => {
    expect(WORLD).toContain('  get disguiseId(): string | null {');
    expect(WORLD).toContain('  get flowerIdentity(): boolean {');
    expect(WORLD).toContain('  get echoAvailable(): boolean {');
    expect(WORLD).toContain('  get attackLabel(): string | null {');
    expect(WORLD).toContain('  get busy(): boolean {');
    expect(WORLD).toContain('  get exposure(): number {');
  });

  it('铜镜身份判定与 C4 对齐：disguiseId === "flower" ⇔ flowerIdentity', () => {
    expect(WORLD).toContain('return disguiseIsFlower(this.disguise, CINING_FLOWER_ID);');
    const rules = readFileSync(
      resolve(process.cwd(), 'src/map/core/cining-enemy-rules.ts'),
      'utf8',
    );
    expect(rules).toContain('return disguiseActive(state) && state.enemyId === flowerId;');
    expect(readFileSync(resolve(process.cwd(), 'src/map/core/cining-enemy-roles.ts'), 'utf8'))
      .toContain("export const CINING_FLOWER_ID = 'flower';");
  });
});

describe('攻击结算唯一真值 resolveEngagement（瞄准反馈同源）', () => {
  it('真实巡逻的结算只来自 resolveEngagement()', () => {
    const fn = blockOf(WORLD, '  private engagementFor(entry: LiveEnemy): Engagement {', '  private engagementForEcho(');
    expect(fn).toContain('resolveEngagement({');
    expect(fn).toContain('enemyFacingRad: entry.unit.facingRad');
    expect(fn).toContain('alert: entry.unit.alert');
    expect(fn).toContain('phase: entry.unit.phase');
    expect(fn).toContain('tileSize: this.ctx.room.tileSize');
  });

  it('attackLabel 读同一个 resolveTarget() 的 reason → attackStateFromReason / attackVerbFor', () => {
    const fn = blockOf(WORLD, '  private updateAttackLabel(): void {', '  /**\n   * 发起一次出招演出');
    expect(fn).toContain('const target = this.resolveTarget();');
    expect(fn).toContain('attackStateFromReason(target.engagement.reason)');
    expect(fn).toContain('interactHint(attackVerbFor(state), CINING_ATTACK_KEY)');
    // 不允许在 UI 侧自己写背刺/警觉判断
    expect(fn).not.toMatch(/canBackstab|gradeAmbush/);
  });

  it('attack(): 所有出招都经公共控制器的 playStrike()；活怪按 backstabEntersBattle 分流背刺秒杀 / 进战', () => {
    const fn = blockOf(WORLD, '  attack(): void {', '  /**\n   * 地面拾取');
    // 四个分支（映影正面/映影背刺/活怪背刺秒杀/活怪进战）全部走同一条出招时间线。
    expect(fn.match(/this\.playStrike\(/g)?.length).toBe(4);
    // 活怪分支：只有「软目标背刺」（backstab && !backstabEntersBattle(kind)）走 finishBackstabLive 不进战；
    // 其余（含金吾卫背刺进战）先在出手位置/朝向算好战况（request），再 playStrike，
    // requestBattle 只在收势回调里调用——冲刺不会带偏战败返场点（point）。
    const liveAt = fn.indexOf('const live = target.live;');
    expect(liveAt).toBeGreaterThan(0);
    const liveBranch = fn.slice(liveAt);
    expect(liveBranch).toContain("const backstab = target.engagement.mode === 'stealth';");
    expect(liveBranch).toContain('if (backstab && !backstabEntersBattle(live.spec.kind)) {');
    const stealthAt = liveBranch.indexOf('this.playStrike(live, null, () => this.finishBackstabLive(live));');
    expect(stealthAt).toBeGreaterThan(0);
    expect(liveBranch.slice(stealthAt, liveBranch.indexOf('return;', stealthAt))).not.toContain('requestBattle');
    const requestAt = liveBranch.indexOf('const request = this.options.battle.buildRequest({');
    const playAt = liveBranch.indexOf('this.playStrike(live, null, () => {', requestAt);
    const battleAt = liveBranch.indexOf('this.requestBattle(request);', playAt);
    expect(requestAt).toBeGreaterThan(stealthAt);
    expect(playAt).toBeGreaterThan(requestAt);
    expect(battleAt).toBeGreaterThan(playAt);
    const requestBlock = liveBranch.slice(requestAt, playAt);
    expect(requestBlock).toContain('point: this.battlePoint(),');
    // 金吾卫背刺仍算偷袭：进战首手改判我方先手 party；普通路径仍用 resolveEngagement 的原 initiative。
    expect(requestBlock).toContain("initiative: backstab ? 'party' : target.engagement.initiative,");
    expect(requestBlock).toContain("chase: target.engagement.reason === 'chase',");
  });

  it('被追上 → 敌方先手；? → 我方先手（team party）；! → 按速度（null）', () => {
    expect(WORLD).toContain("initiative: 'enemy',");
    expect(WORLD).toContain("initiative: backstab ? 'party' : target.engagement.initiative,");
    expect(WORLD).toContain("initiative: target.engagement.mode === 'stealth' ? 'party' : target.engagement.initiative,");
    expect(WORLD).toContain("chase: target.engagement.reason === 'chase',");
    expect(WORLD).toContain('chase: true,');
  });

  it('战斗交手只通过 ctx.battle(request)，不自己切场景', () => {
    expect(WORLD).toContain('this.ctx.battle(request)');
    expect(WORLD).not.toMatch(/scene\.start\(|enterModule|battleCining|ch01Cining/);
  });

  it('战斗请求字段与 battle 契约一致：chasers/kinds/initiative/chase/keyHolder/clearedIds/point', () => {
    const fn = blockOf(WORLD, '  private startCatchBattle(caught: LiveEnemy): void {', '  private requestBattle(');
    for (const field of ['chasers:', 'kinds:', 'initiative:', 'chase:', 'keyHolder:', 'clearedIds:', 'point:']) {
      expect(fn, `被追上进战的请求缺 ${field}`).toContain(field);
    }
    expect(fn).toContain("keyHolder: ids.includes(CINING_KEY_ID),");
    expect(fn).toContain('clearedIds: ids,');
  });

  it('主动攻击只报这一只：clearedIds=[live.spec.id]、keyHolder=live.spec.keyCarrier', () => {
    const fn = blockOf(WORLD, '  attack(): void {', '  /**\n   * 地面拾取');
    expect(fn).toContain('keyHolder: live.spec.keyCarrier,');
    expect(fn).toContain('clearedIds: [live.spec.id],');
    expect(fn).toContain('chasers: 1,');
  });

  it('战斗交接 busy 自带墙钟超时，场景不调 update 也不会永久冻住控制', () => {
    expect(WORLD).toContain('this.ctx.now() < this.strikeDeadline');
    expect(WORLD).toContain('this.ctx.now() < this.battlePendingUntil');
    expect(WORLD).toContain('private releaseStaleBattle(): void {');
    expect(WORLD).toContain('resumeAfterReturn(graceMs = CINING_EXPOSURE_GRACE_MS): void {');
  });
});

describe('背刺 = 不进战斗 + 10 秒善变 + 无战斗经验 + 普通战利品直接入包（太监·幻影等软目标；金吾卫背刺进战）', () => {
  const finish = blockOf(WORLD, '  private finishBackstabLive(live: LiveEnemy): void {', '  private addCleared(');

  it('背刺成功：摘怪 → 写 cleared → 普通战利品直接入包 → 变身（不再 spawnLoot；不调 requestBattle / 不算经验）', () => {
    expect(finish).toContain('this.addCleared([live.spec.id]);');
    expect(finish).toContain('this.grantBackstabDrops(live.spec, position);');
    expect(finish).toContain('this.beginDisguise(live.spec);');
    // 邮件 uid=284：正常背刺不再在地面生成任何 loot 标记（spawnLoot 只留给 bag.collect 失败兜底）。
    expect(finish).not.toContain('this.spawnLoot(');
    const grantAt = finish.indexOf('this.grantBackstabDrops(live.spec, position);');
    const clearAt = finish.indexOf('this.addCleared([live.spec.id]);');
    const disguiseAt = finish.indexOf('this.beginDisguise(live.spec);');
    // `grantBackstabDrops` 内部先判 `state.cleared`，所以必须在 `addCleared` 之前调用。
    expect(grantAt).toBeLessThan(clearAt);
    expect(disguiseAt).toBeGreaterThan(grantAt);
    expect(finish).not.toContain('requestBattle');
    expect(finish).not.toContain('gainExp');
    expect(WORLD).not.toContain('gainExp');
  });

  it('普通战利品走慈宁宫掉落表（金吾卫 = guard-cining），经公共 grantDirectDrops 直接入包', () => {
    const grant = blockOf(WORLD, '  private grantBackstabDrops(spec: CiningEnemySpec, at: MapPoint): void {', '  /**\n   * 生成地面战利品标记');
    expect(grant).toContain('dropsForCiningKind(spec.kind)');
    expect(grant).toContain('isCiningCleared(this.ctx.state.cleared, spec.id)');
    expect(grant).toContain('grantDirectDrops(');
    expect(grant).toContain('collect: (drops) => this.ctx.bag.collect(drops)');
    expect(grant).toContain('showCard: (drops, position) => getExplorePickup(this.ctx.scene, this.ctx.reduced).showDrops(drops, position)');
    expect(grant).toContain('notify: (text) => this.ctx.notify(text)');
    // 写盘失败才落兜底（fallback 钩子）；成功路径不碰 spawnLoot。
    expect(grant).toContain('fallback: (drops) => this.spawnLoot(spec, at, drops)');
    // 判定/文案唯一真值在 src/rpg/drops.ts，场景不另抄一份；预览不写盘：只走 FieldBag。
    expect(grant).not.toContain('已获得 ');
    expect(grant).not.toContain('背刺奖励入包失败');
    expect(grant).not.toContain('saveRunState');
    expect(grant).not.toContain('localStorage');
    expect(WORLD).not.toContain('dropsForKitchenKind');
  });

  it('只有持钥者（keyCarrier）背刺才掉地面铜钥；别的金吾卫只掉普通战利品', () => {
    expect(finish).toContain('if (live.spec.keyCarrier) this.placeKeyDrop(position);');
    const drop = blockOf(WORLD, '  private placeKeyDrop(at: MapPoint): void {', '  private ensureKeyMarker(');
    expect(drop).toContain('ciningKeyDropPoint(this.ctx.room, at, this.fallbackPoint)');
    expect(drop).toContain('this.ctx.state.keyDrop = plan.position;');
    // 先写状态再提交（顺序不能反：changed 里会保存/刷新雾）
    expect(drop.indexOf('this.ctx.state.keyDrop = plan.position;'))
      .toBeLessThan(drop.indexOf('this.ctx.changed();'));
    expect(drop).not.toContain('state.hasKey = true');
  });

  it('变身开始：10 秒、替身顶在玩家脚底、本体隐藏', () => {
    // 邮件 277 第 2 条重构：真正落地在 beginDisguiseIdentity；beginDisguise(source) 只做委派，
    // 开幕剧情赐予的 beginStoryEunuchDisguise() 走同一条落地（story:eunuch，无掌花标记）。
    const begin = blockOf(WORLD, '  private beginDisguiseIdentity(', '  private tickDisguiseState(');
    expect(begin).toContain('this.disguise = startDisguise(id, kind);');
    expect(begin).toContain('new CiningDisguiseBody(');
    expect(begin).toContain('this.ctx.player.display?.setVisible(false);');
    expect(WORLD).toContain('this.beginDisguiseIdentity(source.id, source.kind, source.role === \'flower\' ? \'flower\' : null);');
    expect(WORLD).toContain('this.beginDisguiseIdentity(CINING_STORY_EUNUCH_ID, \'eunuch\', null);');
    expect(readFileSync(resolve(process.cwd(), 'src/map/core/cining-enemy-rules.ts'), 'utf8'))
      .toContain('export const CINING_DISGUISE_MS = STEALTH_DISGUISE_MS;');
  });

  it('伪装电子屏：常态不逐帧写 setVisible，位置与临界色不变不重建 Graphics', () => {
    const badge = blockOf(WORLD, '  private updateBadge(): void {', '  // ------------------------------------------------------------------ 重映');
    expect(badge).toContain('if (!this.badgeShown) return;');
    expect(badge).toContain(
      'if (x !== this.badgeDrawnX || y !== this.badgeDrawnY || amber !== this.badgeDrawnAmber) {',
    );
    expect(badge).toContain('this.badgeDrawnX = x;');
    expect(badge).not.toContain('this.badge.setVisible(active)');
    expect(badge).toContain('if (this.badgeText.x !== x || this.badgeText.y !== y + 1)');
  });

  it('伪装到期：放开攻击、恢复本体贴图', () => {
    const end = blockOf(WORLD, '  private endDisguise(restoreBody: boolean): void {', '  /** 替身跟脚');
    expect(end).toContain('this.disguise = noDisguise();');
    expect(end).toContain('this.ctx.player.display?.setVisible(true);');
    expect(end).toContain('this.updateAttackLabel();');
  });

  it('伪装倒计时只在世界推进段扣（暂停不减秒），并显示头顶两位电子屏数字', () => {
    const update = blockOf(WORLD, '  update(dtMs: number): void {', '  /**\n   * 攻击键入口');
    const pauseAt = update.indexOf('if (this.ctx.isWorldPaused()) {');
    const tickAt = update.indexOf('this.tickDisguiseState(dt);');
    expect(pauseAt).toBeGreaterThan(0);
    expect(tickAt).toBeGreaterThan(pauseAt);
    expect(WORLD).toContain('DISGUISE_BADGE.label(this.disguise.remainingMs)');
    expect(WORLD).toContain('stealthCountdownCritical(this.disguise.remainingMs)');
    const body = readFileSync(resolve(process.cwd(), 'src/actors/cining-disguise.ts'), 'utf8');
    expect(body).toContain('export class CiningDisguiseBody');
    expect(body).toContain('KITCHEN_CAST.guard');
    expect(body).toContain('KITCHEN_CAST.eunuch');
  });
});

describe('重映不刷收益（C4 漏窗触发 startEcho）', () => {
  const start = blockOf(WORLD, '  startEcho(): void {', '  /**\n   * 战斗/驱逐返回后的复位');
  const finishEcho = blockOf(WORLD, '  private finishBackstabEcho(echo: EchoRuntime): void {', '  private finishBackstabLive(live: LiveEnemy): void {');

  it('只建映影走位器 + 半透明演员，不碰 cleared / bag / 掉落', () => {
    expect(start).toContain('new CiningEchoWalker(this.ctx.room, flower.def, { foot: CINING_ENEMY_FOOT })');
    expect(start).toContain('ghost: true');
    expect(start).toContain('ciningEchoAvailability({');
    expect(start).not.toContain('addCleared');
    expect(start).not.toContain('spawnLoot');
    expect(start).not.toContain('placeKeyDrop');
    // 只允许读 state.cleared 做「能不能重映」判定，不允许写它
    expect(start).not.toMatch(/state\.cleared\s*(=|push|splice)/);
    expect(start).not.toContain('ctx.bag');
  });

  it('映影不进 cleared：所有没被清掉的写 cleared 只来自背刺 live 与场景战斗返场', () => {
    const add = blockOf(WORLD, '  private addCleared(ids: readonly string[]): void {', '  // ------------------------------------------------------------------ 善变伪装');
    expect(add).toContain('this.ctx.state.cleared.push(id);');
    // addCleared 只在 finishStrike 的 live 分支被调用一次
    expect(WORLD.split('this.addCleared(').length - 1).toBe(1);
  });

  it('映影背刺得手 → 只给 10 秒掌花太监身份，不走战斗', () => {
    expect(finishEcho).toContain('this.clearEcho(true);');
    expect(finishEcho).toContain("id: CINING_FLOWER_ID, kind: 'eunuch'");
    expect(finishEcho).toContain('this.beginDisguise(');
    expect(finishEcho).not.toContain('requestBattle');
    expect(finishEcho).not.toContain('addCleared');
    expect(finishEcho).not.toContain('spawnLoot');
  });

  it('映影正面/侧面被碰 → 散场，不进战斗、不给身份', () => {
    const attack = blockOf(WORLD, '  attack(): void {', '  /**\n   * 地面拾取');
    const echoBlock = attack.slice(attack.indexOf('if (target.echo) {'), attack.indexOf('const live = target.live;'));
    expect(echoBlock).toContain("this.endEcho('spotted')");
    expect(echoBlock).not.toContain('requestBattle');
    expect(echoBlock).not.toContain('beginDisguise');
  });

  it('映影的视锥只展示、不参与抓人：`updateEcho` 用略放大的视锥只为「散场」判定', () => {
    const echoFn = blockOf(WORLD, '  private updateEcho(dt: number): void {', '  private revealForEcho(');
    expect(echoFn).toContain('CINING_ECHO_VISION_SCALE');
    expect(echoFn).toContain("this.endEcho('spotted')");
    expect(echoFn).not.toContain('requestBattle');
    expect(echoFn).not.toContain('stepExposure');
  });
});

describe('战斗返场 / 状态唯一真值', () => {
  it('掌花太监 30 秒重刷：时钟只在世界推进段扣，到点且没在冒充他才刷回本体', () => {
    const update = blockOf(WORLD, '  update(dtMs: number): void {', '  /**\n   * 攻击键入口');
    const pauseAt = update.indexOf('if (this.ctx.isWorldPaused()) {');
    const tickDisguiseAt = update.indexOf('this.tickDisguiseState(dt);');
    const tickFlowerAt = update.indexOf('this.tickFlowerRespawn(dt);');
    expect(pauseAt).toBeGreaterThan(0);
    expect(tickDisguiseAt).toBeGreaterThan(pauseAt);
    expect(tickFlowerAt).toBeGreaterThan(tickDisguiseAt);
    const rules = readFileSync(resolve(process.cwd(), 'src/map/core/cining-enemy-rules.ts'), 'utf8');
    expect(rules).toContain('export const CINING_FLOWER_RESPAWN_MS = 30_000;');
    expect(WORLD).toContain('ensureFlowerRespawnClock,');
    expect(WORLD).toContain('isFlowerRespawnReady,');
    expect(WORLD).toContain('tickFlowerRespawn,');
    const tick = blockOf(WORLD, '  private tickFlowerRespawn(dt: number): void {', '  private respawnFlower(): void {');
    expect(tick).toContain('const remaining = tickFlowerRespawn(true, this.ctx.state.flowerRespawnMs, dt);');
    expect(tick).toContain('if (!isFlowerRespawnReady(true, remaining, this.flowerIdentity)) return;');
    expect(tick).toContain('this.respawnFlower();');
  });

  it('syncSharedState 规整整时钟：背刺首帧/战斗返场/旧档从 30 秒起算，在场回到 -1，并写盘', () => {
    const sync = blockOf(WORLD, '  private syncSharedState(): void {', '  private restoreKeyDrop(');
    expect(sync).toContain('const clock = ensureFlowerRespawnClock(');
    expect(sync).toContain('isCiningCleared(cleared, CINING_FLOWER_ID),');
    expect(sync).toContain('this.ctx.state.flowerRespawnMs,');
    expect(sync).toContain('if (clock !== this.ctx.state.flowerRespawnMs) {');
    expect(sync).toContain('this.ctx.state.flowerRespawnMs = clock;');
    expect(sync).toContain('this.ctx.changed();');
  });

  it('到点重刷：清掉 cleared 里的 flower、时钟回 -1、收映影、按原巡逻定义重建本体并发通知', () => {
    const respawn = blockOf(WORLD, '  private respawnFlower(): void {', '  private sortLive(): void {');
    expect(respawn).toContain('const spec = ciningSpecById(this.specs, CINING_FLOWER_ID);');
    expect(respawn).toContain('if (this.echo) this.clearEcho(false);');
    expect(respawn).toContain("this.ctx.state.cleared = this.ctx.state.cleared.filter((id) => id !== CINING_FLOWER_ID);");
    expect(respawn).toContain('this.ctx.state.flowerRespawnMs = CINING_FLOWER_PRESENT_MS;');
    expect(respawn).toContain('new PatrolUnit(this.ctx.room, spec.def, CINING_ENEMY_FOOT)');
    expect(respawn).toContain('new CiningEnemyActor(this.ctx.scene, this.ctx.room, spec, unit, {');
    expect(respawn).toContain('this.sortLive();');
    expect(respawn).toContain('this.playRespawnRing(unit.position);');
    expect(respawn).toContain('this.ctx.changed();');
    expect(respawn).toContain('this.ctx.notify(CINING_FLOWER_RESPAWN_NOTICE);');
    // 重刷不补发收益、不走 addCleared（addCleared 仍只在活怪背刺里出现一次）。
    expect(respawn).not.toContain('addCleared');
    expect(respawn).not.toContain('spawnLoot');
    expect(respawn).not.toContain('placeKeyDrop');
    expect(respawn).not.toContain('gainExp');
    // 不重复造同 id 的第二只：live 里已有 flower 时不会再压一只。
    expect(respawn).toContain('if (!this.live.some((entry) => entry.spec.id === CINING_FLOWER_ID)) {');
    // 时钟 / 在场状态进只读调试快照（实机验收读它）。
    expect(WORLD).toContain('flowerRespawnMs: this.ctx.state.flowerRespawnMs,');
    expect(WORLD).toContain('flowerAlive: this.live.some((entry) => entry.spec.id === CINING_FLOWER_ID),');
  });

  it('state.cleared 是清怪唯一真值：每次 update 收敛（战斗胜利返场不用额外通知）', () => {
    expect(WORLD).toContain('this.syncSharedState();');
    const sync = blockOf(WORLD, '  private syncSharedState(): void {', '  private restoreKeyDrop(');
    expect(sync).toContain('isCiningCleared(cleared, entry.spec.id)');
    expect(sync).toContain('this.live = this.live.filter');
  });

  it('钥匙登记：state.hasKey 为真时清掉地面物并清空 keyDrop', () => {
    const sync = blockOf(WORLD, '  private syncSharedState(): void {', '  private restoreKeyDrop(');
    expect(sync).toContain('if (this.ctx.state.hasKey)');
    expect(sync).toContain('this.ctx.state.keyDrop = null;');
    expect(sync).toContain('this.ctx.changed();');
  });

  it('读档/重进时按 state.keyDrop 恢复地面钥匙（失效回固定点）', () => {
    expect(WORLD).toContain('this.restoreKeyDrop();');
    const restore = blockOf(WORLD, '  private restoreKeyDrop(): void {', '  private defaultKeyFallback(');
    expect(restore).toContain('if (this.ctx.state.hasKey || this.ctx.state.keyDrop === null) return;');
    expect(restore).toContain('ciningKeyDropPoint');
    expect(restore).toContain('this.ensureKeyMarker(plan.position);');
  });

  it('地面钥匙每帧收敛走缓存落点，不在 syncSharedState 里重跑整图 BFS', () => {
    const sync = blockOf(WORLD, '  private syncSharedState(): void {', '  private restoreKeyDrop(');
    const branch = sync.slice(
      sync.indexOf('if (this.ctx.state.keyDrop !== null) {'),
      sync.indexOf('// 一次性内存补偿'),
    );
    expect(branch).toContain('const position = this.keyDropPosition(this.ctx.state.keyDrop);');
    expect(branch).not.toContain('ciningKeyDropPoint(');
    const helper = blockOf(WORLD, '  private keyDropPosition(', '  private restoreKeyDrop(');
    expect(helper).toContain('const room = this.ctx.room;');
    expect(helper).toContain('cache.room === room');
    expect(helper).toContain('this.keyDropCache = {');
    expect(helper).toContain('ciningKeyDropPoint(room, at, this.fallbackPoint)');
  });

  it('主动拾取钥匙：写 hasKey + keyDrop=null + changed()，且不占背包/不进随机掉落', () => {
    const collect = blockOf(WORLD, '  private collectKey(marker: GroundMarker): void {', '  private collectLoot(');
    expect(collect).toContain('this.ctx.state.hasKey = true;');
    expect(collect).toContain('this.ctx.state.keyDrop = null;');
    expect(collect).toContain('this.ctx.changed();');
    expect(collect).not.toContain('ctx.bag.collect');
    expect(collect).not.toContain('applyDrops');
  });

  it('入包失败兜底：spawnLoot 生成可拾取 loot 标记，collectLoot 重试 FieldBag.collect，失败不销毁掉落物', () => {
    const spawn = blockOf(WORLD, '  private spawnLoot(', '  /**\n   * 背刺持钥者');
    expect(spawn).toContain('this.markers.some((marker) => marker.id === id)');
    expect(spawn).toContain("this.buildMarkerContainer('loot', at, drops, dropSummaryText(drops))");
    expect(spawn).toContain('this.markers.push({ id, kind: \'loot\'');
    const collect = blockOf(WORLD, '  private collectLoot(marker: GroundMarker): void {', '  private destroyMarker(');
    expect(collect).toContain('const result = this.ctx.bag.collect(marker.drops);');
    expect(collect).toContain('if (!result.ok) {');
    expect(collect.indexOf('if (!result.ok)')).toBeLessThan(collect.indexOf('this.destroyMarker(marker);'));
    expect(collect).toContain('this.ctx.notify(DROP_RETRY_FAILED_NOTE)');
    expect(collect).toContain('this.ctx.notify(grantedDropNote(summary))');
    expect(collect).not.toContain('saveRunState');
  });

  it('pickup() 优先级 20、钥匙优先于普通掉落、半径用 CINING_PICKUP_TILES，并带房间做视线判定（隔墙拿不到）', () => {
    const pickup = blockOf(WORLD, '  pickup(): FieldEnemyAction | null {', '  /**\n   * 重映');
    expect(pickup).toContain('pickCiningPickup(');
    expect(pickup).toContain('this.ctx.player.position,');
    expect(pickup).toContain('this.ctx.room.tileSize,');
    expect(pickup).toContain('CINING_PICKUP_TILES,');
    expect(pickup).toContain('this.ctx.room,');
    expect(pickup).toContain("label: '拾取双齿铜钥',");
    expect(pickup).toContain('priority: 20,');
    const rules = readFileSync(resolve(process.cwd(), 'src/map/core/cining-enemy-rules.ts'), 'utf8');
    expect(rules).toContain("import { hasLineOfSight } from './vision';");
    expect(rules).toContain('if (room && !hasLineOfSight(room, player, candidate.at)) continue;');
  });

  it('已清持钥者但 hasKey=false 且 keyDrop=null → syncSharedState 一次性补偿东院固定点并 changed()', () => {
    const sync = blockOf(WORLD, '  private syncSharedState(): void {', '  private restoreKeyDrop(');
    expect(sync).toContain('!this.keyDropCompensated && isCiningCleared(cleared, CINING_KEY_ID)');
    expect(sync).toContain('this.keyDropCompensated = true;');
    expect(sync).toContain('const plan = ciningKeyDropPoint(this.ctx.room, this.fallbackPoint, this.fallbackPoint);');
    expect(sync).toContain('this.ctx.state.keyDrop = plan.position;');
    expect(sync).toContain('this.ensureKeyMarker(plan.position);');
    expect(sync).toContain('this.ctx.changed();');
    expect(sync).toContain('return;');
  });
});

describe('曝光满格返入口', () => {
  it('走 stepExposure / isExposureFull，满格触发 expel 并复位 + 给宽限 + 发 expel 事件', () => {
    expect(WORLD).toContain('this.exposureState = stepExposure(this.exposureState, {');
    expect(WORLD).toContain('if (isExposureFull(this.exposureState)) this.expel();');
    const expel = blockOf(WORLD, '  private expel(): void {', '  // ------------------------------------------------------------------ 攻击 / 背刺');
    expect(expel).toContain('this.exposureState = initialExposure();');
    expect(expel).toContain('this.graceMs = CINING_EXPOSURE_GRACE_MS;');
    expect(expel).toContain("this.events.push({ type: 'expel' });");
    expect(expel).toContain('this.options.onExpel?.();');
    expect(expel).not.toContain('requestBattle');
  });

  it('伪装期姿态为 0：敌人看不见、曝光不涨', () => {
    const patrols = blockOf(WORLD, '  private stepPatrols(dt: number): { seenBy: number; proximity: number } {', '  /** 一只怪喊人');
    expect(patrols).toContain('const posture = this.hiddenByScene || disguiseOn ? 0 : this.posture;');
    expect(patrols).toContain('const canSee = posture > 0 && this.graceMs <= 0;');
    expect(patrols).toContain('isAngleInCone(');
    expect(patrols).toContain('hasLineOfSight(this.ctx.room, entry.unit.position, player)');
  });

  it('喊人走 findAlarmTargets + provoke（与御膳房同源），一只只喊一次', () => {
    expect(WORLD).toContain('findAlarmTargets(');
    expect(WORLD).toContain('other.unit.provoke(player);');
    expect(WORLD).toContain('this.provoked.add(id);');
  });
});

describe('非可视不得露怪 / 非可视不得露锥', () => {
  it('演员显现走 ciningReveal（视野 / 4 格内+有视线 / 其余 hidden）', () => {
    const reveal = blockOf(WORLD, '  private revealFor(key: string, position: MapPoint, silhouetteTiles?: number): CiningReveal {', '  /** 地面标记的可读度');
    expect(reveal).toContain('ciningReveal({');
    expect(reveal).toContain('inVisibleTile: nowVisible');
    expect(reveal).toContain('hasLineOfSight(ctx.room, player, position)');
    // 2027-01-01 性能优化：按视野版本号/可见集大小/位置量化缓存 raycast 结果
    expect(reveal).toContain('hit.revision === revision');
    expect(reveal).toContain('hit.visibleSize === ctx.visible.size');
    expect(reveal).toContain('Math.abs(hit.px - player.x) < 10');
    expect(reveal).not.toMatch(/Math\.random/);
  });

  it('演员 hidden 时整只（名字/标记/阴影/气泡）收起；剪影不给名字/标记', () => {
    const vis = blockOf(ACTOR, '  updateVisibility(dtMs: number): void {', '  sync(): void {');
    expect(vis).toContain("this.revealValue === 'hidden'");
    expect(vis).toContain('this.container.setVisible(false);');
    expect(vis).toContain('this.shadow.setVisible(false);');
    expect(vis).toContain('this.label.setVisible(full);');
    expect(vis).toContain('this.marker.setVisible(full);');
    const bubble = blockOf(ACTOR, '  syncAlertBubble(enabled: boolean): void {', '  /** 每帧：脚底位移驱动');
    expect(bubble).toContain("!enabled || this.ghost || this.revealValue === 'hidden'");
    expect(bubble).toContain('? \'alert\'');
  });

  it('视锥只在 reveal === full 时画（剪影/隐藏不露锥）', () => {
    const cones = blockOf(WORLD, '  private updateCones(dt: number): void {', '  private drawCone(');
    expect(cones).toContain("if (entry.actor.reveal !== 'full') continue;");
    expect(cones).toContain('this.drawCone(graphics, entry.unit.position, entry.unit.facingRad,');
    expect(cones).toContain('entry.spec.def.vision.fovDeg');
    expect(cones).toContain('entry.spec.def.vision.rangeTiles * this.ctx.room.tileSize');
    const draw = blockOf(WORLD, '  private drawCone(', 'function ciningRoomSignature(');
    expect(draw).toContain('const cone = castVisionPolygon(this.ctx.room, origin, facingRad, {');
    expect(draw).toContain('fovDeg,');
    expect(draw).toContain('range,');
    // 映影的锥不进 full 判定：它一进入 non-hidden 就画（放大的展示锥）
    expect(cones).toContain("if (echo && echo.actor.reveal !== 'hidden')");
  });

  it('地面标记按可见度淡出（未知区不露钥匙标记）', () => {
    const marker = blockOf(WORLD, '  private markerAlpha(at: MapPoint): number {', '  // ------------------------------------------------------------------ 曝光 / 驱逐');
    expect(marker).toContain('this.ctx.visible.has(tileKey(tile.col, tile.row))');
    expect(marker).toContain('if (distanceTiles > MARKER_READ_TILES) return 0;');
    expect(marker).toContain('if (!hasLineOfSight(this.ctx.room, this.ctx.player.position, at)) return 0;');
  });

  it('重映射影用半透明演员、不挂 ?/!', () => {
    expect(DISGUISE).toContain('export class CiningDisguiseBody');
    expect(ACTOR).toContain("const GHOST_ALPHA = 0.62;");
    expect(ACTOR).toContain("if (this.ghost) this.sprite.setTint(0xbfe3ff);");
    expect(WORLD).toContain('reduced: this.ctx.reduced,\n      ghost: true,');
  });

  it('没有随机数、没有直接写 localStorage / saveProgress（状态只走 ctx.changed）', () => {
    expect(WORLD).not.toMatch(/Math\.random/);
    expect(WORLD).not.toMatch(/localStorage|saveProgress|saveRunState/);
  });
});

describe('房间变化（门/桥开关）不打断巡逻、不丢规格（P1 复核整改）', () => {
  it('同内容的新 room 引用只换引用；几何/巡逻变化只 rebindRoom，不 rebuildLive（且避开演出中）', () => {
    const change = blockOf(WORLD, '  private handleRoomChange(): void {', '  /** 巡逻规格只增不减');
    expect(change).toContain('if (signature === this.roomSignatureValue) {');
    expect(change).toContain('this.roomRef = next;');
    expect(change).toContain('if (this.strikeBusy || this.battlePending) return;');
    expect(change).not.toContain('this.rebuildLive()');
    expect(change).not.toContain('this.echo = null');
    expect(change).toContain('this.echo?.walker.rebindRoom(next);');
    expect(change).toContain('const freshSpecs = ciningSpecsFrom(next.patrols);');
    expect(change).toContain('this.reconcileLive(next, freshSpecs);');
    expect(change).toContain('this.restoreKeyDrop();');
  });

  it('reconcileLive：keep 只 rebindRoom（同一 unit+actor），移除/重建的旧演员一律销毁，provoked 只留 keep', () => {
    const fn = blockOf(WORLD, '  private reconcileLive(', '  /** 巡逻规格只增不减');
    expect(fn).toContain('planCiningRoomReconcile(');
    expect(fn).toContain('nextSpecs,');
    expect(fn).toContain('entry.unit.rebindRoom(room);');
    expect(fn).toContain('keptById.set(spec.id, { spec, unit: entry.unit, actor: entry.actor });');
    expect(fn).toContain('entry.actor.dissolve(');
    expect(fn).toContain('actor.destroy();');
    expect(fn).toContain('entry.actor.destroy();');
    expect(fn).toContain('if (!keepProvoked.has(id)) this.provoked.delete(id);');
    // 不再整批重建：reconcileLive 里不出现 rebuildLive
    expect(fn).not.toContain('rebuildLive');
    // 旧写法（直接置空 echo 不销毁演员）已删除
    expect(WORLD).not.toMatch(/this\.echo = null;\s*\n\s*this\.rebuildLive\(\)/);
  });

  it('PatrolUnit.rebindRoom 存在且保留状态；CiningEchoWalker.rebindRoom 同步换房', () => {
    const patrol = readFileSync(resolve(process.cwd(), 'src/map/core/patrol.ts'), 'utf8');
    expect(patrol).toContain('rebindRoom(room: RoomDef): void {');
    expect(patrol).toContain('this.room = room;');
    expect(patrol).toContain('this.pathPoints = this.def.path.map(([col, row]) => tileCenter(room, col, row));');
    const echo = readFileSync(resolve(process.cwd(), 'src/map/core/cining-enemy-echo.ts'), 'utf8');
    expect(echo).toContain('rebindRoom(room: RoomDef): void {');
    expect(echo).toContain('this.points = this.def.path.map(([col, row]) => tileCenter(room, col, row));');
  });

  it('规格缓存只增不减：C1 过滤掉已清怪也还能重映/回退钥匙点', () => {
    const collect = blockOf(WORLD, '  private collectSpecs(next: readonly CiningEnemySpec[]): CiningEnemySpec[] {', '  /**\n   * `state` 是唯一真值');
    expect(collect).toContain('if (!this.specCache.has(spec.id)) this.specCache.set(spec.id, spec);');
  });
});
