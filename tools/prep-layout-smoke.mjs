#!/usr/bin/env node
/*
 * 准备阶段构图的冒烟（真浏览器，不是静态扫描）。
 *
 * 为什么需要它：2026-11-28 用户报「按正常流程走到进入御膳房前的自由活动，和读档到这里，
 * 小白站的位置不一样」。根因是场景用了个「离锚点超过 180px 才挪」的距离启发式，
 * 而黑场收尾的补间会在进入 prep 之后继续把小白拉回旧构图；玩家恰好在书桌旁存档时，
 * 读档回来的锚点又离手机位置「不够远」，她干脆留在书桌上。
 *
 * 这个脚本把三条路真跑一遍，比较的是小白的**绝对世界坐标**（她留在原地，不跟玩家走）：
 *   A. 正式流程：标题「继续游戏」→ 检查点 dorm.after → 战后段 → prep；
 *   B. 在 A 的位置存档 → 读档 → 回到 prep；
 *   C. 先走到下方（书桌旁/床尾）再存档 → 读档：玩家回到下方，小白必须还在 A 的位置。
 * A / B / C 的小白坐标必须一致（横向完全一致、纵向在浮动幅度 ±8px 内），
 * 且 C 里她不能出现在「玩家头顶」——2026-11-29 的 bug 就是按玩家位置算锚点，她跟着玩家走。
 * 最后走现行正式流程：四选项 → 「准备好了。」→ 出发句 → 直接进入御膳房（不再弹结束卡）。
 *
 * 用法：
 *   pnpm smoke:prep-layout
 *   PORT=5396 CHROME_PATH=/path/to/chrome pnpm smoke:prep-layout
 *
 * 需要本机有 playwright-core（DSH profile 自带一份）与 Chromium；缺依赖会明确报错，不静默跳过。
 */
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const DORM = 'ch01-dorm';
/** 小白浮动 tween 的振幅（`startXiaobaiBob` 里 y → baseY-8）。 */
const BOB_AMPLITUDE = 8;
/** 横向下标必须完全一致（只有纵向在浮动）。 */
const X_TOLERANCE = 0.5;
const Y_TOLERANCE = BOB_AMPLITUDE + 1.5;
/** 构图口径（与 `prepXiaobaiSpot` 同源）：小白在锚点右 3 格、身高 190px 的头部中线。 */
const CH01_XIAOBAI_RIGHT_PX = 3 * (720 / 33);
const CH01_HEAD_OFFSET_PX = 190;

// ---------------------------------------------------------------- playwright-core

async function loadChromium() {
  const candidates = [
    process.env.PLAYWRIGHT_CORE,
    join(process.env.HOME ?? '', '.dsh', 'profiles', 'desktop', 'node_modules', 'playwright-core', 'index.mjs'),
    'playwright-core',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      const url = candidate.startsWith('/') ? pathToFileURL(candidate).href : candidate;
      const mod = await import(url);
      if (mod.chromium) return mod.chromium;
    } catch {
      /* 换下一个 */
    }
  }
  throw new Error('找不到 playwright-core：设 PLAYWRIGHT_CORE=/path/to/playwright-core/index.mjs');
}

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = join(process.env.HOME ?? '', 'Library', 'Caches', 'ms-playwright');
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache).filter((n) => n.startsWith('chromium-')).sort().reverse()) {
      for (const app of ['chrome-mac-arm64', 'chrome-mac']) {
        const exe = join(cache, dir, app, 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing');
        if (existsSync(exe)) return exe;
      }
    }
  }
  for (const exe of [
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ]) {
    if (existsSync(exe)) return exe;
  }
  return undefined;
}

// ---------------------------------------------------------------- vite

async function waitForServer(url, timeoutMs = 40000, child = null) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    // --strictPort 下端口被旧服务占用时新 pnpm 会立刻退出：必须停手，不能对着旧服务假 PASS。
    if (child && child.exitCode !== null) return false;
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      /* 还没起来 */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function startVite(port) {
  const child = spawn('pnpm', ['dev', '--port', String(port), '--strictPort'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  });
  let log = '';
  child.stdout.on('data', (chunk) => (log += chunk.toString()));
  child.stderr.on('data', (chunk) => (log += chunk.toString()));
  if (!(await waitForServer(`http://127.0.0.1:${port}/`, 40000, child))) {
    stopVite(child);
    throw new Error(`vite 没起来（port ${port}）：\n${log.slice(-2000)}`);
  }
  return child;
}

