import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * WP1 · 加载页美化护栏（`src/resource/loader-scene.ts`）。
 *
 * 守四件事：
 * 1. 标题背后的柔光**不再用 `fillCircle` 硬边圆盘**（实机截图里是两块灰色圆片），改走 `addSoftGlow`；
 * 2. 星点会漂移 / 闪烁，但 reduced（系统 `prefers-reduced-motion` + 游戏内「动效：减弱」）下是静态构图；
 * 3. 状态行有门禁文案（`state.label`）时显示它，且**永远不拼** `currentLabel`（文件名）/ `bundles`（bundle id）；
 * 4. 时序契约一个字没动：`showNow / scheduleHide / endStandby` 与 `gateOverlay.markShown / markHidden`。
 *
 * 加载 UI 必须零资源依赖（`this.load.*` / 外部纹理 key 都不许出现），否则「加载字体才能显示加载条」会死锁。
 */
const SOURCE = readFileSync('src/resource/loader-scene.ts', 'utf8');
/** 去掉注释后的源码：断言「代码里没有」时不能被说明文字里的反例（如「不拼 currentLabel」）骗过。 */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

function bodyOf(signature: string): string {
  const start = SOURCE.indexOf(signature);
  expect(start, `没找到 ${signature}`).toBeGreaterThanOrEqual(0);
  let open = -1;
  for (let cursor = SOURCE.indexOf('{', start); cursor >= 0; cursor = SOURCE.indexOf('{', cursor + 1)) {
    if (SOURCE[cursor + 1] === '\n' || SOURCE[cursor + 1] === '\r') {
      open = cursor;
      break;
    }
  }
  expect(open, `${signature} 没有方法体`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let cursor = open; cursor < SOURCE.length; cursor += 1) {
    const char = SOURCE[cursor];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return SOURCE.slice(start, cursor + 1);
    }
  }
  throw new Error(`${signature} 的花括号没有闭合`);
}

describe('加载页 · 柔光与星点', () => {
  it('柔光走 addSoftGlow（canvas 径向渐变），不再画硬边圆盘', () => {
    const build = bodyOf('private build(): void');
    expect(build).toContain('addSoftGlow(this, {');
    // 旧实现：glow.fillCircle(w / 2, h * 0.42, 230) / 150 —— 硬边灰色圆盘。
    expect(build).not.toMatch(/fillCircle\(\s*w\s*\/\s*2/);
    // 两团光错开呼吸周期（960 / 1180），reduced 下保持静态。
    expect(build).toContain('breatheMs: MOTION_TOKENS.breathMs');
    expect(build).toContain('breatheMs: MOTION_TOKENS.breathAltMs');
    expect(build).toContain('reduced: this.reduced');
  });

  it('柔光与星点由场景自己销毁（shutdown）', () => {
    const shutdown = SOURCE.slice(SOURCE.indexOf('SHUTDOWN'), SOURCE.indexOf('override update'));
    expect(shutdown).toContain('for (const glow of this.glows) glow.destroy();');
    expect(shutdown).toContain('this.starfield?.destroy();');
  });

  it('星点漂移 / 闪烁只在遮罩亮着且非 reduced 时逐帧重绘一张 Graphics', () => {
    const update = bodyOf('override update(_time: number, delta: number): void');
    expect(update).toContain('if (!this.overlayVisible || this.reduced) return;');
    expect(update).toContain('this.drawStars();');
    // 不在 update 里 new 对象：星点数组在 build() 里一次性生成。
    expect(update).not.toContain('this.add.');
    expect(SOURCE).toContain('private seedStars(');
    expect(SOURCE).toContain('private drawStars(): void');
  });

  it('动效偏好走 resolveReducedMotion()（游戏内「动效：减弱」也算）', () => {
    expect(SOURCE).toContain("import { resolveReducedMotion } from '../app/settings';");
    expect(SOURCE).toContain('this.reduced = resolveReducedMotion();');
  });
});

describe('加载页 · 状态行', () => {
  it('有门禁文案时显示 label，否则退回「正在载入…」', () => {
    const render = bodyOf('private renderProgress(state: LoadState): void');
    expect(render).toContain('state.label');
    expect(render).toContain("label !== '' ? label : '正在载入…'");
    // 绝不拼文件名 / bundle id（看去掉注释的代码，别被说明文字里的反例骗过）。
    const code = CODE.slice(CODE.indexOf('private renderProgress'), CODE.indexOf('private maybeShow'));
    expect(code).not.toContain('currentLabel');
    expect(code).not.toContain('bundles');
    expect(code).not.toContain('currentKey');
  });

  it('备用态（静默切换补亮的一页）同样只在没有 label 时用默认文案', () => {
    const standby = bodyOf('beginStandby(label: string | undefined): void');
    expect(standby).toContain("label && label !== '' ? label : '正在载入…'");
  });
});

describe('加载页 · 时序与零资源依赖', () => {
  it('遮罩信号与压罩契约没动', () => {
    expect(bodyOf('private showNow(instant: boolean): void')).toContain('gateOverlay.markShown();');
    expect(bodyOf('private hideNow(instant = false): void')).toContain('gateOverlay.markHidden();');
    expect(SOURCE).toContain('private handoffHold = false');
    expect(SOURCE).toContain('if (this.handoffHold) return;');
    expect(SOURCE).toContain('gateOverlay.setReleaseHandler(() => this.flushHeldHide());');
    expect(bodyOf('endStandby(): void')).toContain(
      'if (shouldHideAfterStandby(this.overlayVisible, gateOverlay.isHeld)) this.hideNow();',
    );
  });

  it('零资源依赖：不用 this.load、不直接挂外部纹理', () => {
    expect(SOURCE).not.toMatch(/this\.load\./);
    expect(SOURCE).not.toContain('this.add.image(');
    expect(SOURCE).not.toContain('textures.add(');
  });

  it('字体就绪后的像素字体刷新钩子还在', () => {
    expect(SOURCE).toContain('this.refreshTextsWhenPixelFontReady();');
    expect(SOURCE).toContain('obj.setFontFamily(PIXEL_FONT_STACK);');
  });

  it('UI 颜色只取主题令牌（不写十六进制）', () => {
    expect(SOURCE).toContain("import { AVM_THEME } from '../theme/theme';");
    expect(SOURCE).not.toMatch(/#[0-9a-fA-F]{6}\b/);
  });
});
