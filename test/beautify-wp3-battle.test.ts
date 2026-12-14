import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BATTLE_LAYOUT } from '../src/battle/layout';

/**
 * WP3（战斗画面包）的**源码级护栏**（2026-12-12「全面美化」）。
 *
 * 纯逻辑测不出「场景真的这么画了」，所以这里直接读源码锁八件事：
 * ① 舞台：黑罩 0.18 + 看得见的斜光束（`lightBeam`），且重拼脚本不镜像、不重新生成；
 * ② 角色：接触阴影 + 当前行动者柔光池（**不是环**），旧硬边椭圆已删；
 * ③ HUD：「防御中」拆成徽标、面板收紧到 ≤300（且在 `BATTLE_LAYOUT.bottomHeight` 预算内）；
 * ④ 横幅 / 提示 / 选目标红字共用 `promptLaneY()`，不再钉 `designH × 0.3 / 0.42`；
 * ⑤ 行动表：当前行动者金环、徽标 14px、底衬轨道，y 仍跟实测 `railTop`；
 * ⑥ 模态：技能窗 / 图鉴 / 物品窗 / 开场卡走 `cardHeader`；未知怪是程序剪影；
 * ⑦ 退出确认套 `MODAL_NO_AUTOFOCUS` + `modalTransition()`；结算数值仍只有一份；
 * ⑧ 结算卡：纹样边 + 徽记 + 数字滚动光效；战败遮罩不再把舞台压到全黑。
 */

const root = process.cwd();
const read = (path: string): string => readFileSync(join(root, path), 'utf8');

const scene = read('src/scenes/battle-ch01-scene.ts');
const hud = read('src/ui/battle-hud.ts');
const modals = read('src/ui/battle-ch01-modals.ts');
const actor = read('src/actors/battle-actor.ts');
const fx = read('src/ui/battle-fx.ts');
const plate = read('tools/compose-kitchen-battle-plate.py');

/** `battle-hud.ts` 会把 Phaser 拉进来（Node 里没有 window），所以常量从源码读，不 import 模块。 */
const BATTLE_PANEL_MAX_HEIGHT = Number(/export const BATTLE_PANEL_MAX_HEIGHT = TOUCH \? BATTLE_LAYOUT.bottomHeight - 24 : (\d+);/.exec(hud)?.[1] ?? NaN);

/** `private xxx(` 到下一个 `private`/`// ----` 之间的方法体。 */
function methodBody(source: string, signature: string): string {
  const start = source.indexOf(signature);
  expect(start, `找不到方法：${signature}`).toBeGreaterThanOrEqual(0);
  const rest = source.slice(start + signature.length);
  const end = rest.search(/\n  (?:private|protected|public|override)\b|\n  \/\/ -{10,}/);
  return end < 0 ? rest : rest.slice(0, end);
}

describe('① 战斗舞台', () => {
  it('黑罩降到 0.18（0.32 会把暖色地面光洗成灰）', () => {
    const backdrop = methodBody(scene, 'private createBackdrop(): void {');
    expect(backdrop).toMatch(/\.rectangle\(0, 0, plan\.designWidth, plan\.designHeight, INK, 0\.18\)/);
    expect(backdrop).not.toMatch(/INK, 0\.32\)/);
  });

  it('斜光束用 battle-fx 的 lightBeam（软边贴图），不再用会出锯齿的 addLightShaft', () => {
    const backdrop = methodBody(scene, 'private createBackdrop(): void {');
    expect(backdrop).toContain('lightBeam(this, {');
    expect(backdrop).toMatch(/alpha: 0\.34/);
    // 注释里会提到旧函数名；这里锁的是「不再 import / 不再调用」。
    expect(scene).not.toMatch(/import[^;]*addLightShaft/);
    expect(backdrop).not.toContain('addLightShaft(');
    // lightBeam：canvas 逐行渐变贴图 + reduced 静态。
    expect(fx).toContain('export function lightBeam(');
    expect(fx).toContain('scene.textures.createCanvas(key, textureW, textureH)');
    expect(fx).toMatch(/if \(opts\.reduced === true\) return beam;/);
  });

  it('重拼脚本：探索层同一张地砖、不镜像、不重新生成', () => {
    expect(plate).toContain('assets-src/map/ch01/kitchen-map/raw/floor-stone.png');
    expect(plate).toContain('public/assets/img/battle/ch01/kitchen_hall.webp');
    // 「镜像铺满」正是那条竖缝的来源：脚本里不许再出现翻转。
    expect(plate).not.toMatch(/transpose|FLIP_LEFT_RIGHT|FLIP_TOP_BOTTOM|mirror\(/i);
    // 纯地面：不画墙 / 门 / 货架。
    expect(plate).not.toMatch(/gate|door|shelf|wall/i);
  });
});

