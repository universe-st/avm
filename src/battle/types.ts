/**
 * 战斗系统的数据契约（v3.3 · 十一点位四三四 / 无转向行动 / 多怪）。
 *
 * 这里是**唯一真值**：纯逻辑层（core/）只依赖本文件，不 import Phaser；
 * 场景只消费 `BattleEvent`，不自己算伤害/顺序/命中。
 *
 * 规则摘要见 `docs/DESIGN-BATTLE.md`：
 * - 11 个点位：四三四三排（上 4 / 中 3 / 下 4）；占据互斥，中心空出后可站；
 * - 判定按**真实网格坐标**算角度（邻点方向相差 60°），不再有 45° 环抽象；
 * - 跑条决定先后（gauge 0..1000），顶部只显示头像行动表，不画量条；
 * - 攻击/技能只打相邻点位；怪物技能可自由瞄准，执行时免费转身；
 * - 怪物不再有单独的转向行动；受击后免费转向攻击来向；
 * - 怪物可以移动到相邻点位并面朝移动方向；意图不上屏，执行时按当前目标重选；
 * - 闪避：有相邻空位时按 1-200/(3x+200) 判定，成功则移动到空位并免伤；
 * - party / enemies 都是数组，按 activeId 找当前行动者（当前 party 只有 1 人）。
 */

export type BattleTeam = 'party' | 'enemy';

/**
 * 11 个点位（四三四）。
 *
 * 原有 7 个名字沿用 v2（减少无意义 diff），新增的是三排两端的 4 个「端」点。
 * 11 个点位语义完全一致：玩家/怪物都能站、都能走；互斥占据，中心空出后可站。
 */
export type SlotId =
  | 'center'
  | 'right'
  | 'upperRight'
  | 'upperLeft'
  | 'left'
  | 'lowerLeft'
  | 'lowerRight'
  | 'upperFarLeft'
  | 'upperFarRight'
  | 'lowerFarLeft'
  | 'lowerFarRight';

/** 相对目标朝向的区域：正面 / 侧面 / 背面（背袭）。 */
export type Zone = 'front' | 'side' | 'back';

/** 8 方向（屏幕坐标；转向/移动后按这个表取贴图）。 */
export type Facing8 =
  | 'up'
  | 'upRight'
  | 'right'
  | 'downRight'
  | 'down'
  | 'downLeft'
  | 'left'
  | 'upLeft';

/** 技能命中范围（v3 语义见 `core/slots.ts` 的 `hitPointsFor`）。 */
export type SkillHit = 'single-front' | 'front-arc' | 'all-slots';

/**
 * 技能类型：`attack` 伤害招（缺省）；`buff` 辅助；`passive` 被动（不占行动、不进选招）；
 * `summon` 召唤（不造成伤害，由怪物 AI 的执行分支处理，如蒋妃「爱妃懿旨」）。
 */
export type SkillKind = 'attack' | 'buff' | 'passive' | 'summon';

/** 战斗状态类型：`buff` 增益 / `debuff` 减益（2026-12-28 邮件 uid=287）。 */
export type BattleStatusKind = 'buff' | 'debuff';

/** 技能目标阵营：`enemy` 敌方（缺省）；`ally` 友方（AI 选，含自己）；`self` 自己。 */
export type SkillTarget = 'enemy' | 'ally' | 'self';

/**
 * 临时属性增减（暴击点 / 闪避点），持续目标自己的 N 次行动。
 *
 * `turns: 1` = 「持续到下回合 / 下回合内」：目标完成下一次自己的行动后到期。
 */
export interface SkillStatModifier {
  readonly critDelta: number;
  readonly dodgeDelta: number;
  readonly turns: number;
}

