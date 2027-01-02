import { BUNDLES, collectAssets } from '../assets/bundles';
import type { AssetDef, BundleId } from '../assets/types';
import { SCENE_KEYS, isContentSceneKey } from '../app/scene-keys';
import { MODULES } from '../app/modules';
import { CH01_FIRST_BATTLE_ID } from '../battle/data/ch01-first';
import { BATTLE_SANDBOX_MULTI_ID } from '../battle/data/sandbox-multi';
import { CH01_ASSET_KEYS } from '../assets/keys';
import {
  isStageId,
  stageKindOf,
  type BattleStageDef,
  type CgFrame,
  type CgStageDef,
  type SceneStageDef,
  type StageDef,
  type StageKind,
  type StageStatus,
} from './stage-types';

const KIND_ORDER: Readonly<Record<StageKind, number>> = { scene: 0, cg: 1, battle: 2 };

const PROLOGUE_CG_FRAMES: readonly CgFrame[] = [
  {
    key: 'img.prologue.sky',
    caption: '夜空',
    holdMs: 2600,
  },
  {
    key: 'img.prologue.dream',
    caption: '梦的本源',
    holdMs: 2400,
  },
  {
    key: 'img.prologue.disaster',
    caption: '梦坠',
    holdMs: 2400,
  },
  {
    key: 'img.prologue.war',
    caption: '无声的战争',
    holdMs: 2400,
  },
  {
    key: 'img.prologue.school',
    caption: '群英高中',
    holdMs: 2400,
  },
];

/**
 * 舞台目录：所有可以「单独显示」的场景、CG、战斗都在这里登记。
 *
 * - 正常流程仍然走 `enterModule` / `BootScene`，这个目录不会改变游戏本身的流程。
 * - 预览启动器 `launchStage()` 只认这个目录；不在目录里的场景没有 URL 后门。
 * - `stage-catalog` 单测会校验：ID 唯一、bundle 存在、每个内容场景至少有一个入口。
 */
