import type { ExploreFeature, FeatureRuntime } from '../../types';
import { angleOf, hasLineOfSight, isAngleInCone } from '../../../map/core/vision';
import type { MapPoint, RoomDef } from '../../../map/types';

/** 礼遇状态下仍会查验的巡逻：只累计连续目击，不走追击、敌对警觉或遭遇战。 */
export interface ScrutinyConfig {
  readonly role: string;
  readonly thresholdMs: number;
  readonly contactTiles: number;
  readonly signal: string;
  readonly safePoint: string;
  readonly label: string;
  readonly notice: string;
  readonly greetings: Readonly<Record<'guard' | 'eunuch', readonly string[]>>;
}

export interface ScrutinySample {
  readonly room: RoomDef;
  readonly origin: MapPoint;
  readonly facing: number;
  readonly vision: { readonly fovDeg: number; readonly rangeTiles: number };
  readonly target: MapPoint;
  readonly deltaMs: number;
}

export function stepScrutiny(ms: number, sample: ScrutinySample, config: ScrutinyConfig): number {
  const { room, origin, facing, vision, target, deltaMs } = sample;
  const dx = target.x - origin.x, dy = target.y - origin.y;
  const distance = Math.hypot(dx, dy) / room.tileSize;
  if (distance > vision.rangeTiles || !isAngleInCone(angleOf(dx, dy), facing, vision.fovDeg)
    || !hasLineOfSight(room, origin, target)) return 0;
  if (distance <= config.contactTiles) return config.thresholdMs;
  return Math.min(config.thresholdMs, ms + Math.max(0, deltaMs));
}

export function parseScrutiny(raw: unknown): ScrutinyConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('scrutiny-patrol: 配置必须是对象');
  const input = raw as Partial<ScrutinyConfig>;
  for (const field of ['role', 'signal', 'safePoint', 'label', 'notice'] as const) {
    if (typeof input[field] !== 'string' || !input[field].trim()) throw new Error(`scrutiny-patrol: ${field} 不能为空`);
  }
  for (const field of ['thresholdMs', 'contactTiles'] as const) {
    if (!Number.isFinite(input[field]) || !(Number(input[field]) > 0)) throw new Error(`scrutiny-patrol: ${field} 必须为正数`);
  }
  for (const kind of ['guard', 'eunuch'] as const) {
    const lines = input.greetings?.[kind];
    if (!Array.isArray(lines) || !lines.length || !lines.every(line => typeof line === 'string' && line.trim())) {
      throw new Error(`scrutiny-patrol: ${kind} 缺少敬语`);
    }
  }
  return input as ScrutinyConfig;
}

/** 宿主负责把纯规则装在已有巡逻上；收到信号后优先交给剧情，未接线时也能退回安全点。 */
export const scrutinyPatrolFeature: ExploreFeature<ScrutinyConfig> = {
  id: 'scrutiny-patrol',
  parseConfig: parseScrutiny,
  create(ctx, config): FeatureRuntime {
    let active = true;
    ctx.stage?.bindScrutiny(config, () => {
      if (!active || !ctx.stage?.isAlive() || ctx.stage.busy()) return;
      if (!ctx.stage.signal(config.signal)) ctx.world.teleport(config.safePoint);
    });
    return {
      destroy: () => { active = false; },
      debug: () => ({ active, thresholdMs: config.thresholdMs, role: config.role }),
    };
  },
};
