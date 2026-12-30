#!/usr/bin/env node
/*
 * 数据驱动模板地图 · 真浏览器冒烟（Phase 4）
 *
 * 证明「模板地图只写数据包、不写新场景/控制器/HUD 代码」在**真 Phaser 运行时**里成立：
 * 1. 在真实 app（pnpm dev）里动态 import 模板数据包 + 通用 `DataMapScene`，注册进 MAP_REGISTRY；
 * 2. 通过 `title.scene.start(templateSceneKey, { seed })` 进入模板地图（不改 main.ts / 舞台目录）；
 * 3. 依次验证：开场剧本触发、WASD/方向键移动与探索记录、巡逻移动、开宝箱与不可重复开、
 *    告示牌交互（story-interact）、出口（exit-gate → 剧本 + 传送）、区域地图开合、
 *    写档 → `scene.restart({ restore })` 读档恢复、暴露（enemy exposure）累积。
 *
 * 依赖：playwright-core（可用 PLAYWRIGHT_CORE=/path/to/playwright-core/index.mjs 指定）
 *       与 Chromium/Chrome（CHROME_PATH 或系统安装）。
 * 缺任何依赖会明确报错退出（exitCode=1），不静默跳过。
 *
 * 运行：pnpm explore:template:smoke
 */
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
const KEY = 'explore-template';
const DEBUG_GLOBAL = '__avmDataMap_template';
const CHEST_ID = 'template.chest';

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
  throw new Error(
    '找不到 playwright-core：设 PLAYWRIGHT_CORE=/path/to/playwright-core/index.mjs，或在本仓库装 devDependency。',
  );
}