export const STAGE_CATALOG: readonly StageDef[] = [
  {
    id: 'scene.title',
    kind: 'scene',
    sceneKey: SCENE_KEYS.title,
    title: '标题界面',
    status: 'ready',
    requires: ['core', 'title'],
    description: '竖屏标题、设置弹窗、制作名单；不依赖任何存档。',
    tags: ['menu'],
  },
  {
    id: 'scene.prologue',
    kind: 'scene',
    sceneKey: SCENE_KEYS.prologue,
    title: '开幕剧情',
    status: 'ready',
    requires: ['core', 'cutscene.prologue'],
    description: '完整开幕：5 张配图、逐字文案、流星/白闪/震屏/日期卡。',
    tags: ['story'],
  },
  {
    id: 'scene.ch01.open',
    kind: 'scene',
    sceneKey: SCENE_KEYS.ch01Opening,
    title: '第一章开场动画',
    status: 'ready',
    requires: ['core', 'cutscene.ch01opening'],
    description: '竖屏 CG：蝉与窗 → 溶进寝室 → 周全看书 → 郑卿打呼 → 放下书起身；播完进第一章。',
    tags: ['story'],
  },
  {
    id: 'scene.placeholder',
    kind: 'scene',
    sceneKey: SCENE_KEYS.placeholder,
    title: '序章占位页',
    status: 'ready',
    requires: ['ch.00'],
    description: '开幕结束后的落点，用来验证资源门禁与「返回标题」。',
    tags: ['placeholder'],
  },
  {
    id: 'scene.ch01.dorm',
    kind: 'scene',
    sceneKey: SCENE_KEYS.ch01Dorm,
    title: '第一章 · 第一节 寝室',
    status: 'ready',
    requires: [
      'core',
      'ui',
      'ch.01',
      'ch01.portraits',
      'cutscene.ch01phone',
      'cutscene.ch01palace.sfx',
    ],
    description:
      '寝室小地图：移动、碰撞、叫醒郑卿、找手机（播放手机 CG）、小白登场。phase=opening|explore|after|dark|complete|afterYangxin；afterYangxin 从第五节暮色尾声开始，debug=1 显示碰撞。',
    tags: ['ch01', 'map'],
  },
  {
    id: 'scene.ch01.kitchen',
    kind: 'scene',
    sceneKey: SCENE_KEYS.ch01Kitchen,
    title: '第一章 · 第二节 御膳房',
    status: 'ready',
    requires: [
      'core',
      'ui',
      'ch01.portraits',
      'ch01.char',
      'ch01.kitchen',
      'ch01.stealth',
      'ch01.chase',
      'ch01.bgm',
    ],
    description:
      '32×64 单张连续地图：无限射程扇形视野、三层暗幕、10 只巡逻/站桩（发现即追、7.5 格内互相召唤）、'
      + '地图级警觉度（满格 → 短转场后自动送回本次进入点，不再触发对话）、贴墙下蹲潜行、背后偷袭（我方先手）、躲藏、'
      + '门开躲屏风、草堆偷袭老肯，被抓进 battle.ch01.kitchen（2×追击数的动态编制）。'
      + 'phase=intro|explore|gate|hide|haystack|expelled|done|fail；debug=1 显示巡逻/躲藏/触发区；'
      + 'spot=kitchen|backstab|hay|gate 为验收定位；fromCining=1 进入「从慈宁宫返回」通关回传膳门态（落 [15,6] 朝下）。',
    tags: ['ch01', 'map'],
    options: [
      { name: 'phase', description: 'intro / explore / gate / hide / haystack / expelled / done / fail', example: 'explore' },
      { name: 'spot', description: '出生定位：kitchen / backstab / hay / gate / larder', example: 'backstab' },
      { name: 'alert', description: '直接设警觉度 0–100（验 HUD/驱逐）', example: '95' },
      { name: 'fromCining', description: '1 = 从慈宁宫返回后的通关回传膳门态（落 [15,6] 朝下，验满格回到此处）', example: '1' },
      { name: 'chasers', description: '让前 N 只怪直接进入追击（验追击/召唤/编制）', example: '2' },
      { name: 'debug', description: '1 = 画碰撞格/巡逻路径/触发区', example: '1' },
    ],
  },
  {
    id: 'scene.ch01.cining',
    kind: 'scene',
    sceneKey: SCENE_KEYS.ch01Cining,
    title: '第一章 · 皇城首区 慈宁宫',
    status: 'ready',
    requires: [
      'core',
      'ui',
      'ch01.char',
      'ch01.portraits',
      'ch01.kitchen',
      'ch01.stealth',
      'ch01.chase',
      'ch01.outdoor',
      'ch01.bgm',
      'ch01.cining',
    ],
    description:
      '48×72 露天宫苑（96 设计 px 一格）：南夹道南端门洞落点（[24,70]，可交互返回御膳房）、断桥池、西花院/东石院双路、四狮北庭与坤宁宫门前出口。'
      + '白雾三态（未访问乳白 / 走过浅雾 / 当前清楚、墙段整格同源），'
      + '地图面板只透探索过的格。正式流程首次从御膳房传膳门白闪后播放 275 慈宁宫开幕（老麦形象→太监走过→拍背→对话→刺击→变太监），'
      + '播完/跳过后进入原有自由探索；已看过不重播。'
      + 'phase=explore（默认）|opening（可反复看开幕，预览不写盘）；spot 为验收落点；debug=1 画碰撞格。',
    tags: ['ch01', 'cining', 'map'],
    options: [
      {
        name: 'phase',
        description: 'explore（默认自由探索）/ opening（播放 275 慈宁宫开幕，可反复看；不写存档）',
        example: 'opening',
      },
      {
        name: 'spot',
        description: '预览落点：entrance / junction / pool / west / east / court / north / exit / kitchenReturn',
        example: 'pool',
      },
      { name: 'debug', description: '1 = 画碰撞格与机关锚点', example: '1' },
    ],
  },
  {
    id: 'scene.ch01.palace',
    kind: 'scene',
    sceneKey: SCENE_KEYS.ch01Palace,
    title: '第一章 · 梦域金殿',
    status: 'ready',
    requires: [
      'core',
      'ui',
      'ch01.portraits',
      'cutscene.ch01palace',
      'cutscene.ch01palace.walk',
      'cutscene.ch01palace.sfx',
      'ch01.bgm',
    ],
    description:
      '殿上过场：白光吞没、跪于殿前、楚公公喊护驾、梦中郑卿、太监裂皮变矿工，结束进战斗。',
    tags: ['ch01', 'cutscene'],
  },
  {
    id: 'scene.ch01.kunning',
    kind: 'scene',
    sceneKey: SCENE_KEYS.ch01Kunning,
    title: '第一章 · 第四节 坤宁宫',
    status: 'ready',
    requires: [
      'core',
      'ui',
      'ch01.char',
      'ch01.portraits',
      'cutscene.ch01palace',
      'ch01.kitchen',
      'ch01.stealth',
      'ch01.chase',
      'ch01.outdoor',
      'ch01.bgm',
      'ch01.cining',
      'ch01.kunning',
    ],
    description:
      '64×88 坤宁宫宫苑（96 设计 px 一格）：南入口承露夹道、外廓南横街、西南海棠影壁院、西宫墙外巷、'
      + '东南值房后巷、东宫墙外巷、养心殿偏门长夹道、前庭外院与东西回廊、前庭双莲池御桥与四狮引泉、正殿内门。'
      + '六幕剧本：偏门拦问→借太监行头→盘问突围→正殿心防→宫苑线索（西墙闲话 / 东巷废纸）→手谕朱笔引泉图样→'
      + '四狮朝池引水入池→水汇/心防碎/朱门开/蒋妃现身→蒋妃 Boss→背刺化形变蒋妃稳态→以蒋妃身份过养心殿门禁（正式流程进入第五节）。'
      + 'phase=opening|explore|eavesdrop|edict|barrier|gate|fountain|boss|form|done，'
      + 'spot 为验收落点；预览不写存档。',
    tags: ['ch01', 'kunning', 'map'],
    options: [
      {
        name: 'phase',
        description: 'opening（1-A 初抵）/ explore（默认）/ eavesdrop（西宫墙外巷）/ edict（东宫墙外巷）/ barrier（正殿内门心防）/ gate（偏门）/ fountain（四狮引泉池）/ boss（Boss 前，已通四狮）/ form（蒋妃形态）/ done（门禁完成后）',
        example: 'explore',
      },
      {
        name: 'spot',
        description: '预览落点：entrance / southStreet / hydrangea / westAlley / eavesdrop / backLane / edict / yangxin / court / pool / inner / return',
        example: 'pool',
      },
      { name: 'debug', description: '1 = 画碰撞格与机关锚点', example: '1' },
    ],
  },
  {
    id: CH01_FIRST_BATTLE_ID,
    kind: 'battle',
    sceneKey: SCENE_KEYS.battleCh01,
    title: '战斗 · 初次接触（十一点位）',
    status: 'ready',
    requires: ['core', 'ch01.portraits', 'battle.common', 'battle.ch01', 'ch01.bgm'],
    description:
      '第一章剧情战 v3.3：矿工居中、周全默认在左，11 个点位四三四（中心空出后可站）；双方跑条（怪 SPD 20 > 周全 14）。' +
      '怪物没有单独的转向行动；周全没有「解」，攻击禁用、不弹技能窗，只能移动/防御；第 4 次怪物行动执行清除协议必败。' +
      '战场不画意图/名牌/点位圈；phase=opening|mid|victory|defeat（本场 victory 会回退 mid）。',
    tags: ['ch01', 'scripted', 'positions'],
    options: [
      { name: 'seed', description: '确定性种子（默认 1）', example: '7' },
      {
        name: 'phase',
        description: 'opening / mid / victory / defeat',
        example: 'mid',
      },
      {
        name: 'facing',
        description: '预览怪物初始朝向：up/upRight/right/downRight/down/downLeft/left/upLeft',
        example: 'upRight',
      },
    ],
  },
  {
    id: 'battle.ch01.kitchen',
    kind: 'battle',
    sceneKey: SCENE_KEYS.battleCh01,
    title: '战斗 · 御膳房遭遇',
    status: 'ready',
    requires: ['core', 'ch01.portraits', 'battle.common', 'battle.kitchen', 'ch01.chase', 'ch01.bgm'],
    description:
      '有「解」之后的第一场完整战斗：御厨·幻影（中心）+ 帮厨·幻影（右上追击），双怪先选技能再点选目标；' +
      '攻击先弹技能窗；非背袭命中进入落点选择（不再自动闪现），背袭 +50% 且无视一半防御；平减防御；只打相邻点位。' +
      '底部「小白」图鉴可看已命中怪的属性。phase=opening|mid|victory|defeat；facing 可用于验收第一只厨子的朝向。',
    tags: ['ch01', 'encounter', 'positions'],
    options: [
      { name: 'seed', description: '确定性种子（默认 1）', example: '7' },
      { name: 'phase', description: 'opening / mid / victory / defeat', example: 'victory' },
      {
        name: 'facing',
        description: '预览怪物初始朝向：up/upRight/right/downRight/down/downLeft/left/upLeft',
        example: 'left',
      },
      { name: 'enemies', description: '动态编制总只数（4=场上 4；8=场上 4 + 援军 4）', example: '8' },
      { name: 'initiative', description: '先手：party（我方先动）/ enemy（敌方先动）', example: 'enemy' },
      {
        name: 'chase',
        description: '1 = 按「被追击进入」演（战斗曲用《梁上君子 · 追击》），不传 = 普通遭遇战',
        example: '1',
      },
      {
        name: 'infiltrate',
        description: '1 = 强制 100%「梦域幻影 → 矿工」蚀变；0 = 关闭；不传 = 每只独立 10% 等概率三选一（见 docs/DESIGN-BATTLE.md §7.5）',
        example: '1',
      },
    ],
  },
  {
    id: 'battle.ch01.cining',
    kind: 'battle',
    sceneKey: SCENE_KEYS.battleCh01,
    title: '战斗 · 慈宁宫遭遇',
    status: 'ready',
    requires: [
      'core',
      'ch01.portraits',
      'battle.common',
      'battle.kitchen',
      'ch01.chase',
      'ch01.bgm',
      'battle.cining',
    ],
    description:
      '慈宁宫遭遇战：太监·幻影 / 金吾卫两类，追击数×2（场上上限 4，其余援军）。'
      + 'phase=opening|mid|victory|defeat；enemies=4|8 只影响怪数（arena 不变）、'
      + 'kinds=eunuch,guard 指定每个追击来源（2 只同种）的种类并按顺序循环、initiative=party|enemy、'
      + 'chase=1 用追击曲。背刺不入战，主动攻击的先手沿用现有判定。',
    tags: ['ch01', 'encounter', 'cining'],
    options: [
      { name: 'seed', description: '确定性种子（默认 1）', example: '7' },
      {
        name: 'phase',
        description: 'opening / mid / victory / defeat；显式 victory（慈宁宫预览专用）换 Lv6 演示队伍用真实 reducer 演算，打不赢退回重算的 mid；正常流程与其它 phase 不变',
        example: 'mid',
      },
      {
        name: 'facing',
        description: '预览怪物初始朝向：up/upRight/right/downRight/down/downLeft/left/upLeft',
        example: 'left',
      },
      { name: 'enemies', description: '动态编制总只数（4=场上 4；8=场上 4 + 援军 4）', example: '8' },
      {
        name: 'kinds',
        description: '预览编制种类（慈宁宫专用，逗号分隔）：eunuch=太监·幻影 / guard=金吾卫；每个追击来源 2 只同种、按顺序循环，需配合 enemies=4|8 得混合编成',
        example: 'eunuch,guard',
      },
      { name: 'initiative', description: '先手：party（我方先动）/ enemy（敌方先动）', example: 'party' },
      {
        name: 'chase',
        description: '1 = 按「被追击进入」演（战斗曲用《梁上君子 · 追击》），不传 = 普通遭遇战',
        example: '1',
      },
      {
        name: 'infiltrate',
        description: '1 = 强制 100%「梦域幻影 → 矿工」蚀变；0 = 关闭；不传 = 每只独立 10% 等概率三选一（见 docs/DESIGN-BATTLE.md §7.5）',
        example: '1',
      },
    ],
  },
  {
    id: BATTLE_SANDBOX_MULTI_ID,
    kind: 'battle',
    sceneKey: SCENE_KEYS.battleCh01,
    title: '战斗 · 多怪沙盒（十一点位）',
    status: 'ready',
    requires: ['core', 'ch01.portraits', 'battle.common', 'battle.kitchen', 'ch01.bgm'],
    description:
      'DEV 多怪沙盒：厨房舞台、3 只厨系幻影、初始点位随机（同 seed 可复现，不重叠）。' +
      '用来验收追击/堵路、目标切换、落点选择、图鉴、只杀一只不胜利。' +
      'phase=opening|mid；不进正式剧情。',
    tags: ['dev', 'multi', 'positions'],
    options: [
      { name: 'seed', description: '确定性种子（默认 1）', example: '7' },
      { name: 'phase', description: 'opening / mid', example: 'mid' },
    ],
  },
  {
    id: 'battle.ch01.kunning',
    kind: 'battle',
    sceneKey: SCENE_KEYS.battleCh01,
    title: '战斗 · 坤宁宫遭遇',
    status: 'ready',
    requires: [
      'core',
      'ch01.portraits',
      'battle.common',
      'battle.kitchen',
      'ch01.chase',
      'ch01.bgm',
      'ch01.kunning',
      'battle.kunning',
    ],
    description:
      '坤宁宫普通遭遇战：太监·幻影 / 金吾卫两类，追击数×2（场上上限 4，其余援军）；坤宁宫前庭舞台。'
      + 'phase=opening|mid|victory|defeat；enemies=4|8、kinds=eunuch,guard、initiative=party|enemy、chase=1。',
    tags: ['ch01', 'encounter', 'kunning'],
    options: [
      { name: 'seed', description: '确定性种子（默认 1）', example: '7' },
      { name: 'phase', description: 'opening / mid / victory / defeat', example: 'mid' },
      { name: 'enemies', description: '动态编制总只数（4=场上 4；8=场上 4 + 援军 4）', example: '4' },
      { name: 'kinds', description: '预览编制种类（逗号分隔）：eunuch / guard', example: 'eunuch,guard' },
      { name: 'initiative', description: '先手：party / enemy', example: 'party' },
      { name: 'chase', description: '1 = 按「被追击进入」演（《梁上君子 · 追击》）', example: '1' },
    ],
  },
  {
    id: 'battle.ch01.kunning.gate',
    kind: 'battle',
    sceneKey: SCENE_KEYS.battleCh01,
    title: '战斗 · 养心殿偏门突围',
    status: 'ready',
    requires: [
      'core',
      'ch01.portraits',
      'battle.common',
      'battle.kitchen',
      'ch01.chase',
      'ch01.bgm',
      'ch01.kunning',
      'battle.kunning',
    ],
    description:
      '养心殿偏门突围战：金吾卫×2 开局，击倒或每 2 次金吾卫行动立刻增援 1 名（场上上限 4）；'
      + '累计第 2 轮（4 次金吾卫行动）或满 4 且已有增援时触发撤退短对白并自动退出（不判战败、不发奖励）。',
    tags: ['ch01', 'scripted', 'kunning'],
    options: [
      { name: 'seed', description: '确定性种子（默认 1）', example: '7' },
      { name: 'phase', description: 'opening / mid / victory / defeat', example: 'mid' },
      { name: 'facing', description: '预览怪物初始朝向（up/upRight/right/downRight/down/downLeft/left/upLeft）', example: 'left' },
    ],
  },
  {
    id: 'battle.ch01.kunning.boss',
    kind: 'battle',
    sceneKey: SCENE_KEYS.battleCh01,
    title: '战斗 · 坤宁宫 蒋妃',
    status: 'ready',
    requires: [
      'core',
      'ch01.portraits',
      'battle.common',
      'battle.kitchen',
      'ch01.chase',
      'ch01.bgm',
      'ch01.kunning',
      'battle.kunning',
    ],
    description:
      '蒋妃 Boss 战：蒋妃（right 固定端坐、120 HP）+ 金吾卫（center）+ 太监·幻影×2（upperRight/lowerRight）；'
      + '「帝心所钟」周围友方替蒋妃承受单体攻击（AOE 不转移）、「爱妃懿旨」存活敌方<3 时召唤、'
      + '「凤袖斥退」人数≥3 且相邻时 0.65 倍反击；蒋妃 HP 归零立即胜利并掉落幸福凝珠×1+识能碎屑×3；'
      + 'BGM《小皇帝的心事》。',
    tags: ['ch01', 'boss', 'kunning'],
    options: [
      { name: 'seed', description: '确定性种子（默认 1）', example: '7' },
      { name: 'phase', description: 'opening / mid / victory / defeat', example: 'mid' },
      { name: 'facing', description: '预览怪物初始朝向（up/upRight/right/downRight/down/downLeft/left/upLeft）', example: 'left' },
    ],
  },
  {
    id: 'scene.ch01.yangxin', kind: 'scene', sceneKey: SCENE_KEYS.ch01Yangxin,
    title: '第一章 · 第五节 养心殿', status: 'ready', requires: MODULES.ch01Yangxin.requires,
    description: '蒋妃过偏门，穿过前庭寻找郑卿。phase=courtyard 进入玉院，phase=cg 预览现形过场。',
    tags: ['ch01', 'yangxin', 'map'],
    options: [
      { name: 'phase', description: 'opening / explore / courtyard / cg', example: 'courtyard' },
      { name: 'spot', description: 'spawn / peek / eavesdrop / courtyard', example: 'peek' },
    ],
  },
  {
    id: 'battle.ch01.yangxin.chu', kind: 'battle', sceneKey: SCENE_KEYS.battleCh01,
    title: '战斗 · 养心殿 楚公公', status: 'ready', requires: MODULES.battleYangxin.requires,
    description: '丹陛玉院，双锯精英与金吾卫合围。', tags: ['ch01', 'yangxin', 'boss'],
    options: [
      { name: 'phase', description: 'opening / mid / extract', example: 'mid' },
      { name: 'seed', description: '确定性种子', example: '7' },
      { name: 'facing', description: '精英初始朝向', example: 'left' },
    ],
  },
  {
    id: 'cg.ch01.yangxin', kind: 'cg', title: '养心殿 · 现形定格', status: 'ready',
    requires: ['ch01.yangxin'], frames: [{ key: 'img.cg.ch01.yangxin' }],
    description: '减动效定格。完整视频见养心殿场景 phase=cg。', tags: ['ch01', 'yangxin'],
  },
  {
    id: 'cg.prologue.sequence',
    kind: 'cg',
    title: '开幕 CG 连看',
    status: 'ready',
    requires: ['cutscene.prologue'],
    description: '5 张开幕配图按顺序手动翻页；用 frame 参数从任意一张开始。',
    tags: ['prologue'],
    frames: PROLOGUE_CG_FRAMES,
  },
  {
    id: 'cg.prologue.sky',
    kind: 'cg',
    title: 'CG · 深夜天幕',
    status: 'ready',
    requires: ['cutscene.prologue'],
    tags: ['prologue'],
    frames: [PROLOGUE_CG_FRAMES[0]!],
  },
  {
    id: 'cg.prologue.dream',
    kind: 'cg',
    title: 'CG · 梦的本源',
    status: 'ready',
    requires: ['cutscene.prologue'],
    tags: ['prologue'],
    frames: [PROLOGUE_CG_FRAMES[1]!],
  },
  {
    id: 'cg.prologue.disaster',
    kind: 'cg',
    title: 'CG · 梦坠',
    status: 'ready',
    requires: ['cutscene.prologue'],
    tags: ['prologue'],
    frames: [PROLOGUE_CG_FRAMES[2]!],
  },
  {
    id: 'cg.prologue.war',
    kind: 'cg',
    title: 'CG · 无声的战争',
    status: 'ready',
    requires: ['cutscene.prologue'],
    tags: ['prologue'],
    frames: [PROLOGUE_CG_FRAMES[3]!],
  },
  {
    id: 'cg.prologue.school',
    kind: 'cg',
    title: 'CG · 群英高中',
    status: 'ready',
    requires: ['cutscene.prologue'],
    tags: ['prologue'],
    frames: [PROLOGUE_CG_FRAMES[4]!],
  },
  {
    id: 'cg.ch01.phone',
    kind: 'cg',
    title: 'CG · 手机白光',
    status: 'ready',
    requires: ['ch.01'],
    tags: ['ch01', 'cg'],
    frames: [{ key: CH01_ASSET_KEYS.cg.phone, caption: '手机白光', holdMs: 2400 }],
  },
  {
    id: 'cg.ch01.xiaobai',
    kind: 'cg',
    title: 'CG · 小白登场',
    status: 'ready',
    requires: ['ch.01'],
    tags: ['ch01', 'cg'],
    frames: [{ key: CH01_ASSET_KEYS.cg.xiaobai, caption: '小白登场', holdMs: 2400 }],
  },
  {
    id: 'cg.ch01.wake',
    kind: 'cg',
    title: 'CG · 醒来',
    status: 'ready',
    requires: ['ch.01'],
    tags: ['ch01', 'cg'],
    frames: [{ key: CH01_ASSET_KEYS.cg.wake, caption: '醒来', holdMs: 2400 }],
  },
  {
    id: 'cg.ch01.news',
    kind: 'cg',
    title: 'CG · 沉睡症新闻回忆',
    status: 'ready',
    requires: ['ch.01'],
    tags: ['ch01', 'cg'],
    frames: [{ key: CH01_ASSET_KEYS.cg.news, caption: '沉睡症新闻（黑白回忆）', holdMs: 3200 }],
  },
  {
    id: 'battle.sandbox',
    kind: 'battle',
    sceneKey: SCENE_KEYS.battleSandbox,
    title: '战斗舞台 · 契约沙盒',
    status: 'ready',
    requires: ['ui'],
    description:
      '不是战斗玩法：用来验证 seed、参数、返回标题和资源门禁。真实战斗接入后新增 battle.* 条目。',
    tags: ['sandbox', 'contract'],
    options: [
      { name: 'seed', description: '确定性随机种子（默认 1）', example: '7' },
      { name: 'enemies', description: '逗号分隔的敌人 id，最多 12 个', example: 'miner.mask,miner.core' },
      { name: 'turns', description: '沙盒展示的回合上限（1–99）', example: '10' },
    ],
  },
];

