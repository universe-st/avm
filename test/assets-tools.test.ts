import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const scanScript = resolve(process.cwd(), 'tools/scan-assets.mjs');
const checkScript = resolve(process.cwd(), 'tools/check-assets.mjs');
const roots: string[] = [];

function write(root: string, file: string, content: string): void {
  const target = join(root, file);
  mkdirSync(join(target, '..'), { recursive: true });
  writeFileSync(target, content);
}

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), 'avm-assets-tools-'));
  roots.push(root);
  write(root, 'src/assets/bundles.ts', `
    export const BUNDLES = { demo: { assets: [{ key: 'demo.a', url: 'assets/a.txt' }] } };
  `);
  write(root, 'public/assets/a.txt', 'abc');
  write(root, 'public/assets/nested/b.bin', '12345');
  write(root, 'public/assets/.DS_Store', 'junk');
  write(root, 'public/assets/nested/._b.bin', 'junk');
  return root;
}

function run(script: string, root: string): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8', timeout: 8000 });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('素材扫描与校验工具', () => {
  it('check 展平跨文件导入、spread、map 与模板字符串，动态资源不误报孤立', () => {
    const root = fixture();
    write(root, 'src/assets/entries.ts', `
      export const imported = { key: "demo.a", url: "assets/a.txt" };
      export const dynamic = ['b'].map(name => ({ key: 'demo.' + name, url: 'assets/nested/' + name + '.bin' }));
    `);
    write(root, 'src/assets/bundles.ts', [
      "import { imported, dynamic } from './entries';",
      "type Asset = {key:string; url:string};",
      "const suffix = 'generated';",
      'export const BUNDLES = { main: { assets: [ imported, ...dynamic, ...[1].map((id): Asset => ({',
      'key: `demo.${suffix}.${id}`, url: `assets/${suffix}-${id}.txt`',
      ' })) ] } };',
      "// key: 'ignored.comment', url: 'assets/not-a-file.txt'",
    ].join('\n'));
    write(root, 'public/assets/generated-1.txt', 'dynamic');
    expect(run(scanScript, root).status).toBe(0);
    const result = run(checkScript, root);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('3 key(s), 3 url(s) checked');
    expect(result.stderr).not.toContain('unreferenced');
  });

  it('check 拦住动态重复 key 和动态缺件', () => {
    const root = fixture();
    write(root, 'src/assets/bundles.ts', [
      "export const BUNDLES = { demo: { assets: [1, 2].map(id => ({",
      'key: `demo.${"same"}`, url: `assets/missing-${id}.txt`',
      '})) } };',
    ].join('\n'));
    expect(run(scanScript, root).status).toBe(0);
    const result = run(checkScript, root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('duplicate key: demo.same');
    expect(result.stderr).toContain('missing file: assets/missing-1.txt');
    expect(result.stderr).toContain('missing file: assets/missing-2.txt');
  });

  it('check 加载异常与非法声明均非零退出，不继续扫描，也不悬挂临时服务', () => {
    const root = fixture();
    for (const source of [
      'throw new Error("fixture module failure"); export const BUNDLES = {};',
      'export const x = {};',
      'export const BUNDLES = { demo: {} };',
      'export const BUNDLES = { demo: {assets: [{key: "bad"}] } };',
    ]) {
      write(root, 'src/assets/bundles.ts', source);
      const result = run(checkScript, root);
      expect(result.status, result.stderr).toBe(1);
      expect(result.stderr).toContain('资源声明加载失败');
      expect(result.stderr).not.toContain('unreferenced');
      expect(result.stdout).not.toContain('url(s) checked');
    }
  });

  it('scan 跳过系统点文件，只写字节数且不受 mtime 影响', () => {
    const root = fixture();
    expect(run(scanScript, root).status).toBe(0);
    const first = readFileSync(join(root, 'src/assets/catalog.gen.json'), 'utf8');
    expect(JSON.parse(first)).toEqual({
      'assets/a.txt': { bytes: 3 },
      'assets/nested/b.bin': { bytes: 5 },
    });
    expect(first).not.toMatch(/\.DS_Store|mtimeMs|_b\.bin/);

    const later = new Date(Date.now() + 86_400_000);
    utimesSync(join(root, 'public/assets/a.txt'), later, later);
    expect(run(scanScript, root).status).toBe(0);
    expect(readFileSync(join(root, 'src/assets/catalog.gen.json'), 'utf8')).toBe(first);
  });

  it('check 能发现 catalog 缺项、字节过期与多余项', () => {
    const root = fixture();
    expect(run(scanScript, root).status).toBe(0);
    expect(run(checkScript, root).status).toBe(0);

    writeFileSync(join(root, 'public/assets/a.txt'), 'abcd');
    const stale = run(checkScript, root);
    expect(stale.status).toBe(1);
    expect(stale.stderr).toContain('catalog 字节过期：assets/a.txt');

    expect(run(scanScript, root).status).toBe(0);
    writeFileSync(join(root, 'public/assets/extra.bin'), 'x');
    const missing = run(checkScript, root);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('catalog 缺少：assets/extra.bin');
  });

  it('check 仍会拦住 bundles 指向的缺失文件', () => {
    const root = fixture();
    expect(run(scanScript, root).status).toBe(0);
    rmSync(join(root, 'public/assets/a.txt'));
    expect(run(scanScript, root).status).toBe(0);
    const result = run(checkScript, root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('missing file: assets/a.txt');
  });
});
