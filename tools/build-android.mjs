#!/usr/bin/env node
/**
 * 一条命令构建 Android：
 *   1. vite build（sourcemap 默认关闭）
 *   2. dist → cordova/www
 *   3. 生成 build.json（release 时，密码只写本地文件）
 *   4. cordova build android（debug / release）
 *   5. 复制 APK 到 dist/android/，release 时用 apksigner 校验
 *
 * 版本（edition，见 docs/BUILD-EDITIONS.md）与 debug/签名 release 是两回事：
 *   --debug | --release          调试包 / 签名发布包（原来的含义不变）
 *   --edition=goldenfinger      金手指版（标题左下角「测试」入口 + 设置「金手指」属性修改）
 *   --edition=release           发布版（两者都不进产物；省略时的默认值）
 *   --both-editions             一条命令连续构建两版（各自一个 APK）
 *
 * 两版安装身份不同（见 build-edition.mjs 的 ANDROID_EDITIONS）：包名、显示名、图标、签名各自独立，
 * 可以装在同一台手机上；`cordova/config.xml` 是发布版基准，金手指版构建前后临时改写并恢复。
 *
 * 环境：JAVA_HOME / ANDROID_HOME 未设置时用 macOS 默认路径兜底。
 */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { validateReleaseVersion } from './check-release-version.mjs';
import {
  EDITIONS,
  androidEditionProfile,
  androidApkFileName,
  parseApkSignerCertSha256,
  renderCordovaConfig,
  resolveEdition,
} from './build-edition.mjs';

const ROOT = process.cwd();
validateReleaseVersion(ROOT);
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf-8'));
const args = process.argv.slice(2);
const release = args.includes('--release');

const resolved = resolveEdition({ argv: args, env: process.env, command: 'build' });
if (!resolved.ok) {
  console.error(`[android] ${resolved.error}`);
  process.exit(1);
}
if (args.includes('--debug') && release) {
  console.error('[android] --debug 与 --release 不能同时使用');
  process.exit(1);
}
const editions = resolved.both ? EDITIONS : [resolved.edition];
const cordovaConfigPath = join(ROOT, 'cordova/config.xml');
// 先留存发布版基准配置：两版构建分别需要不同的 widget 包名/显示名/图标目录，构建后必须原样恢复。
const baseCordovaConfig = readFileSync(cordovaConfigPath, 'utf-8');

const env = { ...process.env };
env.JAVA_HOME ||= '/opt/homebrew/opt/openjdk@21';
env.ANDROID_HOME ||= join(homedir(), 'Library/Android/sdk');
env.ANDROID_SDK_ROOT ||= env.ANDROID_HOME;
const buildTools = join(env.ANDROID_HOME, 'build-tools/36.0.0');
env.PATH = [
  join(env.ANDROID_HOME, 'platform-tools'),
  buildTools,
  join(env.JAVA_HOME, 'bin'),
  join(homedir(), '.local/bin'),
  '/opt/homebrew/bin',
  env.PATH ?? '',
].join(':');

const run = (command, argv, cwd = ROOT, extraEnv = {}) => {
  console.log(`\n$ ${command} ${argv.join(' ')}`);
  execFileSync(command, argv, { cwd, env: { ...env, ...extraEnv }, stdio: 'inherit' });
};

/**
 * Cordova 的 prepare 只在「新包名对应的源码目录」里找 existing MainActivity.java，
 * 不会先去旧包名目录找——所以切换包名后的第一次构建会报
 * `No Java files found that extend CordovaActivity.`（2026-12-20 实跑踩坑）。
 * 这里在 cordova build 前把现有 MainActivity.java 迁到目标包名目录并改写 package 行，
 * 让 prepare 能正常继续；两版来回构建时每版都会自动迁回自己的包名。
 */
function relocateCordovaActivity(packageId) {
  const javaRoot = join(ROOT, 'cordova/platforms/android/app/src/main/java');
  if (!existsSync(javaRoot)) return null;
  const targetFile = join(javaRoot, ...packageId.split('.'), 'MainActivity.java');
  if (existsSync(targetFile)) return null;
  let sourceFile = null;
  let sourceText = '';
  const walk = (dir) => {
    if (sourceFile) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (sourceFile) return;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.java')) {
        const text = readFileSync(full, 'utf-8');
        if (/extends\s+CordovaActivity/.test(text)) {
          sourceFile = full;
          sourceText = text;
        }
      }
    }
  };
  walk(javaRoot);
  if (!sourceFile) return null; // 让 Cordova 按原逻辑报错
  mkdirSync(join(javaRoot, ...packageId.split('.')), { recursive: true });
  writeFileSync(targetFile, sourceText.replace(/package [\w.]*;/, `package ${packageId};`), 'utf-8');
  rmSync(sourceFile);
  console.log(`[android] MainActivity.java → ${packageId}`);
  // 构建失败时回滚平台工程，别留下「config.xml 回到发布版、Java 还停在尝试版」的半状态。
  return () => {
    rmSync(targetFile, { force: true });
    mkdirSync(dirname(sourceFile), { recursive: true });
    writeFileSync(sourceFile, sourceText, 'utf-8');
  };
}