function stopVite(child) {
  if (!child) return;
  try {
    if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, 'SIGTERM');
    else child.kill('SIGTERM');
  } catch {
    /* 已经退出 */
  }
}

// ---------------------------------------------------------------- 断言

class SmokeError extends Error {}

function assert(condition, message) {
  if (!condition) throw new SmokeError(message);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 读 prep 的构图。偏移按「小白 − 玩家脚底」算，这样 A/B/C 三条路的玩家位置不同也能比。
 */
const readPrep = () => {
  const s = window.__AVM__.game.scene.getScene('ch01-dorm');
  if (!s || !s.player || !s.xiaobai) return { ready: false };
  const phase = s.flow ? s.flow.state.phase : null;
  return {
    ready: true,
    phase,
    dialogue: s.dialogue !== null,
    // 2026-12-03（邮件 uid=233）：准备阶段开口后是先出「开场句 → 四选项」菜单，不再直接进结束卡。
    menuOpen: s.choiceModal?.open === true,
    hubStage: s.prepHub?.stage ?? null,
    // 现行交互提示只在右下按钮（世界中那条 promptText 已删除）：以 nearXiaobai/按钮可用且文案匹配为准。
    promptVisible:
      s.nearXiaobai === true &&
      s.interactAvailable?.value === true &&
      s.interactLabel?.value === '跟小白对话',
    ended: s.ended === true,
    xiaobai: { x: s.xiaobai.x, y: s.xiaobai.y, visible: s.xiaobai.visible === true },
    player: { x: s.player.position.x, y: s.player.position.y },
    dx: s.xiaobai.x - s.player.position.x,
    dy: s.xiaobai.y - s.player.position.y,
  };
};

async function waitDormPrep(page, timeout = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const s = await page.evaluate(readPrep);
    if (s.ready && s.phase === 'prep' && s.dialogue === false) return s;
    await sleep(120);
  }
  throw new SmokeError(`没有落到 prep：${JSON.stringify(await page.evaluate(readPrep))}`);
}

/** 战后段里点对话；遇到提问菜单直接选收尾项（等价于「三个都问完」）。 */
async function driveToPrep(page, limit = 900) {
  for (let i = 0; i < limit; i += 1) {
    const s = await page.evaluate(readPrep);
    if (s.ready && s.phase === 'prep' && s.dialogue === false) return s;
    if (!s.ready) {
      await sleep(150);
      continue;
    }
    const choice = await page.evaluate(() => {
      const scene = window.__AVM__.game.scene.getScene('ch01-dorm');
      if (scene.choiceActive && scene.choiceActive.value === true) {
        scene.choiceModal?.close?.();
        scene.choiceActive.value = false;
        scene.onInquiryPicked('closing');
        return true;
      }
      return false;
    });
    if (choice) {
      await sleep(150);
      continue;
    }
    const talking = await page.evaluate(() => {
      const scene = window.__AVM__.game.scene.getScene('ch01-dorm');
      return scene.dialogue !== null;
    });
    if (talking) await page.mouse.click(195, 560);
    await sleep(110);
  }
  throw new SmokeError(`战后段没有走到 prep（点了 ${limit} 次）`);
}

/** 存档 → 读档（同场景 restart）→ 等回到 prep。 */
async function saveAndReload(page, slot) {
  const saved = await page.evaluate((s) => {
    const scene = window.__AVM__.game.scene.getScene('ch01-dorm');
    return scene.saveToSlot(s);
  }, slot);
  assert(saved?.ok === true, `存档失败：${JSON.stringify(saved)}`);
  await page.evaluate((s) => {
    const scene = window.__AVM__.game.scene.getScene('ch01-dorm');
    const raw = window.localStorage.getItem(`avm.save.v1.slot${s}`);
    if (!raw) throw new Error(`槽 ${s} 没有写进去`);
    void scene.loadSave(JSON.parse(raw));
  }, slot);
  const restored = await waitDormPrep(page, 25000);
  // 落位有 260ms 滑行（reduced 下为 0），等它和浮动一起稳定下来。
  await sleep(900);
  const settled = await page.evaluate(readPrep);
  await page.evaluate((s) => {
    try {
      window.localStorage.removeItem(`avm.save.v1.slot${s}`);
    } catch {
      /* ignore */
    }
  }, slot);
  return { saved, restored, settled };
}