export interface SkillDef {
  readonly id: string;
  readonly name: string;
  /** 伤害倍率：`max(1, round(atk × power × 背袭 − 防御 × 穿防))`，防御动作再 ×0.5。 */
  readonly power: number;
  /** 是否吃背袭加成（解离突刺 true；怪物 AOE 通常 false）。 */
  readonly positional: boolean;
  /** 背袭倍率；省略按 1.5。 */
  readonly backstabMultiplier?: number;
  /**
   * 命中后的落点选择：
   * - `near-target`：非背袭命中后进入 pendingMove，可选目标相邻的空闲点位。
   * 不再有自动镜像闪现（2026-11-22 删除 `teleport`）。
   */
  readonly postHitMove?: 'near-target';
  /**
   * 背袭时无视目标防御的比例（0..1）；0.5 = 只扣一半防御。
   * 只在 backstab 为 true 时生效；省略按 0。
   */
  readonly backstabDefensePierce?: number;
  /** 命中范围；玩家解离突刺是单一目标，不走这里的锥形集合。 */
  readonly hit: SkillHit;
  /** 使用后需要经过的怪物行动数（0/省略 = 无冷却）。 */
  readonly cooldown?: number;
  /** 技能类型；省略 = `attack`（旧数据不变）。 */
  readonly kind?: SkillKind;
  /** 目标阵营；省略 = `enemy`。 */
  readonly target?: SkillTarget;
  /** 辅助技能或命中后施加的临时属性增减（见 `SkillStatModifier`）。 */
  readonly statModifier?: SkillStatModifier;
  /**
   * 施加的具名状态 id（真值在 `src/battle/data/statuses.ts`）。
   *
   * 有值时 `makeStatus` 用该状态定义的名称/类型/描述/数值；省略时沿用旧的
   * 「技能名当状态名」兜底（当前全部正式技能都带具名状态）。
   */
  readonly statusId?: string;
  /** 发动技能消耗的意志；0/省略 = 0。普通攻击为 0。 */
  readonly willCost?: number;
  /** 给 HUD / 日志看的短描述。 */
  readonly desc: string;
  /**
   * 升级用的情绪标签（`src/rpg/fragments.ts` 的种类 key）。
   *
   * 缺省 = 不可升级（普通攻击）；真值表在 `src/rpg/skills-upgrade.ts` 的 `SKILL_EMOTION_TAGS`，
   * 这里只是给战斗侧/菜单的一份只读视图。
   */
  readonly emotions?: readonly string[];
}

/** 战斗单位的数据来源（不含运行时 gauge）。 */
export interface BattleUnitSetup {
  readonly id: string;
  readonly name: string;
  /** 当前生命；省略 `maxHp` 时同时是最大生命（敌人/旧数据语义不变）。 */
  readonly hp: number;
  /** 最大生命；玩家从 RunState 构建时用当前 HP + 最大 HP。省略 = hp。 */
  readonly maxHp?: number;
  /** 等级（经验 / 图鉴）；省略 1。 */
  readonly level?: number;
  /** 暴击点；省略 0（旧数据/测试不受影响）。 */
  readonly crit?: number;
  /** 意志上限；只对玩家有效；省略 0 = 不启用意志（旧测试/静态预览）。 */
  readonly willMax?: number;
  /** 经验覆盖；省略 = 按 level 算（10 + 10 × level）。 */
  readonly exp?: number;
  readonly atk: number;
  readonly spd: number;
  /** 平减防御；省略 0。 */
  readonly defense?: number;
  /** 闪避点（整数）；省略 0。闪避率 = 1 - 200/(3x+200)。 */
  readonly dodge?: number;
  /** 技能 id（来自 `data/skills.ts`）。 */
  readonly skills: readonly string[];
  /**
   * 技能等级快照（技能 id → 等级）；省略 = 全部 Lv.1（旧数据/测试行为不变）。
   *
   * 只影响**玩家技能**的威力倍率：`power × (1 + 0.1 × (level − 1))`。
   */
  readonly skillLevels?: Readonly<Record<string, number>>;
  /**
   * 小白图鉴用的「类型 id」；省略 = 用 `id`。
   *
   * 动态遭遇里同一类型的怪会有多只（`cook-phantom#1`、`#2`…），图鉴要按**类型**记，
   * 不然打一轮就多出十几条几乎一样的条目。
   */
  readonly codexId?: string;
}

/**
 * 敌人的战斗美术 id。
 *
 * 御膳房四种幻影各有自己的八向静态：御厨/帮厨用 cook 组，
 * 太监用 `KITCHEN_CAST.eunuch`，禁军用 `KITCHEN_CAST.guard`（都在 `ch01.kitchen` 闭包里）。
 * 攻击帧目前只有 cook/miner 两套；其余走 `playStrike` 的程序化回落（斩击弧/前冲），不阻断回合。
 */
