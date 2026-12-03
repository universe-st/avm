import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { REVEAL_FALLBACK_MS, VIDEO_SHIELD_COLOR } from '../src/ui/video-surface';

/**
 * 过场视频「首帧就绪前必须有一块不透明遮挡」的结构护栏。
 *
 * 2026-12-03 用户反馈（邮件 uid=229）：Android 上「查看手机」CG 播放前会闪一下播放器界面。
 * 逐帧录屏确认：`<video>` 拿到首帧之前，Chromium 画的是自带的占位图（灰底 + 大播放按钮），
 * 而且**不是完全不透明**——底下 canvas 里的寝室房间和左上角 HUD 会透出来；两个 `<video>`
 * 各自解码时还会出现「前景已是 CG、背景还是占位图」的混合帧。
 *
 * 修法（`src/ui/video-surface.ts`）：先挂一块墨黑盾牌盖住 canvas，视频层 `opacity: 0`，
 * 首帧真的被合成器呈现（rVFC / 两次 rAF）后再淡入。跳过按钮在盾牌与视频之上，全程可点。
 *
 * 这里守的是「别把盾牌/延迟显形删掉」——真机观感只能靠 `.evidence` 的录屏抽帧验。
 */
const SOURCE = readFileSync(resolve(process.cwd(), 'src/ui/video-surface.ts'), 'utf8');
const CONFIG = readFileSync(resolve(process.cwd(), 'cordova/config.xml'), 'utf8');

function indexOfOrFail(needle: string, from = 0): number {
  const at = SOURCE.indexOf(needle, from);
  expect(at, `找不到：${needle}`).toBeGreaterThanOrEqual(0);
  return at;
}

describe('过场视频的首帧遮挡', () => {
  it('盾牌色与应用底色同源（不能闪出一种别的黑）', () => {
    const match = /<preference name="BackgroundColor" value="(#[0-9a-fA-F]{6})" \/>/.exec(CONFIG);
    expect(match, 'config.xml 里找不到 BackgroundColor').not.toBeNull();
    expect(VIDEO_SHIELD_COLOR.toLowerCase()).toBe(match?.[1]?.toLowerCase());
  });

  it('盾牌先于两层视频挂载（DOM 在前 + 同 z-index ⇒ 画在视频下面）', () => {
    const shield = indexOfOrFail("shield.setAttribute('data-avm', 'video-shield')");
    const shieldAppend = indexOfOrFail('document.body.appendChild(shield)', shield);
    const backdropAppend = indexOfOrFail('document.body.appendChild(backdrop)');
    const foregroundAppend = indexOfOrFail('document.body.appendChild(foreground)');
    expect(shieldAppend).toBeLessThan(backdropAppend);
    expect(shieldAppend).toBeLessThan(foregroundAppend);
  });

  it('视频层从 opacity:0 起步，且首帧呈现后才显形', () => {
    expect(SOURCE).toMatch(/const PENDING_FRAME_STYLE = 'opacity:0;[^']*';/);
    expect(SOURCE).toMatch(/\$\{PENDING_FRAME_STYLE\}\$\{style\}z-index:/);
    // 两层各自等自己的首帧（前景与背景是两条解码流水线）。
    expect(SOURCE).toContain('revealOnFirstFrame(foreground);');
    expect(SOURCE).toContain('if (backdrop) revealOnFirstFrame(backdrop);');
    // 显形时机只认「首帧真的有了」，不许在挂载时就设回 1。
    const reveal = SOURCE.slice(
      indexOfOrFail('function revealOnFirstFrame'),
      indexOfOrFail('export function mountVideoSurface'),
    );
    expect(reveal).toContain('element.readyState >= 2');
    expect(reveal).toContain("element.addEventListener('loadeddata', onReady)");
    expect(reveal).toContain("element.style.opacity = '1'");
  });

  it('兜底显形只在首帧解码之后计时，且不短于 1.2s（否则低端机会把占位图放出来）', () => {
    const reveal = SOURCE.slice(
      indexOfOrFail('function revealOnFirstFrame'),
      indexOfOrFail('export function mountVideoSurface'),
    );
    // 计时器必须在 afterFrameReady 里（= 已经过了 readyState >= 2 的门），不能在挂载时排。
    const gate = reveal.indexOf('const afterFrameReady');
    const timer = reveal.indexOf('window.setTimeout(reveal, REVEAL_FALLBACK_MS)');
    expect(gate).toBeGreaterThanOrEqual(0);
    expect(timer).toBeGreaterThan(gate);
    expect(REVEAL_FALLBACK_MS).toBeGreaterThanOrEqual(1200);
  });

  it('盾牌最后摘：视频层先消失，不能把 canvas 露出来', () => {
    const releaseForeground = indexOfOrFail('releaseVideoElement(foreground)');
    const removeShield = indexOfOrFail('shield.remove()', releaseForeground);
    expect(removeShield).toBeGreaterThan(releaseForeground);
  });

  it('跳过按钮在盾牌与视频之上（全程可点），hide() 仍然藏两层', () => {
    expect(SOURCE).toMatch(/z-index:\$\{baseZIndex \+ 2\}/);
    expect(SOURCE).toMatch(/foreground\.style\.visibility = 'hidden'/);
    expect(SOURCE).toMatch(/backdrop\.style\.visibility = 'hidden'/);
  });
});
