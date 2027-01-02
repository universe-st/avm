/**
 * 第一章资源 key 的分层唯一真值。
 *
 * 约定（与 `docs/RENDER-LAYERS.md` 一致）：
 * - `map.*`：地图/房间背景与地标
 * - `char.*`：角色静态图与行走 sheet
 * - `cg.*`：全屏剧情 CG
 * - `battle.*`：战斗背景（场景背景，不是 CG）
 *
 * 2026-11-21 战斗系统 v2（六站位跑条制）新增 `BATTLE_ASSET_KEYS` / `BATTLE_*_ART`：
 * 战斗专用美术与音效集中在文件末尾，别在场景里手写 key。
 * - `audio.*`：BGM / SFX
 * - UI 资源继续用 `img.ui.*`
 */
import type { EnemyArtId, Facing8 } from '../battle/types';
import type { Facing } from '../map/types';

export const UI_CLICK_KEY = 'audio.sfx.click';
/** 「攻击 → 偷袭」切换提示音（core bundle，2026-12-20）。 */
export const UI_OPPORTUNITY_KEY = 'audio.sfx.opportunity';
/**
 * 成功确认音（core bundle）：技能升级 / 心图点亮 / 存档成功共用命名确认那条玻璃质短音。
 * 2026-12-25 前这三处成功分支走 `action('custom')`，连默认点击音都被吃掉、完全没有反馈。
 */
export const UI_CONFIRM_KEY = 'audio.sfx.ch01_naming_confirm';

/**
 * 全局逐字提示音（core bundle）。
 *
 * `genericA/B` 给没有专属声线的配角轮换；其余四个 key 是主角团/旁白的专属声线。
 * 生成脚本：`tools/make-type-blips.py`。
 */
export const TYPE_BLIP_KEYS = {
  genericA: 'audio.sfx.type1',
  genericB: 'audio.sfx.type2',
  genericC: 'audio.sfx.type3',
  narrator: 'audio.sfx.voice_narrator',
  zhou: 'audio.sfx.voice_zhou',
  zheng: 'audio.sfx.voice_zheng',
  xiaobai: 'audio.sfx.voice_xiaobai',
} as const;

/**
 * 对话半身立绘（720×900 RGBA、透明底）的**全局唯一 key 表**。
 *
 * 2026-11-24 起立绘不再只属于金殿：寝室/御膳房/战斗的对话面板也要挂人物贴图。
 * 所以 key 从 `img.char.palace.*` 提到 `img.char.portrait.*`，按「角色」而不是「场景」命名，
 * 场景只决定**哪几张进哪个 bundle**（见 `src/assets/bundles.ts`）：
 * - `ch01.portraits`：周全 / 小白 / 矿工（三个内容场景 + 两场战斗共用）
 * - `ch01.kitchen`：老麦 / 老肯（只在御膳房出现）
 * - `cutscene.ch01palace`：郑卿 / 楚公公 / 侍卫 / 周全慌张（只在金殿过场出现）
 *
 * 对位规则是 `src/story/portraits.ts` 的 `SPEAKER_PORTRAITS` + `reducePortraitForLine()`，
 * 场景里不许再手写「谁说话挂哪张脸」。
 */
export const PORTRAIT_ASSET_KEYS = {
  /** 周全常态（平常）：不带情绪时的默认脸。 */
  zhou: 'img.char.portrait.zhou',
  /** 周全 · 皱眉（2026-11-24 的初版立绘，现在降为「不悦/吐槽」差分）。 */
  zhouFrown: 'img.char.portrait.zhou_frown',
  zhouShocked: 'img.char.portrait.zhou_shocked',
  zhouHappy: 'img.char.portrait.zhou_happy',
  zhouAwkward: 'img.char.portrait.zhou_awkward',
  /** 小白（娃娃脸光团 + 兜帽 + 羽翼 + 胸口蓝核）：名字会变，按 role/名字统一归到这张。 */
  xiaobai: 'img.char.portrait.xiaobai',
  /**
   * 小白 · 思索/运算中（2026-11-27，t60）：命名段「小白……」到「……处于可容忍阈值内」
   * 这几句用；眉心轻蹙、眼神偏上、脸侧有两道冷白数据光纹。构图/比例与常态一致，切换走原地 soft。
   */
  xiaobaiThinking: 'img.char.portrait.xiaobai_thinking',
  scrutiny: 'img.char.portrait.scrutiny',
  /** 矿工（铁皮骨架）：金殿「清除协议」与战斗「侍卫机器人」共用。 */
  miner: 'img.char.portrait.miner',
  /** 郑卿常态（平常/端着）：现有那张淡淡的得意脸。 */
  zheng: 'img.char.portrait.zheng',
  zhengShocked: 'img.char.portrait.zheng_shocked',
  zhengHappy: 'img.char.portrait.zheng_happy',
  zhengAwkward: 'img.char.portrait.zheng_awkward',
  /**
   * 郑卿 · 睡着（2026-12-03 邮件 uid=233）：寝室校服睡颜，闭眼、头略歪、嘴微张、嘴角带一点笑，
   * 被子盖到胸口。用在他梦话「……呼噜噜……朕……好香……呼噜噜……」那一句。
   * 720×900 RGBA 透明底（由 Seedream 5.5 原生 Alpha 生成，见 `docs/ASSET-CREDITS.md` §11.22）。
   */
  zhengSleeping: 'img.char.portrait.zheng_sleeping',
  chu: 'img.char.portrait.chu',
  shiwei: 'img.char.portrait.shiwei',
  /** 周全被太监按跪、脸被迫上仰的慌张特写（金殿专用）。 */
  zhouPanic: 'img.char.portrait.zhou_panic',
  /** 老麦：三尖铃铛小丑帽 + 扑克大王式小丑脸 + 暗红金线锦袍。 */
  laomai: 'img.char.portrait.laomai',
  /** 老肯：圆黑框老花镜 + 国字脸 + 白山羊胡 + 黛青长袍深灰外褂。 */
  laoken: 'img.char.portrait.laoken',
  /**
   * 慈宁宫太监专属半身立绘（2026-12-21 用户要求「太监立绘请重新生成」；不再复用金殿侍卫图）：
   * 青白瘦脸、黑色圆顶内侍帽（银顶珠 + 两侧垂带）、深蓝圆领袍，720×900 RGBA 原生透明底
   * （`assets/img/character/ch01/portrait_eunuch.png`，Seedream 5.5 原生 Alpha，见
   * `docs/ASSET-CREDITS.md` §46）。登记进 `ch01.portraits`，不加载整包 `cutscene.ch01palace`。
   */
  eunuch: 'img.char.portrait.eunuch',
  /**
   * 坤宁宫 · 蒋妃半身立绘（2026-12-29）：明制贵妃宫装（朱红/金线/发钗步摇/海棠袖口），
   * 720×900 RGBA 原生透明底（Seedream 5.5）。同时给「蒋妃」与「周全（蒋妃形态）」复用。
   * 登记进 `ch01.portraits`。
   */
  jiangfei: 'img.char.portrait.jiangfei',
  /** 蒋妃情绪差分（2026-12-30 UX 修复：以原立绘为参考 Seedream 5.5 原生 Alpha，bbox 对齐原立绘）。 */
  jiangfeiFrown: 'img.char.portrait.jiangfei_frown',
  jiangfeiShocked: 'img.char.portrait.jiangfei_shocked',
  jiangfeiAwkward: 'img.char.portrait.jiangfei_awkward',
  jiangfeiHappy: 'img.char.portrait.jiangfei_happy',
} as const;

/**
 * 角色 / 物品菜单（RPG menu）的 UI 资源 key。
 *
 * 头像 256×256、道具图标 256×256，都是透明 PNG；UI 只认这里的 key。
 * 2026-12-01 由游戏素材大师生成（image jobs imx3v034… / imx3vh523…）。
 */
export const RPG_UI_ASSET_KEYS = {
  sfx: {
    itemUse: 'audio.sfx.item_use',
  },
  profile: { zhouQuan: 'img.ui.profile.zhou_quan' },
  avatar: {
    zhouQuan: 'img.char.avatar.zhou_quan',
  },
  item: {
    phone: 'img.item.phone',
    spicy: 'img.item.spicy',
    nuggets: 'img.item.nuggets',
    cola: 'img.item.cola',
    bun: 'img.item.bun',
    flour: 'img.item.flour',
    bag: 'img.item.bag',
  },
  itemTile: {
    phone: 'img.item.tile.phone',
    spicy: 'img.item.tile.spicy',
    nuggets: 'img.item.tile.nuggets',
    cola: 'img.item.tile.cola',
    bun: 'img.item.tile.bun',
    flour: 'img.item.tile.flour',
  },
} as const;

/**
 * 线性图标集（2026-12-12，程序绘制 `tools/make-avm-icons.py`）。
 *
 * 96×96 RGBA、纯白 #F2EFE6 线条/图形、透明底、四周留 8px、线宽 6–8px、圆头端点与转角；
 * 运行时按状态 `setTint` 染色（建议 LINEAR 采样，UI 里按 26–40 设计 px 显示）。
 * 全部登记在 `core` bundle（常驻），key 统一 `img.ui.icon.<name>`。
 */
export const UI_ICON_KEYS = {
  thrust: 'img.ui.icon.thrust',
  life: 'img.ui.icon.life',
  speed: 'img.ui.icon.speed',
  dodge: 'img.ui.icon.dodge',
  crit: 'img.ui.icon.crit',
  will: 'img.ui.icon.will',
  buff: 'img.ui.icon.buff',
  // 菜单
  /** 存档（软盘）。 */
  save: 'img.ui.icon.save',
  /** 读档（打开的文件夹 + 上箭头）。 */
  load: 'img.ui.icon.load',
  /** 设置（齿轮）。 */
  settings: 'img.ui.icon.settings',
  /** 音量（喇叭 + 声波）。 */
  volume: 'img.ui.icon.volume',
  /** 制作人员（卷轴）。 */
  credits: 'img.ui.icon.credits',
  /** 返回（左箭头）。 */
  back: 'img.ui.icon.back',
  // 探索
  /** 交互（伸直食指的手）。 */
  interact: 'img.ui.icon.interact',
  /** 背刺（斜向下的匕首）。 */
  backstab: 'img.ui.icon.backstab',
  /** 潜行（两枚脚印）。 */
  sneak: 'img.ui.icon.sneak',
  /** 地图（三折地图）。 */
  map: 'img.ui.icon.map',
  // 战斗
  /** 攻击（交叉双剑）。 */
  attack: 'img.ui.icon.attack',
  /** 移动（四向箭头）。 */
  move: 'img.ui.icon.move',
  /** 防御（盾）。 */
  guard: 'img.ui.icon.guard',
  /** 物品（药水瓶）。 */
  item: 'img.ui.icon.item',
  /** 待机（沙漏）。 */
  wait: 'img.ui.icon.wait',
} as const;

/**
 * 卡片插画（2026-12-12，Seedream 5.5 原生 Alpha；见 `docs/ASSET-CREDITS.md`）。
 *
 * 720×360（2:1）WebP 带 alpha，主体压在中央 60%、四周羽化透明、无文字。
 * 全部登记在 `core` bundle（常驻）。
 */
export const UI_CARD_KEYS = {
  /** 「被发现了」：火把扫过宫墙走廊，僵住的背影与一双警觉的眼睛（暗红 + 墨黑）。 */
  kitchenFail: 'img.ui.card.kitchenFail',
  /** 「养心殿待续」：晨光里的宫门剪影，提着食盒走向宫门的背影（鎏金 + 墨黑）。 */
  kitchenEnd: 'img.ui.card.kitchenEnd',
} as const;

