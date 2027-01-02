import type { SkillDef } from '../types';
import { emotionsForSkill } from '../../rpg/skills-upgrade';
import { POFU_SKILL_ID } from '../../rpg/heart-map';
import { statusModifierFor, statusSkillSentence } from './statuses';

/**
 * 战斗技能表（v3.1 唯一真值）。
 *
 * 数值口径：`max(1, round(atk × power × 背袭 − 目标防御 × 背袭穿防系数))`，
 * 防御动作最后 ×0.5。第一场没有「解」，所以玩家技能表为空；御膳房遭遇战解锁解离突刺。
 */
export const SKILLS: Readonly<Record<string, SkillDef>> = {
  'chu.counter': {
    id: 'chu.counter', name: '死角反制', kind: 'passive', power: 0.45,
    positional: false, hit: 'single-front',
    desc: '被动：遭到背袭时，若攻击者仍与自己相邻，立即回身反锯。可闪避或防御。',
  },
  'chu.lunge': {
    id: 'chu.lunge', name: '跨步突锯', power: 1,
    positional: false, hit: 'single-front', statusId: 'exposed', statModifier: statusModifierFor('exposed'),
    desc: `攻击正面相邻目标，命中后令其陷入${statusSkillSentence('exposed')}。`,
  },
  'chu.cleave': {
    id: 'chu.cleave', name: '双锯裂斩', power: 1.15,
    positional: false, hit: 'front-arc', cooldown: 1,
    desc: '双臂交错挥锯，重劈前方扇形区域。冷却 1 次行动。',
  },
  'chu.finisher': {
    id: 'chu.finisher', name: '绝命双锯', kind: 'passive', power: 0,
    positional: false, hit: 'all-slots',
    desc: '过载后触发：双锯全功率运转，向全部点位斩落。',
  },
  /** 周全：普通攻击。0 意志，威力低于解离突刺；意志耗尽时的保底攻击。 */
  'player.basic': {
    id: 'player.basic',
    name: '普通攻击',
    power: 0.7,
    positional: true,
    willCost: 0,
    hit: 'single-front',
    desc: '不消耗意志的相邻攻击。威力低于解离突刺。',
  },
  /** 周全：解离突刺。 */
  'player.jielitusi': {
    id: 'player.jielitusi',
    name: '解离突刺',
    power: 1,
    // 升级用情绪标签（真值在 `src/rpg/skills-upgrade.ts`，这里只转发，避免两份表）。
    emotions: emotionsForSkill('player.jielitusi'),
    positional: true,
    willCost: 1,
    backstabMultiplier: 1.5,
    // 非背袭命中后进入落点选择；背袭只扣一半防御、留在原地。
    postHitMove: 'near-target',
    backstabDefensePierce: 0.5,
    hit: 'single-front',
    desc: '攻击相邻目标。非背袭命中后可选择目标附近点位落地；背袭无视目标一半防御。',
  },
  /**
   * 周全：破釜突刺（心图「勇敢 · 瑰宝」解禁）。
   *
   * 机制与解离突刺同路（位置判定 / 背袭穿半防 / 非背袭落点），威力与意志消耗更高。
   * `id` 的真值在 `rpg/heart-map.ts`（心图负责解禁），这里只引用，避免两处写同一个字符串。
   */
  [POFU_SKILL_ID]: {
    id: POFU_SKILL_ID,
    name: '破釜突刺',
    power: 1.25,
    positional: true,
    willCost: 2,
    backstabMultiplier: 1.5,
    postHitMove: 'near-target',
    backstabDefensePierce: 0.5,
    hit: 'single-front',
    desc: '比解离突刺更重，消耗 2 点意志。\n非背袭命中后可选落点；背袭无视目标一半防御。',
  },

  /** 矿工·清除单元。atk 16 → 横扫 10 / 突进 18 / 震地 6。 */
  'miner.sweep': {
    id: 'miner.sweep',
    name: '铁臂横扫',
    power: 0.62,
    positional: false,
    hit: 'front-arc',
    desc: '铁臂横掠正面与侧面；站到它背后就打不到。',
  },
  'miner.thrust': {
    id: 'miner.thrust',
    name: '钻头突进',
    power: 1.12,
    positional: false,
    hit: 'single-front',
    cooldown: 2,
    desc: '只打正面：重击突进，站在侧面或背后会被它打空。',
  },
  'miner.quake': {
    id: 'miner.quake',
    name: '核心脉冲',
    power: 0.4,
    positional: false,
    hit: 'all-slots',
    cooldown: 3,
    desc: '全站位震荡，无法靠走位躲开；用防御减半。',
  },

  /** 御厨·幻影。atk 12 → 横扫 9 / 热油 13 / 震地 4。 */
  'cook.sweep': {
    id: 'cook.sweep',
    name: '菜刀横扫',
    power: 0.75,
    positional: false,
    hit: 'front-arc',
    desc: '菜刀横掠正面与侧面。',
  },
  'cook.oil': {
    id: 'cook.oil',
    name: '热油泼洒',
    power: 1.1,
    positional: false,
    hit: 'single-front',
    cooldown: 2,
    desc: '只打正面；滚油泼在脸上，侧后方安全。',
  },
  'cook.quake': {
    id: 'cook.quake',
    name: '灶台震地',
    power: 0.35,
    positional: false,
    hit: 'all-slots',
    cooldown: 3,
    desc: '整座灶台一颤，全站位都会挨一下。',
  },
  /* ------------------------------------------------------------------ *
   * 厨房其余幻影的招式：**数值与厨子完全一致**，只换名字/文案。
   *
   * 为什么不给它们新的机制：御膳房的平衡是按「横扫 + 单点重击」这套调出来的，
   * 换名不换数就没有新的平衡风险；等真机看下来需要区分再改数值。
   * ------------------------------------------------------------------ */
  'eunuch.sweep': {
    id: 'eunuch.sweep',
    name: '拂尘横扫',
    power: 0.75,
    positional: false,
    hit: 'front-arc',
    desc: '拂尘扫过正面与侧面。',
  },
  'eunuch.oil': {
    id: 'eunuch.oil',
    name: '袖里阴风',
    power: 1.1,
    positional: false,
    hit: 'single-front',
    cooldown: 2,
    desc: '只打正面；侧后方安全。',
  },
  'guard.sweep': {
    id: 'guard.sweep',
    name: '铁臂横扫',
    power: 0.75,
    positional: false,
    hit: 'front-arc',
    desc: '金吾卫的铁臂扫过正面与侧面。',
  },
  'guard.oil': {
    id: 'guard.oil',
    name: '金吾卫冲撞',
    power: 1.1,
    positional: false,
    hit: 'single-front',
    cooldown: 2,
    desc: '只打正面；侧后方安全。',
  },

  /* ------------------------------------------------------------------ *
   * 普通矿工单位（矿工·巡逻单元 / 矿工·守卫单元）
   * ------------------------------------------------------------------ */
  /** 矿工·巡逻单元：给一名友方施加「精准」（暴击点 +8、闪避点 +8），持续到目标的下一回合结束。 */
  'miner.patrol.info': {
    id: 'miner.patrol.info',
    name: '信息优势',
    power: 0,
    positional: false,
    hit: 'single-front',
    cooldown: 2,
    kind: 'buff',
    target: 'ally',
    statusId: 'precision',
    statModifier: statusModifierFor('precision'),
    desc: `令一名友方获得${statusSkillSentence('precision')}。`,
  },
  /** 矿工·巡逻单元：单点攻击，命中后令目标陷入「露馅」（暴击点 −6、闪避点 −6）。 */
  'miner.patrol.scout': {
    id: 'miner.patrol.scout',
    name: '侦查攻击',
    power: 0.8,
    positional: false,
    hit: 'single-front',
    cooldown: 2,
    statusId: 'exposed',
    statModifier: statusModifierFor('exposed'),
    desc: `攻击相邻目标；命中后令目标陷入${statusSkillSentence('exposed')}。`,
  },
  /** 矿工·守卫单元：沉重的近身铁拳。 */
  'miner.guard.fist': {
    id: 'miner.guard.fist',
    name: '铁拳进攻',
    power: 1,
    positional: false,
    hit: 'single-front',
    desc: '沉重的近身铁拳，只打正面相邻的一个点位。',
  },
  /** 矿工·守卫单元：被动（不占行动、不进选招）。判定在 `core/guard-protocol.ts`。 */
  'miner.guard.protocol': {
    id: 'miner.guard.protocol',
    name: '防御协议',
    power: 0,
    positional: false,
    hit: 'single-front',
    kind: 'passive',
    desc: '被动：身边 1 距离的友方被攻击前，30% 概率与其交换位置。',
  },

  /* ------------------------------------------------------------------ *
   * 坤宁宫 · 蒋妃（Boss，2026-12-29）
   * ------------------------------------------------------------------ */
  /**
   * 帝心所钟（被动）：单体攻击/攻击道具指向蒋妃时，周围网格距离 1 内的存活友方按固定
   * 点位顺序（`KUNNING_REDIRECT_PRIORITY`）取第一个代承；全站位 AOE 不转移。
   * 判定在 `core/battle.ts` 的 `resolveDixinRedirect`。
   */
  'jiangfei.dixin': {
    id: 'jiangfei.dixin',
    name: '帝心所钟',
    power: 0,
    positional: false,
    hit: 'single-front',
    kind: 'passive',
    desc: '被动：蒋妃成为单体普攻、技能或攻击道具（如面粉包）的目标时，只要相邻格有存活友方（含召唤出的近卫），就由该友方按固定点位优先次序（相邻中间七点优先、角点后）代替蒋妃承受此次攻击，伤害与暴击都按代承者计算。仅单体攻击触发；全站位/范围攻击不转移；身旁无相邻存活友方时直接打蒋妃。',
  },
  /**
   * 爱妃懿旨（主动召唤，冷却 2 = 间隔 2 次自身行动）：存活敌方（含蒋妃）< 3 且冷却为 0 且有空位时，
   * 交替召唤太监·幻影 / 金吾卫（优先蒋妃相邻中间七点，其次角点，gauge=0）。
   *
   * `kind: 'summon'` 让 AI/执行分支与普通 buff 区分（`core/ai.ts`、`core/battle.ts`）。
   * 冷却说明：施放写 `cooldown + 1 = 3`，之后每次自身行动开始 −1（2、1、0）——
   * 即施放后的第 1、2 次自身行动冷却未好，第 3 次自身行动恢复可用（间隔 2 次自身行动）。
   */
  'jiangfei.yizhi': {
    id: 'jiangfei.yizhi',
    name: '爱妃懿旨',
    power: 0,
    positional: false,
    hit: 'single-front',
    kind: 'summon',
    target: 'self',
    cooldown: 2,
    desc: '场上存活敌方（含蒋妃）少于 3 人且有空位时施放，召唤援军补位（优先蒋妃相邻中间七点，再相邻角点，再其余空位）。种类严格交替：第 1、3、5…次为太监·幻影，第 2、4、6…次为金吾卫。施放后需间隔 2 次自身行动才能再次召唤（之后的第 1、2 次自身行动冷却未好不可召唤，第 3 次自身行动恢复可用）。召唤出的近卫同样参与「帝心所钟」代承。',
  },
  /** 凤袖斥退（主动自卫）：玩家与蒋妃相邻且本动未召唤时低伤害单点自卫；不相邻则端坐等待、永不移动。 */
  'jiangfei.fengxiu': {
    id: 'jiangfei.fengxiu',
    name: '凤袖斥退',
    power: 0.65,
    positional: false,
    hit: 'single-front',
    desc: '以凤袖正面挥击与蒋妃相邻的敌方目标的低伤害自卫（单体、不击退、无冷却）。只要玩家与蒋妃相邻且本动未施放爱妃懿旨（无论场上人数多少，含召唤冷却期间）即可使用；玩家不相邻时端坐不动、不移动。',
  },
};