export type EnemyArtId =
  | 'miner'
  | 'miner-patrol'
  | 'miner-guard'
  | 'miner.elite-chu'
  | 'cook'
  | 'eunuch'
  | 'guard'
  | 'helper'
  | 'jiangfei';

/** 怪物行为：追击（默认）或站桩（第一场教程战）。 */
export type BattleBehavior = 'chaser' | 'stationary';

/**
 * 战场舞台；场景/背景/返回目标不再靠 battle id 猜。
 *
 * - `palace`：金殿剧情战（矿工舞台图）；
 * - `kitchen`：御膳房遭遇战（传膳廊舞台图）；
 * - `cining`：慈宁宫庭院遭遇战（宫砖庭院舞台图，2026-12-19 C3）；
 * - `kunning`：坤宁宫前庭遭遇战 / 养心殿偏门突围战 / 蒋妃 Boss 战（2026-12-29）。
 */
export type BattleArena = 'palace' | 'kitchen' | 'cining' | 'kunning' | 'yangxin';

export interface BattlePartySetup extends BattleUnitSetup {
  /** 初始点位；不写时第 1 人默认 `left`。 */
  readonly slot?: SlotId;
}

export interface BattleEnemySetup extends BattleUnitSetup {
  readonly art: EnemyArtId;
  /** 初始点位；不写时用 seed 从 `BattleSetup.enemySpawn` 指定的池子里随机。 */
  readonly slot?: SlotId;
  /** 不写默认 `chaser`。 */
  readonly behavior?: BattleBehavior;
}

/**
 * 未写 `slot` 的敌人从哪个池子里随机（seed 决定，见 `core/placement.ts`）。
 *
 * - `'middle-seven'`：**中间七个点位**（四三四去掉四个角，`MIDDLE_SEVEN_SLOTS`）；
 * - `'any'`：全部空点位（11 个）。
 *
 * 只有「没有显式 `slot`」的敌人受影响；剧情脚本写死点位的（金殿 `center` 等）不变。
 */
export type EnemySpawnPool = 'middle-seven' | 'any';

/** 三种普通矿工单位。 */
export type MinerUnitKind = 'clear' | 'patrol' | 'guard';

/**
 * 遭遇战开战时的「梦域幻影 → 矿工」变化记录（只作表现层的原样还原与验收）。
 *
 * 逻辑层的敌人已经在 `createBattle` 之前替换为矿工模板；这里留一份变化前的名字/图鉴/美术，
 * 供战斗场景开场播变形特效、开场卡仍显示原幻影名。
 */
export interface MinerInfiltration {
  readonly enemyId: string;
  readonly kind: MinerUnitKind;
  readonly fromName: string;
  readonly fromCodexId?: string;
  readonly fromArt?: EnemyArtId;
}

