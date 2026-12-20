/**
 * 构建版本（edition）纯逻辑：金手指版 vs 发布版（2026-12-20 邮件 uid=264）。
 *
 * 两个彼此独立的维度，不要混：
 * - **edition**：有没有左下角「测试」入口（舞台清单/音乐试听）与设置里的「金手指」属性修改；
 * - **debug / release**：Android 调试包还是签名发布包（`build-android.mjs --release`）。
 *   两种 edition 都可以走 debug，也都可以走签名 release。
 *
 * 默认值：
 * - `vite dev`（command=serve）→ 金手指版（作者在本机开发/验收要用测试入口）；
 * - `vite build` 与 `build-android.mjs` → 发布版（默认安全：分发包里没有测试入口和属性修改）。
 *   要金手指版必须显式 `--edition=goldenfinger` 或 `AVM_EDITION=goldenfinger`。
 *
 * 本文件不依赖 Vite/Phaser，`vite.config.ts`、`tools/build-android.mjs` 与单测共用同一份真值。
 */

/** 合法版本，顺序 = `--both-editions` 的构建顺序。 */
export const EDITIONS = ['goldenfinger', 'release'];
export const DEFAULT_EDITION = 'release';
export const DEFAULT_SERVE_EDITION = 'goldenfinger';
export const EDITION_ENV = 'AVM_EDITION';
export const BOTH_EDITIONS_FLAG = '--both-editions';
export const EDITION_FLAG = '--edition';

/** 产物文件名里的版本标记（release 版刻意不叫 `-release`，避免和签名 release 构建混淆）。 */
export const EDITION_TAGS = {
  goldenfinger: 'goldenfinger',
  release: 'releaseedition',
};

export function isEdition(value) {
  return typeof value === 'string' && EDITIONS.includes(value);
}

function normalizeEdition(value) {
  return String(value).trim().toLowerCase();
}

/**
 * 解析 argv 里的 `--edition=<x>` / `--edition <x>` / `--both-editions`。
 * 返回 `{ edition: string|null, both: boolean, error: string|null }`。
 */
export function parseEditionArg(argv = []) {
  const args = Array.from(argv);
  let edition = null;
  let both = false;
  for (let i = 0; i < args.length; i += 1) {
    const arg = String(args[i]);
    let raw = null;
    if (arg === EDITION_FLAG) {
      const next = args[i + 1];
      if (next === undefined || String(next).startsWith('--')) {
        return { edition: null, both, error: `${EDITION_FLAG} 缺少取值（goldenfinger | release）` };
      }
      i += 1;
      raw = next;
    } else if (arg.startsWith(`${EDITION_FLAG}=`)) {
      raw = arg.slice(`${EDITION_FLAG}=`.length);
    } else if (arg === BOTH_EDITIONS_FLAG) {
      both = true;
      continue;
    } else {
      continue;
    }
    if (edition !== null) {
      return { edition: null, both, error: `${EDITION_FLAG} 只能指定一次` };
    }
    const normalized = normalizeEdition(raw);
    if (!isEdition(normalized)) {
      return { edition: null, both, error: `未知 edition "${raw}"：只能是 goldenfinger 或 release` };
    }
    edition = normalized;
  }
  if (both && edition !== null) {
    return { edition: null, both, error: `${BOTH_EDITIONS_FLAG} 不能与 ${EDITION_FLAG} 同时使用` };
  }
  return { edition, both, error: null };
}

/**
 * edition 的最终判定：**argv > 环境变量 > 默认值（serve→金手指版，build→发布版）**。
 * 显式写了非法值一律报错，不悄悄回退默认。
 */
export function resolveEdition({ argv = [], env = {}, command = 'build' } = {}) {
  const parsed = parseEditionArg(argv);
  if (parsed.error) return { ok: false, error: parsed.error };

  const rawEnv = env[EDITION_ENV];
  let envEdition = null;
  if (rawEnv !== undefined && rawEnv !== null && String(rawEnv).trim() !== '') {
    envEdition = normalizeEdition(rawEnv);
    if (!isEdition(envEdition)) {
      return {
        ok: false,
        error: `${EDITION_ENV}="${rawEnv}" 无效：只能是 goldenfinger 或 release`,
      };
    }
  }

  let edition;
  let source;
  if (parsed.edition !== null) {
    edition = parsed.edition;
    source = 'argv';
  } else if (envEdition !== null) {
    edition = envEdition;
    source = 'env';
  } else {
    edition = command === 'serve' ? DEFAULT_SERVE_EDITION : DEFAULT_EDITION;
    source = 'default';
  }
  return {
    ok: true,
    edition,
    goldenfinger: edition === 'goldenfinger',
    both: parsed.both,
    source,
    error: null,
  };
}

/** 构建产物文件名里的版本标记；未知 edition 直接报错。 */
export function editionTag(edition) {
  if (!isEdition(edition)) throw new Error(`未知 edition "${edition}"`);
  return EDITION_TAGS[edition];
}

/**
 * Android APK 产物名（`dist/android/` 下）：
 * - 金手指版签名包：`assassins-vs-miners-<ver>-goldenfinger.apk`
 * - 发布版签名包：  `assassins-vs-miners-<ver>-releaseedition.apk`
 * - 对应调试包在最后加 `-debug`（如 `<ver>-goldenfinger-debug.apk`）。
 */
export function androidApkFileName(version, { edition = DEFAULT_EDITION, debug = false } = {}) {
  return `assassins-vs-miners-${version}-${editionTag(edition)}${debug ? '-debug' : ''}.apk`;
}