export function getSkill(id: string): SkillDef | undefined {
  return SKILLS[id];
}

/** 取技能；缺失时给一个只造成 1 点的兜底，避免数据漏项把战斗打崩。 */
export function resolveSkill(id: string): SkillDef {
  return (
    SKILLS[id] ?? {
      id,
      name: '未知招式',
      power: 0,
      positional: false,
      hit: 'single-front',
      desc: '数据缺失（技能表里没有这个 id）。',
    }
  );
}

export const PLAYER_SKILL_BASIC = 'player.basic';
/** 周全的解离突刺 = 「解」。拥有它才算拿到「解」，战斗形态才切匕首（`core/player-form.ts`）。 */
export const PLAYER_SKILL_JIELITUSI = 'player.jielitusi';
/** 心图「勇敢 · 瑰宝」解禁的破釜突刺（不加情绪标签：默认 Lv.1，不参与技能升级）。 */
export const PLAYER_SKILL_POFU = POFU_SKILL_ID;
/**
 * 矿工的全站位招式（核心脉冲）。
 *
 * 第一场教程里「玩家一动，矿工就回手」的两拍（首次移动/首次防御）用它：
 * 11 点位之后玩家能一步走到矿工的近战范围外，普通招式会打空，
 * 但剧本照旧播「哎哟！痛」——所以那两拍强制打成全站位（用户 2026-11-25 要求）。
 */
