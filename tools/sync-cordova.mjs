#!/usr/bin/env node
/** 把 Vite 构建产物同步到 Cordova 的 www/（清空旧文件，保留目录）。 */
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = process.cwd();
const DIST = join(ROOT, 'dist');
const WWW = join(ROOT, 'cordova/www');

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('[android] dist/index.html 不存在，先跑 pnpm build');
  process.exit(1);
}

rmSync(WWW, { recursive: true, force: true });
mkdirSync(WWW, { recursive: true });
// dist 在 release 后还会保留 dist/android/*.apk；独立执行 android:sync 时不能把安装包、
// 系统点文件或其它非 Web 产物一起复制进 Cordova 的 www/。
const isWebArtifact = (source) => {
  const rel = relative(DIST, source);
  if (!rel) return true;
  const parts = rel.split(sep);
  if (parts.some((part) => part.startsWith('.') || part === 'Thumbs.db')) return false;
  if (parts[0] === 'android') return false;
  // 安装包与 sourcemap（SOURCE_MAP=1 调试构建的产物）都不进 Cordova www，避免被打进 APK。
  return !/\.(apk|aab|map)$/i.test(parts[parts.length - 1] ?? '');
};
cpSync(DIST, WWW, { recursive: true, filter: isWebArtifact });
console.log('[android] dist → cordova/www 完成');
