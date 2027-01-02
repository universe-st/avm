import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { androidApkFileName, renderCordovaConfig } from '../tools/build-edition.mjs';

/**
 * P1-7 回归（docs/OPTIMIZATION-2027-01-02-REVIEW.md）：
 * tools/build-android.mjs 在 Cordova 成功返回但没产出 APK 时，必须让错误进入统一 finally：
 * 恢复上一版 dist/android（逐字节）、清掉 staging/previous 临时目录与 cordova/build.json，
 * 最终进程仍非零退出。这里用隔离的 Node 子进程真跑脚本，不用源码文本断言代替。
 */

const REPO_ROOT = process.cwd();
const TOOL_FILES = [
  'tools/build-android.mjs',
  'tools/build-edition.mjs',
  'tools/check-release-version.mjs',
  'tools/sync-cordova.mjs',
] as const;
const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function writeExecutable(file: string, source: string): void {
  writeFileSync(file, source, { mode: 0o755 });
  chmodSync(file, 0o755);
}

const OLD_APK_BYTES = Buffer.concat([
  Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x7f, 0x80, 0xff, 0xfe, 0x01]),
  Buffer.from('PREVIOUS-RELEASE-APK-MUST-SURVIVE-BYTE-FOR-BYTE', 'utf8'),
]);
const NEW_APK_TEXT = 'FRESH-APK-FROM-FAKE-CORDOVA\n';

interface Fixture {
  root: string;
  tmpDir: string;
  traceDir: string;
  version: string;
  baseConfig: string;
  oldApkName: string;
  oldApkPath: string;
}

function createFixture(options: { emitApk: boolean }): Fixture {
  const root = mkdtempSync(join(tmpdir(), 'avm-build-android-fixture-'));
  roots.push(root);

  mkdirSync(join(root, 'tools'), { recursive: true });
  for (const file of TOOL_FILES) copyFileSync(resolve(REPO_ROOT, file), join(root, file));

  // 使用仓库真实的 cordova/config.xml 作为发布版基准，并按其中 version 配出匹配的 package.json。
  const baseConfig = readFileSync(resolve(REPO_ROOT, 'cordova/config.xml'), 'utf8');
  const widget = /<widget\b[^>]*>/i.exec(baseConfig)?.[0] ?? '';
  const version = /\bversion="([^"]+)"/.exec(widget)?.[1];
  if (!version) throw new Error('fixture: cordova/config.xml 缺少 widget version');
  mkdirSync(join(root, 'cordova'), { recursive: true });
  writeFileSync(join(root, 'cordova/config.xml'), baseConfig, 'utf8');
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({ name: 'avm-build-android-fixture', version, private: true, type: 'module' }),
    'utf8',
  );

  // 模拟 vite build：先清空 dist/（真实 vite 会这样做，旧 APK 必须先被备份），再产出 Web 产物。
  mkdirSync(join(root, 'node_modules/.bin'), { recursive: true });
  writeExecutable(
    join(root, 'node_modules/.bin/vite'),
    [
      '#!/bin/sh',
      'set -eu',
      'printf "vite %s|edition=%s\\n" "$*" "${AVM_EDITION:-}" >> "$AVM_TEST_TRACE_DIR/vite.log"',
      'rm -rf dist',
      'mkdir -p dist/assets',
      'printf "<!doctype html><html>fake vite</html>\\n" > dist/index.html',
      'printf "window.__AVM_FAKE__ = true;\\n" > dist/assets/app.js',
      '',
    ].join('\n'),
  );

  // fake cordova：记录自己看到的 config.xml，模拟遗留 build.json；返回 0 但（失败用例）不产出 APK。
  mkdirSync(join(root, 'fake-bin'), { recursive: true });
  const cordovaScript = [
    '#!/bin/sh',
    'set -eu',
    'printf "cordova %s|pwd=%s\\n" "$*" "$PWD" >> "$AVM_TEST_TRACE_DIR/cordova.log"',
    'cp config.xml "$AVM_TEST_TRACE_DIR/config-during-build.xml"',
    'printf \'{"android":{"release":{"keystore":"stale-partial"}}}\\n\' > build.json',
  ];
  if (options.emitApk) {
    cordovaScript.push(
      'mkdir -p platforms/android/app/build/outputs/apk/debug',
      `printf '${NEW_APK_TEXT.replace(/\n/g, '\\n')}' > platforms/android/app/build/outputs/apk/debug/app-debug.apk`,
    );
  }
  cordovaScript.push('exit 0', '');
  writeExecutable(join(root, 'fake-bin/cordova'), cordovaScript.join('\n'));

  // 预置上一版可用 APK（二进制字节，含 0x00/0xff），fake vite 会把它清掉，失败时必须原样恢复。
  const oldApkName = androidApkFileName(version, { edition: 'goldenfinger', debug: true });
  const oldApkPath = join(root, 'dist/android', oldApkName);
  mkdirSync(join(root, 'dist/android'), { recursive: true });
  writeFileSync(oldApkPath, OLD_APK_BYTES);

  mkdirSync(join(root, 'home'), { recursive: true });
  const traceDir = join(root, 'trace');
  mkdirSync(traceDir, { recursive: true });
  const tmpDir = join(root, 'tmp');
  mkdirSync(tmpDir, { recursive: true });

  return { root, tmpDir, traceDir, version, baseConfig, oldApkName, oldApkPath };
}

