import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { resolveEdition } from './tools/build-edition.mjs';

const pkg = JSON.parse(
  readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf-8'),
) as { version: string };

export default defineConfig(({ command }) => {
  // 金手指版 vs 发布版（docs/BUILD-EDITIONS.md）：
  // - dev（serve）默认金手指版；build 默认发布版（安全）；
  // - AVM_EDITION=goldenfinger|release 或 --edition=... 可显式指定。
  const edition = resolveEdition({
    argv: process.argv.slice(2),
    env: process.env,
    command: command === 'serve' ? 'serve' : 'build',
  });
  if (!edition.ok) throw new Error(`[edition] ${edition.error}`);
  return {
    // Cordova 用 file:// / https://localhost 加载，必须是相对路径。
    base: './',
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      // 构建期常量：发布版为 false，rollup/esbuild 会把测试入口/面板分支整个摇掉。
      __AVM_GOLDENFINGER__: JSON.stringify(edition.goldenfinger),
      __AVM_EDITION__: JSON.stringify(edition.edition),
    },
    server: {
      // 监听所有网卡，方便手机 / 同网段设备直连 http://<局域网 IP>:5173/
      host: true,
      port: 5173,
      strictPort: true,
    },
    build: {
      target: 'es2017',
      sourcemap: process.env.SOURCE_MAP === '1',
      assetsInlineLimit: 4096,
    },
  };
});
