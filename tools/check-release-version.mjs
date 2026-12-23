#!/usr/bin/env node
/**
 * 发版版本字段护栏：
 * - package.json 的 version 必须等于 cordova/config.xml 的 widget version；
 * - android-versionCode 必须是正整数且不超过 Android/Google Play 上限 2100000000。
 *
 * `build-android.mjs` 在开始构建前调用这里，避免打出版本名或升级码不一致的包。
 * 也可以直接 `node tools/check-release-version.mjs [项目根目录]` 自检。
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function validateReleaseVersion(root = process.cwd()) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const config = readFileSync(join(root, 'cordova/config.xml'), 'utf8');
  const widget = /<widget\b[^>]*>/i.exec(config)?.[0] ?? '';
  const version = /\bversion="([^"]+)"/.exec(widget)?.[1];
  const rawCode = /\bandroid-versionCode="([^"]+)"/.exec(widget)?.[1];

  if (!version) throw new Error('[release] cordova/config.xml 缺少 widget version');
  if (!rawCode) throw new Error('[release] cordova/config.xml 缺少 android-versionCode');
  if (typeof pkg.version !== 'string' || !pkg.version) {
    throw new Error('[release] package.json 缺少 version');
  }
  if (pkg.version !== version) {
    throw new Error(
      `[release] 版本不一致：package.json=${pkg.version}，cordova/config.xml=${version}`,
    );
  }
  if (!/^[1-9]\d*$/.test(rawCode) || !Number.isSafeInteger(Number(rawCode)) || Number(rawCode) > 2_100_000_000) {
    throw new Error(`[release] android-versionCode 必须是正安全整数且不超过 2100000000，当前=${rawCode}`);
  }
  return { version, versionCode: Number(rawCode) };
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  try {
    const { version, versionCode } = validateReleaseVersion(process.argv[2] ?? process.cwd());
    console.log(`[release] 版本字段一致：${version}（versionCode ${versionCode}）`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