export interface BattleSetup {
  readonly id: string;
  readonly title: string;
  readonly arena: BattleArena;
  readonly party: readonly BattlePartySetup[];
  readonly enemies: readonly BattleEnemySetup[];
  /** 遭遇战开战时被蚀变成矿工的敌人（缺省 = 没有变化）。 */
  readonly infiltrations?: readonly MinerInfiltration[];
  /**
   * 未写 `slot` 的敌人从哪个池子里随机。
   *
   * 省略 = `'middle-seven'`（中间七个点位；2026-12-05 邮件 240：
   * 敌人撒到四角会把开局变成「角落罚站」）。剧情写死点位的敌人不受影响。
   */
  readonly enemySpawn?: EnemySpawnPool;
  /** 战斗内可用的道具快照（itemId → 数量）；省略 = 无道具。 */
  readonly items?: Readonly<Record<string, number>>;
  /**
   * 援军队列：场上的怪死亡后再补进来的增援（从舞台边缘入场）。
   *
   * 只有「被怪袭击」的多怪遭遇才用；`enemies.length` 已按场上上限截断，
   * 多出来的 2×N 部分写在这里。场上同时最多 `BATTLE_FIELD_CAP` 只。
   */
  readonly reserve?: readonly BattleEnemySetup[];
  /**
   * 先手回合（偷袭/被偷袭）。
   *
   * - `'party'`：我方**每个单位各行动一次**之后，才回到正常跑条（玩家偷袭）；
   * - `'enemy'`：敌方每个单位各行动一次（被怪偷袭）。
   * 省略 = 正常跑条。
   */
  readonly initiative?: BattleTeam;
  /**
   * 这场战斗是不是「被追击进入」的（2026-12-12 邮件 uid=257）。
   *
   * 判定真值在御膳房场景：被追到（`enemy.caught`）或主动打「!」的怪 →
   * `resolveEngagement().reason === 'chase'` → `true`；「?」态/正面主动攻击 → 省略。
   * 战斗场景只消费：`chase` → 战斗曲用《梁上君子 · 追击》（入口 cue），否则《刺王杀驾》。
   * **不是先手判定**（先手仍是 `initiative`），两件事分开存。
   */
  readonly chase?: boolean;
  /**
   * 剧情脚本：第一场「清除协议」在第 N 次怪物行动后强制战败。
   * 不写 = 正常打到 HP 0。
   */
  readonly script?: {
    readonly protocolAfterEnemyActions: number;
    readonly protocolDamage: number;
    readonly protocolText: string;
  };
  /**
   * 坤宁宫（2026-12-29）：禁止矿工蚀变。
   *
   * 突围战与蒋妃 Boss 战为 true（`applyMinerInfiltration` 原样返回）；普通遭遇不设，
   * 沿用 10% 蚀变。
   */
  readonly noInfiltration?: boolean;
  /** 剧情精英战：援护单位与被动反制不占主敌行动数。 */
  readonly extraction?: {
    readonly eliteId: string;
    readonly actions: number;
    readonly hpPercent: number;
    readonly counterSkillId: string;
    readonly finisherSkillId: string;
  };
  /**
   * 蒋妃 Boss 规则（`battle.ch01.kunning.boss`）。
   *
   * - `bossCodexId`：Boss 的图鉴/来源 id（`jiangfei`）；
   * - `summonSkillId`：召唤技（`jiangfei.yizhi`）；场上存活敌方（含蒋妃）< `summonThreshold`
   *   且冷却为 0 且有空位时施放；
   * - `summonCooldown`：施放后需要间隔的自身行动数（1 = 下一次行动不可再召唤，再下一次可召唤）。
   */
  readonly bossRules?: {
    readonly bossCodexId: 'jiangfei';
    readonly summonSkillId: string;
    readonly summonThreshold: number;
    readonly summonCooldown: number;
  };
  /**
   * 养心殿偏门突围战「重重护驾」规则。
   *
   * - 任一金吾卫被击倒或累计每满 `everyActions` 次金吾卫行动，场上金吾卫 < `cap` 且有
   *   空位就立刻补 1 名（模板 `templateCodexId`）；
   * - 金吾卫累计行动 ≥ `retreatAfterActions`，或 `retreatWhenFull` 且场上同时 `cap` 名
   *   金吾卫且至少已有 1 次增援 → `state.phase='retreat'` 并发出 `retreat` 事件（只发一次）。
   */
  readonly guardReinforce?: {
    readonly templateCodexId: 'guard-cining';
    readonly cap: number;
    readonly everyActions: number;
    readonly retreatAfterActions: number;
    readonly retreatWhenFull: boolean;
  };
  /**
   * 固定掉落（如 Boss 战的 `幸福的凝珠 ×1 + 识能碎屑 ×3`）。
   *
   * 由 `dropsForEncounter / dropsForSetup` 识别；避免 battle/data 反向依赖 `rpg/drops`。
   */
  readonly fixedDrops?: {
    readonly fragmentId: string;
    readonly fragmentCount: number;
    readonly chips: number;
  };
  /**
   * 开场终端卡。
   *
   * `lines`（中间那段介绍）与 `ruleText`（下面的操作说明）都可以留空：
   * 御膳房那张卡按用户要求只留「目标」一行（2026-12-05），空串在 `openBattleIntro` 里不画。
   */
  readonly intro: {
    readonly badge: string;
    readonly title: string;
    readonly target: string;
    readonly lines: readonly string[];
    readonly ruleText: string;
  };
  readonly victory: {
    readonly text: string;
    readonly lines: readonly string[];
  };
  readonly defeat: {
    readonly text: string;
    readonly lines: readonly string[];
  };
}

