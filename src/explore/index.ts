/**
 * src/explore barrier export（Phase 0 契约层 + 纯逻辑引擎）。
 *
 * 纯逻辑模块：不 import 任何 Phaser 运行时代码（cues 只 `import type Phaser`，Node 可直接 import；
 * 运行期依赖 Phaser 的 ExploreScene 不从本 barrel 导出，请直接从 `./explore-scene` 导入）。
 */
export * from './types';
export * from './registry';
export * from './validate-map-def';
export * from './state';
export * from './guide-plan';
export * from './area-map-spec';
export * from './triggers';
export * from './cues';