/** 御膳房失败分镜随 ch01.kitchen 加载，预览仍用常驻通用图。 */
export const KITCHEN_FAILURE_KEYS = {
  gate: 'img.ui.card.fail.gate',
  ahead: 'img.ui.card.fail.ahead',
  cabinet: 'img.ui.card.fail.cabinet',
  hay: 'img.ui.card.fail.hay',
  disguise: 'img.ui.card.fail.disguise',
  missed: 'img.ui.card.fail.missed',
  oldKen: 'img.ui.card.fail.oldKen',
  oldMai: 'img.ui.card.fail.oldMai',
  cook: 'img.ui.card.fail.cook',
  helper: 'img.ui.card.fail.helper',
  eunuch: 'img.ui.card.fail.eunuch',
  guard: 'img.ui.card.fail.guard',
} as const;

/** 存档列表共用的地图局部，标题也可用，无需加载章节。 */
export const SAVE_THUMB_KEYS = {
  ch01Dorm: 'img.ui.save.dorm',
  ch01Kitchen: 'img.ui.save.kitchen',
  ch01Cining: 'img.ui.save.cining',
  ch01Kunning: 'img.ui.save.kunning',
  ch01Yangxin: 'img.ui.save.yangxin',
} as const;

/**
 * 养成系统「心图」UI 素材（2026-12-16，Seedream 5.5 原生 Alpha；
 * 后处理 `tools/make-heart-art.py`，生成记录见 `docs/ASSET-CREDITS.md`）。
 *
 * 全部登记在 `core` bundle（常驻）：桌面 256×256 RGBA 透明 PNG + 一张 1232×1120 WebP 星盘背景。
 * 图标是纯白 + 暖金线稿，不需要 `setTint`；按显示尺寸 LINEAR 采样
 * （核心 ~104、品格徽记 ~48、碎片宝石 ~36、技能图标 ~44 设计 px）。
 */
export const GROWTH_UI_ASSET_KEYS = {
  heartSky: 'img.ui.heart.sky',
  heartCore: 'img.ui.heart.core',
  fragmentGem: 'img.ui.fragment.gem',
  pofu: 'img.ui.icon.pofu',
  virtue: {
    kind: 'img.ui.heart.virtue.kind',
    brave: 'img.ui.heart.virtue.brave',
    loyal: 'img.ui.heart.virtue.loyal',
    humble: 'img.ui.heart.virtue.humble',
    reason: 'img.ui.heart.virtue.reason',
    diligent: 'img.ui.heart.virtue.diligent',
    temper: 'img.ui.heart.virtue.temper',
  },
} as const;

/** 梦域金殿（第一章殿上过场）的资源 key。 */
export const PALACE_ASSET_KEYS = {
  map: {
    hall: 'img.map.palace.hall',
  },
  characters: {
    zhouKneelUp: 'img.char.palace.zhou_kneel_up',
    zhouKneelDown: 'img.char.palace.zhou_kneel_down',
    eunuch: 'img.char.palace.eunuch_down',
    eunuchCrack: 'img.char.palace.eunuch_crack',
    miner: 'img.char.palace.miner',
    zhengDown: 'img.char.palace.zheng_emperor_down',
    zhengUp: 'img.char.palace.zheng_emperor_up',
    zhengLeft: 'img.char.palace.zheng_emperor_left',
    zhengRight: 'img.char.palace.zheng_emperor_right',
    chuDown: 'img.char.palace.chu_gonggong_down',
    chuUp: 'img.char.palace.chu_gonggong_up',
    chuLeft: 'img.char.palace.chu_gonggong_left',
    chuRight: 'img.char.palace.chu_gonggong_right',
    chuKneel: 'img.char.palace.chu_gonggong_kneel',
    portraitZheng: PORTRAIT_ASSET_KEYS.zheng,
    portraitChu: PORTRAIT_ASSET_KEYS.chu,
    /**
     * 小白：白色小精灵（娃娃脸光团 + 兜帽 + 羽翼 + 胸口蓝核）半身立绘。
     *
     * 720×900 RGBA、透明底，和 `portrait_zheng` / `portrait_chu` 同一套画风与构图
     * （`portraitMetrics()` 按 720:900 定显示尺寸，换图不用改代码）。
     * 用在金殿「心防出现剧烈震荡」与收尾「建议：躲避攻击，保留体力。」两句。
     */
    portraitXiaobai: PORTRAIT_ASSET_KEYS.xiaobai,
    /**
     * 周全被太监按跪在地上、脸被迫上仰时的慌张头部特写（720×900 RGBA、透明底）。
     *
     * 台词「（……你不是罪该万死吗，饶什么命啊？）」到「疯了吧你？！……」共用这张，
     * 震屏前 `portraitHide`。**不要**拿 200×420 的角色贴图放大充数（会糊）。
     */
    portraitZhouPanic: PORTRAIT_ASSET_KEYS.zhouPanic,
    /**
     * 殿前侍卫应命「是！」的半身立绘（720×900 RGBA、透明底）。
     *
     * 就是画面上那两个蓝袍壮汉（`eunuch_down` 那张 200×420 精灵，后文裂皮的「太监」同一对），
     * 以精灵图为身份基准生成，画风照 `portrait_zheng` / `portrait_chu`。
     * 只在「郑卿喝令拖出午门 → 侍卫：是！」这一拍出场，说完立刻 `portraitHide`。
     */
    portraitShiwei: PORTRAIT_ASSET_KEYS.shiwei,
    /**
     * 矿工（裂皮后的铁皮骨架）半身立绘（720×900 RGBA、透明底）。
     *
     * 以 `miner.png` 精灵图为身份基准生成：圆盔头、猩红怒目、蓝色关节环/核心、带锈深灰铁皮。
     * 台词「入侵单元确认！执行矿场清除协议！」按 `PALACE_SPEAKER_PORTRAIT` 自动上脸（左侧）。
     * 2026-11-18 前它没有立绘、开口留空；补图后与侍卫同一套对位管线。
     */
    portraitMiner: PORTRAIT_ASSET_KEYS.miner,
  },
  sfx: {
    ambience: 'audio.sfx.palace.ambience',
    step: 'audio.sfx.palace.step',
    kneel: 'audio.sfx.palace.kneel',
    crack: 'audio.sfx.palace.crack',
    servo: 'audio.sfx.palace.servo',
    stamp: 'audio.sfx.palace.stamp',
    led: 'audio.sfx.palace.led',
    rumble: 'audio.sfx.palace.rumble',
    whoosh: 'audio.sfx.palace.whoosh',
    heartbeat: 'audio.sfx.palace.heartbeat',
    knock: 'audio.sfx.palace.knock',
    cloth: 'audio.sfx.palace.cloth',
    blade: 'audio.sfx.palace.blade',
    gasp: 'audio.sfx.palace.gasp',
  },
  walk: {
    zheng_down: 'img.char.palace.walk.zheng_down',
    zheng_up: 'img.char.palace.walk.zheng_up',
    zheng_left: 'img.char.palace.walk.zheng_left',
    zheng_right: 'img.char.palace.walk.zheng_right',
    zheng_down_left: 'img.char.palace.walk.zheng_down_left',
    zheng_down_right: 'img.char.palace.walk.zheng_down_right',
    zheng_up_left: 'img.char.palace.walk.zheng_up_left',
    zheng_up_right: 'img.char.palace.walk.zheng_up_right',
    chu_down: 'img.char.palace.walk.chu_down',
    chu_up: 'img.char.palace.walk.chu_up',
    chu_left: 'img.char.palace.walk.chu_left',
    chu_right: 'img.char.palace.walk.chu_right',
    chu_down_left: 'img.char.palace.walk.chu_down_left',
    chu_down_right: 'img.char.palace.walk.chu_down_right',
    chu_up_left: 'img.char.palace.walk.chu_up_left',
    chu_up_right: 'img.char.palace.walk.chu_up_right',
  },
} as const;

