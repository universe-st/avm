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

/**
 * Android 安装身份（2026-12-20 追加要求：两版要能同时安装）：
 * - 包名不同：金手指版 `com.universest.avm.goldenfinger`，发布版保持 `com.universest.avm`；
 * - 显示名不同：`刺客vs矿工·金手指版` / `刺客vs矿工`；
 * - 金手指版用独立的图标目录（左下角带金手指角标）与独立签名配置文件（`cordova/keys/` 下，
 *   密钥与密码不入库）；发布版继续用原包名、原图标、原签名密钥，已装玩家可正常覆盖升级。
 * `cordova/config.xml` 是发布版基准模板；金手指版构建前由 `renderCordovaConfig()` 临时改写，
 * 构建结束后原样恢复（见 `tools/build-android.mjs`）。
 */
export const ANDROID_EDITIONS = {
  goldenfinger: {
    packageId: 'com.universest.avm.goldenfinger',
    displayName: '刺客vs矿工·金手指版',
    iconDir: 'res/icon/android-goldenfinger',
    signingProperties: 'keystore.goldenfinger.properties',
    /** 独立金手指证书 SHA-256（小写十六进制，无冒号）；docs/ANDROID.md 同步登记。 */
    signingCertSha256: 'c39631aacab91b1a18175905bc547da7825fce1385c28417938fafc80dcdea50',
  },
  release: {
    packageId: 'com.universest.avm',
    displayName: '刺客vs矿工',
    iconDir: 'res/icon/android',
    signingProperties: 'keystore.properties',
    /** 发布版原证书 SHA-256（小写十六进制，无冒号）；配错 keystore 必须构建失败。 */
    signingCertSha256: '8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5',
  },
};

/** 归一化证书 SHA-256：去冒号/空格并转小写。 */
export function normalizeCertSha256(value) {
  return String(value).replace(/[^0-9a-fA-F]/g, '').toLowerCase();
}

/**
 * 从 `apksigner verify --print-certs` 输出里提取所有签名者证书的 SHA-256（小写）。
 * 正常只有一张；多签名者由调用方决定是否拒绝。
 */
export function parseApkSignerCertSha256(output) {
  const digests = [];
  for (const line of String(output).split(/\r?\n/)) {
    const match = /certificate SHA-256 digest:\s*([0-9a-fA-F:]+)/i.exec(line);
    if (match) digests.push(normalizeCertSha256(match[1]));
  }
  return digests;
}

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

/** Android 安装身份（包名/显示名/图标目录/签名配置文件名）；未知 edition 直接报错。 */
export function androidEditionProfile(edition) {
  if (!isEdition(edition)) throw new Error(`未知 edition "${edition}"`);
  return ANDROID_EDITIONS[edition];
}

/**
 * 把 `cordova/config.xml`（发布版基准）渲染成指定 edition 的构建配置：
 * 只改 widget 包名、`<name>` 显示名与三处图标目录（src/foreground/background），
 * 其余平台设置与版本字段原样保留。纯字符串函数，供打包脚本与单测共用。
 */
export function renderCordovaConfig(baseXml, edition) {
  const profile = androidEditionProfile(edition);
  let out = String(baseXml);
  out = out.replace(/<widget\b([^>]*?)\bid="[^"]*"/, `<widget$1id="${profile.packageId}"`);
  out = out.replace(/<name>[^<]*<\/name>/, `<name>${profile.displayName}</name>`);
  out = out.replaceAll('res/icon/android/', `${profile.iconDir}/`);
  return out;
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
