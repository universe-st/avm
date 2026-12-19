import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseLastJson, runCachedPython } from './helpers/asset-cli-cache';

const ROOT = mkdtempSync(join(tmpdir(), 'avm-asset-cli-'));
const COUNT = join(ROOT, 'runs.txt');
const DATA = join(ROOT, 'data.txt');

writeFileSync(
  join(ROOT, 'tool.py'),
  [
    'import json, pathlib, sys',
    'p = pathlib.Path(sys.argv[2])',
    'n = int(p.read_text()) + 1 if p.exists() else 1',
    'p.write_text(str(n))',
    'print(json.dumps({"count": n, "arg": sys.argv[1]}))',
  ].join('\n'),
);
writeFileSync(DATA, 'alpha');

afterAll(() => {
  rmSync(ROOT, { recursive: true, force: true });
});

function run(): { status: number | null; stdout: string; stderr: string } {
  return runCachedPython({
    root: ROOT,
    script: 'tool.py',
    // 第二个参数是计数文件；它是输出不是输入，所以不参与指纹。
    args: ['--probe', COUNT],
    inputs: ['tool.py', 'data.txt'],
    waitMs: 10_000,
  });
}

describe('asset-cli-cache（重型 Python 素材护栏的测试缓存）', () => {
  it('相同输入只执行一次；输入字节变化后自动失效重跑', () => {
    const first = run();
    const second = run();
    expect(first.status).toBe(0);
    expect(second).toEqual(first);
    expect(parseLastJson<{ count: number; arg: string }>(second.stdout, second.stderr, 'probe')).toEqual({
      count: 1,
      arg: '--probe',
    });
    expect(readFileSync(COUNT, 'utf8')).toBe('1');

    writeFileSync(DATA, 'beta');
    const changed = run();
    expect(parseLastJson<{ count: number }>(changed.stdout, changed.stderr, 'probe')).toMatchObject({ count: 2 });
    // 改的是脚本同样要失效（防止只盯着素材文件）。
    writeFileSync(join(ROOT, 'tool.py'), `${readFileSync(join(ROOT, 'tool.py'), 'utf8')}\n# changed\n`);
    const scriptChanged = run();
    expect(parseLastJson<{ count: number }>(scriptChanged.stdout, scriptChanged.stderr, 'probe')).toMatchObject({ count: 3 });
  });
});
