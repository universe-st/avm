import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ANDROID_EDITIONS,
  DEFAULT_EDITION,
  DEFAULT_SERVE_EDITION,
  EDITIONS,
  androidEditionProfile,
  androidApkFileName,
  editionTag,
  parseEditionArg,
  parseApkSignerCertSha256,
  renderCordovaConfig,
  resolveEdition,
} from '../tools/build-edition.mjs';

/**
 * 金手指版 vs 发布版（2026-12-20 邮件 uid=264）的构建参数纯逻辑与源码护栏。
 *
 * 两个维度不要混：edition 决定带不带测试入口/属性修改；debug/release 决定签名与否。
 * 这里守：默认值、argv/env 优先级、非法值、APK 命名、以及「发布版在构建期摇掉入口」的接线。
 */

function read(path: string): string {
  return readFileSync(path, 'utf8');
}

/** 去掉注释，避免护栏被说明文字里提到的旧写法误伤。 */
function codeOf(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

describe('edition 解析', () => {
  it('默认值：dev（serve）= 金手指版，build = 发布版（默认安全）', () => {
    expect(DEFAULT_SERVE_EDITION).toBe('goldenfinger');
    expect(DEFAULT_EDITION).toBe('release');
    expect(resolveEdition({ command: 'serve' })).toMatchObject({
      ok: true, edition: 'goldenfinger', goldenfinger: true, source: 'default', both: false,
    });
    expect(resolveEdition({ command: 'build' })).toMatchObject({
      ok: true, edition: 'release', goldenfinger: false, source: 'default', both: false,
    });
  });

  it('--edition=goldenfinger / --edition release 都认，argv 优先于环境变量', () => {
    expect(parseEditionArg(['--edition=goldenfinger'])).toEqual({
      edition: 'goldenfinger', both: false, error: null,
    });
    expect(parseEditionArg(['--edition', 'release'])).toEqual({
      edition: 'release', both: false, error: null,
    });
    expect(parseEditionArg(['--release', '--edition=Goldenfinger'])).toEqual({
      edition: 'goldenfinger', both: false, error: null,
    });
    expect(resolveEdition({
      argv: ['--release', '--edition=release'],
      env: { AVM_EDITION: 'goldenfinger' },
      command: 'build',
    })).toMatchObject({ ok: true, edition: 'release', source: 'argv' });
  });

  it('环境变量 AVM_EDITION 可指定；空串按未设置为默认值', () => {
    expect(resolveEdition({ env: { AVM_EDITION: 'goldenfinger' } })).toMatchObject({
      ok: true, edition: 'goldenfinger', goldenfinger: true, source: 'env',
    });
    expect(resolveEdition({ env: { AVM_EDITION: '' }, command: 'build' })).toMatchObject({
      ok: true, edition: 'release', source: 'default',
    });
  });

  it('非法 / 缺失 / 重复 / 互斥的取值一律报错，不悄悄回退默认', () => {
    expect(resolveEdition({ argv: ['--edition=turbo'] }).ok).toBe(false);
    expect(resolveEdition({ argv: ['--edition=turbo'] })).toMatchObject({
      error: expect.stringContaining('goldenfinger 或 release'),
    });
    expect(resolveEdition({ argv: ['--edition'] }).ok).toBe(false);
    expect(resolveEdition({ argv: ['--edition', '--release'] }).ok).toBe(false);
    expect(resolveEdition({ argv: ['--edition=release', '--edition=goldenfinger'] }).ok).toBe(false);
    expect(resolveEdition({ env: { AVM_EDITION: 'nope' } })).toMatchObject({
      ok: false, error: expect.stringContaining('AVM_EDITION'),
    });
    expect(resolveEdition({ argv: ['--both-editions', '--edition=release'] })).toMatchObject({
      ok: false, error: expect.stringContaining('不能与'),
    });
  });

  it('--both-editions 让构建脚本连续产出两版，顺序固定', () => {
    expect(resolveEdition({ argv: ['--release', '--both-editions'] })).toMatchObject({
      ok: true, both: true,
    });
    expect([...EDITIONS]).toEqual(['goldenfinger', 'release']);
    const build = read('tools/build-android.mjs');
    expect(build).toContain('const editions = resolved.both ? EDITIONS : [resolved.edition]');
    expect(build).toContain('for (const edition of editions) buildEdition(edition)');
  });
});

describe('APK 产物命名（两版必须能区分）', () => {
  it('发布版与金手指版的签名证书 SHA-256 钉在版本表里，apksigner 输出可解析', () => {
    expect(ANDROID_EDITIONS.release.signingCertSha256).toBe(
      '8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5',
    );
    expect(ANDROID_EDITIONS.goldenfinger.signingCertSha256).toBe(
      'c39631aacab91b1a18175905bc547da7825fce1385c28417938fafc80dcdea50',
    );
    const output = [
      'Verifies',
      'Verified using v2 scheme (APK Signature Scheme v2): true',
      'Signer #1 certificate DN: CN=Universest, O=Universest',
      'Signer #1 certificate SHA-256 digest: 8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5',
    ].join('\n');
    expect(parseApkSignerCertSha256(output)).toEqual([
      '8e965642e1f0d78794024d225c7a5afd6b86b98182e4308aa4673a610fb7f6c5',
    ]);
    const build = read('tools/build-android.mjs');
    expect(build).toContain('parseApkSignerCertSha256(printed)');
    expect(build).toContain('签名证书与发布身份不一致');
    // 明文签名密码不长期留在 cordova/build.json。
    expect(build).toContain("rmSync(buildJsonPath, { force: true })");
  });

  it('金手指版与发布版签名包 / 调试包名字互不相同，带版本号与版本标记', () => {
    const v = '0.1.108';
    expect(editionTag('goldenfinger')).toBe('goldenfinger');
    expect(editionTag('release')).toBe('releaseedition');
    expect(androidApkFileName(v, { edition: 'goldenfinger' })).toBe(
      'assassins-vs-miners-0.1.108-goldenfinger.apk',
    );
    expect(androidApkFileName(v, { edition: 'release' })).toBe(
      'assassins-vs-miners-0.1.108-releaseedition.apk',
    );
    expect(androidApkFileName(v, { edition: 'goldenfinger', debug: true })).toBe(
      'assassins-vs-miners-0.1.108-goldenfinger-debug.apk',
    );
    expect(androidApkFileName(v, { edition: 'release', debug: true })).toBe(
      'assassins-vs-miners-0.1.108-releaseedition-debug.apk',
    );
    const names = [
      androidApkFileName(v, { edition: 'goldenfinger' }),
      androidApkFileName(v, { edition: 'release' }),
      androidApkFileName(v, { edition: 'goldenfinger', debug: true }),
      androidApkFileName(v, { edition: 'release', debug: true }),
    ];
    expect(new Set(names).size).toBe(4);
    for (const name of names) expect(name).toMatch(/^assassins-vs-miners-\d+\.\d+\.\d+-(goldenfinger|releaseedition)(-debug)?\.apk$/);
  });
});

describe('安装身份（2026-12-20：两版不同包名 + 不同签名 + 同装）', () => {
  it('金手指版与发布版的包名、显示名、图标目录、签名配置全部不同', () => {
    const gf = androidEditionProfile('goldenfinger');
    const rel = androidEditionProfile('release');
    expect(gf).toBe(ANDROID_EDITIONS.goldenfinger);
    expect(rel).toBe(ANDROID_EDITIONS.release);
    expect(gf.packageId).toBe('com.universest.avm.goldenfinger');
    expect(rel.packageId).toBe('com.universest.avm');
    expect(gf.packageId).not.toBe(rel.packageId);
    expect(gf.displayName).toBe('刺客vs矿工·金手指版');
    expect(rel.displayName).toBe('刺客vs矿工');
    expect(gf.iconDir).toBe('res/icon/android-goldenfinger');
    expect(rel.iconDir).toBe('res/icon/android');
    expect(gf.signingProperties).toBe('keystore.goldenfinger.properties');
    expect(rel.signingProperties).toBe('keystore.properties');
    expect(gf.signingProperties).not.toBe(rel.signingProperties);
    expect(() => androidEditionProfile('turbo' as never)).toThrow(/未知 edition/);
  });

  it('renderCordovaConfig：只换 widget 包名、name 与图标目录，版本与平台设置不动', () => {
    const base = read('cordova/config.xml');
    expect(renderCordovaConfig(base, 'release')).toBe(base);
    const gf = renderCordovaConfig(base, 'goldenfinger');
    expect(gf).toMatch(/<widget id="com\.universest\.avm\.goldenfinger" version="[^"]+" android-versionCode="\d+"/);
    expect(gf).toContain('<name>刺客vs矿工·金手指版</name>');
    expect(gf).not.toContain('src="res/icon/android/');
    expect(gf).not.toContain('foreground="res/icon/android/');
    expect(gf).not.toContain('background="res/icon/android/');
    for (const density of ['ldpi', 'mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
      expect(gf).toContain(`src="res/icon/android-goldenfinger/ic_launcher_${density}.png"`);
      expect(gf).toContain(`foreground="res/icon/android-goldenfinger/ic_launcher_foreground_${density}.png"`);
      expect(gf).toContain(`background="res/icon/android-goldenfinger/ic_launcher_background_${density}.png"`);
    }
    expect(gf.match(/<name>/g)?.length).toBe(1);
    expect(gf).toContain('<preference name="Orientation" value="portrait" />');
  });

  it('make-build-json 按 edition 读对应签名配置，不打印密码', () => {
    const make = read('tools/make-build-json.mjs');
    expect(make).toContain("androidEditionProfile(resolved.edition)");
    expect(make).toContain("join(ROOT, 'cordova/keys', profile.signingProperties)");
    expect(make).toContain('resolveEdition({ argv: process.argv.slice(2)');
    expect(make).not.toContain("console.log(props");
    expect(make).not.toContain('console.log(config');
  });

  it('build-android 每版构建前临时渲染配置，finally 原样恢复发布版基准', () => {
    const build = read('tools/build-android.mjs');
    expect(build).toContain("const baseCordovaConfig = readFileSync(cordovaConfigPath, 'utf-8')");
    expect(build).toContain('renderCordovaConfig(baseCordovaConfig, edition)');
    expect(build).toContain("`--edition=${edition}`");
    // Cordova prepare 不会去旧包名目录找 MainActivity.java；切换包名后首次构建前必须先迁移。
    expect(build).toContain('function relocateCordovaActivity(packageId)');
    expect(build).toContain('relocateCordovaActivity(androidEditionProfile(edition).packageId)');
    const write = build.indexOf("writeFileSync(cordovaConfigPath, renderCordovaConfig(baseCordovaConfig, edition)");
    const tryBlock = build.indexOf('try {', write);
    const restore = build.indexOf('writeFileSync(cordovaConfigPath, baseCordovaConfig,', tryBlock);
    const relocate = build.indexOf('relocateCordovaActivity(androidEditionProfile(edition).packageId)', tryBlock);
    expect(write).toBeGreaterThan(0);
    expect(tryBlock).toBeGreaterThan(write);
    expect(relocate).toBeGreaterThan(tryBlock);
    expect(restore).toBeGreaterThan(tryBlock);
  });
});

describe('构建接线护栏（发布版在构建期摇掉入口）', () => {
  it('vite.config 用同一份 resolveEdition，并 define 构建期常量 __AVM_GOLDENFINGER__', () => {
    const vite = read('vite.config.ts');
    expect(vite).toContain("from './tools/build-edition.mjs'");
    expect(vite).toContain('resolveEdition({');
    expect(vite).toContain('__AVM_GOLDENFINGER__: JSON.stringify(edition.goldenfinger)');
    expect(vite).toContain('__AVM_EDITION__: JSON.stringify(edition.edition)');
    expect(vite).toContain("command === 'serve' ? 'serve' : 'build'");
  });

  it('package.json 保留原命令，并新增明确的 Web / Android 两版脚本', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    const s = pkg.scripts;
    expect(s.build).toBe('vite build');
    expect(s['build:goldenfinger']).toContain('AVM_EDITION=goldenfinger vite build');
    expect(s['build:releaseedition']).toContain('AVM_EDITION=release vite build');
    expect(s['android:debug']).toBe('node tools/build-android.mjs --debug');
    expect(s['android:release']).toBe('node tools/build-android.mjs --release');
    expect(s['android:debug:goldenfinger']).toContain('--debug --edition=goldenfinger');
    expect(s['android:release:goldenfinger']).toContain('--release --edition=goldenfinger');
    expect(s['android:release:both']).toContain('--release --both-editions');
    expect(s['android:debug:both']).toContain('--debug --both-editions');
  });

  it('build-android.mjs：edition 走环境变量传给 vite build，APK 用 androidApkFileName，旧的 -release 签名语义不变', () => {
    const build = read('tools/build-android.mjs');
    expect(build).toContain("from './build-edition.mjs'");
    expect(build).toContain("const release = args.includes('--release')");
    expect(build).toContain('AVM_EDITION: edition');
    expect(build).toContain('androidApkFileName(pkg.version, { edition, debug: !release })');
    expect(build).not.toContain("const suffix = release ? '' : '-debug'");
    // 两种 edition 都走同一个 cordova debug / release 分支（不把 edition 当签名开关）。
    expect(build).toContain("release ? 'release/app-release.apk' : 'debug/app-debug.apk'");
    // 回归（0.1.108 实跑）：vite build 会清空 dist/。两版 APK 必须先暂存到系统临时目录，
    // 等全部构建结束后再一起复制进 dist/android——否则复制目标目录当场消失，
    // 或第一版被第二遍 vite build 清掉。
    expect(build).toContain("mkdtempSync(join(tmpdir(), 'avm-android-apk-'))");
    expect(build).toContain('copyFileSync(item.staged, item.out)');
    expect(build).not.toMatch(/const outDir = join\(ROOT, 'dist\/android'\);\s*\n\s*mkdirSync/);
  });

  it('标题页：「测试」按钮与舞台清单只在 __AVM_GOLDENFINGER__ 分支，面板用动态 import', () => {
    const raw = read('src/scenes/title-scene.ts');
    const code = codeOf(raw);
    // 顶层不许静态 import 测试面板 / 舞台启动器（否则发布版会把它们打进主包）。
    expect(code).not.toMatch(/^import\s+\{[^}]*openStageListModal[^}]*\}\s+from/m);
    expect(code).not.toMatch(/^import\s+\{[^}]*launchStage[^}]*\}\s+from/m);
    expect(code).toMatch(/if \(__AVM_GOLDENFINGER__\) \{\s+pixelButton\('测试'/);
    expect(code).toContain("import('../ui/stage-list-modal')");
    expect(code).toContain("import('../dev/stage-runner')");
    expect(code).toMatch(/private openStageList\(\): void \{\s+if \(!__AVM_GOLDENFINGER__\) return;/);
    // 按钮文案只在 build-time 常量为真时才有机会出现；发布版走同宽占位保持版权居中。
    expect(code).toContain('Spacer({ width: 56 })');
  });

  it('BootScene 的 ?stage= 与 main.ts 的舞台控制台同样只在金手指版编译', () => {
    const boot = codeOf(read('src/scenes/boot-scene.ts'));
    expect(boot).not.toMatch(/^import\s+\{[^}]*launchStage/m);
    expect(boot).not.toMatch(/^import\s+\{[^}]*parseStageQuery/m);
    expect(boot).toMatch(/if \(__AVM_GOLDENFINGER__\)/);
    expect(boot).toContain("import('../dev/stage-query')");
    expect(boot).toContain("import('../dev/stage-runner')");

    const main = codeOf(read('src/main.ts'));
    expect(main).toContain("import type { StageConsoleApi } from './dev/stage-runner'");
    expect(main).not.toMatch(/^import\s+\{[^}]*installStageConsole/m);
    expect(main).toMatch(/if \(__AVM_GOLDENFINGER__\) \{[\s\S]{0,400}?import\('\.\/dev\/stage-runner'\)/);
    expect(main).toContain('readonly stages: StageConsoleApi | null');
  });

  it('设置面板：金手指页只在该分支注册，面板模块只动态 import，不静态拖进主包', () => {
    const raw = read('src/ui/settings-panel.ts');
    const code = codeOf(raw);
    expect(code).not.toMatch(/^import\s+\{[^}]*goldenfinger-panel/m);
    expect(code).toContain("import('./goldenfinger-panel')");
    expect(code).toContain("tabButton('goldenfinger', '金手指')");
    expect(code).toMatch(/if \(__AVM_GOLDENFINGER__ && row === tabs\[0\]\) tabButton\('goldenfinger', '金手指'\)/);
    expect(code).toMatch(/if \(__AVM_GOLDENFINGER__\) \{\s+pages\.goldenfinger/);
    expect(code).toContain('if (__AVM_GOLDENFINGER__ && id === \'goldenfinger\')');
    // 金手指面板自身不能静态依赖 settings-panel，避免环。
    const panel = codeOf(read('src/ui/goldenfinger-panel.ts'));
    expect(panel).not.toContain("from './settings-panel'");
    expect(panel).toContain('persistGoldenFingerRun(next, { preview })');
    expect(panel).toContain('disabled: preview');
  });
});
