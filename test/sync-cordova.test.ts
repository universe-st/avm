import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const script = resolve(process.cwd(), 'tools/sync-cordova.mjs');
const roots: string[] = [];

function write(root: string, file: string, content = 'x'): void {
  const target = join(root, file);
  mkdirSync(join(target, '..'), { recursive: true });
  writeFileSync(target, content);
}

function files(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, entry.name);
      if (entry.isDirectory()) walk(abs);
      else out.push(relative(root, abs).split('\\').join('/'));
    }
  };
  walk(root);
  return out.sort();
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('sync-cordova 只同步 Web 产物', () => {
  it('清空旧 www，并排除 APK/AAB、android 目录与系统点文件', () => {
    const root = mkdtempSync(join(tmpdir(), 'avm-sync-cordova-'));
    roots.push(root);
    write(root, 'dist/index.html', '<html></html>');
    write(root, 'dist/assets/app.js', 'console.log(1)');
    write(root, 'dist/assets/app.js.map', '{}');
    write(root, 'dist/fonts/pixel.woff2', 'font');
    write(root, 'dist/android/old.apk', 'apk');
    write(root, 'dist/another.apk', 'apk');
    write(root, 'dist/another.aab', 'aab');
    write(root, 'dist/.DS_Store', 'junk');
    write(root, 'dist/assets/.DS_Store', 'junk');
    write(root, 'dist/assets/._app.js', 'junk');
    write(root, 'cordova/www/stale.txt', 'stale');

    const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
    expect(result.status, result.stderr).toBe(0);
    expect(files(join(root, 'cordova/www'))).toEqual([
      'assets/app.js',
      'fonts/pixel.woff2',
      'index.html',
    ]);
    expect(existsSync(join(root, 'cordova/www/stale.txt'))).toBe(false);
  });

  it('dist/index.html 不存在时拒绝同步', () => {
    const root = mkdtempSync(join(tmpdir(), 'avm-sync-cordova-'));
    roots.push(root);
    const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('dist/index.html 不存在');
  });
});