/** 运行时单位（不可变；每次行动返回新 state）。 */
export interface BattleUnit {
  readonly id: string;
  readonly name: string;
  readonly team: BattleTeam;
  readonly hp: number;
  readonly maxHp: number;
  /** 等级（经验 / 图鉴）。 */
  readonly level: number;
  /** 暴击点。 */
  readonly crit: number;
  /** 当前意志；敌人恒为 0。 */
  readonly will: number;
  /** 意志上限；敌人恒为 0。 */
  readonly willMax: number;
  readonly atk: number;
  readonly spd: number;
  /** 平减防御（≥0）；伤害结算时先减它，再乘防御动作 0.5。 */
  readonly defense: number;
  /** 闪避点（≥0）；闪避率 = 1 - 200/(3x+200)。 */
  readonly dodge: number;
  /** 行动条 0..1000，到达 1000 的单位行动。 */
  readonly gauge: number;
  readonly guarding: boolean;
  /** 所有单位都有点位（11 点位之一）。 */
  readonly slot: SlotId;
  /** 只有怪物有值；玩家表现层按目标/左右决定镜像。 */
  readonly facing: Facing8 | null;
  /** 技能 id → 剩余冷却行动数。 */
  readonly cooldowns: Readonly<Record<string, number>>;
  /** 技能等级（技能 id → 等级）；敌人恒为空。 */
  readonly skillLevels?: Readonly<Record<string, number>>;
  /**
   * 单位自带的技能 id 列表（运行时可选快照）。
   *
   * `createBattle` / 动态召唤 / 突围增援统一写入；AI 选招优先读它，再回退
   * `setup.enemies` / `setup.reserve`，保证不在静态 setup 名单里的动态入场敌人也能正常出招。
   * 可选字段：旧测试手写夹具省略时按回退链解析，不破坏存档/序列化兼容。
   */
  readonly skillIds?: readonly string[];
  /**
   * 自上次真正出手（技能）以来，自己已经行动过几次；移动/空等都算，出手即清零。
   *
   * 只服务站桩怪（`behavior:'stationary'`）的防僵局规则：够不着目标时它允许
   * **守一拍**，但连着没出手就必须放弃守点朝目标走（走一步仍不算出手，所以会连走）。
   * 不写这个计数时，玩家站在站桩怪够不着的点位一直防御 = 战斗永远不推进。
   */
  readonly turnsSinceAttack: number;
  /** 怪物渲染/AI 用。 */
  readonly art?: EnemyArtId;
  readonly behavior?: BattleBehavior;
  /** 小白图鉴的类型 id（默认同 `id`）。 */
  readonly codexId?: string;
  /** 临时属性修正（暴击/闪避点）；缺省 = 无。 */
  readonly statuses?: readonly BattleStatus[];
}

/** 挂在一个单位上的临时属性修正；到期在它完成自己的行动时统一扣。 */
export interface BattleStatus {
  /** 状态 id（具名状态定义 id，如 `precision` / `exposed`）。 */
  readonly id: string;
  readonly skillId: string;
  /** 展示名称（精准 / 露馅），来自状态定义真值。 */
  readonly name: string;
  /** 增益 / 减益。 */
  readonly kind: BattleStatusKind;
  /** 同 id 重复施加是否可叠加（来自状态定义真值；未具名兜底默认 false）。 */
  readonly stackable: boolean;
  /** 效果 + 持续规则 + 叠加规则说明（来自状态定义真值）。 */
  readonly desc: string;
  /** 施加者实例 id。 */
  readonly sourceId: string;
  readonly critDelta: number;
  readonly dodgeDelta: number;
  /** 目标还要完成多少次自己的行动后失效（1 = 到下一回合结束）。 */
  readonly remainingTurns: number;
  /** 施加时所在行动的 seq：同一行动内给自己加的状态，不在这次行动结束时立即扣。 */
  readonly appliedSeq: number;
}