function assertSameSpot(label, a, b) {
  assert(
    Math.abs(a.xiaobai.x - b.xiaobai.x) <= X_TOLERANCE,
    `${label}：小白横向坐标不一致（A ${a.xiaobai.x.toFixed(1)} vs ${b.xiaobai.x.toFixed(1)}）`,
  );
  assert(
    Math.abs(a.xiaobai.y - b.xiaobai.y) <= Y_TOLERANCE,
    `${label}：小白纵向坐标不一致（A ${a.xiaobai.y.toFixed(1)} vs ${b.xiaobai.y.toFixed(1)}）`,
  );
}

/** 小白是否正好站在「玩家头顶旁」（A/B 里玩家就在锚点上，所以这是正确构图；C 里出现就是 bug）。 */
function nearPlayer(s) {
  return Math.abs(s.dx - CH01_XIAOBAI_RIGHT_PX) <= 10 && Math.abs(s.dy + CH01_HEAD_OFFSET_PX) <= 20;
}

function assertPrepComposition(label, s) {
  assert(s.phase === 'prep', `${label}：没在 prep（${String(s.phase)}）`);
  assert(s.xiaobai.visible === true, `${label}：小白不可见`);
}

/** 在 Compose 选项弹窗里按文案定位并选择；autoFocus:false 所以用方向键走到目标项再回车。 */
async function pickMenuOption(page, label) {
  const index = await page.evaluate((want) => {
    const dialog = document.querySelector('[role=dialog]');
    if (!dialog) return -1;
    return [...dialog.querySelectorAll('[role=button]')].findIndex(
      (el) => (el.getAttribute('aria-label') || el.textContent || '') === want,
    );
  }, label);
  assert(index >= 0, `菜单里找不到选项：${label}`);
  for (let step = 0; step < index + 2; step += 1) {
    const focused = await page.evaluate(() => {
      const el = document.activeElement;
      return (el?.getAttribute('aria-label') || el?.textContent || '').trim();
    });
    if (focused === label) break;
    await page.keyboard.press('ArrowDown');
    await sleep(90);
  }
  await page.keyboard.press('Enter');
  await sleep(340);
}

/** 按无障碍镜像的按钮文案 + Compose 实际矩形点击标题按钮（不依赖固定坐标）。 */
async function clickTitleButton(page, label) {
  const info = await page.evaluate(() => {
    const scene = window.__AVM__.game.scene.getScenes(true).find((s) => s.mvvm && s.page);
    const rects = [];
    const walk = (node, ox, oy) => {
      const x = ox + (node.x || 0);
      const y = oy + (node.y || 0);
      if (/Button/.test(node.constructor?.name ?? '') && (node.appliedRect?.width ?? 0) > 0) {
        rects.push({ x, y, w: node.appliedRect.width, h: node.appliedRect.height });
      }
      for (const child of node.getWidgetChildren?.() ?? []) walk(child, x, y);
    };
    walk(scene.mvvm.root, 0, 0);
    const labels = [...document.querySelectorAll('[role=button]')].map((el) => el.getAttribute('aria-label'));
    const canvas = document.querySelector('canvas').getBoundingClientRect();
    return { rects, labels, canvas: { x: canvas.x, y: canvas.y, width: canvas.width } };
  });
  const index = info.labels.indexOf(label);
  assert(index >= 0 && Boolean(info.rects[index]), `标题上找不到按钮「${label}」：${JSON.stringify(info.labels)}`);
  const rect = info.rects[index];
  const scale = info.canvas.width / 720;
  await page.mouse.click(
    info.canvas.x + (rect.x + rect.w / 2) * scale,
    info.canvas.y + (rect.y + rect.h / 2) * scale,
  );
  await sleep(600);
}

