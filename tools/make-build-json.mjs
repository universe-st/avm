#!/usr/bin/env node
/**
 * 按 edition 读取对应的签名配置，生成 cordova/build.json（含密码，已 gitignore）。
 *
 * 2026-12-20 起金手指版与发布版使用不同包名 + 不同签名：
 * - 发布版（默认）：cordova/keys/keystore.properties → 原 avm-release.keystore（保持可覆盖升级）；
 * - 金手指版：cordova/keys/keystore.goldenfinger.properties → 独立金手指 keystore。
 * 两个 keystore 与 properties 都在 `cordova/keys/`（gitignore），密码不入库、不打印。
 * 用法：node tools/make-build-json.mjs [--edition=goldenfinger|release]
 */
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveEdition, androidEditionProfile } from './build-edition.mjs';

const ROOT = process.cwd();
const resolved = resolveEdition({ argv: process.argv.slice(2), env: process.env, command: 'build' });
if (!resolved.ok) {
  console.error(`[android] ${resolved.error}`);
  process.exit(1);
}
const profile = androidEditionProfile(resolved.edition);
const propsPath = join(ROOT, 'cordova/keys', profile.signingProperties);
const outPath = join(ROOT, 'cordova/build.json');
if (!existsSync(propsPath)) {
  console.error(`[android] 缺少 ${resolved.edition === 'goldenfinger' ? '金手指版' : '发布版'}签名配置：${propsPath.replace(ROOT + '/', '')}`);
  console.error('[android] 请先准备对应的 keystore 与 properties（见 docs/ANDROID.md §4）；密钥与密码不入库。');
  process.exit(1);
}

const props = {};
for (const line of readFileSync(propsPath, 'utf-8').split('\n')) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const index = trimmed.indexOf('=');
  if (index <= 0) continue;
  props[trimmed.slice(0, index)] = trimmed.slice(index + 1);
}

const required = ['storeFile', 'storePassword', 'keyAlias', 'keyPassword'];
for (const key of required) {
  if (!props[key]) throw new Error(`keystore.properties 缺少 ${key}`);
}

const config = {
  android: {
    release: {
      keystore: `keys/${props.storeFile}`,
      storePassword: props.storePassword,
      alias: props.keyAlias,
      password: props.keyPassword,
      keystoreType: props.keystoreType ?? 'pkcs12',
      packageType: 'apk',
    },
  },
};

writeFileSync(outPath, `${JSON.stringify(config, null, 2)}\n`, { encoding: 'utf-8', mode: 0o600 });
// 已有文件的 mode 不会被 writeFileSync 重新收紧，显式 chmod 确保明文密码只归当前用户可读。
chmodSync(outPath, 0o600);
console.log(`[android] wrote ${outPath.replace(ROOT + '/', '')} for ${resolved.edition} (secrets omitted from logs)`);