/** 怪物下一行动的锁定意图（玩家回合时展示）。 */
export type EnemyIntent =
  | {
      readonly kind: 'skill';
      readonly skillId: string;
      readonly skillName: string;
      /** 出招时怪物所在点位（意图锁定时）。 */
      readonly origin: SlotId;
      /** 自由选择的瞄准点；执行时转向它。 */
      readonly aim: SlotId;
      readonly facing: Facing8;
      readonly targetId: string;
      readonly targetSlot: SlotId;
      /** 该招式会覆盖的点位（红色高亮）。 */
      readonly hitSlots: readonly SlotId[];
      /** 目标角色当前点位是否在覆盖范围内（HUD 危险提示）。 */
      readonly hitsPlayer: boolean;
      /** 全站位技能：HUD 必须写「全站位」。 */
      readonly aoe: boolean;
      readonly text: string;
    }
  | {
      readonly kind: 'move';
      readonly from: SlotId;
      readonly to: SlotId;
      /** 移动后面朝移动方向。 */
      readonly facing: Facing8;
      readonly targetId: string;
      readonly text: string;
    }
  | {
      /** 辅助技能：给一名友方（或自己）施加暴击/闪避临时增减。 */
      readonly kind: 'buff';
      readonly skillId: string;
      readonly skillName: string;
      readonly sourceId: string;
      readonly targetId: string;
      readonly targetSlot: SlotId;
      readonly critDelta: number;
      readonly dodgeDelta: number;
      readonly turns: number;
      readonly text: string;
    }
  | {
      /** 召唤（蒋妃「爱妃懿旨」）：本动不造成伤害，由执行分支挑选空位并生成单位。 */
      readonly kind: 'summon';
      readonly skillId: string;
      readonly skillName: string;
      readonly text: string;
    };

export type BattleLogTone = 'normal' | 'player' | 'enemy' | 'danger' | 'system';

export interface BattleLogEntry {
  /** 仅在展开的记录中展示。 */
  readonly detail?: boolean;
  /** 第几个行动（同一行动可能有多条记录）。 */
  readonly seq: number;
  readonly text: string;
  readonly tone: BattleLogTone;
}

export type BattlePhase = 'player' | 'enemy' | 'victory' | 'defeat' | 'retreat' | 'extract';
export type ExtractionCause = 'pressure' | 'overload' | 'lethal';

/**
 * 攻击命中后的落点选择（解离突刺的非背袭命中）。
 *
 * `activeId` 仍是玩家、gauge 先不归零；玩家必须用 `post-move` 选一个
 * `slots` 里的点位，或选自己当前点（留在原地）才结束这次行动。
 */
export interface PendingMove {
  readonly actorId: string;
  readonly targetId: string;
  readonly targetSlot: SlotId;
  readonly slots: readonly SlotId[];
}

export interface BattleState {
  readonly encounterId: string;
  readonly title: string;
  readonly seed: number;
  readonly phase: BattlePhase;
  /** 当前该行动的单位；`null` = 上一行动已结算，等待 `startNextTurn`。 */
  readonly activeId: string | null;
  readonly party: readonly BattleUnit[];
  readonly enemies: readonly BattleUnit[];
  /** 每只活着的怪物一条计划意图；执行时重算。 */
  readonly intents: Readonly<Record<string, EnemyIntent>>;
  /** 攻击命中后的落点选择；null = 没有待选落点。 */
  readonly pendingMove: PendingMove | null;
  /** 所有怪物已经行动的次数（清除协议计数；技能/移动都算）。 */
  readonly enemyActions: number;
  /** 已经结算的行动数。 */
  readonly seq: number;
  readonly log: readonly BattleLogEntry[];
  /** 还没入场的增援（按顺序补位）。 */
  readonly reserve: readonly BattleEnemySetup[];
  /** 已经从援军队列入场的数量（判定「死一只补一只」）。 */
  readonly reserveSpawned: number;
  /** 先手回合属于哪一方；null = 正常跑条。 */
  readonly surprise: BattleTeam | null;
  /** 先手回合里已经行动过的单位 id。 */
  readonly surpriseActed: readonly string[];
  /** 战斗开始时背包快照；战斗内只减不增。 */
  readonly items: Readonly<Record<string, number>>;
  /** 本场已经用掉的道具（战斗结束提交给 RunState）。 */
  readonly itemsUsed: Readonly<Record<string, number>>;
  /**
   * 坤宁宫计数器（2026-12-29）。均为可选：`createBattle` 会初始化 0，旧测试手写 state
   * 缺失时核心按 `?? 0` 容错。
   */
  /** 玩家成功完成的行动次数（用于战斗中插话触发）。 */
  readonly playerActions?: number;
  /**
   * 玩家成功执行的**攻击类**行动次数（普通攻击 / 技能 `attack` / 攻击道具 `attack-item`）。
   * 移动 / 防御 / 待机 / 使用回复物品 / 落点选择 `post-move` 均不计入；用于 5-A「首次攻击后触发」。
   */
  readonly playerAttackActions?: number;
  /** 蒋妃「爱妃懿旨」已召唤次数（也决定下一次召唤的种类：偶数次→太监，奇数次→金吾卫）。 */
  readonly bossSummons?: number;
  /** 金吾卫（`guard-cining`）累计完成的行动次数（突围战撤退判定）。 */
  readonly guardActions?: number;
  readonly eliteActions?: number;
  readonly extractionCause?: ExtractionCause;
  /** 突围战通过增援补充的金吾卫数量。 */
  readonly reinforcementsSpawned?: number;
}

