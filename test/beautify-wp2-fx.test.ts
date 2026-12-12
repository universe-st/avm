import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * WP2「全面美化」护栏（源码级）：立绘渐隐 / 脚下投影、CG 分级、命名光雾。
 *
 * 三个文件都直接操作 Phaser 的 GameObject，Node 里 import 不了，所以按源码断言
 * （和 `test/card-kit.test.ts` 同一套做法）。观感靠 `.evidence/beautify/wp2/` 的实机截图。
 */

function read(file: string): string {
  return readFileSync(file, 'utf8');
}

/** 去掉注释后的源码：断言「代码里没有 X」不能被注释里提到的 X 骗过。 */
function code(file: string): string {
  return read(file)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

/** 取出方法体（签名后第一个位于行尾的 `{` 到配对的 `}`）。 */
function bodyOf(text: string, signature: string): string {
  const start = text.indexOf(signature);
  expect(start, `没找到 ${signature}`).toBeGreaterThanOrEqual(0);
  let open = -1;
  for (let cursor = text.indexOf('{', start); cursor >= 0; cursor = text.indexOf('{', cursor + 1)) {
    if (text[cursor + 1] === '\n' || text[cursor + 1] === '\r') {
      open = cursor;
      break;
    }
  }
  expect(open, `${signature} 没有方法体`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let cursor = open; cursor < text.length; cursor += 1) {
    const char = text[cursor];
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, cursor + 1);
    }
  }
  throw new Error(`${signature} 的花括号没有闭合`);
}

const PORTRAIT = code('src/ui/portrait-layer.ts');
const DIALOGUE_PORTRAIT = code('src/ui/dialogue-portrait.ts');
const CG = code('src/ui/cg-overlay.ts');
const NAMING = code('src/ui/naming-fx.ts');

describe('立绘：底边向上渐隐 + 脚下投影（屏幕层）', () => {
  it('渐隐蒙版烘进按 key 缓存的 canvas 贴图（Phaser 4 只剩二值 GeometryMask）', () => {
    expect(PORTRAIT).toContain('function ensureFadedTexture(');
    expect(PORTRAIT).toContain("context.globalCompositeOperation = 'destination-in';");
    expect(PORTRAIT).toContain('context.createLinearGradient(0, 0, 0, height);');
    expect(PORTRAIT).toContain('if (scene.textures.exists(derived)) return derived;');
    // 源图与显示比例都没动：贴图尺寸取源图，metrics 仍是唯一几何真值。
    expect(PORTRAIT).not.toContain('PORTRAIT_SOURCE_WIDTH');
    expect(PORTRAIT).toContain('const metrics = portraitMetrics(plan, side);');
  });

  it('脚下投影走 fx-kit 的 addContactShadow，夹在立绘之下、同样钉在屏幕上', () => {
    expect(PORTRAIT).toContain("import { addContactShadow } from './fx-kit'");
    expect(PORTRAIT).toContain('depth: SCREEN_LAYERS.portrait - 1,');
    expect(bodyOf(PORTRAIT, 'private rebuildShadow(metrics: PortraitMetrics): void {')).toContain(
      '.setScrollFactor(0);',
    );
  });

  it('投影跟着入场 / 收脸 / 销毁走，不会留下悬空对象', () => {
    expect(bodyOf(PORTRAIT, 'hide(ms = 180): void {')).toContain('this.fadeShadow(0, ms);');
    expect(bodyOf(PORTRAIT, 'destroy(): void {')).toContain('this.shadow.destroy();');
  });

  it('屏幕层 + soft 原地换图 + 旁白收脸 + 对位只走归约，都没动', () => {
    expect(PORTRAIT).toContain('.setScrollFactor(0)');
    expect(PORTRAIT).toContain('if (options.soft === true && this.image) {');
    expect(DIALOGUE_PORTRAIT).toContain('reducePortraitForLine(line, this.current)');
    expect(DIALOGUE_PORTRAIT).toContain("if (step.action === 'hide') {");
    // 场景 / 表现层里不许写「谁说话挂哪张脸」的 if。
    expect(DIALOGUE_PORTRAIT).not.toMatch(/speaker\s*===/);
  });

  it('不碰相机（立绘是屏幕层，推拉镜头只能缩放世界层）', () => {
    expect(PORTRAIT).not.toContain('cameras');
    expect(PORTRAIT).not.toContain('setZoom');
  });
});

describe('CG 分级：扫描线 / 颗粒 / 上下遮幅', () => {
  it('分级层建在 CG 之上（LAYERS.cg + n），在屏幕层与 Compose UI 之下', () => {
    expect(CG).toContain('const GRADE_DEPTH = LAYERS.cg + 1;');
    expect(CG).toContain('this.scene.add.tileSprite(');
    expect(CG).toContain('LETTERBOX_RATIO');
    expect(CG).toContain('CARD_TOKENS.gold');
  });

  it('颗粒随机走 seed，不碰 Math.random；贴图是 canvas 噪点', () => {
    expect(CG).toContain("mulberry32(hashSeed('avm.cg.grain'))");
    expect(CG).toContain('createImageData(');
    expect(CG).not.toContain('Math.random');
  });

  it('不碰 cameras.main.zoom（会把 Compose 对话框一起放大）', () => {
    expect(CG).not.toContain('setZoom');
    expect(CG).not.toContain('.zoom');
  });

  it('reduced 下扫描线不滚、颗粒不跳：只留淡入淡出', () => {
    const grade = bodyOf(CG, 'private showGrade(): void {');
    const guard = grade.indexOf('if (this.reduced) return;');
    expect(guard).toBeGreaterThanOrEqual(0);
    // 两个循环 tween 都必须在 reduced 早退之后。
    expect(grade.indexOf("ease: 'Stepped'")).toBeGreaterThan(guard);
    expect(grade.indexOf('tilePositionY: { from: 0, to: SCANLINE_PERIOD }')).toBeGreaterThan(guard);
  });

  it('分级层随 hide / destroy 收干净（醒来 CG 停帧门只管 show/hide 的时机）', () => {
    expect(bodyOf(CG, 'hide(): void {')).toContain('this.fadeOutGrade(ms);');
    expect(bodyOf(CG, 'destroy(): void {')).toContain('this.grade.destroy(true);');
    // 停帧门本身在场景里，CG 层不读剧情。
    expect(CG).not.toContain('wakeCgHold');
    expect(CG).not.toContain('reduceWakeCgHold');
  });
});

