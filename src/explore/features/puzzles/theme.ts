/**
 * 探索机关通用配色与程序纹理键（纯数据，不 import Phaser）。
 *
 * 慈宁宫/坤宁宫机关共用这一份调色与纹理键；`cining-puzzles-art.ts`
 * 继续以 `CINING_PUZZLE_COLORS` / `CINING_PUZZLE_TEXTURES` 名字 re-export，保持旧导入不变。
 */

export const PUZZLE_COLORS = {
  // 暖汉白玉 / 青石：与宫苑地砖、白石池沿同一色系，避免冷灰金属感
  stoneDeep: 0x4b4337,
  stoneDark: 0x6d604e,
  stone: 0x998a71,
  stoneLight: 0xbeaf94,
  stoneHigh: 0xdfd1b2,
  stoneMoss: 0x74815d,
  woodDeep: 0x4d1e1b,
  woodDark: 0x6f2a24,
  wood: 0x8f3a30,
  woodLight: 0xb65b45,
  gold: 0xd8b26a,
  goldDeep: 0x8f6b2f,
  bronzeDeep: 0x5f441f,
  bronze: 0xa47c38,
  bronzeLight: 0xe2c17c,
  patina: 0x5d8274,
  waterDeep: 0x2d6873,
  water: 0x4f9aa0,
  waterLight: 0x9ed7d6,
  waterFoam: 0xe6f6f3,
  lotus: 0xe4b6c4,
  shadow: 0x10151a,
} as const;

export const PUZZLE_TEXTURES = {
  gateWoodLeaf: '__avm.cining.c4.gate.wood',
  gateStoneLeaf: '__avm.cining.c4.gate.stone',
  mirror: '__avm.cining.c4.mirror',
  mirrorPetal: '__avm.cining.c4.mirror.petal',
  lock: '__avm.cining.c4.lock',
  key: '__avm.cining.c4.key',
  bell: '__avm.cining.c4.bell',
  echoWindow: '__avm.cining.c4.echo.window',
  echoGlow: '__avm.cining.c4.echo.glow',
  lionBase: '__avm.cining.c4.lion.base',
  boltBar: '__avm.cining.c4.bolt.bar',
  plaque: '__avm.cining.c4.plaque',
} as const;

/**
 * 可选：中性狮座纹理 key（四向同为浅干石槽，不提前把正解画成唯一金边青水深槽）。
 * 不放进 `PUZZLE_TEXTURES`，使用默认石座的机关纹理与行为完全不变。
 */
export const NEUTRAL_LION_BASE_TEXTURE = '__avm.kunning.lion.base.neutral';

export type PuzzleColors = typeof PUZZLE_COLORS;
export type PuzzleTextures = typeof PUZZLE_TEXTURES;