/** 玩家可执行的操作。怪物的行动由锁定的意图决定（`enemy-act`）。 */
export type BattleAction =
  | { readonly kind: 'move'; readonly slot: SlotId }
  | { readonly kind: 'attack'; readonly skillId: string; readonly targetId: string }
  | { readonly kind: 'post-move'; readonly slot: SlotId }
  | { readonly kind: 'guard' }
  | { readonly kind: 'wait' }
  | { readonly kind: 'use-item'; readonly itemId: string }
  | { readonly kind: 'attack-item'; readonly itemId: string; readonly targetId: string }
  | {
      readonly kind: 'enemy-act';
      /**
       * 剧本指定招式：跳过 AI 选招，直接打这一招（不看距离/冷却）。
       * 只给教程节拍用（第一场「首次移动/首次防御」回手一拳要保证命中）；
       * 招式必须在该敌人的 `skills` 里，否则回落到正常 AI。
       */
      readonly forceSkillId?: string;
    };

export type BattleEvent =
  | { readonly kind: 'extract'; readonly cause: ExtractionCause; readonly text: string }
  | {
      readonly kind: 'turn-start';
      readonly actorId: string;
      readonly actorName: string;
      readonly team: BattleTeam;
    }
  | {
      readonly kind: 'move';
      readonly actorId: string;
      readonly from: SlotId;
      readonly to: SlotId;
      readonly text: string;
    }
  | {
      readonly kind: 'attack';
      readonly actorId: string;
      readonly targetId: string;
      readonly targetSlot: SlotId;
      readonly skillId: string;
      readonly skillName: string;
      readonly amount: number;
      readonly zone: Zone;
      readonly backstab: boolean;
      readonly targetHp: number;
      readonly from: SlotId;
      /** 目标是否闪避了这次攻击。 */
      readonly dodged?: boolean;
      /** 是否暴击；省略 = 未暴击。 */
      readonly crit?: boolean;
      readonly critMultiplier?: number;
      /** 帝心所钟：原本被指定的蒋妃 id（`targetId/targetSlot` 为实际承伤友方）。 */
      readonly redirectedFrom?: string;
      readonly redirectedTo?: string;
      readonly text: string;
    }
  | {
      readonly kind: 'guard';
      readonly actorId: string;
      readonly text: string;
    }
  | {
      /** 援军从舞台边缘入场的单位（场景负责走进来 + 落地闪一下）。 */
      readonly kind: 'reinforce';
      readonly actorId: string;
      readonly actorName: string;
      readonly slot: SlotId;
      readonly text: string;
    }
  | {
      /** 蒋妃「爱妃懿旨」召唤入场（`actor*` 为施放者蒋妃，`unit*` 为入场单位）。 */
      readonly kind: 'summon';
      readonly actorId: string;
      readonly actorName: string;
      readonly unitId: string;
      readonly unitCodexId: string;
      readonly unitName: string;
      readonly unitArt: EnemyArtId;
      readonly slot: SlotId;
      readonly text: string;
    }
  | {
      /** 突围战成功撤退（不算胜利/战败）；`phase` 已为 `'retreat'`。 */
      readonly kind: 'retreat';
      readonly actorId?: string;
      readonly text: string;
    }
  | {
      /** 免费转身：出招瞄准 / 受击转向；不算行动。 */
      readonly kind: 'enemy-face';
      readonly actorId: string;
      readonly facing: Facing8;
      readonly reason: 'aim' | 'hit';
      readonly text: string;
    }
  | {
      readonly kind: 'enemy-move';
      readonly actorId: string;
      readonly from: SlotId;
      readonly to: SlotId;
      readonly facing: Facing8;
      readonly blocked: boolean;
      readonly text: string;
    }
  | {
      readonly kind: 'enemy-skill';
      readonly actorId: string;
      readonly targetId: string;
      readonly targetSlot: SlotId;
      readonly skillId: string;
      readonly skillName: string;
      readonly from: SlotId;
      readonly aim: SlotId;
      readonly facing: Facing8;
      readonly hitSlots: readonly SlotId[];
      readonly hit: boolean;
      readonly amount: number;
      readonly targetHp: number;
      readonly aoe: boolean;
      /** 剧情战致命伤已锁至 1 HP；amount 始终是实际扣减，不把过量伤害画进血条。 */
      readonly lethalPrevented?: boolean;
      /** 目标是否闪避了这次技能。 */
      readonly dodged?: boolean;
      readonly crit?: boolean;
      readonly critMultiplier?: number;
      readonly text: string;
    }
  | {
      /** 给一个单位施加暴击/闪避临时增减（辅助技能或命中附加）。 */
      readonly kind: 'status-apply';
      readonly actorId: string;
      readonly targetId: string;
      readonly targetTeam: BattleTeam;
      readonly skillId: string;
      readonly skillName: string;
      /** 具名状态（精准 / 露馅）的 id / 名称 / 类型 / 说明，全部来自状态定义真值。 */
      readonly statusId: string;
      readonly statusName: string;
      readonly statusKind: BattleStatusKind;
      readonly statusDesc: string;
      readonly critDelta: number;
      readonly dodgeDelta: number;
      readonly turns: number;
      readonly text: string;
    }
  | {
      /** 防御协议：守卫与被攻击的友方交换位置（之后攻击按守卫结算）。 */
      readonly kind: 'guard-swap';
      readonly guardId: string;
      readonly allyId: string;
      readonly attackerId: string;
      readonly skillId: string;
      readonly guardFrom: SlotId;
      readonly allyFrom: SlotId;
      readonly text: string;
    }
  | {
      readonly kind: 'dodge';
      readonly actorId: string;
      readonly attackerId: string;
      readonly skillId: string;
      readonly from: SlotId;
      readonly to: SlotId;
      readonly aoe: boolean;
      readonly text: string;
    }
  | {
      readonly kind: 'wait';
      readonly actorId: string;
      readonly text: string;
    }
  | {
      readonly kind: 'heal';
      readonly actorId: string;
      readonly itemId: string;
      readonly itemName: string;
      readonly amount: number;
      readonly hp: number;
      readonly text: string;
    }
  | {
      readonly kind: 'item-attack';
      readonly actorId: string;
      readonly itemId: string;
      readonly itemName: string;
      readonly targetId: string;
      readonly targetSlot: SlotId;
      readonly amount: number;
      readonly targetHp: number;
      readonly critDown: number;
      /** 帝心所钟：攻击道具同样可被相邻友方代承。 */
      readonly redirectedFrom?: string;
      readonly redirectedTo?: string;
      readonly text: string;
    }
  | {
      readonly kind: 'protocol';
      readonly amount: number;
      readonly text: string;
    }
  | {
      readonly kind: 'victory';
      readonly text: string;
    }
  | {
      readonly kind: 'defeat';
      readonly cause: 'hp' | 'protocol';
      readonly text: string;
    }
  | {
      readonly kind: 'log';
      readonly text: string;
      readonly tone: BattleLogTone;
    };

export interface BattleActionResult {
  readonly state: BattleState;
  readonly events: readonly BattleEvent[];
}