export const CH01_ASSET_KEYS = {
  /** 剧情视频（bundle `cutscene.ch01phone`）。 */
  video: {
    phone: 'video.ch01.phone',
  },
  map: {
    dormRoom: 'img.map.ch01.dorm_room',
    dormRoomQ: 'img.map.ch01.dorm_q',
    bedZheng: 'img.map.ch01.bed_zheng',
    chair: 'img.map.ch01.chair',
  },
  characters: {
    zhouDown: 'img.char.ch01.zhou_down',
    zhouUp: 'img.char.ch01.zhou_up',
    zhouLeft: 'img.char.ch01.zhou_left',
    zhouRight: 'img.char.ch01.zhou_right',
    zhouWalkDown: 'img.char.ch01.zhou_walk_down',
    zhouWalkUp: 'img.char.ch01.zhou_walk_up',
    zhouWalkLeft: 'img.char.ch01.zhou_walk_left',
    zhouWalkRight: 'img.char.ch01.zhou_walk_right',
    zhouQDown: 'img.char.ch01.q.down',
    zhouQUp: 'img.char.ch01.q.up',
    zhouQLeft: 'img.char.ch01.q.left',
    zhouQRight: 'img.char.ch01.q.right',
    zhouQWalkDown: 'img.char.ch01.q.walk_down',
    zhouQWalkUp: 'img.char.ch01.q.walk_up',
    zhouQWalkLeft: 'img.char.ch01.q.walk_left',
    zhouQWalkRight: 'img.char.ch01.q.walk_right',
    zhouQDownLeft: 'img.char.ch01.q.down_left',
    zhouQDownRight: 'img.char.ch01.q.down_right',
    zhouQUpLeft: 'img.char.ch01.q.up_left',
    zhouQUpRight: 'img.char.ch01.q.up_right',
    zhouQWalkDownLeft: 'img.char.ch01.q.walk_down_left',
    zhouQWalkDownRight: 'img.char.ch01.q.walk_down_right',
    zhouQWalkUpLeft: 'img.char.ch01.q.walk_up_left',
    zhouQWalkUpRight: 'img.char.ch01.q.walk_up_right',
    xiaobai: 'img.char.ch01.xiaobai',
    zhouSit: 'img.char.ch01.zhou_sit',
    /**
     * 坐在地上、面朝右的正式素材（t28 生成，`tools/make-zhou-sit-standup.py`）。
     *
     * 160×400 画布、人物高 160 / 底边 394 / 水平中心 80，**按 scale 1.0 显示**
     * （与站立帧 371×0.6138≈228 同一屏显比例：坐着本来就矮）。场景通过
     * `resolveSittingKey()` 探测，缺图时回退 `zhou_sit` → Q 版朝右，绝不白屏。
     */
    zhouSitRight: 'img.char.ch01.zhou_sit_right',
    /**
     * 坐地起身序列 `zhou_stand_up`（t28 生成正式图）。
     *
     * 约定：横排 strip，8 帧 × 160×400 = 1280×400（脚底在 y≈394），65ms/帧。
     * `CH01_ZHOU_STAND_UP` 里有帧数/帧尺寸/帧时长/显示缩放；**按 displayScale 1.0 播**，
     * 和坐姿图同一套画布，别再乘 PLAYER_SCALE。
     * 白盒阶段 bundle 里曾指向 `zhou_sit.png` 占位（尺寸对不上 → 场景判定为不可用）；
     * 正式图已就位，只改了 `bundles.ts` 的 url，场景代码不用动。
     */
    zhouStandUp: 'img.char.ch01.zhou_stand_up',
    /**
     * 正侧面站立 idle（t39 生成，`tools/make-zhou-idle-right.py`）。
     *
     * 160×400 画布、人物高 371 / 底边 394 / 水平中心 80 —— 与 `CH01_ZHOU_STAND_FRAME`
     * **完全同一套画布基准**（所以显示缩放也取同一个 `displayScale` 0.6138），区别只在朝向：
     * `q/zhou_q_right.png` 是 3/4 朝镜头，这张是**正侧面朝右**，和 `zhou_stand_up`
     * 末帧同角度。起身演完直接硬切这张（t41 已接线到 `ch01-dorm-scene` 的 `settleToIdle`），
     * 不再需要 110ms 的「转身」交叉淡入。只在「起身后、玩家还没动」这段生效。
     */
    zhouIdleRight: 'img.char.ch01.zhou_idle_right',
    /**
     * 趴在地上（面朝右、抬头喘气）的单帧姿势。
     *
     * 2026-11-21 为「黑场胁迫收尾」生成：压趴下 → 大口喘气 → 撑起站立。
     * 250×400 画布（横躺的人物比站立宽）、底边 392、水平中心 125，`displayScale` 1.0；
     * 美术生成 + 后期见 `docs/ASSET-CREDITS.md` §14。
     */
    zhouProne: 'img.char.ch01.zhou_prone',
    zheng: 'img.char.ch01.zheng',
    miner: 'img.char.ch01.miner',
  },
  cg: {
    phone: 'img.cg.ch01.phone',
    xiaobai: 'img.cg.ch01.xiaobai',
    wake: 'img.cg.ch01.wake',
    news: 'img.cg.ch01.news',
  },
  battle: {
    /** 战斗专用舞台图（720×1280）：聚光、前景台阶、暗角，不是宫殿全景。 */
    minerHall: 'img.battle.ch01.miner_hall',
  },
  audio: {
    dormBgm: 'audio.bgm.ch01_dorm',
    dreamBgm: 'audio.bgm.ch01_dream',
    crisisBgm: 'audio.bgm.ch01_crisis',
    /** 金殿过场专用：《小皇帝的早朝》（诙谐宫廷古风），裂皮翻脸那一下硬切回《清除协议》。 */
    palaceBgm: 'audio.bgm.ch01_palace',
    /** 御膳房潜入专用：《梁上君子》（欢快但鬼祟，2026-11-29 生成 v3）。 */
    kitchenBgm: 'audio.bgm.ch01_kitchen',
    /** 被发现后切过去的追击曲（50s 循环，紧张急促）。 */
    kitchenChaseBgm: 'audio.bgm.ch01_kitchen_chase',
    /**
     * 宫苑室外探索专用：《梁上君子·变调》（2026-12-19，定稿候选 B，上翻 D 宫）。
     * 慈宁宫与权力之梦后续室外地图共用；资源在 `ch01.outdoor`（单曲小包）。
     */
    outdoorBgm: 'audio.bgm.ch01_outdoor',
    punch: 'audio.sfx.ch01_punch',
    metal: 'audio.sfx.ch01_metal',
    phone: 'audio.sfx.ch01_phone',
    snore: 'audio.sfx.ch01_snore',
    /** 寝室午后环境音（蝉鸣/操场/吊扇）；循环，音量压得很低。 */
    ambienceDay: 'audio.sfx.ch01_ambience_day',
    /** 木地板脚步 A/B，交替播放避免机械感。 */
    stepWoodA: 'audio.sfx.ch01_step_wood_a',
    stepWoodB: 'audio.sfx.ch01_step_wood_b',
    /** 章节卡/结束卡钟声。 */
    chapterChime: 'audio.sfx.ch01_chapter_chime',
    /** 头顶表情气泡「啵」地冒出来（t61；六情绪共用一条，靠 rate 微变区分）。 */
    bubblePop: 'audio.sfx.ch01_bubble_pop',
    /**
     * 战后黑场胁迫段（小白压制周全）的三条深场音。
     *
     * - `darkPressure`：低频压迫底噪，10.55s 无缝循环，随节拍提音量；
     * - `darkGrip`：无形巨手攥紧的一记闷响（每次挤压/惨叫打一记）；
     * - `darkRelease`：压力解除的释压声（`blackout:false` 那一下）。
     *
     * 生成/后期口径见 `docs/ASSET-CREDITS.md` §4.2；前三条都做了 200–4kHz 的中频补偿，
     * 因为原始 take 95% 能量在 120Hz 以下，手机外放会等于没声音。
     */
    darkPressure: 'audio.sfx.ch01_dark_pressure',
    darkGrip: 'audio.sfx.ch01_dark_grip',
    darkRelease: 'audio.sfx.ch01_dark_release',
    /**
     * 心跳：从金殿 `palace_heartbeat` 裁出的**一组两记**（1.25s，尾部淡出）。
     *
     * 不直接用金殿那条 3s 的原文件：它含两组，按 1s 节拍播会叠三层、变成心律不齐。
     */
    darkHeartbeat: 'audio.sfx.ch01_dark_heartbeat',
    /**
     * 命名段（2026-11-26 新稿）三条：
     * - `coldWind`：「一阵冷风从脖颈吹过」的贴耳风声；
     * - `xiaobaiCompute`：光雾运算/数据流（数学符号翻涌那几句的底噪）；
     * - `namingConfirm`：「代号更新确认」的玻璃质一记（短、克制）。
     *
     * 三条都是游戏素材大师 Seed-Audio 生成，源文件在 `assets-src/audio/ch01/`，
     * 登记见 `docs/ASSET-CREDITS.md`。
     */
    coldWind: 'audio.sfx.ch01_cold_wind',
    xiaobaiCompute: 'audio.sfx.ch01_xiaobai_compute',
    namingConfirm: 'audio.sfx.ch01_naming_confirm',
  },
} as const;

export const CH01_STATIC_SPRITES = {
  down: CH01_ASSET_KEYS.characters.zhouDown,
  up: CH01_ASSET_KEYS.characters.zhouUp,
  left: CH01_ASSET_KEYS.characters.zhouLeft,
  right: CH01_ASSET_KEYS.characters.zhouRight,
  // 旧版只有四向素材：斜向回退到主轴，Q 版用完整的八向表。
  downLeft: CH01_ASSET_KEYS.characters.zhouLeft,
  downRight: CH01_ASSET_KEYS.characters.zhouRight,
  upLeft: CH01_ASSET_KEYS.characters.zhouLeft,
  upRight: CH01_ASSET_KEYS.characters.zhouRight,
} as const;

export const CH01_WALK_SHEETS = {
  down: CH01_ASSET_KEYS.characters.zhouWalkDown,
  up: CH01_ASSET_KEYS.characters.zhouWalkUp,
  left: CH01_ASSET_KEYS.characters.zhouWalkLeft,
  right: CH01_ASSET_KEYS.characters.zhouWalkRight,
  downLeft: CH01_ASSET_KEYS.characters.zhouWalkLeft,
  downRight: CH01_ASSET_KEYS.characters.zhouWalkRight,
  upLeft: CH01_ASSET_KEYS.characters.zhouWalkLeft,
  upRight: CH01_ASSET_KEYS.characters.zhouWalkRight,
} as const;

export const CH01_WALK_FRAME_COUNT = 8;

export const CH01_Q_STATIC_SPRITES = {
  down: CH01_ASSET_KEYS.characters.zhouQDown,
  up: CH01_ASSET_KEYS.characters.zhouQUp,
  left: CH01_ASSET_KEYS.characters.zhouQLeft,
  right: CH01_ASSET_KEYS.characters.zhouQRight,
  downLeft: CH01_ASSET_KEYS.characters.zhouQDownLeft,
  downRight: CH01_ASSET_KEYS.characters.zhouQDownRight,
  upLeft: CH01_ASSET_KEYS.characters.zhouQUpLeft,
  upRight: CH01_ASSET_KEYS.characters.zhouQUpRight,
} as const;

export const CH01_Q_WALK_SHEETS = {
  down: CH01_ASSET_KEYS.characters.zhouQWalkDown,
  up: CH01_ASSET_KEYS.characters.zhouQWalkUp,
  left: CH01_ASSET_KEYS.characters.zhouQWalkLeft,
  right: CH01_ASSET_KEYS.characters.zhouQWalkRight,
  downLeft: CH01_ASSET_KEYS.characters.zhouQWalkDownLeft,
  downRight: CH01_ASSET_KEYS.characters.zhouQWalkDownRight,
  upLeft: CH01_ASSET_KEYS.characters.zhouQWalkUpLeft,
  upRight: CH01_ASSET_KEYS.characters.zhouQWalkUpRight,
} as const;

export const CH01_Q_FRAME = { width: 160, height: 400 } as const;

/** 侧向跨步并集宽 163px，静帧仍为 160。行走帧留边，整体 3360×400。 */
export const CH01_Q_WALK_FRAME = { width: 168, height: 400 } as const;
export const CH01_Q_WALK_FRAME_COUNT = 20;

/**
 * 坐地起身序列的帧元数据（t28）。
 *
 * 画布 160×400 / 帧宽 160 / 8 帧 = 1280 宽（< 4096 真机纹理上限）。
 * **displayScale = 1.0**：这张 sheet 和 `zhou_sit_right` 同一套画布与缩放，
 * 第 1 帧与坐姿图逐像素对齐（高 160），最后一帧屏显高 228 = 站立帧 371×0.6138，
 * 起身演完可以无缝切回站立贴图。乘 0.6138 会让人站起来时突然缩成一小只。
 */
export const CH01_ZHOU_STAND_UP = {
  key: CH01_ASSET_KEYS.characters.zhouStandUp,
  frameCount: 8,
  frameWidth: 160,
  frameHeight: 400,
  frameMs: 65,
  displayScale: 1,
} as const;

/** 坐地朝右静帧的显示元数据：底边/中心与站立帧同基准，缩放 1.0。 */
/**
 * 趴地姿势（2026-11-21）：`zhou_prone.png` 的几何元数据。
 *
 * 160×400 画布，人物横躺在画布底部（底边 392）、人物长 150 / 高 80、水平中心 80。
 * 与坐姿 / 起身序列同一套画布与缩放（1.0），换姿势只换贴图，不换基准线。
 */
export const CH01_ZHOU_PRONE = {
  key: CH01_ASSET_KEYS.characters.zhouProne,
  displayScale: 1,
  /** 趴姿比站立宽：人物横躺 225 设计 px（≈站立高 228），所以画布是 250×400，不是 160×400。 */
  canvasWidth: 250,
  canvasHeight: 400,
  bottom: 392,
  centerX: 125,
} as const;

export const CH01_ZHOU_SIT_RIGHT = {
  key: CH01_ASSET_KEYS.characters.zhouSitRight,
  displayScale: 1,
  canvasWidth: 160,
  canvasHeight: 400,
  height: 160,
  /** 人物最后一排不透明像素的**边界**（y=393 的下一行），原点 394/400 = 0.985。 */
  bottom: 394,
  centerX: 80,
} as const;

/**
 * 站立静态 Q 版帧的几何元数据（`zhou_q_*.png` 实测）。
 *
 * 160×400 画布、人物高 371 / 底边 394 / 水平中心 80——和坐姿图、起身序列**同一套画布基准**。
 * `displayScale` 就是场景里的 `PLAYER_SCALE`（0.682 × 0.9）：371 × 0.6138 ≈ 228，
 * 正好等于起身序列末帧的屏显高，起身演完切回站立不会跳大小。
 *
 * 三者关系（底边都是 394，绝不各自为政）：
 * - 坐姿 `CH01_ZHOU_SIT_RIGHT`：人物高 160，scale 1.0 → 屏显 160；
 * - 起身 `CH01_ZHOU_STAND_UP`：首帧 160 → 末帧 228，scale 1.0；
 * - 站立 `CH01_ZHOU_STAND_FRAME`：人物高 371，scale 0.6138 → 屏显 228。
 */
