import type { EnemyAbilityKind, EnemyFieldDef } from '../../types';

/** 通用敌人能力的解析结果（地图 EnemyFieldDef.abilities 或显式 options 均可开启）。 */
export interface FieldEnemyCapabilityFlags {
  readonly disguise: boolean;
  readonly respawn: boolean;
  readonly yield: boolean;
  readonly storyGuards: boolean;
  readonly flowerIdentity: boolean;
  readonly keyCarrier: boolean;
  readonly echo: boolean;
}

const ABILITY_KEYS: Readonly<Record<EnemyAbilityKind, keyof FieldEnemyCapabilityFlags | null>> = {
  disguise: 'disguise',
  respawn: 'respawn',
  yield: 'yield',
  'story-guards': 'storyGuards',
  'flower-identity': 'flowerIdentity',
  'key-carrier': 'keyCarrier',
  echo: 'echo',
};

export function enemyAbilityFlags(field: EnemyFieldDef | undefined): FieldEnemyCapabilityFlags {
  const flags = {
    disguise: false,
    respawn: false,
    yield: false,
    storyGuards: false,
    flowerIdentity: false,
    keyCarrier: false,
    echo: false,
  };
  const abilities = field?.abilities ?? [];
  for (const ability of abilities) {
    if (!ability || typeof ability.kind !== 'string') continue;
    const key = ABILITY_KEYS[ability.kind];
    if (key) flags[key] = true;
  }
  return flags;
}

/** 明确传入的能力配置优先；未传时回落 `EnemyFieldDef.abilities` 开关。 */
export function resolveEnemyCapabilities(
  field: EnemyFieldDef | undefined,
  explicit: {
    readonly disguise?: unknown;
    readonly respawn?: unknown;
    readonly yield?: unknown;
    readonly storyGuards?: unknown;
    readonly flowerIdentity?: unknown;
    readonly keyCarrier?: unknown;
    readonly echo?: unknown;
  },
): FieldEnemyCapabilityFlags {
  const flags = enemyAbilityFlags(field);
  return {
    disguise: flags.disguise || explicit.disguise !== undefined,
    respawn: flags.respawn || explicit.respawn !== undefined,
    yield: flags.yield || explicit.yield !== undefined,
    storyGuards: flags.storyGuards || explicit.storyGuards !== undefined,
    flowerIdentity: flags.flowerIdentity || explicit.flowerIdentity !== undefined,
    keyCarrier: flags.keyCarrier || explicit.keyCarrier !== undefined,
    echo: flags.echo || explicit.echo !== undefined,
  };
}
