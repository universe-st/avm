import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';
import * as explore from '../src/explore';
import { BUILTIN_FEATURES, BUILTIN_FEATURE_IDS } from '../src/explore/features/builtin';
import type { ExploreMapDef, FeatureContext, FeatureRuntime } from '../src/explore/types';
import { BUILTIN_MAPS, BUILTIN_MAP_BY_ID, BUILTIN_MAP_IDS } from '../src/maps';
import { findMapBranchViolations } from './helpers/map-branch-guard';

/**
 * 探索框架结构护栏（Phase 4 · docs/PLAN-EXPLORE-FRAMEWORK.md §7）。
 *
 * 目标：锁住「新地图只加地图数据包；新逻辑/新界面只能是 feature；公共引擎不认识具体地图」。
 * 全部基于 Node 文件读取 / TypeScript AST，不启动 Phaser，也不修改任何业务状态。
 */

const ROOT = process.cwd();
const read = (file: string): string => readFileSync(resolve(ROOT, file), 'utf8');

/** 顶层引擎与通用 UI 一律禁止出现的地图名（大小写不敏感，含注释）。 */
const SHARED_LAYER_MAP_LITERAL = /(?:kunning|cining|kitchen|yangxin)/i;

/** 内置地图 id 的测试夹具（仅本测试使用；业务代码不得硬编码第二份）。 */
const BUILTIN_IDS = ['kitchen', 'cining', 'kunning', 'yangxin'] as const;

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (abs: string): void => {
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      const child = join(abs, entry.name);
      if (entry.isDirectory()) walk(child);
      else if (entry.name.endsWith('.ts')) out.push(relative(ROOT, child).split('\\').join('/'));
    }
  };
  walk(resolve(ROOT, dir));
  return out.sort();
}

function countLines(source: string): number {
  const lines = source.split('\n');
  return lines.length - (lines[lines.length - 1] === '' ? 1 : 0);
}

// ---------------------------------------------------------------------------
// TypeScript 源码工具：注释 / import 区间置空（保留换行与偏移，便于报行号）
// ---------------------------------------------------------------------------

function commentRanges(source: string): Array<readonly [number, number]> {
  const ranges: Array<readonly [number, number]> = [];
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, source);
  let token = scanner.scan();
  while (token !== ts.SyntaxKind.EndOfFileToken) {
    if (token === ts.SyntaxKind.SingleLineCommentTrivia || token === ts.SyntaxKind.MultiLineCommentTrivia) {
      ranges.push([scanner.getTokenPos(), scanner.getTextPos()]);
    }
    token = scanner.scan();
  }
  return ranges;
}

function blankRanges(source: string, ranges: readonly (readonly [number, number])[]): string {
  const chars = source.split('');
  for (const [start, end] of ranges) {
    const from = Math.max(0, start);
    const to = Math.min(chars.length, end);
    for (let i = from; i < to; i += 1) {
      if (chars[i] !== '\n' && chars[i] !== '\r') chars[i] = ' ';
    }
  }
  return chars.join('');
}

/** 把注释替换成空格，保留字符串字面量原文与行号。 */
function blankComments(source: string): string {
  return blankRanges(source, commentRanges(source));
}

/** 去掉注释与 import 声明（规范化重复扫描用），保留其余代码与换行。 */
function blankCommentsAndImports(file: string, source: string): string {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const ranges = commentRanges(source);
  for (const statement of sf.statements) {
    if (ts.isImportDeclaration(statement) || ts.isImportEqualsDeclaration(statement)) {
      ranges.push([statement.getStart(sf), statement.getEnd()]);
    }
  }
  return blankRanges(source, ranges);
}

function normalizeCode(text: string): string {
  return blankComments(text).replace(/\s+/g, '');
}