export const CH01_ZHOU_STAND_FRAME = {
  canvasWidth: 160,
  canvasHeight: 400,
  height: 371,
  bottom: 394,
  centerX: 80,
  displayScale: 0.6138,
} as const;


/** 第一章第二节（御膳房）P2 资源；地图先进，角色/UI/音效随后补。 */
export const CH01_KITCHEN_ASSET_KEYS = {
  chest: {
    closed: 'img.ui.ch01.kitchen.chest.closed',
    open: 'img.ui.ch01.kitchen.chest.open',
    /** 第 1..9 中间帧横排 sheet（9×112×112）；第 0/10 帧复用 closed/open。 */
    sheet: 'img.ui.ch01.kitchen.chest.sheet',
    linerGlow: 'img.ui.ch01.kitchen.chest.linerGlow',
    glow: 'img.ui.ch01.kitchen.chest.glow',
    badge: 'img.ui.ch01.kitchen.chest.badge',
  },
  map: {
    kitchen: 'img.map.ch01.kitchen',
  },
  ui: {
    eye: 'img.ui.ch01.kitchen.eye',
    dagger: 'img.ui.ch01.kitchen.dagger',
    footprints: 'img.ui.ch01.kitchen.footprints',
    screen: 'img.ui.ch01.kitchen.screen',
    alert: 'img.ui.ch01.kitchen.alert',
    reply: 'img.ui.ch01.kitchen.reply',
  },
  audio: {
    ambience: 'audio.ch01.kitchen.ambience',
    stepA: 'audio.ch01.kitchen.step_a',
    stepB: 'audio.ch01.kitchen.step_b',
    alert: 'audio.ch01.kitchen.alert',
    backstab: 'audio.ch01.kitchen.backstab',
    door: 'audio.ch01.kitchen.door',
    transform: 'audio.ch01.kitchen.transform',
    /** 梦域扭曲转场（偷袭得手/被追上进战斗）：低频下坠 + 反向 whoosh，约 0.9s。 */
    warp: 'audio.ch01.kitchen.warp',
    heartbeat: 'audio.ch01.kitchen.heartbeat',
    latch: 'audio.ch01.kitchen.latch',
  },
} as const;

/** 御膳房角色八方向（游戏内方向名；snake 化后就是资源名后缀）。 */
export const KITCHEN_CAST_DIRS = [
  'down',
  'up',
  'left',
  'right',
  'downLeft',
  'downRight',
  'upLeft',
  'upRight',
] as const;

export type KitchenCastDir = (typeof KITCHEN_CAST_DIRS)[number];

export interface KitchenCastKeys {
  readonly still: Record<KitchenCastDir, string>;
  readonly walk: Record<KitchenCastDir, string>;
  /**
   * 每个方向静态图里的**实际身形高度**（帧内像素，帧高 400）。
   *
   * `make-static-sprite.py` 是「高 371 + 宽不超过 160」双约束，胖角色被宽度卡住，
   * 而且**卡多少按方向不同**（御厨 down 269、up_left 371，差 38%）。
   * 只用一个缩放值的话，怪物一转身就忽大忽小。所以按方向记实际高度、逐个反算缩放。
   */
  readonly heightByDir: Record<KitchenCastDir, number>;
  /** 代表比例（用 `down`），只给标签这类"不该随转身跳"的东西定位。 */
  readonly heightRatio: number;
  /**
   * 行走 sheet 每帧的实际身高（20 帧中位数）。
   *
   * 行走帧是从另一段视频抽的，姿态幅度更大、宽度更容易超帧，被压得比静态图更矮
   * （御厨 down：静态 269 → 行走 190）。不单独补偿的话，怪一迈步就变矮。
   */
  readonly walkHeightByDir: Record<KitchenCastDir, number>;
  /**
   * 贴图方向别名：某些角色的转圈视频整体镜像了，左/右两侧的图是对调的。
   * 这里把「逻辑方向 → 该用哪张图」的映射修回来，不动美术文件。
   */
  readonly dirAlias?: Partial<Record<KitchenCastDir, KitchenCastDir>>;
  /**
   * 行走 sheet 的**单帧宽度**（像素）。
   *
   * 帧宽不是全局常量：老麦最宽的那一向（并集 184 宽，等比放大到静态图的 371 高需要
   * 193px）192 装不下 → 只能停在 354（比站姿矮 4.6%，2026-12-08 邮件 251 用户报「变瘦」）。
   * 所以老麦整套 sheet 用 200 宽（20×200 = 4000 < 4096 仍安全），其它角色保持 192。
   * **最宽的是哪一向会变**（252 的朝向校准把这张图从 `up_right` 换到了 `up`），
   * 所以别在注释/判定里写死方向名；帧宽按角色给。
   * 切帧（`texture.add`）必须用这个值，不能用全局 `CH01_KITCHEN_FRAME.width`。
   */
  readonly walkFrameWidth: number;
  /** 行走帧身高低于静态的这个比例 = 这张 sheet 抽坏了（角色走出画面），改用静态身高。 */
  readonly walkBrokenRatio: number;
}