function buildStageIndex(stages: readonly StageDef[]): ReadonlyMap<string, StageDef> {
  const index = new Map<string, StageDef>();
  for (const stage of stages) {
    index.set(stage.id, stage);
    for (const alias of stage.aliases ?? []) index.set(alias, stage);
  }
  return index;
}

const STAGE_INDEX = buildStageIndex(STAGE_CATALOG);
const BUNDLE_IDS = new Set<string>(Object.keys(BUNDLES));

/** 按 id 或 alias 查舞台；大小写和首尾空格宽容，其余必须完全匹配。 */
export function findStage(stageId: string): StageDef | undefined {
  return STAGE_INDEX.get(stageId.trim().toLowerCase());
}

/** 供目录/HUD/控制台使用的稳定排序：场景 → CG → 战斗，同类按 id。 */
export function listStages(includePlanned = true): readonly StageDef[] {
  return [...STAGE_CATALOG]
    .filter((stage) => includePlanned || stage.status === 'ready')
    .sort((left, right) => {
      const byKind = KIND_ORDER[left.kind] - KIND_ORDER[right.kind];
      return byKind !== 0 ? byKind : left.id.localeCompare(right.id);
    });
}

export interface StageSummary {
  readonly id: string;
  readonly kind: StageKind;
  readonly title: string;
  readonly status: StageStatus;
  readonly requires: readonly BundleId[];
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly aliases?: readonly string[];
  readonly sceneKey?: string;
  readonly frameCount?: number;
}

