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
);
const BATTLE_SOURCE = readFileSync(
  resolve(process.cwd(), 'src/scenes/battle-ch01-scene.ts'),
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
    const init = blockOf('  init(data: unknown): void {', '  override create(): void {');
    expect(init).toMatch(/this\.encountering = false/);
    expect(init).toMatch(/this\.clearedEnemies\.clear\(\)/);
  });

  it('resetState() 也复位（菜单读档 / 重开同一实例）', () => {
    const reset = blockOf('  private resetState(): void {', '  private createWorld(): void {');
    expect(reset).toMatch(/this\.encountering = false/);
    expect(reset).toMatch(/this\.clearedEnemies\.clear\(\)/);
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
    const world = blockOf('  private createWorld(): void {', '  private resolveSpawnAt(): readonly [number, number] {');
    expect(world).toMatch(/this\.retryPoint/);
    const start = blockOf('  private startFromPhase(): void {', '  private applyPreviewKnobs(): void {');
    expect(start).toMatch(/gazeGraceUntil = this\.time\.now \+ REENTRY_GRACE_MS/);
  });

  it('偷袭走演出再进战斗，并强制我方先手', () => {
    const backstab = blockOf('  private onBackstab(): void {', '  private flashStrikeHit(');
    expect(backstab).toMatch(/initiative: 'party'/);
    expect(backstab).toMatch(/setStrikeOverride/);
    // 剧本秒杀（草堆老肯）必须仍走 doTakedown，不能变成战斗。
    expect(backstab).toMatch(/this\.doTakedown\(\)/);
  });

  it('警觉度满格走驱逐，不走失败卡', () => {
    const patrols = blockOf('  private updatePatrols(dt: number): void {', '  /** 喊人：');
    expect(patrols).toMatch(/this\.expel\(\)/);
    const expel = blockOf('  private expel(): void {', '  private startExpelDialogue(): void {');
    expect(expel).toMatch(/this\.phase = 'expelled'/);
    expect(expel).not.toMatch(/openKitchenFailCard/);
    // 「跟小白说话」才能重新进去。
    expect(SOURCE).toMatch(/private startExpelDialogue\(\): void \{[\s\S]*?this\.reenter\(\)/);
  });
});

describe('战斗侧：回来要带遇敌点', () => {
  it('胜利/战败回御膳房都带 point（遇敌点）', () => {
    const returns = BATTLE_SOURCE.split("enterModule(this, 'ch01Kitchen'").slice(1);
    expect(returns).toHaveLength(2);
    for (const block of returns) {
      // 每段取到下一个 `});` 为止，确认里面带了 point。
      const slice = block.slice(0, block.indexOf('});') + 3);
      expect(slice).toMatch(/point: this\.launchPoint/);
    }
  });

  it('动态遭遇由 buildKitchenEncounter 生成，而不是复用写死的双怪', () => {
    expect(BATTLE_SOURCE).toMatch(/buildKitchenEncounter\(launch\.encounter\)/);
    // 预览旋钮：enemies / initiative。
    expect(BATTLE_SOURCE).toMatch(/stageParam\(context, 'enemies'\)/);
  });
});