const outDir = join(ROOT, 'dist/android');
const buildJsonPath = join(ROOT, 'cordova/build.json');
// vite build 默认清空 dist/：两版 APK 先暂存到系统临时目录，全部构建结束后再一起复制进
// dist/android。否则「金手指版」刚复制就被第二遍 vite build 清掉，或复制目标目录当场消失。
const stagingDir = mkdtempSync(join(tmpdir(), 'avm-android-apk-'));
// 上一版已产出的 APK 也先备份：第一次 vite build 就会清空 dist/；若本次构建失败或签名不对，
// finally 里还原旧 APK，不能让一次失败尝试把上一版可用产物弄丢。
const previousDir = mkdtempSync(join(tmpdir(), 'avm-android-prev-'));
const hadPrevious = existsSync(outDir);
if (hadPrevious) cpSync(outDir, previousDir, { recursive: true });
let completed = false;
const built = [];

function buildEdition(edition) {
  console.log(`\n[android] 开始构建：${release ? '签名发布包' : '调试包'} · ${
    edition === 'goldenfinger' ? '金手指版' : '发布版'
  }（edition=${edition}）`);

  // 版本开关必须走环境变量透传给 vite.config.ts 的 define（构建期常量 → 摇树）。
  run(join(ROOT, 'node_modules/.bin/vite'), ['build'], ROOT, { AVM_EDITION: edition });
  run(process.execPath, [join(ROOT, 'tools/sync-cordova.mjs')]);

  // 只在这一步临时替换 Cordova 配置（包名/显示名/图标目录）；无论成功失败都在 finally 恢复基准模板。
  writeFileSync(cordovaConfigPath, renderCordovaConfig(baseCordovaConfig, edition), 'utf-8');
  let rollbackActivity = null;
  try {
    rollbackActivity = relocateCordovaActivity(androidEditionProfile(edition).packageId);
    if (release) {
      rmSync(buildJsonPath, { force: true });
      run(process.execPath, [join(ROOT, 'tools/make-build-json.mjs'), `--edition=${edition}`]);
      try {
        run('cordova', ['build', 'android', '--release', '--buildConfig', 'build.json'], join(ROOT, 'cordova'));
      } finally {
        // 明文签名密码不长期留在 cordova/build.json。
        rmSync(buildJsonPath, { force: true });
      }
    } else {
      run('cordova', ['build', 'android'], join(ROOT, 'cordova'));
    }
  } finally {
    writeFileSync(cordovaConfigPath, baseCordovaConfig, 'utf-8');
    rollbackActivity?.();
  }

  const apk = join(
    ROOT,
    'cordova/platforms/android/app/build/outputs/apk',
    release ? 'release/app-release.apk' : 'debug/app-debug.apk',
  );
  if (!existsSync(apk)) {
    console.error(`[android] 找不到 APK：${apk}`);
    // 不能 process.exit(1)：那会立刻终止进程并跳过外层 finally，上一版 APK 无法恢复，
    // staging/previous 临时目录与 cordova/build.json 也会留下。抛错交给统一 finally 回滚。
    throw new Error('找不到 APK，构建中止');
  }

  if (release) {
    const printed = execFileSync(join(buildTools, 'apksigner'), ['verify', '--print-certs', apk], {
      cwd: ROOT,
      env,
      encoding: 'utf-8',
    });
    const digests = parseApkSignerCertSha256(printed);
    const expected = androidEditionProfile(edition).signingCertSha256;
    if (digests.length !== 1 || digests[0] !== expected) {
      console.error(
        `[android] 签名证书不匹配（${edition}）：期望 ${expected}，实际 ${digests.join(', ') || '未解析到证书'}`,
      );
      throw new Error('APK 签名证书与发布身份不一致，已中止');
    }
    console.log(`[android] 签名校验通过（${edition}）：${digests[0]}`);
  }

  const fileName = androidApkFileName(pkg.version, { edition, debug: !release });
  const out = join(outDir, fileName);
  const staged = join(stagingDir, fileName);
  copyFileSync(apk, staged);
  built.push({ edition, out, staged });
}

try {
  for (const edition of editions) buildEdition(edition);
  mkdirSync(outDir, { recursive: true });
  for (const item of built) {
    copyFileSync(item.staged, item.out);
    const mb = (statSync(item.out).size / 1024 / 1024).toFixed(1);
    console.log(`\n[android] APK → ${relative(ROOT, item.out)} (${mb} MB)`);
  }
  completed = true;
} finally {
  rmSync(stagingDir, { recursive: true, force: true });
  rmSync(buildJsonPath, { force: true });
  if (!completed) {
    // 失败路径：还原上一版 APK，并清掉本次可能留下的半成品。
    rmSync(outDir, { recursive: true, force: true });
    if (hadPrevious) {
      mkdirSync(dirname(outDir), { recursive: true });
      cpSync(previousDir, outDir, { recursive: true });
    }
  }
  rmSync(previousDir, { recursive: true, force: true });
}

if (built.length > 1) {
  console.log('\n[android] 本次共产出：');
  for (const item of built) {
    console.log(`  - ${item.edition === 'goldenfinger' ? '金手指版' : '发布版'}：${relative(ROOT, item.out)}`);
  }
}