function importSpecifiers(file: string, source: string): string[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const specs: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      specs.push(node.moduleSpecifier.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return specs;
}

/** 相对 import → 仓库根相对路径（去掉 `.ts`；裸包名返回 null）。 */
function resolveRelativeSpecifier(fromFile: string, specifier: string): string | null {
  if (!specifier.startsWith('.')) return null;
  const abs = resolve(ROOT, fromFile, '..', specifier);
  return relative(ROOT, abs).split('\\').join('/').replace(/\.ts$/, '');
}

function hasRuntimePhaserImport(source: string): boolean {
  const sf = ts.createSourceFile('probe.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  for (const statement of sf.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    if (statement.importClause?.isTypeOnly === true) continue;
    const spec = statement.moduleSpecifier;
    if (ts.isStringLiteral(spec) && (spec.text === 'phaser' || spec.text.startsWith('@phaser-mvvm/'))) {
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// ① 顶层公共引擎 / cues / 通用 HUD / 通用模态：地图字面量清零
// ---------------------------------------------------------------------------

describe('① 公共层地图字面量清零', () => {
  it('src/explore 顶层、cues、explore-hud、explore-modals 不出现 kitchen/cining/kunning（含注释）', () => {
    const topLevel = listTsFiles('src/explore').filter((file) => /^src\/explore\/[^/]+\.ts$/.test(file));
    const files = [
      ...topLevel,
      ...listTsFiles('src/explore/cues'),
      'src/ui/explore-hud.ts',
      'src/ui/explore-modals.ts',
    ];
    expect(files.length, '护栏扫描范围为空，路径可能写错').toBeGreaterThan(5);
    const violations: string[] = [];
    for (const file of files) {
      read(file)
        .split('\n')
        .forEach((line, index) => {
          if (SHARED_LAYER_MAP_LITERAL.test(line)) {
            violations.push(`${file}:${index + 1}: ${line.trim()}`);
          }
        });
    }
    expect(
      violations,
      `公共层出现地图专属字面量（含注释）；请改成通用措辞，或把地图专属逻辑迁到地图包 / feature：\n${violations.join('\n')}`,
    ).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// ② features 能力目录：不得按地图 id / sceneKey 分支，不得依赖具体场景/core
// ---------------------------------------------------------------------------

describe('② features 能力目录不按地图分支、不 import 具体地图场景/core', () => {
  const featureFiles = listTsFiles('src/explore/features');

  it('没有按 mapId / sceneKey 的字符串比较、switch 或字符串方法分支（TypeScript AST）', () => {
    expect(featureFiles.length, 'features 目录扫描为空').toBeGreaterThan(10);
    const violations: string[] = [];
    // 允许历史资源/纹理 key（如 `__avm.cining.*`）、纯数据命名与注释里的历史说明；
    // 只禁止「恰好等于地图 id」的字符串，以及任何 mapId/sceneKey 分支。
    const exactMapIdLiteral = /(['"`])(?:kitchen|cining|kunning)\1/i;
    for (const file of featureFiles) {
      const source = read(file);
      const code = blankComments(source);
      code.split('\n').forEach((line, index) => {
        const literal = exactMapIdLiteral.exec(line);
        if (literal) {
          violations.push(`${file}:${index + 1}: 地图 id 字面量 ${literal[0]} -> ${line.trim()}`);
        }
        if (/\b(?:mapId|sceneKey)\b/.test(line) && /(?:kitchen|cining|kunning)/i.test(line)) {
          violations.push(`${file}:${index + 1}: mapId/sceneKey 与地图名同处一行 -> ${line.trim()}`);
        }
      });
      // AST 检测：跨行表达式、变量/解构别名、字符串方法、正则/集合查询、switch、真值条件、索引分派。
      for (const violation of findMapBranchViolations(source, file)) {
        violations.push(
          `${file}:${violation.line}:${violation.column}: ${violation.kind} -> ${violation.detail}`,
        );
      }
    }
    expect(
      violations,
      `features 目录出现按地图分支（能力必须配置驱动，不得认识具体地图）：\n${violations.join('\n')}`,
    ).toEqual([]);
  });

  describe('mapId/sceneKey 分支 AST 护栏 · 正/负夹具', () => {
    const badFixtures: Array<[string, string]> = [
      ['同行相等比较', `export function f(ctx: any) { if (ctx.mapId === 'a') return 1; }`],
      [
        '跨行相等比较',
        `export function f(ctx: any) {\n  if (\n    ctx.mapId\n      ===\n    'a'\n  ) return 1;\n}`,
      ],
      ['sceneKey 不等', `export function f(ctx: any) { return ctx.sceneKey !== 'b'; }`],
      [
        '变量别名比较',
        `export function f(ctx: any) {\n  const id = ctx.mapId;\n  if (id === 'a') return 1;\n}`,
      ],
      [
        '解构别名 switch',
        `export function f(ctx: any) {\n  const { mapId: id } = ctx;\n  switch (id) {\n    case 'a': return 1;\n  }\n}`,
      ],
      [
        '解构 shorthand',
        `export function f(ctx: any) {\n  const { sceneKey } = ctx;\n  if (sceneKey == 'b') return 1;\n}`,
      ],
      [
        '参数解构别名',
        `export function f({ mapId: id }: any) {\n  if (id) return 1;\n}`,
      ],
      [
        '赋值别名',
        `export function f(ctx: any) {\n  let id: string;\n  id = ctx.mapId;\n  if (id === 'a') return 1;\n}`,
      ],
      ['可选链字符串方法', `export function f(ctx: any) { if (ctx?.mapId?.startsWith('a')) return 1; }`],
      ['字符串方法 includes', `export function f(ctx: any) { return ctx.mapId.includes('a'); }`],
      ['字符串变换后别名', `export function f(ctx: any) {\n  const lower = ctx.mapId.trim().toLowerCase();\n  if (lower === 'a') return 1;\n}`],
      ['数组 includes 传参', `export function f(ctx: any) { return ['a', 'b'].includes(ctx.mapId); }`],
      ['正则 test 传参', `export function f(ctx: any) { return /a/.test(ctx.mapId); }`],
      [
        'switch 表达式',
        `export function f(ctx: any) {\n  switch (ctx.mapId) {\n    case 'a': return 1;\n  }\n}`,
      ],
      ['真值判断', `export function f(ctx: any) { if (ctx.mapId) return 1; }`],
      [
        '模板字面量别名',
        `export function f(ctx: any) {\n  const id = \`\${ctx.sceneKey}\`;\n  if (id === 'a') return 1;\n}`,
      ],
      ['索引分派', `export function f(ctx: any, table: any) { return table[ctx.mapId]; }`],
      ['Object.is 比较', `export function f(ctx: any) { return Object.is(ctx.mapId, 'a'); }`],
    ];

    const goodFixtures: Array<[string, string]> = [
      ['纯传递 return', `export function f(ctx: any) { return ctx.mapId; }`],
      [
        '对象字段透传',
        `export function f(ctx: any) { return { mapId: ctx.mapId, sceneKey: ctx.sceneKey }; }`,
      ],
      ['诊断调用', `export function f(ctx: any) { console.warn('feature debug', ctx.mapId); }`],
      [
        '别名后仅诊断与返回',
        `export function f(ctx: any) {\n  const id = ctx.mapId;\n  console.warn('map', id);\n  return id;\n}`,
      ],
      [
        '解构后仅诊断与返回',
        `export function f(ctx: any) {\n  const { mapId: id } = ctx;\n  console.log(id);\n  return { id };\n}`,
      ],
      ['注释里的分支不算', `// if (ctx.mapId === 'a') {}\nexport function f(ctx: any) { return ctx.mapId; }`],
      ['字符串字面量里的分支不算', `export const hint = 'ctx.mapId === "a"';`],
    ];

    it.each(badFixtures)('坏例检出：%s', (_name, source) => {
      expect(findMapBranchViolations(source), source).not.toEqual([]);
    });

    it.each(goodFixtures)('好例不误报：%s', (_name, source) => {
      expect(findMapBranchViolations(source), source).toEqual([]);
    });

    it('坏例分类与行号：跨行比较、解构别名 switch、字符串方法、索引分派', () => {
      const cases: Array<[string, number, string]> = [
        [
          `export function f(ctx: any) {\n  return ctx.mapId\n    === 'a';\n}`,
          2,
          'mapId/sceneKey 相等比较',
        ],
        [
          `export function f(ctx: any) {\n  const { mapId: id } = ctx;\n  switch (id) {\n    case 'a': return 1;\n  }\n}`,
          3,
          'switch(mapId/sceneKey)',
        ],
        [
          `export function f(ctx: any) {\n  return ctx.mapId.startsWith('a');\n}`,
          2,
          'mapId/sceneKey 字符串方法分支',
        ],
        [
          `export function f(ctx: any, table: any) {\n  return table[ctx.mapId];\n}`,
          2,
          'mapId/sceneKey 索引分派',
        ],
      ];
      for (const [source, line, kind] of cases) {
        const found = findMapBranchViolations(source);
        expect(
          found.some((violation) => violation.line === line && violation.kind === kind),
          `${kind}@L${line} 实际：${JSON.stringify(found)}`,
        ).toBe(true);
      }
    });
  });

  it('不 import 具体地图场景、*-scene-core 或地图数据包', () => {
    const violations: string[] = [];
    for (const file of featureFiles) {
      const source = read(file);
      for (const specifier of importSpecifiers(file, source)) {
        const target = resolveRelativeSpecifier(file, specifier);
        if (target === null) continue;
        const reasons: string[] = [];
        if (target.startsWith('src/scenes/')) reasons.push('具体地图场景');
        if (/(^|\/)[^/]*-scene-core$/.test(target)) reasons.push('具体地图 scene-core');
        if (target.startsWith('src/maps/')) reasons.push('地图数据包');
        if (reasons.length > 0) {
          violations.push(`${file} -> ${specifier}（${reasons.join(' / ')}）`);
        }
      }
    }
    expect(
      violations,
      `features 目录依赖了具体地图场景/core（能力必须通过 FeatureContext 注入，不得 import 具体场景）：\n${violations.join('\n')}`,
    ).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// ③ 地图数据包 import 白名单（只允许纯数据 / 类型 / 纯能力 helper）
// ---------------------------------------------------------------------------

/**
 * 地图包允许引用的公共数据源（相对仓库根，不带 .ts）。
 * 按实际现状收紧：每条都是纯数据 / 类型 / 纯常量 / 纯规则，无 Phaser 运行期依赖。
 */
const MAP_PACK_ALLOWED_IMPORTS: readonly string[] = [
  // 公共契约与纯能力 helper
  'src/explore/types',
  'src/explore/features/chests/chest-field',
  'src/explore/features/enemies/story-guards',
  // 地图核心纯数据 / 规则 / 房间定义（src/map/core 当前全部无 Phaser 运行期依赖）
  'src/map/types',
  'src/map/core/',
  'src/map/rooms/',
  'src/render/layers',
  // 剧本 / 引导 / 文案数据（src/story 全部纯模块）
  'src/story/',
  // 资源 key 与场景 key 常量
  'src/assets/keys',
  'src/app/scene-keys',
  // 纯状态 schema / 常量（不碰 localStorage / DOM / Phaser）
  'src/app/cining-state',
  'src/app/kunning-state',
  'src/app/save/kitchen-explored',
  // 纯数据 / 纯几何生成物（不是运行期控制器）
  'src/world/cining-koi',
  'src/world/cining-map.gen',
  'src/world/kunning-map.gen',
  'src/world/kunning-waterworks',
];

function isAllowedMapPackImport(target: string): boolean {
  return MAP_PACK_ALLOWED_IMPORTS.some((rule) =>
    rule.endsWith('/') ? target.startsWith(rule) : target === rule,
  );
}

describe('③ 地图数据包 import 白名单', () => {
  it('src/maps 只 import 白名单数据/类型/纯 helper，不 import 场景、运行期控制器或非数据 app 模块', () => {
    // 地图数据包 = src/maps/ch01-*（外加聚合入口 src/maps/index.ts）；_template 由 WP4a 的模板测试单独约束。
    const mapFiles = listTsFiles('src/maps').filter(
      (file) => file === 'src/maps/index.ts' || file.startsWith('src/maps/ch01-'),
    );
    expect(mapFiles.length, 'src/maps 扫描为空').toBeGreaterThanOrEqual(3);
    const violations: string[] = [];
    for (const file of mapFiles) {
      const source = read(file);
      for (const specifier of importSpecifiers(file, source)) {
        if (specifier === 'phaser' || specifier.startsWith('@phaser-mvvm/')) {
          violations.push(`${file} -> ${specifier}（地图包不得直接依赖 Phaser / MVVM 运行期）`);
          continue;
        }
        const target = resolveRelativeSpecifier(file, specifier);
        if (target === null) {
          violations.push(`${file} -> ${specifier}（地图包不允许裸包 import，只允许相对数据/类型）`);
          continue;
        }
        // 地图包自身目录（含 src/maps/index.ts）内部互相引用视为本地数据。
        if (target.startsWith('src/maps/')) continue;
        if (isAllowedMapPackImport(target)) {
          const abs = resolve(ROOT, `${target}.ts`);
          if (!existsSync(abs)) {
            violations.push(`${file} -> ${specifier}（白名单文件不存在：${target}.ts）`);
            continue;
          }
          if (hasRuntimePhaserImport(read(`${target}.ts`))) {
            violations.push(`${file} -> ${specifier}（白名单数据模块 ${target}.ts 含 Phaser 运行期 import）`);
          }
          continue;
        }
        let reason = '不在白名单（只允许公共类型/纯数据/纯能力 helper）';
        if (target === 'src/explore/explore-scene') reason = 'ExploreScene 运行期依赖 Phaser，地图包不得 import';
        else if (/(^|\/)[^/]*-scene-core$/.test(target)) reason = '具体地图 scene-core 控制器';
        else if (target.startsWith('src/scenes/')) reason = '具体地图场景';
        else if (target.startsWith('src/app/')) reason = 'src/app 非数据模块';
        else if (target.startsWith('src/world/')) reason = 'src/world 运行期控制器/表现模块';
        violations.push(`${file} -> ${specifier}（${reason}）`);
      }
    }
    expect(
      violations,
      `地图数据包 import 越界（地图包只能引用公共数据源/类型/纯能力，运行期逻辑必须抽成 feature）：\n${violations.join('\n')}`,
    ).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// ④ 地图包契约 + 能力目录覆盖
// ---------------------------------------------------------------------------

function makeFeatureContext(def: ExploreMapDef): FeatureContext {
  const store = new Map<string, unknown>();
  return {
    mapId: def.id,
    sceneKey: def.sceneKey,
    state: {
      get: (key) => store.get(key),
      set: (key, value) => {
        store.set(key, value);
      },
      has: (key) => store.has(key),
    },
    points: def.points ?? {},
    actors: {},
    world: {
      playScript: () => undefined,
      notify: () => undefined,
      requestBattle: () => undefined,
      teleport: () => undefined,
      setFlag: () => undefined,
    },
  };
}

/**
 * 未出现在任何内置地图配置里的能力，用最小合法配置补一个实例化证明。
 * 目前只有 key-door（通用双齿铜锁门）没被三图地图包选用，由本测试兜底覆盖；
 * 其余 16 个能力均来自真实地图配置（并在 test/puzzle-features、kitchen-features、field-* 有各自实现测试）。
 */
const FEATURE_FALLBACK_CONFIGS: Readonly<Record<string, unknown>> = {
  'key-door': {
    doorStateKey: 'doorOpen',
    keyStateKey: 'hasKey',
    label: '用钥匙开锁',
    actionId: 'key-door',
    tile: [1, 2],
    radius: 80,
  },
};

describe('④ 地图数据包契约与能力目录覆盖', () => {
  it('每张内置地图：getMap 可取到、validateExploreMapDef 通过、feature 引用已注册且配置可 parse', () => {
    expect(BUILTIN_MAPS.length).toBeGreaterThanOrEqual(3);
    for (const def of BUILTIN_MAPS) {
      const registered = explore.getMap(def.id);
      expect(registered, `BUILTIN_MAPS 的 "${def.id}" 未在 MAP_REGISTRY 登记`).toBeDefined();
      expect(registered, `MAP_REGISTRY["${def.id}"] 不是 BUILTIN_MAPS 里同一份定义`).toBe(BUILTIN_MAP_BY_ID[def.id]);
      const result = explore.validateExploreMapDef(registered);
      expect(result.ok, `地图 "${def.id}" validateExploreMapDef 失败：\n${result.errors.join('\n')}`).toBe(true);
      expect(result.errors, `地图 "${def.id}" 校验应零错误`).toEqual([]);
      for (const entry of def.features) {
        const feature = explore.FEATURE_CATALOG.get(entry.feature);
        expect(feature, `地图 "${def.id}" 引用了未注册的 feature "${entry.feature}"`).toBeDefined();
        expect(
          () => feature?.parseConfig(entry.config),
          `地图 "${def.id}" 的 feature "${entry.feature}" 配置未通过 parseConfig`,
        ).not.toThrow();
      }
    }
    expect(explore.listMaps().map((def) => def.id)).toEqual([...BUILTIN_MAP_IDS]);
  });

  it('每个 BUILTIN_FEATURES id 都有合法配置，且可在纯 Node 下 create 并 destroy', () => {
    const usedIds = new Set(BUILTIN_MAPS.flatMap((def) => def.features.map((entry) => entry.feature)));
    const missing = BUILTIN_FEATURE_IDS.filter(
      (id) => !usedIds.has(id) && FEATURE_FALLBACK_CONFIGS[id] === undefined,
    );
    expect(
      missing,
      `新增能力必须至少被一张内置地图使用，或在本测试 FEATURE_FALLBACK_CONFIGS 补最小配置：${missing.join(', ')}`,
    ).toEqual([]);

    expect(BUILTIN_FEATURES.length).toBeGreaterThan(0);
    for (const feature of BUILTIN_FEATURES) {
      const owner = BUILTIN_MAPS.find((def) => def.features.some((entry) => entry.feature === feature.id));
      const entry = owner?.features.find((candidate) => candidate.feature === feature.id);
      const raw = entry ? entry.config : FEATURE_FALLBACK_CONFIGS[feature.id];
      expect(raw, `feature "${feature.id}" 没有可用的示例配置`).toBeDefined();
      const config = feature.parseConfig(raw);
      const ctx = makeFeatureContext(owner ?? BUILTIN_MAPS[0]!);
      let runtime: FeatureRuntime | undefined;
      expect(
        () => {
          runtime = feature.create(ctx, config);
        },
        `feature "${feature.id}" create 抛错（能力必须可在纯 Node 夹具下实例化）`,
      ).not.toThrow();
      expect(runtime, `feature "${feature.id}" create 未返回 runtime`).toBeDefined();
      expect(() => runtime?.destroy?.(), `feature "${feature.id}" destroy 抛错`).not.toThrow();
    }
  });
});

// ---------------------------------------------------------------------------
// ⑤ 地图 data 包重复块扫描（6 行滑窗，跨不同地图目录）
// ---------------------------------------------------------------------------

/**
 * 阈值依据（2026-12-30 实测）：
 * - `src/maps` 下 28 个 .ts、2216 个 6 行滑窗；
 * - 跨地图目录重复 36 组 / 78 次，最长连续重复块 15 行；
 * - 重复几乎全部是声明式样板：index 的 `export * from` 列表、state schema 公共字段、
 *   features 通用条目、filler 的 `spawn/entrance` 入口、opening trigger。
 * 阈值在基线上留约 2 倍余量（容纳 _template 最小数据包与公共样板），但整段复制一份控制器/逻辑
 * （通常新增几十到上百个滑窗）或把某段复制成 40 行以上连续块都会超限。
 */
const DUPLICATE_SCAN = {
  shingleLines: 6,
  maxCrossDirGroups: 80,
  maxCrossDirOccurrences: 220,
  maxDuplicateRunLines: 40,
} as const;

function normalizedMapLines(file: string): string[] {
  const source = read(file);
  return blankCommentsAndImports(file, source)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

describe('⑤ 地图数据包重复代码扫描', () => {
  it('跨不同地图目录的 6 行重复块不超过阈值，且没有大段整段复制', () => {
    const files = listTsFiles('src/maps');
    const shingles = new Map<string, Array<{ file: string; dir: string; index: number }>>();
    let totalWindows = 0;
    for (const file of files) {
      const lines = normalizedMapLines(file);
      const dir = file.split('/').slice(0, 3).join('/');
      for (let index = 0; index + DUPLICATE_SCAN.shingleLines <= lines.length; index += 1) {
        const key = lines
          .slice(index, index + DUPLICATE_SCAN.shingleLines)
          .join('\n');
        const occurrences = shingles.get(key) ?? [];
        occurrences.push({ file, dir, index });
        shingles.set(key, occurrences);
        totalWindows += 1;
      }
    }
    expect(files.length, 'src/maps 文件太少，重复扫描可能失效').toBeGreaterThanOrEqual(3);
    expect(totalWindows, '地图包滑窗数量异常（扫描可能失效）').toBeGreaterThan(500);

    const crossDir = [...shingles.entries()]
      .map(([key, occurrences]) => ({ key, occurrences }))
      .filter(({ occurrences }) => new Set(occurrences.map((item) => item.dir)).size > 1)
      .sort((a, b) => b.occurrences.length - a.occurrences.length);
    const duplicateOccurrences = crossDir.reduce((sum, group) => sum + group.occurrences.length, 0);

    // 每个文件中被跨目录重复覆盖的行索引，合并连续区间求最长重复块。
    const duplicateIndices = new Map<string, Set<number>>();
    for (const group of crossDir) {
      for (const occurrence of group.occurrences) {
        const indices = duplicateIndices.get(occurrence.file) ?? new Set<number>();
        for (let offset = 0; offset < DUPLICATE_SCAN.shingleLines; offset += 1) {
          indices.add(occurrence.index + offset);
        }
        duplicateIndices.set(occurrence.file, indices);
      }
    }
    let maxRunLines = 0;
    let longestRun: { file: string; start: number; end: number } | null = null;
    for (const [file, indexSet] of duplicateIndices) {
      const sorted = [...indexSet].sort((a, b) => a - b);
      let start = sorted[0]!;
      let previous = sorted[0]!;
      for (const index of sorted.slice(1)) {
        if (index === previous + 1) {
          previous = index;
          continue;
        }
        const run = previous - start + 1;
        if (run > maxRunLines) {
          maxRunLines = run;
          longestRun = { file, start: start + 1, end: previous + 1 };
        }
        start = index;
        previous = index;
      }
      const run = previous - start + 1;
      if (run > maxRunLines) {
        maxRunLines = run;
        longestRun = { file, start: start + 1, end: previous + 1 };
      }
    }

    const topBlocks = crossDir
      .slice(0, 8)
      .map(
        (group) =>
          `  - ${group.key.split('\n').slice(0, 2).join(' | ')} @ ${group.occurrences
            .map((item) => `${item.file}:${item.index + 1}`)
            .join(', ')}`,
      )
      .join('\n');
    const summary =
      `跨地图目录重复 ${DUPLICATE_SCAN.shingleLines} 行块：${crossDir.length} 组（上限 ${DUPLICATE_SCAN.maxCrossDirGroups}），` +
      `${duplicateOccurrences} 次（上限 ${DUPLICATE_SCAN.maxCrossDirOccurrences}），` +
      `最长连续 ${maxRunLines} 行（上限 ${DUPLICATE_SCAN.maxDuplicateRunLines}）` +
      `${longestRun ? ` @ ${longestRun.file}:${longestRun.start}-${longestRun.end}` : ''}。` +
      `\n重复样例：\n${topBlocks}`;

    expect(crossDir.length, `${summary}\n请把重复的数据/声明抽到共享数据源或公共 helper。`).toBeLessThanOrEqual(
      DUPLICATE_SCAN.maxCrossDirGroups,
    );
    expect(
      duplicateOccurrences,
      `${summary}\n请把重复的数据/声明抽到共享数据源或公共 helper。`,
    ).toBeLessThanOrEqual(DUPLICATE_SCAN.maxCrossDirOccurrences);
    expect(
      maxRunLines,
      `${summary}\n疑似整段复制地图逻辑到一个相邻地图目录，请抽成 feature 或共享数据源。`,
    ).toBeLessThanOrEqual(DUPLICATE_SCAN.maxDuplicateRunLines);
  });
});

// ---------------------------------------------------------------------------
// ⑥ 场景行数预算 + 核心类不得复制公共层
// ---------------------------------------------------------------------------

interface ClassFieldInfo {
  readonly name: string;
  readonly hasOverride: boolean;
}

interface ClassMethodInfo {
  readonly name: string;
  readonly hasOverride: boolean;
  readonly isPrivate: boolean;
  readonly lineCount: number;
  readonly normalizedBody: string;
}

interface ClassAccessorInfo {
  readonly kind: 'get' | 'set';
  readonly name: string;
  readonly hasOverride: boolean;
}

interface ClassInfo {
  readonly name: string;
  readonly fields: readonly ClassFieldInfo[];
  readonly methods: readonly ClassMethodInfo[];
  readonly accessors: readonly ClassAccessorInfo[];
}

function analyzeClass(file: string, className: string): ClassInfo {
  const source = read(file);
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let found: ts.ClassDeclaration | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isClassDeclaration(node) && node.name?.text === className) found = node;
    ts.forEachChild(node, visit);
  };
  visit(sf);
  if (!found) throw new Error(`找不到 class ${className}（${file}）`);

  const hasModifier = (node: ts.Node, kind: ts.SyntaxKind): boolean => {
    const modifiers = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
    return modifiers?.some((modifier) => modifier.kind === kind) ?? false;
  };

  const fields: ClassFieldInfo[] = [];
  const methods: ClassMethodInfo[] = [];
  const accessors: ClassAccessorInfo[] = [];
  for (const member of found.members) {
    if (
      ts.isPropertyDeclaration(member) &&
      ts.isIdentifier(member.name) &&
      !hasModifier(member, ts.SyntaxKind.StaticKeyword) &&
      ts.isIdentifier(member.name)
    ) {
      fields.push({
        name: member.name.text,
        hasOverride: hasModifier(member, ts.SyntaxKind.OverrideKeyword),
      });
    } else if (
      ts.isMethodDeclaration(member) &&
      ts.isIdentifier(member.name) &&
      !hasModifier(member, ts.SyntaxKind.StaticKeyword) &&
      member.body
    ) {
      const bodyText = member.body.getText(sf);
      methods.push({
        name: member.name.text,
        hasOverride: hasModifier(member, ts.SyntaxKind.OverrideKeyword),
        isPrivate: hasModifier(member, ts.SyntaxKind.PrivateKeyword),
        lineCount: bodyText.split('\n').filter((line) => line.trim().length > 0).length,
        normalizedBody: normalizeCode(bodyText),
      });
    } else if (
      (ts.isGetAccessorDeclaration(member) || ts.isSetAccessorDeclaration(member)) &&
      ts.isIdentifier(member.name) &&
      !hasModifier(member, ts.SyntaxKind.StaticKeyword)
    ) {
      accessors.push({
        kind: ts.isGetAccessorDeclaration(member) ? 'get' : 'set',
        name: member.name.text,
        hasOverride: hasModifier(member, ts.SyntaxKind.OverrideKeyword),
      });
    }
  }
  return { name: className, fields, methods, accessors };
}

describe('⑥ 场景行数预算与核心类去重', () => {
  const LINE_BUDGETS: ReadonlyArray<readonly [string, number, string]> = [
    ['src/scenes/ch01-kunning-scene.ts', 150, '坤宁宫入口薄壳'],
    ['src/scenes/ch01-cining-scene.ts', 2200, '慈宁宫场景'],
    ['src/scenes/ch01-kitchen-scene.ts', 4500, '御膳房场景'],
    ['src/explore/explore-scene.ts', 2200, '通用 ExploreScene 基类'],
  ];

  it('场景/基类行数不超过预算（新编排逻辑应抽到 feature 或公共层）', () => {
    for (const [file, budget, role] of LINE_BUDGETS) {
      const lines = countLines(read(file));
      expect(
        lines,
        `${role} ${file} 现有 ${lines} 行，超过预算 ${budget} 行；` +
          `请不要在场景/基类继续堆地图专属编排，把能力抽成 feature 或公共层`,
      ).toBeLessThanOrEqual(budget);
    }
  });

  it('坤宁宫入口保持薄壳：继承 KunningSceneCore、无生命周期实现、方法数受控', () => {
    const file = 'src/scenes/ch01-kunning-scene.ts';
    const source = read(file);
    expect(source, '坤宁宫入口应继承 KunningSceneCore 而不是复制实现').toMatch(
      /class Ch01KunningScene\s+extends\s+KunningSceneCore\b/,
    );
    const info = analyzeClass(file, 'Ch01KunningScene');
    const forbidden = ['init', 'create', 'update', 'onShutdown', 'updateMovement', 'installInput', 'pickAction', 'syncHud'];
    const offenders = info.methods.filter((method) => forbidden.includes(method.name));
    expect(
      offenders.map((method) => method.name),
      `坤宁宫入口薄壳不得再实现生命周期/公共编排方法（请走 ExploreScene / KunningSceneCore 钩子）：${offenders
        .map((method) => method.name)
        .join(', ')}`,
    ).toEqual([]);
    expect(
      info.methods.length,
      `坤宁宫入口只应保留少量装配方法（当前 ${info.methods.length} 个：${info.methods
        .map((method) => method.name)
        .join(', ')}）`,
    ).toBeLessThanOrEqual(4);
  });

  it('KunningSceneCore / KitchenSceneCore / Ch01CiningScene 不复制 ExploreScene 的公共字段与方法体', () => {
    const base = analyzeClass('src/explore/explore-scene.ts', 'ExploreScene');
    // `look` 是 ExploreScene 的 abstract 字段，每张地图必须注入自己的 look 控制器，允许 override。
    const allowedFieldOverrides = new Set(['look']);
    const baseFields = new Set(base.fields.map((field) => field.name));
    const baseMethodNames = new Set(base.methods.map((method) => method.name));
    const basePrivateMethods = new Set(base.methods.filter((method) => method.isPrivate).map((method) => method.name));
    const baseAccessorNames = new Set(base.accessors.map((accessor) => accessor.name));
    const substantialBaseMethods = base.methods.filter(
      (method) => method.lineCount >= 8 && method.normalizedBody.length > 0,
    );

    const subclasses: ReadonlyArray<readonly [string, string]> = [
      ['src/world/kunning-scene-core.ts', 'KunningSceneCore'],
      ['src/explore/features/kitchen/kitchen-core.ts', 'KitchenSceneCore'],
      ['src/scenes/ch01-cining-scene.ts', 'Ch01CiningScene'],
    ];

    for (const [file, className] of subclasses) {
      const source = read(file);
      expect(source, `${className} 应继承 ExploreScene（公共生命周期各留一份）`).toMatch(
        new RegExp(`class\\s+${className}\\b[\\s\\S]*?extends\\s+ExploreScene\\s*<`),
      );
      const sub = analyzeClass(file, className);
      const violations: string[] = [];

      for (const field of sub.fields) {
        if (!baseFields.has(field.name)) continue;
        if (!allowedFieldOverrides.has(field.name)) {
          violations.push(`${className} 重新声明了公共层字段 "${field.name}"（公共字段只应在 ExploreScene 定义一次）`);
        } else if (!field.hasOverride) {
          violations.push(`${className}.${field.name} 覆盖公共字段但缺少 override`);
        }
      }
      for (const method of sub.methods) {
        if (basePrivateMethods.has(method.name)) {
          violations.push(`${className}.${method.name} 与 ExploreScene 私有 helper 重名（疑似复制公共实现）`);
        }
        if (baseMethodNames.has(method.name) && !method.hasOverride) {
          violations.push(`${className}.${method.name} 与公共层方法重名但缺少 override`);
        }
        if (
          method.lineCount >= 8 &&
          method.normalizedBody.length > 0 &&
          baseMethodNames.has(method.name)
        ) {
          for (const baseMethod of substantialBaseMethods) {
            if (method.normalizedBody === baseMethod.normalizedBody) {
              violations.push(
                `${className}.${method.name} 与 ExploreScene.${baseMethod.name} 方法体逐字相同（${method.lineCount} 行），公共实现不得复制`,
              );
            }
          }
        }
      }
      for (const accessor of sub.accessors) {
        if (baseAccessorNames.has(accessor.name) && !accessor.hasOverride) {
          violations.push(`${className}.${accessor.kind} ${accessor.name} 覆盖公共 accessor 但缺少 override`);
        }
      }
      expect(
        violations,
        `${className}（${file}）复制了公共层实现/字段，请删掉并复用 ExploreScene：\n${violations.join('\n')}`,
      ).toEqual([]);
    }
  });
});

// ---------------------------------------------------------------------------
// ⑦ 公开 API / 导出完整性（纯 Node 可加载）
// ---------------------------------------------------------------------------

describe('⑦ src/explore/index.ts 公开 API 完整性', () => {
  it('导出核心引擎/契约/状态/引导/区域地图/触发器/cues，且不把运行期依赖 Phaser 的 ExploreScene 塞进 barrel', () => {
    const expectedFunctions: ReadonlyArray<readonly [string, unknown]> = [
      ['validateExploreMapDef', explore.validateExploreMapDef],
      ['registerMap', explore.registerMap],
      ['getMap', explore.getMap],
      ['listMaps', explore.listMaps],
      ['registerFeature', explore.registerFeature],
      ['getFeature', explore.getFeature],
      ['listFeatures', explore.listFeatures],
      ['createMapStateAccessors', explore.createMapStateAccessors],
      ['sanitizeExploredTiles', explore.sanitizeExploredTiles],
      ['readMapSnapshot', explore.readMapSnapshot],
      ['writeMapSnapshot', explore.writeMapSnapshot],
      ['tileKey', explore.tileKey],
      ['parseTileKey', explore.parseTileKey],
      ['resolveGuidePlan', explore.resolveGuidePlan],
      ['evaluateCondition', explore.evaluateCondition],
      ['buildAreaMapSpec', explore.buildAreaMapSpec],
      ['markerGroupCenter', explore.markerGroupCenter],
      ['TriggerEngine', explore.TriggerEngine],
      ['createTriggerState', explore.createTriggerState],
      ['collectDueTriggers', explore.collectDueTriggers],
      ['buildTriggerContext', explore.buildTriggerContext],
      ['tilePx', explore.tilePx],
      ['screenRect', explore.screenRect],
      ['flashCut', explore.flashCut],
      ['ScriptCamera', explore.ScriptCamera],
    ];
    for (const [name, value] of expectedFunctions) {
      expect(typeof value, `src/explore/index.ts 缺少公开导出 "${name}"`).toBe('function');
    }
    expect(explore.MAP_REGISTRY instanceof Map, '缺少 MAP_REGISTRY 导出').toBe(true);
    expect(explore.FEATURE_CATALOG instanceof Map, '缺少 FEATURE_CATALOG 导出').toBe(true);
    expect(explore.UI_REGISTRY instanceof Map, '缺少 UI_REGISTRY 导出').toBe(true);
    // ExploreScene 运行期 import Phaser，不进纯逻辑 barrel（Node 单测 import src/explore 不会加载 Phaser）。
    expect(
      (explore as unknown as Record<string, unknown>).ExploreScene,
      'ExploreScene 运行期依赖 Phaser，不应从 src/explore/index.ts 导出（请直接从 src/explore/explore-scene 导入）',
    ).toBeUndefined();
    expect(read('src/explore/index.ts')).not.toMatch(/from\s+['"]\.\/explore-scene['"]/);
  });

  it('BUILTIN_MAP_IDS 由 BUILTIN_MAPS 派生，registry 顺序与地图包同源', () => {
    expect([...BUILTIN_MAP_IDS]).toEqual(BUILTIN_MAPS.map((def) => def.id));
    expect([...BUILTIN_MAP_IDS]).toEqual([...BUILTIN_IDS]);
    explore.resetExploreRegistry();
    expect(explore.listMaps().map((def) => def.id)).toEqual([...BUILTIN_MAP_IDS]);
    expect([...explore.BUILTIN_MAP_IDS]).toEqual([...BUILTIN_MAP_IDS]);
    expect(BUILTIN_MAP_BY_ID['kitchen']).toBe(BUILTIN_MAPS[0]);
  });
});

afterEach(() => {
  explore.resetExploreRegistry();
});