const snakeDir = (dir: string): string => dir.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`);

/**
 * 御膳房阵容（2026-11-01 重出）：老麦/老肯/御厨/太监/门卫 各一套八方向。
 * key 与 url 都由 slug + 方向生成，加角色只改 `KITCHEN_CAST_SLUGS`。
 */
/** 行走 sheet 的默认帧宽（其它角色仍是这个；老麦见 `walkFrameWidth` 的说明）。 */
const DEFAULT_WALK_FRAME_WIDTH = 192;

function kitchenCast(
  slug: string,
  heights: readonly [number, number, number, number, number, number, number, number],
  walkHeights?: readonly [number, number, number, number, number, number, number, number],
  dirAlias?: Partial<Record<KitchenCastDir, KitchenCastDir>>,
  walkFrameWidth: number = DEFAULT_WALK_FRAME_WIDTH,
): KitchenCastKeys {
  const still = {} as Record<KitchenCastDir, string>;
  const walk = {} as Record<KitchenCastDir, string>;
  for (const dir of KITCHEN_CAST_DIRS) {
    const suffix = snakeDir(dir);
    still[dir] = `img.char.ch01.kitchen.${slug}_${suffix}`;
    walk[dir] = `img.char.ch01.kitchen.${slug}_walk_${suffix}`;
  }
  const heightByDir = {} as Record<KitchenCastDir, number>;
  KITCHEN_CAST_DIRS.forEach((dir, index) => {
    heightByDir[dir] = heights[index] ?? 371;
  });
  const walkHeightByDir = {} as Record<KitchenCastDir, number>;
  KITCHEN_CAST_DIRS.forEach((dir, index) => {
    walkHeightByDir[dir] = walkHeights?.[index] ?? heightByDir[dir];
  });
  return {
    still,
    walk,
    heightByDir,
    heightRatio: (heightByDir.down ?? 371) / 371,
    walkHeightByDir,
    walkFrameWidth,
    ...(dirAlias ? { dirAlias } : {}),
    walkBrokenRatio: 0.55,
  };
}

/** 让角色在屏幕上始终这么高（设计像素）。主角 371×0.6138 ≈ 228，NPC 高 4%。 */
const CAST_TARGET_FIGURE = 371 * 0.6138 * 1.04;

/** 逻辑方向 → 实际该用哪张图（镜像过的角色靠 `dirAlias` 换回来）。 */
export function castDir(cast: KitchenCastKeys, dir: KitchenCastDir): KitchenCastDir {
  return cast.dirAlias?.[dir] ?? dir;
}

/**
 * 某角色某方向的渲染缩放。
 *
 * - `walking=false`：按静态图身高补偿，转身不忽大忽小；
 * - `walking=true`：按行走帧身高补偿，迈步不变矮；
 * - 行走补偿封顶在静态缩放的 1.32 倍，串到坏帧也不会变巨人。
 */
export function castScale(cast: KitchenCastKeys, dir: KitchenCastDir, walking = false): number {
  const stillHeight = cast.heightByDir[dir] || 371;
  const stillScale = CAST_TARGET_FIGURE / stillHeight;
  if (!walking) return stillScale;
  const walkHeight = cast.walkHeightByDir[dir] || stillHeight;
  // sheet 抽坏的（角色走出画面 → 帧高异常小）就退回静态身高，别把人放大成巨人。
  if (walkHeight < stillHeight * cast.walkBrokenRatio) return stillScale;
  return CAST_TARGET_FIGURE / walkHeight;
}

// 顺序 = KITCHEN_CAST_DIRS：down, up, left, right, downLeft, downRight, upLeft, upRight
//
// 2026-11-01：帧宽从 160 放宽到 224，静态图不再被宽度卡矮（八向统一 371）；
// 行走 sheet 另外用 tools/normalize-walk-sheet.py 做过非等比归一化，
// 所以行走帧的高度≈371、宽高比也和静态图对齐了 —— 走路不再变矮、也不再变胖。
export const KITCHEN_CAST = {
  oldMai: kitchenCast(
    'old_mai',
    [371, 371, 371, 371, 371, 371, 371, 371],
    // 2026-12-08 邮件 251：帧宽从 192 改成 **200**（第 5 个参数），八个方向终于都能按静态图
    // 的 371 高缩放 —— 旧 192 装不下最宽的那一向（并集 184×354，放到 371 高要 193px；
    // 邮件 252 的朝向校准之后这张图在 `up`）。
    // 现在 `walkHeightByDir` 全方向都是 371，走路和站定同高。
    [371, 371, 371, 371, 371, 371, 371, 371],
    undefined,
    200,
  ),
  // 2026-12-08 邮件 253：**朝向校准换了槽位**，所以下面三套的行走帧身高必须跟着换 ——
  // `walkHeightByDir` 记的是「这个槽位里那张图的实测身高」，不是「这个方向应该多高」。
  // 不跟着换，走了别人图的那个方向会按错的基准缩放（老肯 `left` 原来记 321，换进来的是
  // `right` 那张 371 高的图 → 朝左走会大 15%）。数值来自
  // `python3 tools/repair-kitchen-walk-assets.py --check --all --json` 的 `bodyHeight`，
  // 护栏 `test/kitchen-cast-heights.test.ts` 会现场对表（改素材不改表就变红）。
  oldKen: kitchenCast(
    'old_ken',
    [371, 371, 371, 371, 371, 371, 371, 371],
    [320, 291, 371, 371, 281, 281, 309, 309],
  ),
  cook: kitchenCast(
    'cook',
    [371, 371, 371, 371, 371, 371, 371, 371],
    [302, 299, 371, 371, 303, 303, 325, 325],
  ),
  eunuch: kitchenCast(
    'eunuch',
    [371, 371, 371, 371, 371, 371, 371, 371],
    [371, 371, 371, 371, 371, 371, 371, 371],
  ),
  guard: kitchenCast(
    'guard',
    [371, 371, 371, 371, 371, 371, 371, 371],
    [337, 301, 371, 371, 371, 371, 337, 337],
  ),
} as const;

/** 角色基准缩放（主角同款）。实际缩放 = BASE / heightRatio，让 NPC 身高和主角齐平。 */
export const KITCHEN_CAST_BASE_SCALE = 0.6138;
/** NPC 比主角略高一点（都是成年人），1.04 ≈ 高 4%。 */
export const KITCHEN_CAST_ADULT_BIAS = 1.04;

export type KitchenCastId = keyof typeof KITCHEN_CAST;

/**
 * 行走 sheet 的单帧尺寸。
 *
 * **宽不能随便加**：20 帧并排，整张纹理宽度 = 20 × width，必须 < GPU 的 `MAX_TEXTURE_SIZE`
 * （手机常见上限 4096）。224 时整张 4480，真机上纹理创建失败 → 角色渲染成一块纯黑矩形；
 * 桌面 GPU 上限 16384 所以本地看不出来。192 → 3840，留了余量。
 */
export const CH01_KITCHEN_FRAME = { width: 192, height: 400 } as const;
export const CH01_KITCHEN_WALK_FRAME_COUNT = 20;

/* ------------------------------------------------------------------ *
 * 蒋妃形态让路 · 金吾卫 / 太监跪迎静帧 —— bundle `ch01.kunning`
 * ------------------------------------------------------------------ */

/**
 * 坤宁宫蒋妃形态让路跪姿（邮件 uid=297）：金吾卫 / 太监各 8 向静帧。
 *
 * 贴图由游戏素材大师生成（image 跪迎源图 → sprite 转圈八向），经
 * `tools/import-kunning-kneel-stills.py` 抠像并归一到 224×400 画布：
 * 脚/膝底边 394、水平中心 112；跪姿人物高度小于站立，但头身比例与站立同源，
 * 渲染时沿用站立 `castScale(cast, dir)`，不另算缩放，避免切换时头忽大忽小。
 */
export const KUNNING_KNEEL_CAST_DIRS = KITCHEN_CAST_DIRS;

export type KunningKneelCastId = 'guard' | 'eunuch';

export const KUNNING_KNEEL_CAST: Readonly<Record<KunningKneelCastId, Record<KitchenCastDir, string>>> = {
  guard: kneelKeys('guard'),
  eunuch: kneelKeys('eunuch'),
};

function kneelKeys(kind: KunningKneelCastId): Record<KitchenCastDir, string> {
  const keys = {} as Record<KitchenCastDir, string>;
  for (const dir of KITCHEN_CAST_DIRS) {
    keys[dir] = `img.char.kunning.kneel_${kind}_${snakeDir(dir)}`;
  }
  return keys;
}

export function kneelKeyFor(kind: KunningKneelCastId, dir: KitchenCastDir): string {
  return KUNNING_KNEEL_CAST[kind][dir];
}

/* ------------------------------------------------------------------ *
 * 潜行（下蹲）与偷袭动作 —— bundle `ch01.stealth`
 * ------------------------------------------------------------------ */

/**
 * 下蹲潜行的八向静态图与潜行步 sheet。
 *
 * 画布与站立 Q 版完全同一套（160×400、脚底 394、中心 80），所以 `PlayerActor`
 * 用的还是同一个 `spriteScale`（0.6138）——下蹲自然就比站着矮，不用单独缩放表。
 * 潜行步是 **8 帧 × 160 = 1280 宽**（慢走不需要 20 帧，也省包体）。
 */
export const CH01_Q_CROUCH_STATIC: Readonly<Record<Facing, string>> = {
  down: 'img.char.ch01.q.crouch.down',
  up: 'img.char.ch01.q.crouch.up',
  left: 'img.char.ch01.q.crouch.left',
  right: 'img.char.ch01.q.crouch.right',
  downLeft: 'img.char.ch01.q.crouch.down_left',
  downRight: 'img.char.ch01.q.crouch.down_right',
  upLeft: 'img.char.ch01.q.crouch.up_left',
  upRight: 'img.char.ch01.q.crouch.up_right',
};

export const CH01_Q_CROUCH_WALK_SHEETS: Readonly<Record<Facing, string>> = {
  down: 'img.char.ch01.q.crouch_walk.down',
  up: 'img.char.ch01.q.crouch_walk.up',
  left: 'img.char.ch01.q.crouch_walk.left',
  right: 'img.char.ch01.q.crouch_walk.right',
  downLeft: 'img.char.ch01.q.crouch_walk.down_left',
  downRight: 'img.char.ch01.q.crouch_walk.down_right',
  upLeft: 'img.char.ch01.q.crouch_walk.up_left',
  upRight: 'img.char.ch01.q.crouch_walk.up_right',
};

export const CH01_Q_CROUCH_FRAME_COUNT = 8;
/**
 * 下蹲素材的画布尺寸（2026-11-29 第二版）。
 *
 * 第一版压在 160 宽里 → 人物只有站立 64–66%、头宽 80%，实机看着「缩小变形」；
 * 208 仍装不下，最终放到 **240 宽**：蹲姿高约站立的 80–90%（自然的低姿态，不是缩小），
 * 每帧宽度波动 ≤12%（走起来不再变窄）。
 * 潜行步 8 帧 × 240 = 1920 < 4096。
 */
export const CH01_Q_CROUCH_FRAME = { width: 240, height: 400 } as const;

/**
 * 偷袭突刺动作（Q 版、朝右、8 帧横排 320×400 = 2560 宽）。
 *
 * 命中帧 3（0 起）：场景在这一帧放白光弧 + 光点崩解，然后进战斗。
 * 朝左时由场景 `setFlipX(true)` 镜像。
 */
export const CH01_Q_BACKSTAB = {
  key: 'img.char.ch01.q.backstab',
  frameCount: 8,
  /**
   * 帧宽 480：突刺帧连手臂 + 光刃伸到约 460px，320 宽格子里装得下的人物只有站立高度的 68%，
   * 演出时看着像「缩小刺过去」。480 × 8 = 3840 < 4096（手机纹理上限），人物可保持站立同高。
   */
  frameWidth: 480,
  frameHeight: 400,
  frameMs: 55,
  hitFrame: 3,
} as const;

/**
 * 战斗系统 v2 的资源 key（六站位跑条制）。
 *
 * 美术/音效全部由 `game_material` 生成后再接进来；缺图时场景会退回占位剪影
 * （`ensureBattlePlaceholderTextures`），所以这些 key 都按 `required:false` 登记，
 * 避免「一张图没生成完就打不开战斗」。
 */
export const BATTLE_ASSET_KEYS = {
  player: {
    /** 正侧面朝右的战斗起手式（160×400、图高 371、底边 394）。 */
    idleRight: 'img.char.battle.zhou_idle_right',
    /** 双手交叉格挡（同一基准）。 */
    guardRight: 'img.char.battle.zhou_guard_right',
    /** 解离突刺 12 帧横排（320×400 × 12 = 3840×400，< 4096 手机纹理上限）。 */
    attackRight: 'img.char.battle.zhou_attack_right',
  },
  miner: {
    /**
     * 矿工 8 向（240×400、图高 371、底边 394、中心 120）。
     * 方向名用 `Facing8`：down/up/left/right/down_left/down_right/up_left/up_right。
     */
    dirs: {
      down: 'img.char.battle.miner_down',
      up: 'img.char.battle.miner_up',
      left: 'img.char.battle.miner_left',
      right: 'img.char.battle.miner_right',
      downLeft: 'img.char.battle.miner_down_left',
      downRight: 'img.char.battle.miner_down_right',
      upLeft: 'img.char.battle.miner_up_left',
      upRight: 'img.char.battle.miner_up_right',
    } satisfies Record<Facing8, string>,
    /** 旧版单面矿工；新 8 向缺图时的兜底。 */
    fallback: CH01_ASSET_KEYS.characters.miner,
  },
  /** 矿工·巡逻单元 8 向（272×400，同矿工基准；`miner-patrol` 目录）。 */
  minerPatrol: {
    dirs: {
      down: 'img.char.battle.miner_patrol_down',
      up: 'img.char.battle.miner_patrol_up',
      left: 'img.char.battle.miner_patrol_left',
      right: 'img.char.battle.miner_patrol_right',
      downLeft: 'img.char.battle.miner_patrol_down_left',
      downRight: 'img.char.battle.miner_patrol_down_right',
      upLeft: 'img.char.battle.miner_patrol_up_left',
      upRight: 'img.char.battle.miner_patrol_up_right',
    } satisfies Record<Facing8, string>,
  },
  /** 矿工·守卫单元 8 向（`miner-guard` 目录）。 */
  minerGuard: {
    dirs: {
      down: 'img.char.battle.miner_guard_down',
      up: 'img.char.battle.miner_guard_up',
      left: 'img.char.battle.miner_guard_left',
      right: 'img.char.battle.miner_guard_right',
      downLeft: 'img.char.battle.miner_guard_down_left',
      downRight: 'img.char.battle.miner_guard_down_right',
      upLeft: 'img.char.battle.miner_guard_up_left',
      upRight: 'img.char.battle.miner_guard_up_right',
    } satisfies Record<Facing8, string>,
  },
  eliteChu: {
    dirs: {
      down: 'img.char.battle.elite_chu_down',
      up: 'img.char.battle.elite_chu_up',
      left: 'img.char.battle.elite_chu_left',
      right: 'img.char.battle.elite_chu_right',
      downLeft: 'img.char.battle.elite_chu_down_left',
      downRight: 'img.char.battle.elite_chu_down_right',
      upLeft: 'img.char.battle.elite_chu_up_left',
      upRight: 'img.char.battle.elite_chu_up_right',
    } satisfies Record<Facing8, string>,
  },
  /** 坤宁宫蒋妃 Boss 8 向（`kunning/jiangfei` 目录；高 371 / 底边 394 基准）。 */
  jiangfei: {
    dirs: {
      down: 'img.char.battle.jiangfei_down',
      up: 'img.char.battle.jiangfei_up',
      left: 'img.char.battle.jiangfei_left',
      right: 'img.char.battle.jiangfei_right',
      downLeft: 'img.char.battle.jiangfei_down_left',
      downRight: 'img.char.battle.jiangfei_down_right',
      upLeft: 'img.char.battle.jiangfei_up_left',
      upRight: 'img.char.battle.jiangfei_up_right',
    } satisfies Record<Facing8, string>,
  },
  stage: {
    /** 金殿战斗舞台（已有 720×1280 图）。 */
    minerHall: CH01_ASSET_KEYS.battle.minerHall,
    /** 御膳房战斗舞台（本地从 kitchen.webp 合成）。 */
    kitchenHall: 'img.battle.ch01.kitchen_hall',
    /**
     * 慈宁宫庭院战斗舞台（2026-12-19 C3 / C6 供图，720×1280）。
     *
     * 由 garden 在 `battle.cining` bundle 里登记；缺图时场景回退纯色 + 光束，
     * 所以这里只写 key，不写文件路径（路径的唯一真值在 `bundles.ts`）。
     */
    ciningCourt: 'img.battle.ch01.cining_court',
    /** 坤宁宫前庭六狮泉池战斗舞台（720×1280，2026-12-29）。 */
    kunningCourt: 'img.battle.ch01.kunning_court',
    yangxinCourt: 'img.battle.yangxin',
  },
  monsterAttacks: {
    minerSweep: 'img.char.battle.miner_attack_sweep',
    minerThrust: 'img.char.battle.miner_attack_thrust',
    minerQuake: 'img.char.battle.miner_attack_quake',
    minerPatrolScout: 'img.char.battle.miner_patrol_attack_scout',
    minerPatrolInfo: 'img.char.battle.miner_patrol_attack_info',
    minerGuardFist: 'img.char.battle.miner_guard_attack_fist',
    cookSweep: 'img.char.battle.cook_attack_sweep',
    cookOil: 'img.char.battle.cook_attack_oil',
    cookQuake: 'img.char.battle.cook_attack_quake',
    eunuchSweep: 'img.char.battle.eunuch_attack_sweep',
    eunuchOil: 'img.char.battle.eunuch_attack_oil',
    guardSweep: 'img.char.battle.guard_attack_sweep',
    guardOil: 'img.char.battle.guard_attack_oil',
    /** 蒋妃 · 凤袖斥退 / 爱妃懿旨（各 12 帧 × 340×400 左向横排）。 */
    jiangfeiFengxiu: 'img.char.battle.jiangfei_attack_fengxiu',
    jiangfeiYizhi: 'img.char.battle.jiangfei_cast_yizhi',
  },
  sfx: {
    slash: 'audio.sfx.battle_slash',
    hit: 'audio.sfx.battle_hit',
    backstab: 'audio.sfx.battle_backstab',
    guard: 'audio.sfx.battle_guard',
    blink: 'audio.sfx.battle_blink',
    /** 幻影蚀变成矿工的专属变身音（2026-12-28：数字故障→金属变形→重击锁定，约 1.6s）。 */
    infiltration: 'audio.sfx.battle_infiltration',
    /** 专属闪避音（邮件 uid=274）：短促「嗖/呼」闪身声，不再复用 blink 变调。 */
    dodge: 'audio.sfx.battle_dodge',
    turn: 'audio.sfx.battle_turn',
    sweep: 'audio.sfx.battle_sweep',
    quake: 'audio.sfx.battle_quake',
    protocol: 'audio.sfx.battle_protocol',
    victory: 'audio.sfx.battle_victory',
  },
  bgm: {
    /** 第一章战斗曲《刺王杀驾》。 */
    battle: 'audio.bgm.ch01_battle',
    /** 战斗胜利结算《小赢一把》（2026-12-05，现代电子，可循环短曲）。 */
    victory: 'audio.bgm.ch01_victory',
    /** 战斗失败结算《驱逐》（2026-12-12 邮件 uid=257，电子乐、绝境中带着希望）。 */
    defeat: 'audio.bgm.ch01_defeat',
  },
} as const;

/** 周全战斗素材的帧元数据（与 `make-battle-player-art.py` 的输出一致）。 */
export const BATTLE_PLAYER_ART = {
  key: BATTLE_ASSET_KEYS.player.idleRight,
  guardKey: BATTLE_ASSET_KEYS.player.guardRight,
  attackKey: BATTLE_ASSET_KEYS.player.attackRight,
  frameCount: 12,
  // 突刺有横向位移，160 宽会把刀锋/前脚裁掉；320 宽 × 12 = 3840 < 4096。
  frameWidth: 320,
  frameHeight: 400,
  frameMs: 55,
  /** 起手式中人物高 371；战斗屏显目标 170 → 170/371 ≈ 0.458。 */
  displayScale: 0.458,
  figureHeight: 371,
  /**
   * 命中帧：第 6 帧（0 起）。场景在这一帧结算伤害数字/火花，
   * 不是等整段播完——否则看起来像「人已经收势了才掉血」。
   */
  hitFrame: 7,
} as const;

/**
 * 匕首形态（在御膳房拿到「解」之后）的战斗贴图。
 *
 * **归属 `battle.kitchen`**：金殿第一场不该为了几张用不到的图多背 3 MB 左右的美术。
 * 与空手那条同一基准复用同一套画布：160×400 静帧（人物高 371 / 底边 394 / 水平中心 80），
 * 攻击条 320×400 单帧（横排整宽 < 4096）。
 */
export const BATTLE_PLAYER_DAGGER_KEYS = {
  idleRight: 'img.char.battle.zhou_dagger_idle_right',
  guardRight: 'img.char.battle.zhou_dagger_guard_right',
  /** 普通攻击：短促的匕首刺击（帧数少、幅度小）。 */
  basicRight: 'img.char.battle.zhou_attack_basic_right',
  /** 解离突刺：更长的冲刺条（残影/刀光在场景演出层叠加）。 */
  jielitusiRight: 'img.char.battle.zhou_attack_jielitusi_right',
} as const;

/** 战斗形态 → 待机/格挡贴图。规则由 `battle/core/player-form.ts` 给出，这里只管素材。 */
export const BATTLE_PLAYER_FORMS = {
  bare: {
    idleKey: BATTLE_ASSET_KEYS.player.idleRight,
    guardKey: BATTLE_ASSET_KEYS.player.guardRight,
  },
  dagger: {
    idleKey: BATTLE_PLAYER_DAGGER_KEYS.idleRight,
    guardKey: BATTLE_PLAYER_DAGGER_KEYS.guardRight,
  },
} as const;

/** 出招轨道 → 帧动画条。轨道名来自 `PlayerStrikeTrack`（纯逻辑，可单测）。 */
export const BATTLE_PLAYER_STRIKES = {
  /** 空手：原先那条 12 帧拳/突刺条（金殿教程那一拳也用它）。 */
  'bare-thrust': {
    key: BATTLE_ASSET_KEYS.player.attackRight,
    frameCount: 12,
    frameWidth: 320,
    frameHeight: 400,
    frameMs: 55,
    hitFrame: 7,
    hitFreezeMs: 60,
    // 这条的老成品脚底中心本来就在帧中心（manifest drawX=28 → centerX 159）。
    originX: 0.5,
  },
  /** 普通攻击：8 帧短刺，frameMs 42（≈336ms，比解离突刺短促），命中在第 4 帧。 */
  'dagger-jab': {
    key: BATTLE_PLAYER_DAGGER_KEYS.basicRight,
    frameCount: 8,
    frameWidth: 320,
    frameHeight: 400,
    frameMs: 42,
    hitFrame: 4,
    hitFreezeMs: 50,
    // 并集 bbox 被前伸的匕首/手臂拉宽，脚底中心落在帧内 x≈78.5（320 宽）→ 0.2453。
    // 不写它的话：人物整体比脚底点右移约 38px，残影/冲刺落点全对不上。
    originX: 0.2453,
  },
  /** 解离突刺：12 帧冲刺，frameMs 46（≈552ms），命中在第 6 帧。12×320=3840 < 4096。 */
  'dagger-dissolve': {
    key: BATTLE_PLAYER_DAGGER_KEYS.jielitusiRight,
    frameCount: 12,
    frameWidth: 320,
    frameHeight: 400,
    frameMs: 46,
    hitFrame: 6,
    hitFreezeMs: 70,
    // 条带右侧对齐后，起手式脚底中心在帧内 x≈94.5（320 宽）；冲刺时脚在帧内往右迈，
    // 那一步是「动画自带的跨步」，原点仍按起手式钉住。
    originX: 0.2953,
  },
} as const;

/** 矿工战斗八向的显示元数据（Q 版三头身：清除 320×400 / 巡逻 272×400 / 守卫 448×400，图高均 371 / 底边 394）。 */
export const BATTLE_MINER_ART = {
  dirs: BATTLE_ASSET_KEYS.miner.dirs,
  /** 与周全同档：371 × 0.458 ≈ 170 屏显高（2026-12-28 用户：缩小到和周全差不多）。 */
  displayScale: 0.458,
  figureHeight: 371,
  /** 兜底单面图的显示缩放（128×160 原图放大到约 256 高）。 */
  fallbackScale: 2,
} as const;

/** 矿工·巡逻单元 / 守卫单元的 Q 版三头身显示元数据（图高 371 / 底边 394，与周全同显示倍率 0.458）。 */
export const BATTLE_MINER_PATROL_ART = {
  dirs: BATTLE_ASSET_KEYS.minerPatrol.dirs,
  displayScale: 0.458,
  figureHeight: 371,
} as const;

export const BATTLE_MINER_GUARD_ART = {
  dirs: BATTLE_ASSET_KEYS.minerGuard.dirs,
  displayScale: 0.458,
  figureHeight: 371,
} as const;

export const BATTLE_ELITE_CHU_ART = {
  dirs: BATTLE_ASSET_KEYS.eliteChu.dirs,
  displayScale: 220 / 371,
  figureHeight: 371,
} as const;

/** 御厨幻影用 `KITCHEN_CAST.cook` 的八向图；战斗里再缩一点，别顶到上排。 */
export const BATTLE_COOK_ART = {
  scaleFactor: 0.86,
} as const;

/**
 * 坤宁宫蒋妃战斗八向/帧条元数据（2026-12-29 原 Q 版口径）。
 * 帧条 12 帧 × 340×400（总宽 4080 ≤ 4096 手机纹理上限）；具体 hitFrame/originX 由
 * `assets-src/kunning/jiangfei-manifest.json` 给出后校准。
 *
 * 2026-12-30 二次真机反馈（用户：「这头身比和边上的其他怪在一起就是很违和啊，之前这个挺好的改它干什么」）：
 * 当日上午重生成的 5.08 头身写实比例与 Q 版周全/太监/金吾卫放在一起违和，已整套回退到原 Q 版美术，
 * 显示档保持主角/周全同档 `displayScale: 0.458`（371×0.458≈170 设计 px，与 Q 版画风配套）。
 * 不得改成写实头身比，也不要改成 0.549 的敌役档（会把 Q 版蒋妃放大过头）。
 */
export const BATTLE_JIANGFEI_ART = {
  dirs: BATTLE_ASSET_KEYS.jiangfei.dirs,
  displayScale: 0.458,
  figureHeight: 371,
} as const;

/**
 * 行动条「接下来」chip 的圆形头像（128×128 RGBA）。
 *
 * 由 `tools/make-battle-heads.py` 从各角色**朝下（正面）全身图**裁出：
 * 「头顶 → 下巴略下」的 40% 人物高方形区域，缩到 116px 后四周留 6px 透明边，
 * 并在资产里**预裁透明圆**（HUD 不再用 GeometryMask，见脚本头部的理由）。
 *
 * - `zhou`  ← `character/ch01/q/zhou_q_down.png`（Q 版头部约 107px；非 Q 版 64×96 放大会糊）
 * - `miner` ← `character/battle/miner/miner_down.png`（Q 版三头身 320×400）
 * - `cook`  ← `character/ch01/kitchen/cook/cook_down.png`（224×400）
 *
 * 归属：`zhou` 两场战斗都用 → `battle.common`（共享 key 不重复登记，assets:check 禁重复 key）；
 * `miner` → `battle.common`（2026-12-28 起遭遇战蚀变后三场都可能出现矿工），
 * `minerPatrol` / `minerGuard` → `battle.kitchen`；`cook` → `battle.kitchen`。
 */
export const BATTLE_HEAD_KEYS = {
  zhou: 'img.char.battle.head_zhou',
  miner: 'img.char.battle.head_miner',
  minerPatrol: 'img.char.battle.head_miner_patrol',
  minerGuard: 'img.char.battle.head_miner_guard',
  eliteChu: 'img.char.battle.head_elite_chu',
  cook: 'img.char.battle.head_cook',
  /** 太监（派生自 `kitchen/eunuch/eunuch_down.png`）。 */
  eunuch: 'img.char.battle.head_eunuch',
  /** 禁军（派生自 `kitchen/guard/guard_down.png`）。 */
  guard: 'img.char.battle.head_guard',
  /** 蒋妃（派生自 kunning/jiangfei 正面静态图）。 */
  jiangfei: 'img.char.battle.head_jiangfei',
  xiaobai: 'img.char.battle.head_xiaobai',
} as const;

/** 敌人 art → 头像 key（玩家固定 `BATTLE_HEAD_KEYS.zhou`）。 */
export const BATTLE_HEAD_FOR_ART = {
  miner: BATTLE_HEAD_KEYS.miner,
  'miner-patrol': BATTLE_HEAD_KEYS.minerPatrol,
  'miner-guard': BATTLE_HEAD_KEYS.minerGuard,
  'miner.elite-chu': BATTLE_HEAD_KEYS.eliteChu,
  cook: BATTLE_HEAD_KEYS.cook,
  helper: BATTLE_HEAD_KEYS.cook,
  eunuch: BATTLE_HEAD_KEYS.eunuch,
  guard: BATTLE_HEAD_KEYS.guard,
  jiangfei: BATTLE_HEAD_KEYS.jiangfei,
} as const satisfies Record<EnemyArtId, string>;

/** 怪物技能帧动画的元数据（左向；右向由场景 flip）。 */
export interface BattleAttackSheetMeta {
  readonly key: string;
  readonly frameCount: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly frameMs: number;
  readonly hitFrame: number;
  /** 帧内内容中心 x / 帧宽；宽帧（突刺）要设，播放时临时改 origin。 */
  readonly originX?: number;
  /**
   * 播放时相对角色站姿基准的额外倍率（默认 1）。
   * AI 序列把大动作/特效一起塞进 340×400 帧时，整段会等比缩小；用它把首帧站立高拉回 371 基准，
   * 避免出招瞬间人物突然比站姿矮一截（战斗演员 playStrike 用 baseScale × scale 播放，收势后恢复）。
   */
  readonly scale?: number;
}

export const BATTLE_MINER_ATTACKS: Readonly<Record<string, BattleAttackSheetMeta>> = {
  'miner.sweep': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.minerSweep,
    frameCount: 12,
    frameWidth: 340,
    frameHeight: 400,
    frameMs: 55,
    // Q 版 AI 动作序列（MiniMax-H3 v3 严格左侧身，2026-12-28 晚重制）：f05 横扫弧光峰值命中。
    hitFrame: 5,
    originX: 0.69565,
    scale: 1.0306,
  },
  'miner.thrust': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.minerThrust,
    frameCount: 12,
    frameWidth: 340,
    frameHeight: 400,
    frameMs: 55,
    // AI 动作序列（f05 钻头刺出+命中火花）；f04-f08 保持前伸。
    hitFrame: 5,
    originX: 0.69339,
    scale: 1.0848,
  },
  'miner.quake': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.minerQuake,
    frameCount: 12,
    frameWidth: 340,
    frameHeight: 400,
    frameMs: 55,
    // AI 动作序列：f05 砸地火焰爆发；f04 腾空、f05-f08 压低、f10-f11 回位。
    hitFrame: 5,
    originX: 0.66828,
    scale: 1.2408,
  },
};

/** 矿工·巡逻单元的帧条（`battle.kitchen`，御膳房/慈宁宫共用）。 */
export const BATTLE_MINER_PATROL_ATTACKS: Readonly<Record<string, BattleAttackSheetMeta>> = {
  'miner.patrol.scout': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.minerPatrolScout,
    frameCount: 12,
    frameWidth: 340,
    frameHeight: 400,
    frameMs: 55,
    // Q 版 AI 动作序列：f05 突进+黄色扫描锥/红白斩痕峰值；f04-f08 保持前伸。
    hitFrame: 5,
    originX: 0.62609,
    scale: 1.0192,
  },
  /** 辅助技能「信息优势」的施法帧条（AI 动作序列：举臂+雷达光环；仅作施法表演，不参与命中）。 */
  'miner.patrol.info': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.minerPatrolInfo,
    frameCount: 12,
    frameWidth: 340,
    frameHeight: 400,
    frameMs: 55,
    hitFrame: 4,
    originX: 0.6064,
    scale: 1.1968,
  },
};

/** 矿工·守卫单元的帧条（`battle.kitchen`）。 */
export const BATTLE_MINER_GUARD_ATTACKS: Readonly<Record<string, BattleAttackSheetMeta>> = {
  'miner.guard.fist': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.minerGuardFist,
    frameCount: 12,
    frameWidth: 340,
    frameHeight: 400,
    frameMs: 55,
    // Q 版 AI 动作序列（严格左侧身单臂直拳 v3）：f04 铁拳完全伸出+盾牌护胸；f04-f07 顿帧。
    hitFrame: 4,
    originX: 0.56618,
    scale: 1.3156,
  },
};

const CHU_STRIP = {
  frameCount: 8, frameWidth: 500, frameHeight: 400, frameMs: 85, hitFrame: 5,
} as const;

export const BATTLE_ELITE_CHU_ATTACKS: Readonly<Record<string, BattleAttackSheetMeta>> = {
  'chu.counter': { ...CHU_STRIP, key: 'img.char.battle.elite_chu_attack_counter', originX: 0.58, scale: 1 },
  'chu.lunge': { ...CHU_STRIP, key: 'img.char.battle.elite_chu_attack_lunge', originX: 0.602, scale: 1 },
  'chu.cleave': { ...CHU_STRIP, key: 'img.char.battle.elite_chu_attack_cleave', originX: 0.505, scale: 1.10746 },
  'chu.finisher': { ...CHU_STRIP, key: 'img.char.battle.elite_chu_attack_finisher', originX: 0.574, scale: 1.11078 },
};

export const BATTLE_COOK_ATTACKS: Readonly<Record<string, BattleAttackSheetMeta>> = {
  // 御厨动作幅度大（菜刀/热油），10×400 帧才能在不裁切的前提下保住 371 高。
  'cook.sweep': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.cookSweep,
    frameCount: 10,
    frameWidth: 400,
    frameHeight: 400,
    frameMs: 55,
    hitFrame: 5,
    originX: 0.5377,
  },
  'cook.oil': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.cookOil,
    frameCount: 10,
    frameWidth: 400,
    frameHeight: 400,
    frameMs: 55,
    hitFrame: 5,
    originX: 0.6895,
  },
  'cook.quake': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.cookQuake,
    frameCount: 10,
    frameWidth: 400,
    frameHeight: 400,
    frameMs: 55,
    hitFrame: 5,
    originX: 0.2869,
  },
};

/**
 * 太监·幻影的两个技能帧条（`battle.kitchen`，慈宁宫与御膳房共用）。
 * 数据来自 `assets-src/character/battle/eunuch-guard-attack-manifest.json`；左向、镜像由 BattleActor 按 originX 翻转。
 */
export const BATTLE_EUNUCH_ATTACKS: Readonly<Record<string, BattleAttackSheetMeta>> = {
  'eunuch.sweep': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.eunuchSweep,
    frameCount: 10,
    frameWidth: 400,
    frameHeight: 400,
    frameMs: 55,
    // 拂尘第一次扫到画面最左（bbox x0=1）的帧。
    hitFrame: 4,
    originX: 0.61053,
  },
  'eunuch.oil': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.eunuchOil,
    frameCount: 10,
    frameWidth: 400,
    frameHeight: 400,
    frameMs: 55,
    // 宽袖与袖风向左推至最远（bbox x0=1）的帧。
    hitFrame: 4,
    originX: 0.66998,
  },
};

/** 金吾卫（御膳房禁军同 art）的两个技能帧条（`battle.kitchen`，两场战斗共用）。 */
export const BATTLE_GUARD_ATTACKS: Readonly<Record<string, BattleAttackSheetMeta>> = {
  'guard.sweep': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.guardSweep,
    frameCount: 10,
    frameWidth: 400,
    frameHeight: 400,
    frameMs: 55,
    // 铁臂横扫到画面最左（bbox x0=1）的帧；后续为收势。
    hitFrame: 4,
    originX: 0.51398,
  },
  'guard.oil': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.guardOil,
    frameCount: 10,
    frameWidth: 400,
    frameHeight: 400,
    frameMs: 55,
    // 冲撞最深、身体压得最低的一帧（bbox x0=1、h=339）。
    hitFrame: 6,
    originX: 0.4527,
  },
};

/** 坤宁宫蒋妃技能帧条（左向；右向由场景 flip）。 */
export const BATTLE_JIANGFEI_ATTACKS: Readonly<Record<string, BattleAttackSheetMeta>> = {
  'jiangfei.fengxiu': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.jiangfeiFengxiu,
    frameCount: 12,
    frameWidth: 340,
    frameHeight: 400,
    frameMs: 55,
    hitFrame: 3,
    // 2026-12-29 assets manifest：左向挥袖首帧站立中心 x=241.8/340（镜像右向取 1-0.71）。
    originX: 0.71,
  },
  'jiangfei.yizhi': {
    key: BATTLE_ASSET_KEYS.monsterAttacks.jiangfeiYizhi,
    frameCount: 12,
    frameWidth: 340,
    frameHeight: 400,
    frameMs: 55,
    hitFrame: 4,
    originX: 0.5,
  },
};

/**
 * 敌人 art + 技能 → 左向攻击帧条的唯一查表入口。
 *
 * `helper`（帮厨）复用厨子两套，未知技能 / 未配条的新 art 返回 undefined，
 * 由战斗场景退回程序化表现，不阻断回合。新增敌人 art 必须在这里和 `enemyArt` 表态。
 */
export function enemyAttackStripFor(
  art: EnemyArtId | undefined,
  skillId: string,
): BattleAttackSheetMeta | undefined {
  const table =
    art === 'miner'
      ? BATTLE_MINER_ATTACKS
      : art === 'miner-patrol'
        ? BATTLE_MINER_PATROL_ATTACKS
        : art === 'miner-guard'
          ? BATTLE_MINER_GUARD_ATTACKS
      : art === 'miner.elite-chu'
        ? BATTLE_ELITE_CHU_ATTACKS
      : art === 'cook' || art === 'helper'
        ? BATTLE_COOK_ATTACKS
        : art === 'eunuch'
          ? BATTLE_EUNUCH_ATTACKS
        : art === 'guard'
            ? BATTLE_GUARD_ATTACKS
            : art === 'jiangfei'
              ? BATTLE_JIANGFEI_ATTACKS
            : undefined;
  if (!table) return undefined;
  return Object.prototype.hasOwnProperty.call(table, skillId) ? table[skillId] : undefined;
}

export const TITLE_ART = { background: 'img.title.bg', dream: 'img.title.dream', layers: 'img.title.layers' } as const;

/**
 * 慈宁宫宫苑美术（C6，2026-12-19，`tools/compose-cining-map.py` 纯 Pillow 程序贴片合成）。
 *
 * - `map.terrain`：8 块正交底图（24×18 格 @48px 源像素 → 1152×864，游戏内 2× 显示 = 2304×1728 设计 px 一块）；
 *   每块 < 2048 纹理上限，按整数格贴到世界坐标 (col×96, row×96)。
 * - `map.koi`：断桥池锦鲤游动序列 4 张 sprite strip（`koi/koi-swim-0..3.webp`，每张 24 帧横排、
 *   单帧 128×176；红白/橙金/三色/墨鲤）。静图源 Seedream 5.5（`tools/build-cining-koi-assets.py`）→
 *   MiniMax-H3 俯视游动 5s 视频（4 个 sequence job）→ 绿幕抠像帧 → `tools/build-cining-koi-anim.py`。
 *   2026-12-20 起取代树倒影：南池 `reflection.webp` 与北池两态倒影均已整套删除（用户原话「这个池子里有
 *   树的倒影却没有树，很突兀。把倒影删了换点别的东西。」；随后「你这鱼要是不会动可以生成序列帧」）。
 * - `map.silk`：红绸摆尾 4 帧（36×34 独立贴片，帧间隔 420ms；减弱动效停第 0 帧）。
 * - `map.lionTurn`：青石狮竖轴转向图集，8 列 × 6 行，单帧 176²，北起顺时针。
 * - `map.puzzle`：2026-12-20 机关美化（Seedream 5.5 原生 Alpha，`tools/build-cining-puzzle-assets.py`）——
 *   `bridge` 为两座半桥共用的俯视汉白玉石桥（1432×576 = 设计 716×288 的 2×：7×3 格 + 每端 0.23 格搭接）；
 *   `bellSeat`（400×512）铜铃桥座、`stoneSeat`（504×448）石莲桥座。
 * - `battle.court`：慈宁宫庭院战斗舞台 720×1280（归 `battle.cining` 包）。
 * - 宫苑环境音由 `src/audio/cining-sound.ts` 实时合成。
 *
 * 门扇、锁、石狮基座与水槽流水由 C4 的 `cining-puzzles-art.ts` 运行期绘制；
 * 桥面/栏杆与两座桥座（铜铃、石莲）改用上面的 `map.puzzle` 入库贴图。
 */
export const CINING_ASSET_KEYS = {
  map: {
    terrain: [
      'img.map.ch01.cining.terrain0',
      'img.map.ch01.cining.terrain1',
      'img.map.ch01.cining.terrain2',
      'img.map.ch01.cining.terrain3',
      'img.map.ch01.cining.terrain4',
      'img.map.ch01.cining.terrain5',
      'img.map.ch01.cining.terrain6',
      'img.map.ch01.cining.terrain7',
    ] as const,
    /**
     * 2026-12-20 邮件 uid=268：从地形底图拆出的水面装饰层（荷叶/莲苞，RGBA 透明底、与底图同块同坐标），
     * 运行时叠在锦鲤与半透明水面之上，仍低于桥面/白雾/角色。仅非空分块（2/3/4/5）。
     */
    waterDecor: [
      'img.map.ch01.cining.waterDeco2',
      'img.map.ch01.cining.waterDeco3',
      'img.map.ch01.cining.waterDeco4',
      'img.map.ch01.cining.waterDeco5',
    ] as const,
    silk: [
      'img.map.ch01.cining.silk0',
      'img.map.ch01.cining.silk1',
      'img.map.ch01.cining.silk2',
      'img.map.ch01.cining.silk3',
    ] as const,
    lionTurn: 'img.map.ch01.cining.lionTurn',
    /** 2026-12-20 断桥池锦鲤（替代已删除的树倒影）：红白 / 橙金 / 三色 / 墨鲤 4 张 24 帧游动 sprite strip。 */
    koi: [
      'img.map.ch01.cining.koi0',
      'img.map.ch01.cining.koi1',
      'img.map.ch01.cining.koi2',
      'img.map.ch01.cining.koi3',
    ] as const,
    /** 2026-12-20 机关美化：两座半桥共用的俯视汉白玉石桥 + 东西桥座（铜铃 / 石莲）。 */
    puzzle: {
      bridge: 'img.map.ch01.cining.puzzle.bridge',
      bellSeat: 'img.map.ch01.cining.puzzle.bellSeat',
      stoneSeat: 'img.map.ch01.cining.puzzle.stoneSeat',
    } as const,
    /** 2026-12-19 美化：从 2K 素材切出的立物（根底锚点、2× NEAREST、与角色同表排序）。 */
    standees: {
      treeBloom: 'img.map.ch01.cining.standee.treeBloom',
      treeBare: 'img.map.ch01.cining.standee.treeBare',
      peonyMain: 'img.map.ch01.cining.standee.peonyMain',
      rockery: 'img.map.ch01.cining.standee.rockery',
      lantern: 'img.map.ch01.cining.standee.lantern',
      reeds: 'img.map.ch01.cining.standee.reeds',
      hosta: 'img.map.ch01.cining.standee.hosta',
      hedgeH: 'img.map.ch01.cining.standee.hedgeH',
      peonyPink: 'img.map.ch01.cining.standee.peonyPink',
      peonyWhite: 'img.map.ch01.cining.standee.peonyWhite',
      // 2027-01-01 两宫补景轮：5 种新立物（游戏素材大师 image 生成，两图共用 ch01.cining bundle）。
      stoneTable: 'img.map.ch01.cining.standee.stoneTable',
      bronzeVat: 'img.map.ch01.cining.standee.bronzeVat',
      flowerClusterPink: 'img.map.ch01.cining.standee.flowerClusterPink',
      flowerClusterIris: 'img.map.ch01.cining.standee.flowerClusterIris',
      stoneSpire: 'img.map.ch01.cining.standee.stoneSpire',
      // 复用坤宁宫已有立物：慈宁宫独立 key 指向同一文件（ch01.cining bundle 自带，不依赖 ch01.kunning）。
      stoneBench: 'img.map.ch01.cining.standee.stoneBench',
      flowerpot: 'img.map.ch01.cining.standee.flowerpot',
    } as const,
  },
  battle: {
    court: 'img.battle.ch01.cining_court',
  },
} as const;

/**
 * 坤宁宫宫苑美术 / 音频（2026-12-29，`tools/compose-kunning-map.py` 程序合成底图与立物；
 * 蒋妃立绘/行走/战斗帧条/BGM/SFX 见 `assets-src/kunning/jiangfei-manifest.json` 与
 * `docs/ASSET-CREDITS.md` §51）。
 *
 * - `map.terrain`：20 块正交底图（16×18 格 @48px 源像素 → 768×864，游戏内 2× 显示）；
 *   4 列 × 5 行覆盖 64×90 格，按整数格贴到世界坐标 (col×96, row×96)。
 * - `map.standees`：9 种立物（假山/花坛/残碑/绿篱/宫灯/废谕堆/废稿匣=复用旧地图宝箱/海棠盛/枯枝；摊棚 2026-12-29 移除）；
 *   2026-12-31 批次 C 起再加 `stoneBench`（石凳）/ `well`（八角井栏）。
 * - `walk`：蒋妃形态探索用 8 向行走 sheet（帧数/帧宽见 `KUNNING_WALK_FRAME`）。
 * - `clue`：爱心手谕特写（3-C/线索界面）。
 * - `sfx`：泉鸣叮咚 / 水心成形 / 心防碎裂 / 宫门开启。
 */
export const KUNNING_ASSET_KEYS = {
  map: {
    terrain: [
      'img.map.ch01.kunning.terrain0',
      'img.map.ch01.kunning.terrain1',
      'img.map.ch01.kunning.terrain2',
      'img.map.ch01.kunning.terrain3',
      'img.map.ch01.kunning.terrain4',
      'img.map.ch01.kunning.terrain5',
      'img.map.ch01.kunning.terrain6',
      'img.map.ch01.kunning.terrain7',
      'img.map.ch01.kunning.terrain8',
      'img.map.ch01.kunning.terrain9',
      'img.map.ch01.kunning.terrain10',
      'img.map.ch01.kunning.terrain11',
      'img.map.ch01.kunning.terrain12',
      'img.map.ch01.kunning.terrain13',
      'img.map.ch01.kunning.terrain14',
      'img.map.ch01.kunning.terrain15',
      'img.map.ch01.kunning.terrain16',
      'img.map.ch01.kunning.terrain17',
      'img.map.ch01.kunning.terrain18',
      'img.map.ch01.kunning.terrain19',
    ] as const,
    standees: {
      // 2026-12-30 地图美化：假山/宫灯/海棠树/芦苇/牡丹/玉簪直接复用慈宁宫立物（由 ch01.cining bundle 提供）。
      rockery: CINING_ASSET_KEYS.map.standees.rockery,
      lantern: CINING_ASSET_KEYS.map.standees.lantern,
      treeBloom: CINING_ASSET_KEYS.map.standees.treeBloom,
      treeBare: CINING_ASSET_KEYS.map.standees.treeBare,
      reeds: CINING_ASSET_KEYS.map.standees.reeds,
      peony: CINING_ASSET_KEYS.map.standees.peonyMain,
      peonyWhite: CINING_ASSET_KEYS.map.standees.peonyWhite,
      peonyPink: CINING_ASSET_KEYS.map.standees.peonyPink,
      hosta: CINING_ASSET_KEYS.map.standees.hosta,
      // 2027-01-01 两宫补景轮：5 种新立物 + 石桌/铜缸等（由 ch01.cining bundle 提供）。
      stoneTable: CINING_ASSET_KEYS.map.standees.stoneTable,
      bronzeVat: CINING_ASSET_KEYS.map.standees.bronzeVat,
      flowerClusterPink: CINING_ASSET_KEYS.map.standees.flowerClusterPink,
      flowerClusterIris: CINING_ASSET_KEYS.map.standees.flowerClusterIris,
      stoneSpire: CINING_ASSET_KEYS.map.standees.stoneSpire,
      // 坤宁宫专属立物（游戏素材大师 Seedream 5.5 原生 Alpha 生成）。
      flowerpot: 'img.map.ch01.kunning.standee.flowerpot',
      censer: 'img.map.ch01.kunning.standee.censer',
      crane: 'img.map.ch01.kunning.standee.crane',
      edictPile: 'img.map.ch01.kunning.standee.edictPile',
      // 2026-12-31 绿篱返工：坤宁宫专属正俯视绿篱（384×192 源图，显示 192×96）；慈宁宫仍用 cining 的 hedgeH。
      hedge: 'img.map.ch01.kunning.standee.hedge',
      // 2026-12-31 批次 C 新增（南横街补空；源图 2× 显示尺寸）。
      stoneBench: 'img.map.ch01.kunning.standee.stoneBench',
      well: 'img.map.ch01.kunning.standee.well',
    } as const,
    /** 莲池水面荷叶莲花簇（正俯视 AI 透明图，运行时贴在水面层）。 */
    lotusCluster: 'img.map.ch01.kunning.lotusCluster',
  },
  cg: {
    /** 3-B 食堂回忆全屏 CG（两张差分：发呆被碰 → 回神脸红），带 cg cue 不叠半身立绘。 */
    flashbackA: 'img.cg.ch01.kunning.flashbackA',
    flashbackB: 'img.cg.ch01.kunning.flashbackB',
  } as const,
  clue: 'img.kunning.edict_clue',
  walk: {
    down: 'img.char.kunning.jiangfei_walk_down',
    up: 'img.char.kunning.jiangfei_walk_up',
    left: 'img.char.kunning.jiangfei_walk_left',
    right: 'img.char.kunning.jiangfei_walk_right',
    downLeft: 'img.char.kunning.jiangfei_walk_down_left',
    downRight: 'img.char.kunning.jiangfei_walk_down_right',
    upLeft: 'img.char.kunning.jiangfei_walk_up_left',
    upRight: 'img.char.kunning.jiangfei_walk_up_right',
  } satisfies Record<Facing8, string>,
  sfx: {
    waterChime: 'audio.sfx.kunning_water_chime',
    heartForm: 'audio.sfx.kunning_heart_form',
    barrierShatter: 'audio.sfx.kunning_barrier_shatter',
    gateOpen: 'audio.sfx.kunning_gate_open',
  },
} as const;

/** 蒋妃形态行走 sheet 元数据（assets manifest 产出后校准；总宽 ≤4096）。 */
export const KUNNING_WALK_FRAME = { width: 224, height: 400, count: 18 } as const;