export function toStageSummary(stage: StageDef): StageSummary {
  return {
    id: stage.id,
    kind: stage.kind,
    title: stage.title,
    status: stage.status,
    requires: stage.requires,
    ...(stage.description === undefined ? {} : { description: stage.description }),
    ...(stage.tags === undefined ? {} : { tags: stage.tags }),
    ...(stage.aliases === undefined ? {} : { aliases: stage.aliases }),
    ...(stage.kind === 'cg'
      ? { frameCount: stage.frames.length }
      : { sceneKey: stage.sceneKey }),
  };
}

/**
 * 结构校验：ID/别名唯一、类型前缀匹配、bundle 存在、场景 key 在白名单里、
 * CG 帧的纹理真的在 `requires` 的依赖闭包里。
 *
 * 返回空数组表示通过。启动器和单测都用它，避免目录悄悄腐烂。
 */
export function validateStageCatalog(stages: readonly StageDef[] = STAGE_CATALOG): string[] {
  const errors: string[] = [];
  const ids = new Map<string, string>();
  const aliases = new Map<string, string>();

  const addId = (value: string, owner: string, kind: StageKind): void => {
    if (!isStageId(value)) {
      errors.push(`[${owner}] id 不合法：${value}（必须形如 ${kind}.foo.bar）`);
      return;
    }
    if (stageKindOf(value) !== kind) {
      errors.push(`[${owner}] id 前缀与 kind 不一致：${value}（kind=${kind}）`);
    }
    const existing = ids.get(value);
    if (existing !== undefined) {
      errors.push(`[${owner}] id 重复：${value}（已属于 ${existing}）`);
      return;
    }
    const aliasOwner = aliases.get(value);
    if (aliasOwner !== undefined) {
      errors.push(`[${owner}] id 与已有 alias 冲突：${value}（alias 属于 ${aliasOwner}）`);
    }
    ids.set(value, owner);
  };

  for (const stage of stages) {
    addId(stage.id, stage.id, stage.kind);

    if (stage.title.trim().length === 0) errors.push(`[${stage.id}] title 不能为空`);
    if (stage.status !== 'ready' && stage.status !== 'planned') {
      errors.push(`[${stage.id}] status 不合法：${String(stage.status)}`);
    }

    for (const bundleId of stage.requires) {
      if (!BUNDLE_IDS.has(bundleId)) {
        errors.push(`[${stage.id}] 未知 bundle：${bundleId}`);
      }
    }

    const available = new Map<string, AssetDef>();
    const knownRequires = stage.requires.filter((id) => BUNDLE_IDS.has(id));
    for (const asset of collectAssets(knownRequires)) available.set(asset.key, asset);

    if (stage.kind === 'cg') {
      if (stage.frames.length === 0) {
        errors.push(`[${stage.id}] CG 至少需要一帧`);
      }
      for (const frame of stage.frames) {
        const asset = available.get(frame.key);
        if (!asset) {
          errors.push(`[${stage.id}] CG 纹理不在 requires 的资源闭包里：${frame.key}`);
        } else if (asset.kind !== 'image') {
          errors.push(`[${stage.id}] CG 纹理不是 image：${frame.key}（${asset.kind}）`);
        }
      }
    } else if (!isContentSceneKey(stage.sceneKey)) {
      errors.push(
        `[${stage.id}] sceneKey 未登记为内容场景：${stage.sceneKey}（见 src/app/scene-keys.ts）`,
      );
    }

    for (const alias of stage.aliases ?? []) {
      if (!isStageId(alias)) {
        errors.push(`[${stage.id}] alias 不合法：${alias}（必须形如 ${stage.kind}.foo.bar）`);
        continue;
      }
      if (stageKindOf(alias) !== stage.kind) {
        errors.push(`[${stage.id}] alias 前缀与 kind 不一致：${alias}（kind=${stage.kind}）`);
      }
      if (alias === stage.id) {
        errors.push(`[${stage.id}] alias 不能与 id 相同`);
        continue;
      }
      const idOwner = ids.get(alias);
      if (idOwner !== undefined) {
        errors.push(`[${stage.id}] alias 与已有 id 冲突：${alias}（id 属于 ${idOwner}）`);
        continue;
      }
      const aliasOwner = aliases.get(alias);
      if (aliasOwner !== undefined) {
        errors.push(`[${stage.id}] alias 重复：${alias}（已属于 ${aliasOwner}）`);
        continue;
      }
      aliases.set(alias, stage.id);
    }
  }

  return errors;
}

/** 供控制台展示：当前目录的简要统计。 */
export function stageCatalogStats(): { readonly total: number; readonly byKind: Record<StageKind, number> } {
  const byKind: Record<StageKind, number> = { scene: 0, cg: 0, battle: 0 };
  for (const stage of STAGE_CATALOG) byKind[stage.kind] += 1;
  return { total: STAGE_CATALOG.length, byKind };
}

export type { BattleStageDef, CgStageDef, SceneStageDef };