export const MINER_QUAKE_SKILL = 'miner.quake';
export const MINER_SKILLS = ['miner.sweep', 'miner.thrust', MINER_QUAKE_SKILL] as const;
export const COOK_SKILLS = ['cook.sweep', 'cook.oil', 'cook.quake'] as const;
/** 太监·幻影：数值同厨子，只换名（拂尘横扫 / 袖里阴风）。 */
export const EUNUCH_SKILLS = ['eunuch.sweep', 'eunuch.oil'] as const;
/** 守卫招式：数值同厨子，只换名（铁臂横扫 / 金吾卫冲撞）。 */
export const GUARD_SKILLS = ['guard.sweep', 'guard.oil'] as const;
/** 矿工·巡逻单元：信息优势 / 侦查攻击。 */
export const MINER_PATROL_SKILLS = ['miner.patrol.info', 'miner.patrol.scout'] as const;
/** 矿工·守卫单元：铁拳进攻 + 被动 防御协议。 */
export const MINER_GUARD_SKILLS = ['miner.guard.fist', 'miner.guard.protocol'] as const;

/** 蒋妃（Boss）技能 id 常量（数据层与核心层共用，避免手抄字符串）。 */
export const JIANGFEI_DIXIN_SKILL = 'jiangfei.dixin';
export const JIANGFEI_YIZHI_SKILL = 'jiangfei.yizhi';
export const JIANGFEI_FENGXIU_SKILL = 'jiangfei.fengxiu';
/** 蒋妃技能列表（顺序：被动 → 召唤 → 自卫）。 */
export const JIANGFEI_SKILLS = [
  JIANGFEI_DIXIN_SKILL,
  JIANGFEI_YIZHI_SKILL,
  JIANGFEI_FENGXIU_SKILL,
] as const;
