import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

/**
 * 给重型 Python 素材护栏用的磁盘缓存（只在测试进程里用）。
 *
 * 背景：`kitchen-walk-assets.test.ts` 与 `kitchen-cast-heights.test.ts` 会各自跑
 * 同一份 `repair-kitchen-walk-assets.py --check --all --json`，一次全量解码约 10 秒；
 * vitest 默认并行起 worker，两个文件同时冷启动会各算一遍，白烧一个核十几秒。
 *
 * 规则：
 * - 缓存键 = 命令行 + 脚本与素材输入内容的 SHA-256；任何输入字节变化都会自动失效。
 * - 跨进程单飞：同一键只允许一个 python 进程计算，其余 worker 等缓存落盘后复用结果。
 * - 结果（含非零退出码的 JSON）原样缓存；spawn 失败不缓存。
 * - 缓存放在 gitignored 的根目录 `.tmp/asset-cli-cache/`，不污染仓库，不影响断言。
 */

export interface CachedPythonResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

export interface CachedPythonOptions {
  /** 运行目录；测试默认仓库根。单测可指向临时目录。 */
  readonly root?: string;
  /** Python 脚本路径（相对 root 或绝对路径）。 */
  readonly script: string;
  readonly args: readonly string[];
  /** 计算指纹的输入（文件或目录，相对 root）；至少包含脚本和它读取的素材。 */
  readonly inputs: readonly string[];
  /** 缓存目录；默认 `<root>/.tmp/asset-cli-cache`。 */
  readonly cacheDir?: string;
  /** 等另一个 worker 算完的最长毫秒数。 */
  readonly waitMs?: number;
}

interface CacheRecord extends CachedPythonResult {
  readonly key: string;
}

const sleep = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

function collectFiles(root: string, target: string, out: string[]): void {
  const abs = resolve(root, target);
  const info = statSync(abs);
  if (info.isDirectory()) {
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      if (entry.name === '.DS_Store') continue;
      collectFiles(root, join(abs, entry.name), out);
    }
    return;
  }
  if (info.isFile()) out.push(abs);
}

function fingerprint(root: string, scriptAbs: string, args: readonly string[], inputs: readonly string[]): string {
  const files: string[] = [];
  for (const input of inputs) collectFiles(root, input, files);
  if (!files.includes(scriptAbs) && existsSync(scriptAbs)) files.push(scriptAbs);
  const unique = [...new Set(files)].sort((a, b) => relative(root, a).localeCompare(relative(root, b)));
  const hash = createHash('sha256');
  hash.update(JSON.stringify({ command: 'python3', script: relative(root, scriptAbs), args }));
  for (const file of unique) {
    const rel = relative(root, file).split(sep).join('/');
    hash.update('\0');
    hash.update(rel);
    hash.update('\0');
    hash.update(readFileSync(file));
  }
  return hash.digest('hex');
}

function readCache(cachePath: string, key: string): CachedPythonResult | null {
  try {
    const parsed = JSON.parse(readFileSync(cachePath, 'utf8')) as Partial<CacheRecord>;
    if (parsed.key !== key || typeof parsed.stdout !== 'string' || typeof parsed.stderr !== 'string') return null;
    if (parsed.status !== null && typeof parsed.status !== 'number') return null;
    return { status: parsed.status ?? null, stdout: parsed.stdout, stderr: parsed.stderr };
  } catch {
    return null;
  }
}

function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** 锁文件里记 owner pid；owner 进程已经退出且没有产出缓存时，等的一方可以清理旧锁。 */
function tryAcquireLock(lockPath: string): boolean {
  try {
    const fd = openSync(lockPath, 'wx');
    try {
      writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }));
    } finally {
      closeSync(fd);
    }
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
}

function clearStaleLock(lockPath: string, waitMs: number): void {
  let pid: number | null = null;
  let ageMs: number | null = null;
  try {
    const parsed = JSON.parse(readFileSync(lockPath, 'utf8')) as { pid?: unknown; at?: unknown };
    if (typeof parsed.pid === 'number') pid = parsed.pid;
    if (typeof parsed.at === 'number') ageMs = Date.now() - parsed.at;
  } catch {
    try {
      ageMs = Date.now() - statSync(lockPath).mtimeMs;
    } catch {
      return;
    }
  }
  const dead = pid !== null && !isProcessAlive(pid);
  const ancient = ageMs !== null && ageMs > waitMs + 60_000;
  if (!dead && !ancient) return;
  try {
    unlinkSync(lockPath);
  } catch {
    // 另一个等待者已清掉旧锁：继续循环抢锁即可。
  }
}

export function runCachedPython(options: CachedPythonOptions): CachedPythonResult {
  const root = resolve(options.root ?? process.cwd());
  const scriptAbs = resolve(root, options.script);
  if (!existsSync(scriptAbs)) {
    throw new Error(`找不到 Python 工具脚本：${options.script}`);
  }
  const cacheDir = options.cacheDir ?? join(root, '.tmp', 'asset-cli-cache');
  const waitMs = options.waitMs ?? 180_000;
  mkdirSync(cacheDir, { recursive: true });
  const key = fingerprint(root, scriptAbs, options.args, options.inputs);
  const cachePath = join(cacheDir, `${key}.json`);
  const lockPath = join(cacheDir, `${key}.lock`);
  const deadline = Date.now() + waitMs;

  for (;;) {
    const hit = readCache(cachePath, key);
    if (hit) return hit;
    if (tryAcquireLock(lockPath)) break;
    clearStaleLock(lockPath, waitMs);
    if (Date.now() >= deadline) {
      throw new Error(`等待另一个测试进程的素材工具结果超时（${waitMs}ms）：${options.script}`);
    }
    sleep(40);
  }

  try {
    // 抢到锁后再查一次：等锁期间可能刚好有人写完并释放。
    const hit = readCache(cachePath, key);
    if (hit) return hit;
    const result = spawnSync('python3', [scriptAbs, ...options.args], {
      cwd: root,
      encoding: 'utf8',
    });
    if (result.error) {
      throw new Error(`跑不动 python3（pnpm check 的 assets:pass 也依赖它）：${String(result.error)}`);
    }
    const stdout = result.stdout ?? '';
    const stderr = result.stderr ?? '';
    if (result.status === null) {
      throw new Error(`python3 被信号终止，结果不缓存：${result.signal ?? 'unknown'}\n${stderr.slice(0, 400)}`);
    }
    const record: CacheRecord = { key, status: result.status, stdout, stderr };
    const tmpPath = `${cachePath}.${process.pid}.tmp`;
    writeFileSync(tmpPath, JSON.stringify(record), 'utf8');
    renameSync(tmpPath, cachePath);
    return { status: record.status, stdout, stderr };
  } finally {
    try {
      unlinkSync(lockPath);
    } catch {
      // 已经被异常清理过；不要遮蔽主流程的结果/错误。
    }
  }
}

/** 从工具 stdout 的最后一行解析 JSON（工具可能在 JSON 之前打日志）。 */
export function parseLastJson<T>(stdout: string, stderr: string, label: string): T {
  const line = stdout.trim().split('\n').at(-1) ?? '';
  try {
    return JSON.parse(line) as T;
  } catch {
    throw new Error(`${label} 没吐出 JSON：stdout=${stdout.slice(0, 400)} stderr=${stderr.slice(0, 400)}`);
  }
}