// ---------------------------------------------------------------- 主流程

async function main() {
  const shotDir = join(ROOT, '.evidence', 'docs', 'screenshots', '2026-11-28-prep-xiaobai');
  mkdirSync(shotDir, { recursive: true });
  const port = Number(process.env.PORT ?? 5396);
  const base = `http://127.0.0.1:${port}`;
  const chromium = await loadChromium();
  const vite = await startVite(port);
  let browser;
  try {
    browser = await chromium.launch({ executablePath: findChrome(), headless: true });
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    await context.addInitScript(() => {
      // 直接落检查点「战后 · 小白的征召」，等于标题「继续游戏」的那条路。
      localStorage.setItem(
        'avm.progress.v1',
        JSON.stringify({ version: 1, chapter: 'ch01', checkpoint: 'dorm.after', updatedAt: Date.now() }),
      );
      // 这份冒烟验的是构图与读档，不验新手引导；先把引导标记置为已学，避免 prep 菜单引导锁住行走。
      localStorage.setItem(
        'avm.settings.v1',
        JSON.stringify({
          guideVersion: 2,
          seenTutorials: ['dorm.move', 'dorm.quests', 'dorm.zheng', 'dorm.menu', 'dorm.loot', 'dorm.inspect'],
        }),
      );
      localStorage.removeItem('avm.save.v1.slot3');
    });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.goto(`${base}/`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__AVM__?.game?.scene.isActive('title')), null, { timeout: 30000 });
    await sleep(2500);
    await clickTitleButton(page, '继续游戏');
    await page.waitForFunction(
      () => Boolean(window.__AVM__?.game?.scene.isActive('ch01-dorm')),
      null,
      { timeout: 30000 },
    );
    await page.waitForFunction(
      () => {
        const s = window.__AVM__.game.scene.getScene('ch01-dorm');
        return Boolean(s && s.flow && s.player && s.dialogue);
      },
      null,
      { timeout: 20000 },
    );

    // A. 正式流程 → prep
    await driveToPrep(page);
    await sleep(900);
    const normal = await page.evaluate(readPrep);
    assertPrepComposition('A 正式流程', normal);
    assert(normal.promptVisible === true, 'A 正式流程：玩家就在小白身边，交互提示却没出现');
    assert(nearPlayer(normal), `A 正式流程：小白不在锚点旁（dx=${normal.dx.toFixed(1)}, dy=${normal.dy.toFixed(1)}）`);
    await page.screenshot({ path: join(shotDir, 'smoke-A-normal.png') });

    // B. 原地存档 → 读档
    const b = await saveAndReload(page, 3);
    assertPrepComposition('B 读档（原地）', b.settled);
    assertSameSpot('A vs B', normal, b.settled);
    assert(b.settled.promptVisible === true, 'B 读档（原地）：玩家就在小白身边，交互提示却没出现');
    assert(nearPlayer(b.settled), 'B 读档（原地）：小白没有回到锚点旁');
    await page.screenshot({ path: join(shotDir, 'smoke-B-loaded.png') });

    // C. 走到下方（玩家 2026-11-29 的那次存档就在下方）再存档 → 读档
    await page.keyboard.down('ArrowDown');
    const walkStarted = Date.now();
    let walked = await page.evaluate(readPrep);
    while (Date.now() - walkStarted < 5000) {
      walked = await page.evaluate(readPrep);
      if (walked.ready && walked.player.y > 900) break;
      await sleep(80);
    }
    await page.keyboard.up('ArrowDown');
    await sleep(400);
    walked = await page.evaluate(readPrep);
    assert(
      walked.player.y > normal.player.y + 40,
      `C 准备：没有走到下方（起始 y=${normal.player.y.toFixed(1)}，现在 y=${walked.player.y.toFixed(1)}），这条用例没覆盖到`,
    );
    const c = await saveAndReload(page, 3);
    assertPrepComposition('C 读档（存档在下方）', c.settled);
    assert(
      !nearPlayer(c.settled),
      `C 读档（存档在下方）：小白贴在玩家头顶旁（dx=${c.settled.dx.toFixed(1)}, dy=${c.settled.dy.toFixed(1)}）——锚点被算成了玩家位置`,
    );
    assert(
      Math.abs(c.settled.player.y - walked.player.y) < 2,
      `C：读档没有回到存档位置（存档 y=${walked.player.y.toFixed(1)}，回来 y=${c.settled.player.y.toFixed(1)}）`,
    );
    // 关键：玩家回到下方，小白必须还在原处——她留在原地等玩家走回来对话。
    assertSameSpot('A vs C', normal, c.settled);
    assert(
      c.settled.promptVisible === false,
      'C：玩家已经走远，交互提示还在（说明小白被摆到了玩家身边）',
    );
    await page.screenshot({ path: join(shotDir, 'smoke-C-desk.png') });

    // 走回小白身边 → 提示出现 → 开口 → 四选项 → 直接进御膳房（读档后这条路必须还能走通）
    let back = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await page.keyboard.down('ArrowUp');
      const backStarted = Date.now();
      while (Date.now() - backStarted < 6000) {
        back = await page.evaluate(readPrep);
        if (back.ready && back.promptVisible === true) break;
        await sleep(80);
      }
      await page.keyboard.up('ArrowUp');
      await sleep(300);
      back = await page.evaluate(readPrep);
      if (back.promptVisible === true) break;
    }
    assert(back.promptVisible === true, 'C：走回原处后交互提示没有出现');
    await page.evaluate(() => window.__AVM__.game.scene.getScene('ch01-dorm').interact());
    /**
     * 现行流程：开口先播小白开场句，再出四选项菜单（autoFocus:false）。
     * 按玩家路径选最后一项「准备好了。」→ 播完出发句 → 白闪 → 直接进入御膳房。
     */
    const menuStarted = Date.now();
    let menu = null;
    while (Date.now() - menuStarted < 8000) {
      menu = await page.evaluate(readPrep);
      if (menu.ready && menu.menuOpen === true) break;
      if (menu.ready && menu.dialogue === true) await page.mouse.click(195, 560);
      await sleep(110);
    }
    const menuLabels = await page.evaluate(() => {
      const dialog = document.querySelector('[role=dialog]');
      if (!dialog) return null;
      return [...dialog.querySelectorAll('[role=button]')].map(
        (el) => el.getAttribute('aria-label') || el.textContent || '',
      );
    });
    assert(
      JSON.stringify(menuLabels) === JSON.stringify([
        '我可以做什么准备？', '郑卿现在怎么样了？', '我再去准备一下。', '准备好了。',
      ]),
      `C：四选项菜单不匹配（${JSON.stringify(menuLabels)}）`,
    );
    await pickMenuOption(page, '准备好了。');
    const started = Date.now();
    let ready = null;
    let departed = false;
    while (Date.now() - started < 45000) {
      ready = await page.evaluate(readPrep);
      if (ready.dialogue === true) await page.mouse.click(195, 560);
      departed = await page.evaluate(() => window.__AVM__?.game?.scene?.isActive('ch01-kitchen') === true);
      if (departed) break;
      await sleep(110);
    }
    assert(departed === true, 'C：选「准备好了。」播完后没有进入御膳房');
    await page.screenshot({ path: join(shotDir, 'smoke-D-kitchen.png') });

    assert(errors.length === 0, `console error ${errors.length} 条：${errors.slice(0, 3).join(' | ')}`);
    console.log(
      JSON.stringify(
        {
          A: { player: normal.player, dx: normal.dx, dy: normal.dy },
          B: { player: b.settled.player, dx: b.settled.dx, dy: b.settled.dy },
          C: { player: c.settled.player, dx: c.settled.dx, dy: c.settled.dy },
          departed: 'ch01-kitchen',
        },
        null,
        2,
      ),
    );
    console.log('PASS');
  } finally {
    await browser?.close();
    stopVite(vite);
  }
}

main().catch((error) => {
  console.error(error instanceof SmokeError ? `\nFAIL：${error.message}` : error);
  process.exit(1);
});
