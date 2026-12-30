/**
 * 最小数据包模板（Phase 4 机器证明用）：一间房 + 一只宝箱 + 一条巡逻 + 一段剧本 + 一个出口。
 *
 * 本文件只放数据（ExploreMapDef），**没有任何场景 / 控制器 / HUD 逻辑**；
 * 由通用 `DataMapScene` 按 `ExploreMapDef` 装配运行。
 *
 * 元数据说明：`checkpoint` / `saveModule` / `bgm` 是闭合联合（CHECKPOINTS / SAVE_MODULES /
 * BGM_TRACKS），模板不新增正式进度项，复用现有值以便通过 `validateExploreMapDef`；
 * `sceneKey` 使用仅预览/模板用的 `SCENE_KEYS.exploreTemplate`。
 */
import { SCENE_KEYS } from '../../app/scene-keys';
import { CH01_KITCHEN_ASSET_KEYS } from '../../assets/keys';
import type { ExploreMapDef } from '../../explore/types';

export const TEMPLATE_MAP_ID = 'template';
export const TEMPLATE_TILE_SIZE = 96;

/** 框定逻辑：12×9 一间房，只有边界墙；P 在左下，宝箱在中上，出口在右上。 */
const TEMPLATE_ASCII = [
  '############',
  '#..........#',
  '#..........#',
  '#..........#',
  '#..........#',
  '#..........#',
  '#..........#',
  '#P.........#',
  '############',
] as const;

/**
 * 命名点位（世界设计像素）。room.origin=(0,0)、tileSize=96，
 * 即 `col*96+48, row*96+48`：notice=[1,1]、chest=[3,2]、exit=[10,1]、exitArrival=[9,2]。
 */
export const TEMPLATE_POINTS = {
  notice: { x: 144, y: 144 },
  chest: { x: 336, y: 240 },
  exit: { x: 1008, y: 144 },
  exitArrival: { x: 912, y: 240 },
} as const;

export const TEMPLATE_CHEST_ID = 'template.chest';

export const TEMPLATE_MAP_DEF: ExploreMapDef = {
  id: TEMPLATE_MAP_ID,
  sceneKey: SCENE_KEYS.exploreTemplate,
  title: '模板地图 · 数据驱动',
  checkpoint: 'kitchen.explore',
  saveModule: 'ch01Kitchen',
  bgm: 'ch01Outdoor',
  tags: ['template'],
  status: 'ready',
  description: '数据驱动模板：一间房 + 一只宝箱 + 一条巡逻 + 一段剧本 + 一个出口。',
  points: TEMPLATE_POINTS,
  room: {
    id: 'template-room',
    title: '模板房间',
    chapter: '模板 · 数据驱动',
    size: [12, 9],
    tileSize: TEMPLATE_TILE_SIZE,
    origin: { x: 0, y: 0 },
    ascii: TEMPLATE_ASCII,
    spawn: { at: [1, 7], facing: 'up' },
    interactables: [],
  },
  garden: {
    tiles: [
      {
        // 占位底图：复用已随 stageRequires 载入的现有贴图（模板不新增素材）。
        key: CH01_KITCHEN_ASSET_KEYS.map.kitchen,
        cols: 12,
        rows: 9,
        tileSize: TEMPLATE_TILE_SIZE,
        origin: { x: 0, y: 0 },
      },
    ],
    overhead: [],
    props: [],
  },
  enemies: {
    patrols: [
      {
        id: 'patrol.template',
        kind: 'phantom',
        path: [[6, 3], [8, 3], [8, 5], [6, 5]],
        speed: 60,
        pauseMs: 400,
        scanDeg: 70,
        vision: { fovDeg: 80, rangeTiles: 3.5 },
        label: '模板巡逻',
      },
    ],
    abilities: [],
  },
  features: [
    {
      id: 'garden',
      feature: 'garden',
      config: { renderer: 'field-garden', fogReveal: true, treeOcclusion: false, ambientFx: false },
    },
    {
      id: 'enemies',
      feature: 'enemies',
      config: { handler: 'field-enemies', defaultRespawnMs: 30000 },
    },
    {
      id: 'chests',
      feature: 'chests',
      config: {
        handler: 'field-chests',
        openRadius: 120,
        store: 'map-state',
        chestIds: [TEMPLATE_CHEST_ID],
        chests: [{ id: TEMPLATE_CHEST_ID, at: [3, 2], chips: 7, label: '模板宝箱' }],
      },
    },
    {
      id: 'story-interact',
      feature: 'story-interact',
      config: {
        points: [
          {
            id: 'notice',
            point: 'notice',
            label: '查看告示',
            script: 'notice',
            radius: 140,
            once: true,
          },
        ],
      },
    },
    {
      id: 'exit-gate',
      feature: 'exit-gate',
      config: {
        actionId: 'exit',
        label: '穿过出口',
        completedStateKey: 'completed',
        point: 'exit',
        radius: 140,
      },
    },
  ],
  state: {
    fields: {
      openingSeen: { type: 'boolean', default: false, label: '开场已播' },
      completed: { type: 'boolean', default: false, label: '出口已激活' },
    },
    maxExplored: 512,
    maxCleared: 16,
    maxChests: 8,
    chestIdPattern: '^template\\.[a-z][a-z0-9-]*$',
  },
  story: {
    scripts: {
      intro: {
        id: 'intro',
        beats: [
          {
            id: 'intro-1',
            line: { text: '模板地图：一间房、一只宝箱、一段巡逻、一段剧本、一个出口。' },
          },
          {
            id: 'intro-2',
            line: { text: '这里的每个元素都来自数据包；场景、控制器与 HUD 没有为它写一行代码。' },
          },
        ],
      },
      notice: {
        id: 'notice',
        beats: [
          {
            id: 'notice-1',
            line: { text: '告示牌上写着：「新地图只写数据包，不写新场景。」' },
          },
        ],
      },
      exit: {
        id: 'exit',
        beats: [
          {
            id: 'exit-1',
            line: { text: '你穿过了出口，传送点把你带到了另一侧。' },
          },
        ],
      },
    },
    triggers: [
      {
        id: 'template-opening',
        once: true,
        priority: 100,
        when: { field: 'openingSeen', eq: false },
        do: [
          { type: 'play-script', script: 'intro' },
          { type: 'set-state', key: 'openingSeen', value: true },
        ],
      },
      {
        id: 'template-exit',
        once: true,
        when: { field: 'completed', eq: true },
        do: [
          { type: 'play-script', script: 'exit' },
          { type: 'teleport', point: 'exitArrival' },
          { type: 'notify', text: '你穿过了出口。' },
        ],
      },
    ],
  },
  guide: {
    stages: [
      {
        id: 'find-exit',
        when: { field: 'completed', eq: false },
        objective: '模板目标：打开宝箱，再找到出口',
        questId: 'template.find-exit',
        questTitle: '模板目标',
        target: { point: 'chest' },
        targetLabel: '宝箱',
      },
      {
        id: 'exit-done',
        when: { field: 'completed', eq: true },
        objective: '模板目标：出口已激活',
        questId: 'template.exit-done',
        questTitle: '模板目标',
        target: { point: 'exit' },
        targetLabel: '出口',
      },
    ],
    fallbackObjective: '模板目标：探索房间',
    completed: { field: 'completed', eq: true },
  },
  assets: {
    bundle: 'explore.template',
    stageRequires: ['core', 'ui', 'ch01.char', 'ch01.portraits', 'ch01.kitchen', 'ch01.stealth'],
  },
  ui: {
    location: '模板地图',
    chapter: '模板 · 数据驱动',
  },
};

export default TEMPLATE_MAP_DEF;