function runBuild(fixture: Fixture) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    // 隔离真实 HOME 下的 cordova（本机 ~/.local/bin/cordova 会盖住 PATH 上的 fake cordova）。
    HOME: join(fixture.root, 'home'),
    TMPDIR: fixture.tmpDir,
    TMP: fixture.tmpDir,
    TEMP: fixture.tmpDir,
    JAVA_HOME: join(fixture.root, 'fake-java'),
    ANDROID_HOME: join(fixture.root, 'fake-android-sdk'),
    ANDROID_SDK_ROOT: join(fixture.root, 'fake-android-sdk'),
    PATH: `${join(fixture.root, 'fake-bin')}${delimiter}/usr/bin${delimiter}/bin`,
    AVM_TEST_TRACE_DIR: fixture.traceDir,
    AVM_EDITION: '',
  };
  return spawnSync(
    process.execPath,
    [join(fixture.root, 'tools/build-android.mjs'), '--debug', '--edition=goldenfinger'],
    { cwd: fixture.root, env, encoding: 'utf8' },
  );
}

describe('P1-7 build-android.mjs 缺 APK 时统一回滚', () => {
  it('Cordova 返回 0 但无 APK：恢复旧 dist/android 字节、清临时目录与 build.json、非零退出', () => {
    const fixture = createFixture({ emitApk: false });
    const result = runBuild(fixture);

    expect(result.signal).toBeNull();
    expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).not.toBe(0);
    expect(result.stderr).toContain('找不到 APK');
    expect(result.stderr).toContain('app-debug.apk');

    // 构建确实跑到了 cordova（不是提前失败造成的假通过）：vite 清过 dist，cordova 返回了 0。
    expect(readFileSync(join(fixture.traceDir, 'vite.log'), 'utf8')).toContain('edition=goldenfinger');
    expect(readFileSync(join(fixture.traceDir, 'cordova.log'), 'utf8')).toContain('build android');
    // cordova 期间确实看到了金手指版配置，且留下了 build.json 半成品。
    const duringBuild = readFileSync(join(fixture.traceDir, 'config-during-build.xml'), 'utf8');
    expect(duringBuild).toBe(renderCordovaConfig(fixture.baseConfig, 'goldenfinger'));
    expect(duringBuild).not.toBe(fixture.baseConfig);

    // 旧 APK 逐字节恢复，dist/android 没有本次失败构建留下的半成品。
    expect(existsSync(fixture.oldApkPath)).toBe(true);
    expect(readFileSync(fixture.oldApkPath).equals(OLD_APK_BYTES)).toBe(true);
    expect(readdirSync(join(fixture.root, 'dist/android'))).toEqual([fixture.oldApkName]);

    // cordova/config.xml 原样恢复、build.json 清净、staging/previous 临时目录清净。
    expect(readFileSync(join(fixture.root, 'cordova/config.xml'), 'utf8')).toBe(fixture.baseConfig);
    expect(existsSync(join(fixture.root, 'cordova/build.json'))).toBe(false);
    expect(readdirSync(fixture.tmpDir)).toEqual([]);
  });

  it('成功路径不变：Cordova 产出 APK 时正常落到 dist/android，并同样清净收尾', () => {
    const fixture = createFixture({ emitApk: true });
    const result = runBuild(fixture);

    expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).toBe(0);
    const outFile = join(fixture.root, 'dist/android', fixture.oldApkName);
    expect(readdirSync(join(fixture.root, 'dist/android'))).toEqual([fixture.oldApkName]);
    expect(readFileSync(outFile, 'utf8')).toBe(NEW_APK_TEXT);
    expect(readFileSync(join(fixture.root, 'cordova/config.xml'), 'utf8')).toBe(fixture.baseConfig);
    expect(existsSync(join(fixture.root, 'cordova/build.json'))).toBe(false);
    expect(readdirSync(fixture.tmpDir)).toEqual([]);
  });
});
