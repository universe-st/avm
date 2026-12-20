import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const scriptSource = resolve(process.cwd(), 'tools/gen-pass-grid.py');
const roots: string[] = [];

function write(root: string, file: string, content: string): void {
  const target = join(root, file);
  mkdirSync(join(target, '..'), { recursive: true });
  writeFileSync(target, content);
}

function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), 'avm-pass-grid-'));
  roots.push(root);
  write(root, 'tools/gen-pass-grid.py', readFileSync(scriptSource, 'utf8'));
  write(root, 'assets-src/map/ch01/dorm-map/map-manifest.json', JSON.stringify({
    cols: 2,
    rows: 2,
    assets: [{ r: 0, c: 0, w: 2, h: 2, pass: true }],
  }));
  write(root, 'assets-src/map/ch01/dorm-map/pass-grid.json', JSON.stringify([[1, 1], [1, 1]]));
  write(root, 'src/map/rooms/ch01-dorm.ts', "export const x = { ascii: [\n  '..',\n  '..',\n] };\n");
  return root;
}

function check(root: string): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync('python3', [join(root, 'tools/gen-pass-grid.py'), '--check'], {
    encoding: 'utf8',
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('assets:pass 校验工具', () => {
  it('manifest、RoomDef.ascii 与 pass-grid.json 三者一致才通过', () => {
    const root = fixture();
    const result = check(root);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('与 RoomDef.ascii 完全一致');
    expect(result.stdout).toContain('与 pass-grid.json 完全一致');
  });

  it('已入库 pass-grid.json 过期时必须失败，不再静默通过', () => {
    const root = fixture();
    write(root, 'assets-src/map/ch01/dorm-map/pass-grid.json', JSON.stringify([[1, 1], [1, 0]]));
    const result = check(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('与 manifest 生成结果不一致');
  });

  it('读不到 RoomDef.ascii 时必须失败，不再静默跳过', () => {
    const root = fixture();
    write(root, 'src/map/rooms/ch01-dorm.ts', 'export const x = {};\n');
    const result = check(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('读不到 RoomDef.ascii');
  });

  it('缺少 pass-grid.json 时明确失败', () => {
    const root = fixture();
    rmSync(join(root, 'assets-src/map/ch01/dorm-map/pass-grid.json'));
    const result = check(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('缺少 assets-src/map/ch01/dorm-map/pass-grid.json');
  });
});