describe('命名光雾：雾团提亮 + 地面冷光', () => {
  it('雾团峰值 alpha 比 2026-11-26 那版（0.055–0.13）高，雾柱铺得更宽、且翻涌时不淡到 0', () => {
    const min = Number(/const PUFF_PEAK_MIN = ([\d.]+);/.exec(NAMING)?.[1] ?? 0);
    const spread = Number(/const PUFF_PEAK_SPREAD = ([\d.]+);/.exec(NAMING)?.[1] ?? 0);
    const width = Number(/const PUFF_SPREAD = (\d+);/.exec(NAMING)?.[1] ?? 0);
    const trough = Number(/const PUFF_TROUGH = ([\d.]+);/.exec(NAMING)?.[1] ?? 0);
    expect(min).toBeGreaterThan(0.13);
    expect(min + spread).toBeLessThanOrEqual(0.4);
    expect(width).toBeGreaterThan(112);
    // 谷底不是 0：实测每团雾淡到 0 时，20 团里同时亮着的没几团，雾柱就看不见了。
    expect(trough).toBeGreaterThan(0);
    expect(trough).toBeLessThan(1);
    expect(NAMING).toContain('const trough = peak * PUFF_TROUGH;');
    expect(NAMING).toContain('alpha: { from: trough, to: peak }');
  });

  it('地面冷光也不呼吸到 0（实测从 0 起呼吸时一半时间地面上什么都没有）', () => {
    const breath = Number(/const GROUND_BREATH = ([\d.]+);/.exec(NAMING)?.[1] ?? 0);
    expect(breath).toBeGreaterThan(0);
    expect(breath).toBeLessThan(1);
    expect(NAMING).toContain('alpha: { from: GROUND_ALPHA * GROUND_BREATH, to: GROUND_ALPHA }');
    // 与头顶光晕（520ms）错开周期：同屏两个会呼吸的元素不许同周期。
    expect(NAMING).toContain('duration: MOTION_TOKENS.breathAltMs,');
  });

  it('雾柱分层撒点（每格一团）：纯随机会叠出「白灯泡」', () => {
    expect(NAMING).toContain('const PUFF_COLUMNS = 5;');
    expect(NAMING).toContain('const PUFF_ROWS = 4;');
    expect(NAMING).toContain('const PUFF_COUNT = PUFF_COLUMNS * PUFF_ROWS;');
    expect(NAMING).toContain('const column = i % PUFF_COLUMNS;');
    expect(NAMING).toContain('const row = Math.floor(i / PUFF_COLUMNS);');
  });

  it('地面冷光：canvas 径向渐变 + ADD，压在角色之下（LAYERS.props + 3）', () => {
    expect(NAMING).toContain("const GROUND_TEXTURE = '__avm.naming.ground';");
    expect(NAMING).toContain('.setDepth(LAYERS.props + 3)');
    expect(NAMING).toContain('readonly groundY: number;');
    expect(bodyOf(NAMING, 'private buildGroundGlow(): void {')).toContain(
      '.setBlendMode(Phaser.BlendModes.ADD)',
    );
  });

  it('三拍（翻涌 / 坍塌 / 平息）与跳过都覆盖到地面冷光', () => {
    expect(bodyOf(NAMING, 'flourish(): void {')).toContain('this.buildGroundGlow();');
    expect(bodyOf(NAMING, 'collapse(): void {')).toContain('GROUND_PULSE_ALPHA');
    expect(bodyOf(NAMING, 'settle(): void {')).toContain('this.groundGlow');
    expect(bodyOf(NAMING, 'destroy(): void {')).toContain('this.groundGlow = null;');
  });

  it('贴图全是 canvas 径向渐变（硬规则 20：不用同心圆），随机走 seed', () => {
    expect(NAMING).toContain('createRadialGradient');
    expect(NAMING).not.toContain('fillCircle');
    expect(NAMING).not.toContain('strokeCircle');
    expect(NAMING).not.toContain('Math.random');
    expect(NAMING).toContain('mulberry32(hashSeed(`avm.naming:');
  });

  it('对象预算 ≤ 40（雾团 + 符号 + 光晕 + 地面冷光）', () => {
    const columns = Number(/const PUFF_COLUMNS = (\d+);/.exec(NAMING)?.[1] ?? 0);
    const rows = Number(/const PUFF_ROWS = (\d+);/.exec(NAMING)?.[1] ?? 0);
    const puffs = columns * rows;
    const glyphs = /const GLYPHS = \[([^\]]*)\]/.exec(NAMING)?.[1]?.split(',').length ?? 0;
    expect(puffs).toBeGreaterThan(0);
    expect(glyphs).toBeGreaterThan(0);
    // 符号装在一个 Container 里，但按子对象算也远在预算内。
    expect(puffs + glyphs + 2).toBeLessThanOrEqual(40);
  });
});