/** Chromium 可执行文件：CHROME_PATH > playwright 缓存 > 系统路径。 */
function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = join(process.env.HOME ?? '', 'Library', 'Caches', 'ms-playwright');
  if (existsSync(cache)) {
    const dirs = readdirSync(cache)
      .filter((name) => name.startsWith('chromium-'))
      .sort()
      .reverse();
    for (const dir of dirs) {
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
  const ready = await waitForServer(`http://127.0.0.1:${port}/`, 40000, child);
  if (!ready) {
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

// ---------------------------------------------------------------- 断言 / 页面助手

class SmokeError extends Error {}

function assert(condition, message) {
  if (!condition) throw new SmokeError(message);
}

async function snapshot(page) {
  return page.evaluate((name) => {
    const fn = window[name];
    if (typeof fn !== 'function') return null;
    return fn();
  }, DEBUG_GLOBAL);
}

async function sceneCall(page, method, args = []) {
  return page.evaluate(
    ({ key, methodName, callArgs }) => {
      const s = window.__AVM__?.game?.scene?.getScene(key);
      if (!s) return { ok: false, error: 'scene missing' };
      const fn = s[methodName];
      if (typeof fn !== 'function') return { ok: false, error: `scene.${methodName} missing` };
      try {
        return { ok: true, value: fn.apply(s, callArgs) };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    },
    { key: KEY, methodName: method, callArgs: args },
  );
}

async function waitReady(page, previousRunId = null) {
  await page.waitForFunction(
    ({ key, prev }) => {
      const s = window.__AVM__?.game?.scene?.getScene(key);
      if (!s || s.ready !== true || !s.player) return false;
      if (prev !== null && (!s.lifecycle || s.lifecycle.runId === prev)) return false;
      return true;
    },
    { key: KEY, prev: previousRunId },
    { timeout: 30000 },
  );
  await page.waitForFunction((name) => typeof window[name] === 'function', DEBUG_GLOBAL, {
    timeout: 15000,
  });
}

// ---------------------------------------------------------------- 冒烟主流程

async function runTemplateSmoke(page, base) {
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.waitForFunction(
    () => Boolean(window.__AVM__?.game?.scene?.isActive('title')),
    null,
    { timeout: 40000 },
  );

  // 1) 动态注册模板包 + 加载其资源 + 以 title.scene.start 切到数据驱动场景
  const setup = await page.evaluate(async () => {
    const mapMod = await import('/src/maps/_template/index.ts');
    const sceneMod = await import('/src/explore/data-map-scene.ts');
    const reg = await import('/src/explore/registry.ts');
    const val = await import('/src/explore/validate-map-def.ts');
    const assetMod = await import('/src/resource/asset-service.ts');
    const def = mapMod.TEMPLATE_MAP_DEF;
    const check = val.validateExploreMapDef(def);
    if (!check.ok) return { ok: false, step: 'validate', detail: check.errors.join('; ') };
    try {
      reg.registerMap(def);
    } catch {
      /* 已注册（重复运行于同一页） */
    }
    try {
      await assetMod.assetService.ensure(def.assets.stageRequires);
    } catch (error) {
      return { ok: false, step: 'assets', detail: error instanceof Error ? error.message : String(error) };
    }
    const game = window.__AVM__.game;
    if (!game.scene.getScene(def.sceneKey)) {
      game.scene.add(def.sceneKey, new sceneMod.DataMapScene(def.sceneKey, def), false);
    }
    const title = game.scene.getScene('title');
    title.scene.start(def.sceneKey, { seed: 7 });
    return { ok: true, sceneKey: def.sceneKey };
  });
  assert(setup.ok, `模板场景初始化失败（${setup.step}）：${setup.detail}`);

  await waitReady(page);
  // 冒烟用「正式模式」启动（非 preview）才能真实写档；测试里临时打开基类的 debug 标志，
  // 才能用 protected teleportTo() 把玩家摆到宝箱/告示/出口旁（不改变任何生产逻辑）。
  await page.evaluate((key) => {
    window.__AVM__.game.scene.getScene(key).debug = true;
  }, KEY);
  await page.waitForTimeout(600);

  // 2) 开场触发器 → intro 剧本（2 句）自动起对话；openingSeen 写入
  let snap = await snapshot(page);
  assert(snap !== null, '调试钩子 window.__avmDataMap_template 未安装');
  assert(snap.state && snap.state.openingSeen === true, '开场触发器没有把 openingSeen 设为 true');
  assert(snap.dialogue && snap.dialogue.active === true, 'intro 剧本没有自动起对话');
  assert(
    String(snap.dialogue.text).replace(/\s/g, '').includes('模板地图'),
    `对话第一句不是 intro 文本：${String(snap.dialogue.text).slice(0, 40)}`,
  );
  assert(snap.triggers.fired.includes('template-opening'), 'template-opening 未记录触发');
  assert(
    snap.objective === '模板目标：打开宝箱，再找到出口',
    `初始 HUD 目标不对：${snap.objective}`,
  );
  assert(
    snap.quests.some((quest) => quest.id === 'q.template.find-exit' && quest.status === 'active'),
    `初始任务快照不对：${JSON.stringify(snap.quests)}`,
  );

  // 跳过 intro 对话（等价于点「跳过」，走基类 finishDialogue 收尾）
  const skipIntro = await sceneCall(page, 'skipOpening');
  assert(skipIntro.ok === true, `skipOpening 调用失败：${skipIntro.error}`);
  await page.waitForTimeout(200);
  snap = await snapshot(page);
  assert(snap.dialogue.active === false, '跳过开场后对话框未收起');
  const openingSnapshot = { objective: snap.objective, explored: snap.explored, quests: snap.quests.length };

  // 3) 键盘右键 → 玩家真的移动；explored 记录增长
  await sceneCall(page, 'teleportTo', [2, 7]);
  await page.waitForTimeout(250);
  const beforeMove = await snapshot(page);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(500);
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(150);
  const afterMove = await snapshot(page);
  assert(
    afterMove.player.x > beforeMove.player.x + 20,
    `按住 → 没有移动：${beforeMove.player.x} → ${afterMove.player.x}`,
  );
  assert(
    afterMove.explored >= beforeMove.explored && afterMove.explored > 1,
    `移动后 explored 没有累积：${afterMove.explored}`,
  );

  // 4) 巡逻：FieldEnemies 由数据包创建，单位位置真的在变
  const patrolA = await page.evaluate((key) => {
    const s = window.__AVM__.game.scene.getScene(key);
    const debug = s.enemies ? s.enemies.debug() : null;
    return debug ? debug.enemies.find((entry) => entry.id === 'patrol.template') ?? null : null;
  }, KEY);
  assert(patrolA !== null, 'FieldEnemies 没有创建模板巡逻（patrol.template）');
  await page.waitForTimeout(1000);
  const patrolB = await page.evaluate((key) => {
    const s = window.__AVM__.game.scene.getScene(key);
    const debug = s.enemies ? s.enemies.debug() : null;
    return debug ? debug.enemies.find((entry) => entry.id === 'patrol.template') ?? null : null;
  }, KEY);
  assert(patrolB !== null, '第二次读不到巡逻单位');
  assert(
    patrolB.position.x !== patrolA.position.x || patrolB.position.y !== patrolA.position.y,
    `巡逻单位没有移动：${JSON.stringify(patrolA.position)} → ${JSON.stringify(patrolB.position)}`,
  );

  // 5) 宝箱：走到宝箱旁 → interact 开箱 → 入 run.maps[template].chests；再次 interact 无变化
  await sceneCall(page, 'teleportTo', [3, 2]);
  await page.waitForTimeout(350);
  const beforeChest = await snapshot(page);
  assert(beforeChest.openedChests.length === 0, `开箱前已有 openedChests：${beforeChest.openedChests}`);
  const openResult = await sceneCall(page, 'interact');
  assert(openResult.ok === true, `开箱 interact 调用失败：${openResult.error}`);
  await page.waitForTimeout(900);
  snap = await snapshot(page);
  assert(
    snap.openedChests.includes(CHEST_ID),
    `开箱后 openedChests 缺 ${CHEST_ID}：${JSON.stringify(snap.openedChests)}`,
  );
  assert(
    snap.state && snap.openedChests.length === 1,
    `openedChests 数量不对：${JSON.stringify(snap.openedChests)}`,
  );
  const runBeforeRepeat = await page.evaluate(
    (key) => JSON.stringify(window.__AVM__.game.scene.getScene(key).bag.read()),
    KEY,
  );
  await sceneCall(page, 'interact');
  await page.waitForTimeout(400);
  const runAfterRepeat = await page.evaluate(
    (key) => JSON.stringify(window.__AVM__.game.scene.getScene(key).bag.read()),
    KEY,
  );
  assert(runAfterRepeat === runBeforeRepeat, '第二次 interact 改变了周目（重复开箱）');

  // 6) story-interact：告示牌 → notice 剧本 + once 标记
  await sceneCall(page, 'teleportTo', [1, 1]);
  await page.waitForTimeout(350);
  const noticeResult = await sceneCall(page, 'interact');
  assert(noticeResult.ok === true, `告示牌 interact 调用失败：${noticeResult.error}`);
  await page.waitForTimeout(350);
  snap = await snapshot(page);
  assert(snap.dialogue.active === true, '告示牌交互没有起 notice 剧本');
  assert(
    String(snap.dialogue.text).replace(/\s/g, '').includes('告示牌'),
    `notice 台词不对：${String(snap.dialogue.text).slice(0, 40)}`,
  );
  assert(
    snap.state.flags && snap.state.flags['story-interact.notice.done'] === true,
    'story-interact once 标记未写 flags',
  );
  await sceneCall(page, 'skipOpening');
  await page.waitForTimeout(200);

  // 7) exit-gate → completed → 触发器：exit 剧本 + teleport(exitArrival) + notify
  await sceneCall(page, 'teleportTo', [10, 1]);
  await page.waitForTimeout(350);
  const exitResult = await sceneCall(page, 'interact');
  assert(exitResult.ok === true, `出口 interact 调用失败：${exitResult.error}`);
  await page.waitForTimeout(500);
  snap = await snapshot(page);
  assert(snap.state && snap.state.completed === true, 'exit-gate 没有把 completed 置 true');
  assert(snap.dialogue.active === true, '出口触发器没有播 exit 剧本');
  assert(
    String(snap.dialogue.text).replace(/\s/g, '').includes('穿过了出口'),
    `exit 台词不对：${String(snap.dialogue.text).slice(0, 40)}`,
  );
  assert(
    snap.triggers.fired.includes('template-exit'),
    `template-exit 未记录触发：${JSON.stringify(snap.triggers.fired)}`,
  );
  const arrival = await page.evaluate(
    (key) => {
      const s = window.__AVM__.game.scene.getScene(key);
      return { x: Math.round(s.player.position.x), y: Math.round(s.player.position.y) };
    },
    KEY,
  );
  assert(
    Math.abs(arrival.x - 912) <= 1 && Math.abs(arrival.y - 240) <= 1,
    `teleport 未把玩家挪到 exitArrival[9,2] 中心：${JSON.stringify(arrival)}`,
  );
  assert(String(snap.notice ?? '').includes('你穿过了出口'), `notify 未显示：${snap.notice}`);
  await sceneCall(page, 'skipOpening');
  await page.waitForTimeout(250);
  snap = await snapshot(page);
  assert(snap.objective === '模板目标：出口已激活', `出口后 HUD 目标未切换：${snap.objective}`);
  const doneQuest = snap.quests.find((quest) => quest.id === 'q.template.find-exit');
  const activeQuest = snap.quests.find((quest) => quest.id === 'q.template.exit-done');
  assert(
    doneQuest && doneQuest.status === 'done' && activeQuest && activeQuest.status === 'active',
    `出口后任务快照不对：${JSON.stringify(snap.quests)}`,
  );

  // 8) 区域地图：公共 AreaMapController 打开 / 关闭（地形块 + 出口标记会用到已加载的 ui 贴图）
  const openMap = await sceneCall(page, 'openMapForDebug');
  assert(openMap.ok === true, `openMapForDebug 失败：${openMap.error}`);
  await page.waitForTimeout(300);
  snap = await snapshot(page);
  assert(snap.mapOpen === true, '区域地图没有打开（drawAreaMap 可能没有可画地形）');
  const mapTexture = await page.evaluate((key) => {
    const s = window.__AVM__.game.scene.getScene(key);
    return s.textures.exists('datamap-template-area-map');
  }, KEY);
  assert(mapTexture === true, '区域地图纹理不存在');
  await sceneCall(page, 'closeMap');
  await page.waitForTimeout(200);
  snap = await snapshot(page);
  assert(snap.mapOpen === false, '区域地图没有关闭');

  // 9) 存档：saveToSlot(1) 写入的 SaveDataV1 必须包含模板地图 run.maps[template] 快照
  const saveResult = await sceneCall(page, 'saveToSlot', [1]);
  assert(saveResult.ok === true, `saveToSlot 调用失败：${saveResult.error}`);
  assert(saveResult.value && saveResult.value.ok === true, `写档失败：${JSON.stringify(saveResult.value)}`);
  const saved = await page.evaluate(async () => {
    const mod = await import('/src/app/save/save-store.ts');
    const summary = mod.readSlot(1);
    return {
      status: summary.status,
      save: summary.save
        ? {
            module: summary.save.module,
            player: summary.save.player,
            objective: summary.save.objective,
            run: summary.save.run,
          }
        : null,
    };
  });
  assert(saved.status === 'ok' && saved.save, `读槽失败：${saved.status}`);
  const savedMap = saved.save.run?.maps?.template;
  assert(savedMap !== undefined, '存档 run.maps.template 缺失');
  assert(savedMap.completed === true && savedMap.openingSeen === true, '存档状态字段未落盘');
  assert(
    Array.isArray(savedMap.chests) && savedMap.chests.includes(CHEST_ID),
    `存档已开箱记录缺失：${JSON.stringify(savedMap.chests)}`,
  );
  assert(
    Array.isArray(savedMap.explored) && savedMap.explored.length > 0,
    '存档 explored 为空',
  );
  const savedSnapshot = await snapshot(page);
  assert(
    Math.abs(saved.save.player.x - (savedSnapshot.player.x - 0)) <= 0.02 &&
      Math.abs(saved.save.player.y - savedSnapshot.player.y) <= 0.02,
    `存档玩家坐标与场景不一致：${JSON.stringify(saved.save.player)} vs ${JSON.stringify(savedSnapshot.player)}`,
  );

  // 10) 读档：scene.restart({ restore }) → run/state 恢复，已开箱不可再开，once 触发器不重播
  const runIdBefore = await page.evaluate(
    (key) => window.__AVM__.game.scene.getScene(key).lifecycle.runId,
    KEY,
  );
  const restored = await page.evaluate(async (key) => {
    const store = await import('/src/app/save/save-store.ts');
    const summary = store.readSlot(1);
    const s = window.__AVM__.game.scene.getScene(key);
    s.scene.restart({ restore: summary.save });
    return summary.save ? true : false;
  }, KEY);
  assert(restored === true, '读档前 summary.save 为空');
  await waitReady(page, runIdBefore);
  await page.evaluate((key) => {
    window.__AVM__.game.scene.getScene(key).debug = true;
  }, KEY);
  await page.waitForTimeout(600);
  snap = await snapshot(page);
  assert(snap.dialogue.active === false, '读档后开场/出口剧本重播了（once 标记没有持久化）');
  assert(snap.state.completed === true && snap.state.openingSeen === true, '读档后状态字段没有恢复');
  assert(snap.openedChests.includes(CHEST_ID), '读档后已开箱记录丢失');
  assert(
    snap.triggers.fired.includes('template-opening') && snap.triggers.fired.includes('template-exit'),
    `读档后触发器 fired 未从持久化标记恢复：${JSON.stringify(snap.triggers.fired)}`,
  );
  assert(snap.objective === '模板目标：出口已激活', `读档后 HUD 目标不对：${snap.objective}`);
  assert(
    Math.abs(snap.player.x - savedSnapshot.player.x) <= 0.5 &&
      Math.abs(snap.player.y - savedSnapshot.player.y) <= 0.5,
    `读档后玩家位置未恢复：${JSON.stringify(snap.player)}`,
  );
  await sceneCall(page, 'teleportTo', [3, 2]);
  await page.waitForTimeout(350);
  const runBeforeLoadedChestInteract = await page.evaluate(
    (key) => JSON.stringify(window.__AVM__.game.scene.getScene(key).bag.read()),
    KEY,
  );
  await sceneCall(page, 'interact');
  await page.waitForTimeout(400);
  const runAfterLoadedChestInteract = await page.evaluate(
    (key) => JSON.stringify(window.__AVM__.game.scene.getScene(key).bag.read()),
    KEY,
  );
  assert(
    runAfterLoadedChestInteract === runBeforeLoadedChestInteract,
    '读档后已开过的宝箱还能再次开（重复奖励）',
  );

  // 11) 暴露：把玩家放到巡逻视线正前方，enemy exposure 应上涨（巡逻/视野真的在工作）
  const placed = await page.evaluate((key) => {
    const s = window.__AVM__.game.scene.getScene(key);
    const debug = s.enemies ? s.enemies.debug() : null;
    const unit = debug ? debug.enemies.find((entry) => entry.id === 'patrol.template') : null;
    if (!unit) return null;
    const px = unit.position.x + Math.cos(unit.facing) * 96;
    const py = unit.position.y + Math.sin(unit.facing) * 96;
    const col = Math.max(1, Math.min(s.room.size[0] - 2, Math.floor(px / s.room.tileSize)));
    const row = Math.max(1, Math.min(s.room.size[1] - 2, Math.floor(py / s.room.tileSize)));
    s.teleportTo(col, row);
    return { col, row };
  }, KEY);
  assert(placed !== null, '放置到巡逻视线前失败（enemies 未就绪）');
  await page.waitForTimeout(1200);
  const exposure = await page.evaluate((key) => {
    const s = window.__AVM__.game.scene.getScene(key);
    const debug = s.enemies ? s.enemies.debug() : null;
    const unit = debug ? debug.enemies.find((entry) => entry.id === 'patrol.template') : null;
    return { exposure: debug?.exposure ?? 0, alert: unit?.alert ?? 0, phase: unit?.phase ?? null };
  }, KEY);
  assert(
    exposure.exposure > 0 || exposure.alert > 0,
    `站在巡逻视线前 exposure/alert 未上涨：${JSON.stringify(exposure)}`,
  );

  return {
    openingSnapshot,
    chest: snap.openedChests.slice(),
    restored: true,
    patrolMoved: true,
    exposure,
    savedModule: saved.save.module,
    mapTexture,
  };
}

// ---------------------------------------------------------------- main

async function main() {
  const chromium = await loadChromium();
  const chrome = findChrome();
  if (!chrome) {
    throw new Error(
      '找不到 Chromium/Chrome：设 CHROME_PATH=/path/to/chrome，或安装 Chrome（Playwright 缓存 / /Applications）。',
    );
  }
  const port = Number(process.env.PORT ?? 5391);
  let vite = null;
  let browser = null;
  const results = [];
  try {
    vite = await startVite(port);
    const base = `http://127.0.0.1:${port}`;
    browser = await chromium.launch({
      executablePath: chrome,
      headless: true,
      args: ['--autoplay-policy=no-user-gesture-required'],
    });
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(`[pageerror] ${error.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    const detail = await runTemplateSmoke(page, base);
    results.push(['A 模板场景：开场剧本 / 移动 / 巡逻 / 开箱 / 告示 / 出口 / 区域地图 / 存读档 / 暴露', true, JSON.stringify(detail)]);
    assert(errors.length === 0, `控制台有 error：${errors.slice(0, 3).join(' | ')}`);
    results.push(['B 控制台 0 error', true, '']);
  } catch (error) {
    results.push(['✗ 冒烟失败', false, error instanceof Error ? error.message : String(error)]);
    process.exitCode = 1;
  } finally {
    await browser?.close().catch(() => {});
    stopVite(vite);
  }

  for (const [name, ok, detail] of results) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`);
  }
}

await main();
