import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { planBattleLayout } from '../src/battle/layout';
import { SLOT_ORDER } from '../src/battle/core/slots';
import {
  CRIT_FLASH_RGB,
  CRIT_FX_TIMING,
  CRIT_LABEL_STYLE,
  CRIT_LABEL_TEXT,
  critLabelBox,
  critSubLabel,
  estimateCritDamageSize,
  planCritDamage,
  planCritLayout,
  type CritRect,
} from '../src/ui/battle-crit-plan';

/**
 * 战斗「暴击」强化表现护栏（2026-12-21「战斗时的暴击最好也明显一些」）：
 * 1. 纯参数/布局：暴击大字 56/62/68（包围盒 218×82）、64px 伤害数字；
 *    11 点位 × 多视口下不越 720 设计宽/战场上下界，不压头顶名字血条与伤害数字；
 * 2. 源码接线：玩家 animateAttack 与敌人 resolveEnemyHit 只在 crit 时走 showCritFeedback；
 *    普通命中保持原逻辑；
 * 3. FX 模块：红金三层大字/强化数字/斩痕/放射爆闪/冲击波/星芒/火花；reduced 静态降级；
 * 4. 不新增资源 key、不改 core；文档登记。
 */

const ROOT = process.cwd();
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const code = (text: string): string => text
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

const SCENE = code(read('src/scenes/battle-ch01-scene.ts'));
const FX = code(read('src/ui/battle-crit-fx.ts'));
const PLAN = code(read('src/ui/battle-crit-plan.ts'));
const CORE = code(read('src/battle/core/battle.ts'));
const DESIGN = read('docs/DESIGN-BATTLE.md');

function methodBody(source: string, signature: string): string {
  const start = source.indexOf(signature);
  expect(start, `找不到方法：${signature}`).toBeGreaterThanOrEqual(0);
  const rest = source.slice(start + signature.length);
  const end = rest.search(/\n  (?:private|protected|public|override)\b|\n  \/\/ -{10,}/);
  return end < 0 ? rest : rest.slice(0, end);
}