describe('② 角色脚下', () => {
  it('接触阴影用 addContactShadow；旧的硬边椭圆已删', () => {
    expect(actor).toContain('addContactShadow(scene, {');
    expect(actor).not.toMatch(/scene\.add\s*\n?\s*\.ellipse\(/);
  });

  it('当前行动者脚下是 addSoftGlow 的柔光池（不是环），默认隐藏、setActive 点亮', () => {
    expect(actor).toContain('addSoftGlow(scene, {');
    expect(actor).toMatch(/breatheMs: MOTION_TOKENS\.breathMs/);
    expect(actor).toMatch(/reduced: options\.reduced/);
    expect(actor).toContain('.setVisible(false)');
    expect(actor).toContain('setActive(active: boolean): void');
    expect(actor).toContain('this.glow.setVisible(active)');
    // 场景只按 activeId 喂；胜负之后全部收掉。
    const sync = methodBody(scene, 'private syncActiveGlow(): void {');
    expect(sync).toContain('this.state.activeId');
    expect(sync).toContain('this.ended ? null : this.state.activeId');
  });
});

describe('③ HUD', () => {
  it('「防御中」拆成独立徽标，不再拼进 playerLabel', () => {
    expect(scene).toContain("this.guarding.value = player.guarding === true;");
    expect(scene).not.toContain("' · 防御中'");
    expect(hud).toContain("Text('防御中', { size: 'xs', tone: 'primary' });");
    expect(hud).toContain('visible: () => model.guarding.value');
  });

  it('桌面封顶 300，触屏让出上边距；都在 bottomHeight 预算内', () => {
    expect(hud).toContain('padding: TOUCH ? [0, 24, 24, 24] : 24');
    expect(hud.match(/\.\.\.ACTION_SIZE,/g)).toHaveLength(5);
    expect(hud).toContain('maxHeight: BATTLE_PANEL_MAX_HEIGHT');
    expect(hud).not.toMatch(/height: 350/);
    expect(BATTLE_PANEL_MAX_HEIGHT).toBe(300);
    // 上下各 24 的外边距：面板 + 48 不能超过战场布局给底部留的预算。
    expect(BATTLE_PANEL_MAX_HEIGHT + 48).toBeLessThanOrEqual(BATTLE_LAYOUT.bottomHeight);
  });

  it('B01 单排保留按钮身份，攻击 / 移动按标签切换宽度，辅助键取 ghost', () => {
    const commands = hud.slice(hud.indexOf('function buildCommands('));
    expect(commands.match(/Row\(/g)).toHaveLength(1);
    expect(commands).toContain('gap: TOUCH?.gap ?? 6');
    expect(hud).toContain('height: TOUCH?.action ?? AVM_THEME.controlHeight.md');
    for (const key of ['attack', 'move']) {
      expect(hud).toContain(`width: () => commandWidth(model.moveLabel.value, '${key}')`);
    }
    expect(commands.match(/variant: 'ghost'/g)).toHaveLength(2);
    for (const name of ['物品', '待机']) {
      expect(commands).toMatch(new RegExp(`iconButton\\('${name}', [^{]+\\{\\s*variant: 'ghost'`));
    }
  });

  it('五个动作键走 card-kit 的 iconButton（图标），攻击键图标按确认态染色', () => {
    expect(hud).toContain("iconButton('防御', UI_ICON_KEYS.guard");
    expect(hud).toContain("iconButton('物品', UI_ICON_KEYS.item");
    expect(hud).toContain("iconButton('待机', UI_ICON_KEYS.wait");
    expect(hud).toContain("iconButton(() => model.moveLabel.value, UI_ICON_KEYS.move");
    expect(hud).toContain('AVM_THEME.colors.onPrimary');
    expect(hud).toContain('CONFIRM_RED');
  });
});

describe('④ 横幅与提示', () => {
  it('三个提示共用 promptLaneY()，不再钉 designH × 0.3 / 0.42', () => {
    expect(scene).toContain('private promptLaneY(): number {');
    expect(scene).not.toMatch(/designHeight \* 0\.3\b/);
    expect(scene).not.toMatch(/designHeight \* 0\.42\b/);
    const banner = methodBody(scene, 'private showTurnBanner(');
    const flash = methodBody(scene, 'private flashHint(');
    const prompt = methodBody(scene, 'private createSelectionPrompt(');
    for (const body of [banner, flash, prompt]) expect(body).toContain('this.promptLaneY()');
  });

  it('落点在 fieldTop 与上排头顶之间', () => {
    const lane = methodBody(scene, 'private promptLaneY(): number {');
    expect(lane).toContain('this.layout.fieldTop');
    expect(lane).toContain('slots.upperFarLeft.y');
    expect(lane).toContain('BATTLE_LAYOUT.enemyHeight');
  });
});

describe('⑤ 行动表', () => {
  it('当前行动者是金环；序号徽标 14px；底衬轨道跟着实测 railTop', () => {
    const paint = methodBody(scene, 'private paintOrderChip(');
    expect(paint).toMatch(/view\.currentRing\.lineStyle\(2\.5, GOLD, 1\)/);
    expect(paint).not.toMatch(/currentRing\.lineStyle\(2, PAPER/);
    expect(scene).toMatch(/badgeSize: 14/);
    expect(scene).toContain('private paintRailTrack(count: number): void {');
    const track = methodBody(scene, 'private paintRailTrack(');
    expect(track).toContain('this.orderChipY()');
    expect(scene).toMatch(/private orderChipY\(\): number \{\s*return this\.layout\.railTop \+ RAIL_CHIP\.yOffset;/);
  });
});

describe('⑥ 模态', () => {
  it('技能窗 / 图鉴 / 物品窗 / 开场卡都套 cardHeader（card-kit）', () => {
    for (const name of ['openBattleIntro', 'openBattleSkill', 'openBattleItems', 'openBattleCodex']) {
      const body = modals.slice(modals.indexOf(`export function ${name}(`), modals.indexOf('\n}\n', modals.indexOf(`export function ${name}(`)));
      expect(body, name).toContain('cardHeader(');
      expect(body, name).toContain('MODAL_NO_AUTOFOCUS');
      expect(body, name).toContain('transition: modalTransition()');
      expect(body, name).toContain("variant: 'surface'");
    }
  });

  it('未知怪用程序剪影（canvas 纹理），不引图片', () => {
    expect(modals).toContain('function ensureUnknownSilhouette(');
    expect(modals).toContain('scene.textures.createCanvas(UNKNOWN_SILHOUETTE_KEY');
    const codex = modals.slice(modals.indexOf('export function openBattleCodex('));
    expect(codex).toContain('ensureUnknownSilhouette(options.scene)');
  });

  it('退出确认套 MODAL_NO_AUTOFOCUS + modalTransition()', () => {
    const exit = modals.slice(modals.indexOf('export function openBattleExit('));
    expect(exit).toContain('...MODAL_NO_AUTOFOCUS');
    expect(exit).toContain('transition: modalTransition()');
  });
});

describe('⑦ 结算卡', () => {
  it('数值与节拍仍只有一份（buildSettlementView / expSnapshotAt / victoryTimeline）', () => {
    expect(modals).toContain('buildSettlementView(options.report, presentation.kind)');
    expect(modals).toContain('buildVictoryView(callbacks.report)');
    expect(modals).toContain('function composeSettlementBlock(');
    expect(modals).toContain('function animateSettlementValues(');
    expect(modals).toContain('expSnapshotAt(');
    // 不许复制第二套经验条公式。
    expect(modals).not.toMatch(/expToNext\(/);
    expect(modals).not.toMatch(/grantExperience\(/);
  });

  it('纹样边（回纹）+ 徽记都是程序绘制，颜色只取 cardAccent', () => {
    expect(modals).toContain('function ensureMeanderTexture(');
    expect(modals).toContain('function ensureCrestTexture(');
    expect(modals).toContain('rgbaColor(cardAccent(tone)');
    expect(modals).toContain("const trim = story ? 'gold' : 'danger'");
    expect(modals).toContain('composeMeander(options.scene, trim)');
    expect(modals).toContain("if (!story) reveal(composeCrest(options.scene, 'danger'))");
    expect(modals).toContain("composeMeander(callbacks.scene, 'gold')");
  });

  it('数字滚动光效：流光跟着 counter 的 progress 走，reduced 下不建 tween', () => {
    const animate = modals.slice(modals.indexOf('function animateSettlementValues('), modals.indexOf('function revealSettlement('));
    expect(animate).toContain('refs.glint.x.value = -GLINT_WIDTH');
    expect(animate).toContain('Math.sin(Math.PI * progress)');
    expect(animate).toContain('if (reduced || !report || view.expGained <= 0)');
    // 流光块**不能**用 `Rect({ alpha: 0 })` 建：那会写进 `Rectangle` 的 fillAlpha，之后 `setAlpha` 全是白写
    // （AGENTS.md §5）。必须是「先建后 setAlpha(0)」。
    const block = modals.slice(modals.indexOf('function composeSettlementBlock('), modals.indexOf('function flashedLevel('));
    expect(block).toContain('refs.glint.node.setAlpha(0);');
    expect(block).not.toMatch(/color: theme\.colors\.text,\s*alpha: 0/);
  });

  it('战败不把舞台压到全黑：失败卡遮罩 0.3（默认 0.5）', () => {
    const defeat = modals.slice(modals.indexOf('export function openBattleDefeat('), modals.indexOf('export function openBattleVictory('));
    expect(defeat).toContain('scrim: 0.3');
    const victory = modals.slice(modals.indexOf('export function openBattleVictory('));
    expect(victory).not.toContain('scrim:');
  });
});
