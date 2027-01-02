/**
 * 原生 Phaser 渲染层级契约（Compose UI 在世界与过场之上，教学遮罩覆盖 Compose）。
 *
 * 层次从下到上：
 *   background → props → markers → fog → headerScrim → characters → headerMask → questMarker → effects → input → cinematic → cg → debug
 *
 * 规则：
 * - 背景/道具/角色/CG 的 depth 只能从这里取，不允许在场景里写魔法数字。
 * - 角色按脚底 y 排序：`characterDepth(feetY, mapHeight)`；大地图必须有界，否则会盖过 effects/cg。
 * - **迷雾必须在角色之下**（`fog < characters`）。曾经把 fog 放在角色之上（2500 > 1900），
 *   结果 245px 高的角色（≈3.5 格）头一伸进北边未探索格，整块黑幕就把上半身吃掉——
 *   看起来就是「人被切了一半」。敌人的隐蔽改由各自的 alpha（`npcSeen()`）负责，不需要雾来盖人。
 * - Compose UI（HUD/对话/按钮）由 MVVM 层负责；它的 UIRoot depth 固定为 `UI_ROOT_DEPTH`。
 */
export const LAYERS = {
  /** 地图/战斗背景。 */
  background: 0,
  /** 地图家具、战斗地面贴花等静态道具。 */
  props: 100,
  /** 交互点、地面箭头、地图标记。 */
  markers: 200,
  /** 角色基准层；实际 depth = characters + 有界映射（见 characterDepth）。 */
  characters: 1000,
  /**
   * 视野迷雾：在地图标记之上、**角色之下**。
   *
   * 迷雾是"地面上的黑暗"，不是"盖在所有东西上的黑布"：角色站进暗处也要看得见自己。
   * 因此它必须低于 `characters`（角色 depth 1000–1900），只高于 `markers`（区域名/门牌）。
   */
  fog: 500,
  /**
   * 页眉衬底（`hud-kit` 的 `addHeaderScrim` 里的渐隐衬底 Image）：页眉文字的底色，
   * 必须压在**全部世界雾层之上**，仍低于角色 `characters`(1000)。
   *
   * 视野白雾在 `fog`(500)，它上面还有两层全图薄雾 TileSprite（`fog + 1` 与 `fog + 1.6`，
   * 随镜头滚动并逐帧漂移）。衬底曾取 `fog + 1`，被薄雾盖过去 → 角色走动时雾和地砖从 HUD
   * 文字笔画下面滑过，字形边缘逐帧变色，看起来就是「地图」两个字在发颤（2026-12-31）。
   * 所以页眉衬底单列一层：高于 `fog + 1.6`，仍低于角色 `characters`(1000)，负责页眉内容带
   * （顶边 → `HEADER_SCRIM_SOLID`）以下的收尾渐变，避免把那段里的角色/宝箱压暗。
   * 内容带内那块不透明黑底由 `headerMask`(2400) 盖住全部世界物件（2027-01-02 邮件 uid=299）。
   */
  headerScrim: 502,
  /**
   * 页眉遮罩（`hud-kit` 的 `addHeaderScrim` 里的不透明遮罩 Image，2027-01-02 邮件 uid=299）。
   *
   * 慈宁宫顶部黑带里露出红金宝箱：页眉内容带内衬底完全不透明，但衬底本身在
   * `headerScrim`(502)，而宝箱/角色/立物/墙檐都按 `characterDepth()` 落在 1000–1900 带，
   * 于是全世界物件都画在黑带之上。这里单列一层专门盖住内容带内的**全部世界物件**：
   * - **高于世界物件最高档**：`characters`(1000) + 有界映射 900 = 1900（坤宁宫个别同表
   *   附加 +4，仍 < 2000）；`characterDepth()` 带内的角色、敌人、宝箱、立物、墙檐全被盖住；
   * - **低于任务星标** `questMarker`(2600)：屏内黄色五角星落在顶部带内也要盖在黑带之上；
   * - 更低地低于屏幕层出屏蓝箭头 `SCREEN_LAYERS.questArrow`(6900) 与 Compose UI
   *   （`UI_ROOT_DEPTH`=10000）：不会压暗箭头/星标/任何 HUD 按钮；
   * - 世界特效 `effects`(3000) 及以上照旧在遮罩之上（与星标同一既有口径）。
   * 只铺页眉内容带 `-HEADER_SCRIM_BLEED .. HEADER_SCRIM_SOLID` 的不透明段；
   * 随页眉可见性一起显示/收起、不设命中区（不吃点击）；内容带以下的渐隐仍由 `headerScrim`(502) 负责。
   */
  headerMask: 2400,
  /**
   * 任务追踪的「目标星标」（2026-12-12 邮件 256 第 2 条：目标是黄色五角星）。
   *
   * 两个必须：
   * - **必须压在迷雾之上**（`> fog`）：追踪目标常常还没探索过（屏风、草堆、传膳门），
   *   放进 `markers`(200) 会被暗幕吃掉——那正好是「往哪走」这条信息本身；
   * - **必须高于角色动画带的顶端**（`characterDepth()` 最高 1900）：星标钉在头顶/物件上方，
   *   走路时不能被下一个角色的贴图盖住；但仍低于 `effects`(3000) 与 CG/cinematic，
   *   更远低于 Compose UIRoot（10000），不会压住 HUD/弹窗。
   *
   * 2026-12-12 邮件 256 之前这里是 `guide: 520`（脚下天蓝指引盘的深度）。
   * 用户原话「现在的蓝色圈加箭头在日常里出现画风太突兀，不要了」→ 盘整个退场，
   * 常量按新语义改名，**不要**再建回一个叫 `guide` 的层。
   */
  questMarker: 2600,
  /** 世界内特效（飘字、交互气泡、光效）。 */
  effects: 3000,
  /** 原生输入层（摇杆等），在特效之上、章节卡之下。 */
  input: 3200,
  /** 章节卡、过场黑边等电影化原生层。 */
  cinematic: 4000,
  /** 全屏剧情 CG；必须盖住角色和世界特效。 */
  cg: 5000,
  /** 碰撞/调试覆盖层。 */
  debug: 6000,
} as const;

