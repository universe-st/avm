import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * 卡片件护栏（`src/ui/card-kit.ts`，源码级）。
 *
 * card-kit 会拉起 Phaser（Compose 组件），Node 里 import 不了，所以按源码断言——
 * 和 `test/hud-pointer-guard.test.ts` / `test/battle-hud-header-follow.test.ts` 同一套做法。
 */

const CARD_KIT = readFileSync('src/ui/card-kit.ts', 'utf8');
const HISTORY = readFileSync('src/ui/history-modal.ts', 'utf8');
const MODAL_GUARD = readFileSync('src/ui/modal-guard.ts', 'utf8');
const TOKENS = readFileSync('src/theme/avm-tokens.ts', 'utf8');

describe('card-kit 的四个件', () => {
  it('导出 cardHeader / goldRule / progressBar / iconButton', () => {
    for (const name of ['cardHeader', 'goldRule', 'progressBar', 'iconButton']) {
      expect(CARD_KIT).toContain(`export function ${name}(`);
    }
  });

  it('卡头：6px 压边 + 像素字体 36 的鎏金标题 + 2px 金线，全部取令牌', () => {
    expect(CARD_KIT).toContain('height: CARD_TOKENS.pressHeight');
    expect(CARD_KIT).toContain('height: CARD_TOKENS.ruleThickness');
    expect(CARD_KIT).toContain("const scan = opts.ornament === 'scanner'");
    expect(CARD_KIT).toContain('color: scan ? TRACK_SKY : cardAccent(opts.tone)');
    expect(CARD_KIT).toContain('color: scan ? TRACK_SKY : CARD_TOKENS.gold');
    expect(CARD_KIT).toContain('color: CARD_TOKENS.gold');
    expect(CARD_KIT).toContain('style: displayFontStyle(titleSize, readReactive(title))');
    expect(CARD_KIT).toContain("tone: 'primary'");
  });

  it('金线：1px 细线 + 四角短角标（绝对定位的 Rect，不引图片）', () => {
    expect(CARD_KIT).toContain('const RULE_LINE = 1');
    expect(CARD_KIT).toContain('const RULE_CORNER = 2');
    expect(CARD_KIT).toMatch(/RULE_ARM,\s*\n\s*height: RULE_CORNER/);
    expect(CARD_KIT).toContain("position: 'absolute'");
    expect(CARD_KIT).not.toMatch(/Image\(|\.png|\.webp/);
  });

  it('进度条：轨道 + 填充，填充宽度随 ratio（setScale(ratio, 1)）', () => {
    expect(CARD_KIT).toContain('fillNode.setScale(clamp01(value), 1)');
    expect(CARD_KIT).toContain('bindValue(fillNode, read');
    expect(CARD_KIT).toContain('setRatio');
  });

  it('图标按钮：图标是纯白烘焙，染色要传 GameObject（注释里写清）', () => {
    expect(CARD_KIT).toContain('export function iconButton(');
    expect(CARD_KIT).toContain('icon: icon ?? iconKey');
    expect(CARD_KIT).toContain('纯白烘焙');
    expect(CARD_KIT).toContain('setTint(AVM_THEME.colors.primary)');
    expect(CARD_KIT).toContain('setIcon');
  });

  it('不手写 tween、不写十六进制颜色、不改 vendor', () => {
    expect(CARD_KIT).not.toContain('tweens.add');
    expect(CARD_KIT).toContain('mvvm.modal.open()');
    expect(CARD_KIT).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(CARD_KIT).not.toMatch(/\b0x[0-9a-fA-F]{3,8}\b/);
    expect(CARD_KIT).not.toContain('vendor/');
  });
});

describe('参考实现：对话记录窗', () => {
  it('用 card-kit 的卡头 / 金线 / 底衬，内容与行为不变', () => {
    expect(HISTORY).toContain("import { cardHeader, goldRule } from './card-kit'");
    expect(HISTORY).toContain("cardHeader('对话记录'");
    expect(HISTORY).toContain("goldRule('fill')");
    expect(HISTORY).toContain("variant: 'surfaceAlt'");
    // 内容：分页、按钮文案、空态一个字没改。
    expect(HISTORY).toContain('const PAGE_SIZE = 8');
    expect(HISTORY).toContain("Button('上一页'");
    expect(HISTORY).toContain("Button('下一页'");
    expect(HISTORY).toContain("Button('关闭'");
    expect(HISTORY).toContain('还没有对话记录。');
    expect(HISTORY).toContain('dismissible: true');
    expect(HISTORY).toContain("name: 'dialogue-history'");
  });

  it('modal.open 套上 MODAL_NO_AUTOFOCUS 与 modalTransition()，不手写 tween', () => {
    expect(HISTORY).toContain('...MODAL_NO_AUTOFOCUS');
    expect(HISTORY).toContain('transition: modalTransition()');
    expect(HISTORY).not.toContain('tweens.add');
  });
});

describe('模态助手', () => {
  it('modalTransition()：游戏内「动效：减弱」也管得到，返回 false | undefined', () => {
    expect(MODAL_GUARD).toContain('export function modalTransition(): false | undefined');
    expect(MODAL_GUARD).toContain('return resolveReducedMotion() ? false : undefined;');
    expect(MODAL_GUARD).toContain("from '../app/settings'");
    // 不替其它文件改调用点：只导出助手。
    expect(MODAL_GUARD).toContain('export const MODAL_NO_AUTOFOCUS');
  });

  it('动效令牌里 reduced 降级是硬要求', () => {
    expect(TOKENS).toContain('reduced');
    expect(TOKENS).toContain('MOTION_TOKENS');
  });
});
