import type { RoomDef } from '../types';

/**
 * 第一章第二节·御膳房（32×64 单张连续地图）。
 *
 * 碰撞/视线真值按 `docs/DESIGN-KITCHEN-MAP.md` §3 的 ASCII；
 * `#` 挡路挡视线，`o` 矮案台只挡路，`~` 干草/装饰可走。
 * 巡逻路径、躲藏点、触发区都在这里登记，场景只消费。
 */
export const CH01_KITCHEN_ROOM: RoomDef = {
  id: 'ch01.kitchen',
  chapter: 'ch01',
  title: '御膳房',
  size: [32, 64],
  tileSize: 96,
  origin: { x: 0, y: 0 },
  ascii: [
    '################################',
    '################################',
    '################################',
    '################################',
    '###.........##...............###',
    '###.#######.##...#...........###',
    '###.#######.##...#...........###',
    '###.........##...............###',
    '###.oo..oo..##...............###',
    '###.oo..oo..##...............###',
    '###.........##...............###',
    '###.#######.##...............###',
    '###.#######.##...............###',
    '###.........##...............###',
    '######...#####....####...#######',
    '######...#####....####...#######',
    '###..........................###',
    '###.ooooooo..........ooooooo.###',
    '###.ooooooo..........ooooooo.###',
    '###..........................###',
    '#####......................#####',
    '#####......................#####',
    '#####......................#####',
    '###..........................###',
    '#####...#####......#####...#####',
    '#####...#####......#####...#####',
    '###..........................###',
    '###..........................###',
    '######....................######',
    '######....................######',
    '######....................######',
    '######....................######',
    '###.....oooo........oooo.....###',
    '###.....oooo........oooo.....###',
    '######..oooo........oooo..######',
    '######..oooo........oooo..######',
    '######..oooo........oooo..######',
    '######..oooo........oooo..######',
    '###.....oooo........oooo.....###',
    '###.....oooo........oooo.....###',
    '######..oooo........oooo..######',
    '######..oooo........oooo..######',
    '######....................######',
    '######....................######',
    '###.~~~....................#####',
    '###.~~~....................#####',
    '###.~~~....................#####',
    '###.~~~......................###',
    '##############....##############',
    '##############....##############',
    '###..........................###',
    '###.###.................###..###',
    '###.###.................###..###',
    '###.###.................###..###',
    '###..........................###',
    '###...P.............oo.......###',
    '###..........................###',
    '###..........................###',
    '###......ooo.................###',
    '###..........................###',
    '###..........................###',
    '###..........................###',
    '###..........................###',
    '################################',
  ],
  spawn: { at: [6, 55], facing: 'up' },
  sightBlockers: ['#'],
  interactables: [
    { id: 'backdoor', at: [10, 62], radius: 225 },
    { id: 'gate', at: [15, 5], radius: 195 },
    { id: 'stove.west.1', at: [6, 30], radius: 150 },
    { id: 'stove.west.2', at: [6, 36], radius: 150 },
    { id: 'stove.west.3', at: [6, 41], radius: 150 },
    { id: 'stove.east.1', at: [25, 30], radius: 150 },
    { id: 'stove.east.2', at: [25, 36], radius: 150 },
  ],
  patrols: [
    {
      id: 'patrol.west',
      kind: 'phantom',
      label: '御厨',
      path: [[7, 30], [7, 44], [12, 44], [12, 30]],
      speed: 100,
      pauseMs: 1200,
      scanDeg: 120,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      id: 'patrol.east',
      kind: 'phantom',
      label: '御厨',
      path: [[24, 30], [24, 44], [19, 44], [19, 30]],
      speed: 100,
      pauseMs: 1000,
      scanDeg: 120,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      id: 'patrol.pantry',
      kind: 'phantom',
      label: '太监',
      path: [[12, 16], [19, 16], [19, 22], [12, 22]],
      speed: 100,
      pauseMs: 1500,
      scanDeg: 120,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      id: 'cook.tutorial',
      kind: 'phantom',
      label: '御厨',
      path: [[13, 36]],
      speed: 0,
      pauseMs: 60000,
      scanDeg: 120,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      id: 'guard.miner',
      kind: 'guard',
      label: '门卫',
      path: [[17, 8]],
      speed: 0,
      pauseMs: 60000,
      scanDeg: 90,
      vision: { fovDeg: 120, rangeTiles: 5.5 },
    },
    /**
     * 2026-11-29 加密巡逻（用户：「增加巡逻怪的数量和密度」）。
     *
     * 新加的 5 只都落在原来的开阔带里，特意避开：
     * - 出生点 (6,55) 周围 4 格（开局教学对话期间不该被贴脸）；
     * - 第二幕的躲藏路线（门触发 (15,5) → 屏风 (18,6)）与门卫 (17,8)。
     * 路径点与每段直线都由 `test/kitchen-room.test.ts` 的 `validateRoom` 校验可走。
     */
    {
      id: 'patrol.south',
      kind: 'phantom',
      label: '御厨',
      path: [[9, 51], [23, 51], [23, 53], [9, 53]],
      speed: 100,
      pauseMs: 1100,
      scanDeg: 120,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      id: 'patrol.woodshed',
      kind: 'phantom',
      label: '帮厨',
      path: [[20, 56], [26, 56], [26, 60], [20, 60]],
      speed: 100,
      pauseMs: 900,
      scanDeg: 120,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      // 库房站桩：只守库房唯一的门，给「绕后 vs 硬闯」一个选择题。
      id: 'guard.larder',
      kind: 'phantom',
      label: '太监',
      path: [[11, 10]],
      speed: 0,
      pauseMs: 60000,
      scanDeg: 90,
      vision: { fovDeg: 120, rangeTiles: 5 },
    },
    {
      id: 'patrol.pantry2',
      kind: 'phantom',
      label: '太监',
      path: [[11, 17], [20, 17], [20, 19], [11, 19]],
      speed: 100,
      pauseMs: 1300,
      scanDeg: 120,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
    {
      id: 'patrol.pantry3',
      kind: 'phantom',
      label: '帮厨',
      path: [[21, 20], [26, 20], [26, 22], [21, 22]],
      speed: 100,
      pauseMs: 1000,
      scanDeg: 120,
      vision: { fovDeg: 100, rangeTiles: 4.5 },
    },
  ],
  hides: [
    { id: 'hide.hay', at: [5, 45], kind: 'hay', peek: true, enterMs: 250, exitMs: 250, scriptedSearch: true },
    { id: 'hide.cabinet', at: [26, 45], marker: [27, 45], kind: 'cabinet', peek: false, enterMs: 250, exitMs: 500 },
    { id: 'hide.screen', at: [18, 6], kind: 'screen', peek: true, enterMs: 250, exitMs: 250 },
  ],
  triggers: [
    { id: 'gate', rect: [14, 4, 17, 7], once: true, event: 'gate' },
  ],
};

export interface KitchenZone {
  readonly id: string;
  readonly title: string;
  readonly rect: readonly [number, number, number, number];
}

/** 区域标题用；只做标签，不做加载。 */
export const KITCHEN_ZONES: readonly KitchenZone[] = [
  { id: 'woodshed', title: '柴房', rect: [3, 50, 28, 62] },
  { id: 'kitchen', title: '灶房', rect: [3, 25, 28, 48] },
  { id: 'pantry', title: '备膳间', rect: [3, 15, 28, 23] },
  { id: 'larder', title: '库房', rect: [3, 4, 11, 13] },
  { id: 'corridor', title: '传膳廊', rect: [14, 4, 28, 13] },
];

/** 第二幕才出场的门卫；白盒由场景在开门时实例化。 */
export const KITCHEN_GATE_GUARD_ID = 'guard.miner';