/**
 * 屏幕层（过场专用）：不随镜头缩放、永远盖在世界之上、又在 Compose UI 之下。
 *
 * 这一层的存在就是为了不再出现「立绘被太监挡住」「黑边压不住角色」这类问题：
 * 只要是贴在屏幕上的东西（立绘、遮幅、字卡、速度线、硬切），depth 只能从这里取。
 */
export const SCREEN_LAYERS = {
  /**
   * 任务追踪的「屏幕边界箭头」（2026-12-12 邮件 256 第 2 条：目标出屏时指方向的蓝色三角）。
   *
   * 它属于自由活动的 HUD：钉在屏幕上（`setScrollFactor(0)`）、在世界层与所有过场层之下，
   * 所以取屏幕带里最小的一档。压在世界层之上是硬要求——目标可能在屏幕任何一侧，
   * 箭头必须画在地图/角色之上；低于立绘/遮幅则保证过场开始后（虽然我们也会主动隐藏）
   * 不会盖到演出。
   */
  questArrow: 6900,
  /** 半身立绘：盖住世界，但**在遮幅之下**（遮幅是"裁画面"，要能切到立绘）。 */
  portrait: 6950,
  /** 集中线/速度线。 */
  speedlines: 7000,
  /** 上下遮幅（电影画幅）。 */
  letterbox: 7020,
  /** 定格字卡：在遮幅之上，不能被黑边吃掉。 */
  stamp: 7040,
  /** 硬切色块：屏幕层最上面。 */
  cut: 7060,
} as const;

/** Compose UIRoot 的 depth；必须高于世界与过场。 */
export const UI_ROOT_DEPTH = 10000;
/** 强引导只露出指定的 HUD、模态控件或场景操作区。 */
export const SPOTLIGHT_DEPTH = UI_ROOT_DEPTH + 1;

export function characterDepth(feetY: number, maxFeetY = 1600): number {
  const max = Number.isFinite(maxFeetY) && maxFeetY > 0 ? maxFeetY : 1600;
  const y = Number.isFinite(feetY) ? feetY : 0;
  const ratio = Math.min(1, Math.max(0, y / max));
  return LAYERS.characters + Math.round(ratio * 900);
}

/**
 * 只有 depth 真的变化时才写回 Phaser 对象（返回是否写入）。
 *
 * Phaser 的 `depth` setter 无条件 `displayList.queueDepthSort()`，而 `Systems.render` 每次
 * 遇到 `sortChildrenFlag` 都会把**整张显示列表**重新排序（坤宁宫约 3200 个对象）。
 * 角色/敌人的 `sync()` 每帧甚至静止时也会调用 `setDepth(characterDepth(y))`，于是即使画面
 * 完全静止也每帧全表排序。depth 是整数档（characterDepth 取整），同值写入没有视觉意义，
 * 统一经本函数跳过即可把「静止帧重排」降到 0；真正变 depth 的帧照常排序。
 */
export function setDepthIfChanged(
  target: { readonly depth: number; setDepth(value: number): unknown },
  depth: number,
): boolean {
  if (target.depth === depth) return false;
  target.setDepth(depth);
  return true;
}
