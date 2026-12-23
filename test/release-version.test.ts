import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const script = resolve(process.cwd(), 'tools/check-release-version.mjs');
const roots: string[] = [];

function fixture(pkgVersion: string, widgetVersion: string, versionCode: string): string {
  const root = mkdtempSync(join(tmpdir(), 'avm-release-version-'));
  roots.push(root);
  mkdirSync(join(root, 'cordova'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: pkgVersion }));
  writeFileSync(
    join(root, 'cordova/config.xml'),
    `<widget id="com.universest.avm" version="${widgetVersion}" android-versionCode="${versionCode}">`,
  );
  return root;
}

function check(root?: string): { status: number | null; stdout: string; stderr: string } {
  const args = root ? [script, root] : [script];
  const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('发版版本字段护栏', () => {
  it('当前仓库的 package.json 与 cordova/config.xml 版本一致，versionCode 为正整数', () => {
    const result = check();
    expect(result.status, result.stderr).toBe(0);
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
    const config = readFileSync('cordova/config.xml', 'utf8');
    const code = /android-versionCode="([^"]+)"/.exec(config)?.[1] ?? '';
    expect(result.stdout).toContain(pkg.version);
    expect(result.stdout).toContain(`versionCode ${code}`);
  });

  it('版本名不一致会拒绝构建', () => {
    const result = check(fixture('0.1.200', '0.1.201', '201'));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('package.json=0.1.200');
    expect(result.stderr).toContain('cordova/config.xml=0.1.201');
  });

  it('versionCode 非正整数或缺失会拒绝构建', () => {
    expect(check(fixture('0.1.200', '0.1.200', '0')).stderr).toContain('正安全整数');
    expect(check(fixture('0.1.200', '0.1.200', 'latest')).stderr).toContain('正安全整数');
    // Android / Google Play 上限 2100000000；超出必须拒绝。
    expect(check(fixture('0.1.200', '0.1.200', '2100000001')).status).toBe(1);
    expect(check(fixture('0.1.200', '0.1.200', '2100000000')).status).toBe(0);
    const root = fixture('0.1.200', '0.1.200', '201');
    writeFileSync(join(root, 'cordova/config.xml'), '<widget id="avm" version="0.1.200">');
    expect(check(root).stderr).toContain('缺少 android-versionCode');
  });

  it('构建脚本在 vite build 之前调用同一份校验', () => {
    const build = readFileSync('tools/build-android.mjs', 'utf8');
    const guard = build.indexOf('validateReleaseVersion(ROOT)');
    const vite = build.indexOf("node_modules/.bin/vite");
    expect(guard).toBeGreaterThanOrEqual(0);
    expect(vite).toBeGreaterThan(guard);
    expect(build).toContain("from './check-release-version.mjs'");
  });
});
