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
 * 环境：JAVA_HOME / ANDROID_HOME 未设置时用 macOS 默认路径兜底。
 */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { validateReleaseVersion } from './check-release-version.mjs';
import {
  EDITIONS,
  androidApkFileName,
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

const outDir = join(ROOT, 'dist/android');
// vite build 默认清空 dist/：两版 APK 先暂存到系统临时目录，全部构建结束后再一起复制进
// dist/android。否则「金手指版」刚复制就被第二遍 vite build 清掉，或复制目标目录当场消失。
const stagingDir = mkdtempSync(join(tmpdir(), 'avm-android-apk-'));
const built = [];

function buildEdition(edition) {
  console.log(`\n[android] 开始构建：${release ? '签名发布包' : '调试包'} · ${
    edition === 'goldenfinger' ? '金手指版' : '发布版'
  }（edition=${edition}）`);

  // 版本开关必须走环境变量透传给 vite.config.ts 的 define（构建期常量 → 摇树）。
  run(join(ROOT, 'node_modules/.bin/vite'), ['build'], ROOT, { AVM_EDITION: edition });
  run(process.execPath, [join(ROOT, 'tools/sync-cordova.mjs')]);

  if (release) {
    run(process.execPath, [join(ROOT, 'tools/make-build-json.mjs')]);
    run('cordova', ['build', 'android', '--release', '--buildConfig', 'build.json'], join(ROOT, 'cordova'));
  } else {
    run('cordova', ['build', 'android'], join(ROOT, 'cordova'));
  }

  const apk = join(
    ROOT,
    'cordova/platforms/android/app/build/outputs/apk',
    release ? 'release/app-release.apk' : 'debug/app-debug.apk',
  );
  if (!existsSync(apk)) {
    console.error(`[android] 找不到 APK：${apk}`);
    process.exit(1);
  }

  if (release) {
    run(join(buildTools, 'apksigner'), ['verify', '--print-certs', apk]);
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
} finally {
  rmSync(stagingDir, { recursive: true, force: true });
}

if (built.length > 1) {
  console.log('\n[android] 本次共产出：');
  for (const item of built) {
    console.log(`  - ${item.edition === 'goldenfinger' ? '金手指版' : '发布版'}：${relative(ROOT, item.out)}`);
  }
}