function intersects(a: CritRect, b: CritRect): boolean {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

describe('暴击强化 · 纯参数与布局', () => {
  it('暴击大字与 64px 暴击伤害数字的规格唯一真值', () => {
    expect(CRIT_LABEL_TEXT).toBe('暴击！');
    expect(CRIT_LABEL_STYLE.mainSize).toBe(56);
    expect(CRIT_LABEL_STYLE.midSize).toBe(62);
    expect(CRIT_LABEL_STYLE.rimSize).toBe(68);
    expect(CRIT_LABEL_STYLE.mainSize).toBeGreaterThanOrEqual(56);
    expect(CRIT_LABEL_STYLE.mainSize).toBeLessThanOrEqual(72);
    expect(CRIT_LABEL_STYLE.rimSize).toBeGreaterThan(CRIT_LABEL_STYLE.midSize);
    expect(CRIT_LABEL_STYLE.midSize).toBeGreaterThan(CRIT_LABEL_STYLE.mainSize);
    expect(critLabelBox()).toEqual({ width: 218, height: 82 });
    expect(CRIT_LABEL_STYLE.damageFontSize).toBe(64);
    expect(estimateCritDamageSize('-32').width).toBeGreaterThan(90);
    expect(estimateCritDamageSize('-32').height).toBeGreaterThan(70);
    // 暴击数字明显大于普通 44px（字号 + 描边）。
    expect(CRIT_LABEL_STYLE.damageFontSize).toBeGreaterThan(44);
    expect(CRIT_FX_TIMING.rumbleMs).toBeGreaterThan(160);
    expect(CRIT_FX_TIMING.rumbleIntensity).toBeGreaterThan(0.01);
    expect(CRIT_FX_TIMING.enemyRumbleMs).toBeGreaterThan(160);
    expect(CRIT_FX_TIMING.extraHitVolume).toBeGreaterThan(0);
    expect(CRIT_FX_TIMING.extraHitRate).toBeLessThan(1);
    expect(CRIT_FLASH_RGB.player).toHaveLength(3);
    expect(CRIT_FLASH_RGB.enemy).toHaveLength(3);
    expect(critSubLabel(1.5)).toBe('背袭 ×1.5');
  });

  it('暴击伤害数字落点夹在安全区：64px、文本仍为 -amount，不越出 720×战场', () => {
    const layouts = [
      planBattleLayout(720, 1558),
      planBattleLayout(720, 1688),
      planBattleLayout(720, 1560),
      planBattleLayout(720, 1177),
      planBattleLayout(720, 1100),
      planBattleLayout(720, 1700),
      planBattleLayout(720, 1558, { headerBottom: 200 }),
    ];
    for (const layout of layouts) {
      for (const slot of SLOT_ORDER) {
        const point = layout.slots[slot];
        const head = { x: point.x, y: point.y - 200 };
        for (const text of ['-32', '-128', '-9']) {
          const damage = planCritDamage(head, {
            fieldTop: layout.fieldTop,
            fieldBottom: layout.fieldBottom,
            designWidth: layout.width,
            text,
          });
          expect(damage.fontSize).toBe(64);
          expect(damage.text).toBe(text);
          expect(damage.left).toBeGreaterThanOrEqual(0);
          expect(damage.right).toBeLessThanOrEqual(layout.width);
          expect(damage.top).toBeGreaterThanOrEqual(layout.fieldTop);
          expect(damage.bottom).toBeLessThanOrEqual(layout.fieldBottom);
        }
      }
    }
  });

  it('11 点位 × 多视口：暴击大字峰值不越界、不压头顶名字血条/伤害数字；背袭+暴击有二级标签', () => {
    const layouts = [
      planBattleLayout(720, 1558),
      planBattleLayout(720, 1688),
      planBattleLayout(720, 1560),
      planBattleLayout(720, 1177),
      planBattleLayout(720, 1100),
      planBattleLayout(720, 1700),
      planBattleLayout(720, 1558, { headerBottom: 200 }),
    ];
    for (const layout of layouts) {
      for (const slot of SLOT_ORDER) {
        const point = layout.slots[slot];
        const head = { x: point.x, y: point.y - 200 };
        for (const text of ['-32', '-128']) {
          const plan = planCritLayout({
            x: head.x,
            headY: head.y,
            fieldTop: layout.fieldTop,
            fieldBottom: layout.fieldBottom,
            designWidth: layout.width,
            damageText: text,
            hasBackstab: true,
            backstabMultiplier: 1.5,
          });
          const tag = `${slot}/${text}/${layout.height}/${plan.mode}`;
          expect(plan.mode, tag).not.toBe('fallback');
          expect(plan.peakScale).toBe(CRIT_LABEL_STYLE.peakScale);
          expect(CRIT_LABEL_STYLE.peakBoundsScale).toBeGreaterThan(CRIT_LABEL_STYLE.peakScale);
          expect(CRIT_LABEL_STYLE.damagePeakScale).toBeGreaterThan(1.36);
          expect(plan.peakLeft, tag).toBeGreaterThanOrEqual(0);
          expect(plan.peakRight, tag).toBeLessThanOrEqual(layout.width);
          expect(plan.peakTop, tag).toBeGreaterThanOrEqual(layout.fieldTop);
          expect(plan.peakBottom, tag).toBeLessThanOrEqual(layout.fieldBottom);
          expect(plan.left, tag).toBeGreaterThanOrEqual(0);
          expect(plan.right, tag).toBeLessThanOrEqual(layout.width);
          const peak: CritRect = {
            left: plan.peakLeft, right: plan.peakRight,
            top: plan.peakTop, bottom: plan.peakBottom,
            width: plan.peakRight - plan.peakLeft,
            height: plan.peakBottom - plan.peakTop,
          };
          expect(intersects(peak, plan.damage), `${tag} 遮挡伤害数字`).toBe(false);
          const nameBar: CritRect = {
            left: head.x - 65, right: head.x + 65,
            top: head.y - 38, bottom: head.y - 8,
            width: 130, height: 30,
          };
          expect(intersects(peak, nameBar), `${tag} 遮挡头顶名字/血条`).toBe(false);
          expect(plan.sub?.text).toBe('背袭 ×1.5');
          expect(plan.sub?.offsetY).toBeGreaterThan(plan.height / 2);
        }
      }
    }
  });
});

describe('暴击强化 · 源码接线与 reduced 护栏', () => {
  const attack = methodBody(SCENE, 'private animateAttack(');
  const resolveHit = methodBody(SCENE, 'private resolveEnemyHit(');
  const feedback = methodBody(SCENE, 'private showCritFeedback(');
  const floatDamage = methodBody(SCENE, 'private floatDamage(');
  const floatNumber = methodBody(SCENE, 'private floatNumber(');
  const banner = methodBody(FX, 'export function playCritBanner(');
  const number = methodBody(FX, 'export function playCritDamageNumber(');
  const impact = methodBody(FX, 'export function playCritImpact(');

  it('玩家攻击：仅 event.crit 时调用暴击大字/爆闪与 64px 强化数字，普通命中保持原 badge/伤害路径', () => {
    expect(attack).toContain('const crit = event.crit === true;');
    expect(attack).toContain('this.floatDamage(event.amount, targetPoint, GOLD, true);');
    expect(attack).toContain('this.showCritFeedback({');
    expect(attack).toContain('backstab: event.backstab');
    // 非暴击 else 分支保持原来的 floatDamage + showImpactBadge。
    const critAt = attack.indexOf('if (crit) {');
    const elseAt = attack.indexOf('} else {', critAt);
    expect(critAt).toBeGreaterThanOrEqual(0);
    expect(elseAt).toBeGreaterThan(critAt);
    const nonCritBranch = attack.slice(elseAt, attack.indexOf('const enemy = this.state.enemies.find', elseAt));
    expect(nonCritBranch).toContain('this.floatDamage(event.amount, targetPoint, badge ? GOLD : DANGER);');
    expect(nonCritBranch).toContain('if (badge) this.showImpactBadge(badge, targetPoint.x);');
    expect(nonCritBranch).not.toContain('showCritFeedback');
    expect(nonCritBranch).not.toContain('GOLD, true');
    // 暴击分支不走旧 showImpactBadge（背袭+暴击由二级小标签呈现，不重复啰嗦）。
    const critBranch = attack.slice(critAt, elseAt);
    expect(critBranch).not.toContain('showImpactBadge');
  });

  it('敌人技能命中：event.crit 时走同一套 showCritFeedback/强化数字/更强震屏与红闪；非暴击不触发', () => {
    expect(resolveHit).toContain('const crit = event.crit === true;');
    expect(resolveHit).toContain('this.floatDamage(event.amount, head, crit ? GOLD : DANGER, crit);');
    expect(resolveHit).toContain('if (crit) {');
    const critAt = resolveHit.indexOf('if (crit) {');
    const critBranch = resolveHit.slice(critAt, resolveHit.indexOf('hitBurst(this', critAt));
    expect(critBranch).toContain('this.showCritFeedback({');
    expect(critBranch).toContain("variant: 'enemy'");
    expect(resolveHit).toContain('CRIT_FX_TIMING.enemyRumbleMs');
    expect(resolveHit).toContain('CRIT_FX_TIMING.enemyRumbleIntensity');
    expect(resolveHit).toContain('CRIT_FLASH_RGB.enemy');
    expect(resolveHit).toMatch(/if \(crit && !this\.reduced\) \{[\s\S]*?this\.cameras\.main\.flash/);
    expect(resolveHit).not.toContain("showImpactBadge(strikeBadge(true)");
  });

  it('公共件 showCritFeedback：playCritBanner + playCritImpact，reduced 透传给两层', () => {
    expect(feedback).toContain('playCritBanner(this, {');
    expect(feedback).toContain('playCritImpact(this, {');
    expect((feedback.match(/reduced: this\.reduced/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(feedback).toContain('speed: this.actionSpeed');
    expect(SCENE).toContain('playCritBanner, playCritDamageNumber, playCritImpact');
    expect(SCENE).toContain('CRIT_FLASH_RGB, CRIT_FX_TIMING, planCritDamage');
  });

  it('暴击伤害数字：floatDamage/floatNumber 支持 crit 参数（64px、reduced 静态）且普通伤害保持 44px', () => {
    expect(floatDamage).toContain('crit = false');
    expect(floatDamage).toContain('planCritDamage(head, {');
    expect(floatDamage).toContain('this.floatNumber(`-${amount}`, plan.x, plan.y, color, undefined, true)');
    expect(floatNumber).toContain('crit = false');
    expect(floatNumber).toContain('playCritDamageNumber(this, {');
    expect(floatNumber).toContain('size: 44,');
    expect(number).toContain('CRIT_LABEL_STYLE.damageFontSize');
    expect(number).toContain('options.text');
    expect(number).toContain('Back.easeOut');
    expect(number).toMatch(/if \(options\.reduced\) \{[\s\S]*?container\.setScale\(1\)\.setAlpha\(1\)/);
  });

  it('暴击特效模块：三层大字/强化数字/斩痕/放射爆闪/冲击波/星芒/火花 + reduced 静态降级', () => {
    for (const token of [
      'crit-label',
      'crit-label-rim',
      'crit-label-mid',
      'crit-label-main',
      'crit-label-sub',
      'crit-label-slash',
      'crit-number',
      'crit-number-rim',
      'crit-number-mid',
      'crit-number-main',
      'crit-shockwave-red',
      'crit-shockwave-gold',
      'crit-slash-glow',
      'crit-slash',
      'crit-rays',
      'crit-starburst',
    ]) {
      expect(FX).toContain(token);
    }
    expect(FX).toContain('sparkBurst(scene');
    expect(FX).toContain("ease: 'Back.easeOut'");
    // 大字 reduced：静态 1×、只淡出，没有放大/飞出补间。
    const reducedBanner = banner.slice(banner.indexOf('if (options.reduced) {'), banner.indexOf('const side = plan.x'));
    expect(reducedBanner).toContain('container.setScale(1).setAlpha(1)');
    expect(reducedBanner).not.toContain('Back.easeOut');
    expect(reducedBanner).not.toContain('peakScale');
    // 强特效层 reduced 直接 return（不创建冲击波/斩痕/放射/星芒/火花）。
    expect(impact.slice(0, 260)).toMatch(/if \(options\.reduced\) return;/);
    // 颜色只取主题令牌，不写十六进制；不新增资源 key。
    expect(FX).not.toMatch(/\b0x[0-9a-fA-F]{6}\b/);
    expect(FX).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    expect(PLAN).not.toMatch(/\b0x[0-9a-fA-F]{6}\b/);
    expect(PLAN).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    expect(FX).not.toMatch(/\baudio\./);
    expect(PLAN).not.toMatch(/\baudio\./);
    expect(FX).not.toMatch(/img\./);
    expect(PLAN).not.toMatch(/img\./);
    // 暴击强调复用现有 hit 音（变调/音量），不引用新 key。
    expect(attack).toContain('BATTLE_ASSET_KEYS.sfx.hit, CRIT_FX_TIMING.extraHitVolume, CRIT_FX_TIMING.extraHitRate');
    expect(resolveHit).toContain('BATTLE_ASSET_KEYS.sfx.hit, CRIT_FX_TIMING.extraHitVolume, CRIT_FX_TIMING.extraHitRate');
  });

  it('不改 core 判定：battle.ts 仍由 rollCrit 决定 crit，不引用表现层暴击模块', () => {
    expect(CORE).toContain('rollCrit(');
    expect(CORE).not.toContain('battle-crit');
    expect(CORE).not.toContain('playCrit');
  });

  it('文档登记：DESIGN-BATTLE 含暴击强化唯一口径、reduced 退化与验收数据', () => {
    expect(DESIGN).toContain('CRIT_LABEL_TEXT');
    expect(DESIGN).toContain('CRIT_FX_TIMING');
    expect(DESIGN).toContain('暴击！');
    expect(DESIGN).toContain('64px');
    expect(DESIGN).toContain('reduced');
  });
});