#!/usr/bin/env node
/**
 * 资源清单校验（M0 版）：
 *  1. bundles.ts 里的 key 不能重复；
 *  2. 每个 url 必须真实存在；
 *  3. 未被任何 bundle 或非 bundle 标定表引用的文件给出 warning（允许，不失败）。
 *  4. catalog.gen.json 必须与磁盘文件及字节数完全一致；新增/删除素材后要重跑 assets:scan。
 *
 * 这是轻量正则版；等资源规模上来后再换成 AST/JSON 清单。
 */
import { readFileSync, existsSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const ROOT = process.cwd();
const BUNDLES = join(ROOT, 'src/assets/bundles.ts');
const CATALOG = join(ROOT, 'src/assets/catalog.gen.json');
const SHADOW_TABLE = join(ROOT, 'src/scenes/ch01-palace-shadow.ts');
const PUBLIC_DIR = join(ROOT, 'public');
const ASSETS_DIR = join(PUBLIC_DIR, 'assets');

const source = readFileSync(BUNDLES, 'utf-8');
const keys = [...source.matchAll(/\bkey:\s*'([^']+)'/g)].map((m) => m[1]);
const urls = [...source.matchAll(/\burl:\s*'([^']+)'/g)].map((m) => m[1]);
const nonBundleRefs = new Set();
if (existsSync(SHADOW_TABLE)) {
  const shadow = readFileSync(SHADOW_TABLE, 'utf-8');
  for (const match of shadow.matchAll(/\bfile:\s*'([^']+)'/g)) {
    nonBundleRefs.add(`assets/img/character/palace/${match[1]}`);
  }
}

let failed = false;
const seen = new Map();
for (const key of keys) {
  const n = (seen.get(key) ?? 0) + 1;
  seen.set(key, n);
  if (n > 1) {
    console.error(`[assets] duplicate key: ${key}`);
    failed = true;
  }
}

for (const url of urls) {
  if (!existsSync(join(PUBLIC_DIR, url))) {
    console.error(`[assets] missing file: ${url}`);
    failed = true;
  }
}

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(abs)));
    else if (entry.isFile()) out.push(abs);
  }
  return out;
}

const referenced = new Set(urls);
let catalog = {};
try {
  catalog = JSON.parse(readFileSync(CATALOG, 'utf-8'));
} catch {
  console.error(`[assets] 读不到或解析失败：${relative(ROOT, CATALOG)}（先跑 pnpm assets:scan）`);
  failed = true;
}
const disk = new Map();
for (const abs of await walk(ASSETS_DIR)) {
  const url = relative(PUBLIC_DIR, abs).split(sep).join('/');
  disk.set(url, await stat(abs));
  if (!referenced.has(url) && !nonBundleRefs.has(url)) {
    console.warn(`[assets] unreferenced: ${url}`);
  }
}
for (const [url, info] of disk) {
  const entry = catalog[url];
  if (!entry) {
    console.error(`[assets] catalog 缺少：${url}（先跑 pnpm assets:scan）`);
    failed = true;
  } else if (entry.bytes !== info.size) {
    console.error(`[assets] catalog 字节过期：${url}（catalog=${entry.bytes}，磁盘=${info.size}）`);
    failed = true;
  }
}
for (const url of Object.keys(catalog)) {
  if (!disk.has(url)) {
    console.error(`[assets] catalog 有磁盘上不存在的文件：${url}（先跑 pnpm assets:scan）`);
    failed = true;
  }
}

console.log(`[assets] ${keys.length} key(s), ${urls.length} url(s) checked`);
if (failed) process.exit(1);
