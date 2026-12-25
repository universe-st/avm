/**
 * 慈宁宫 C4 机关模块：身份门、重映、钥匙门、左右桥闩、四狮水路、北出口。
 *
 * 结构：
 * - 规则全部在 `src/map/core/cining-puzzle.ts`（纯函数、无 Phaser）；
 * - 文案全部在 `src/story/cining-puzzle.ts`；
 * - 本文件只做三件事：把状态变化落到 `ctx.state` 并 `ctx.changed()`、
 *   按规则驱动程序美术（`cining-puzzles-art.ts`）、给场景提供 `action()/objective()/marker()`。
 *
 * 与其它模块的边界（见 `docs/CINING-IMPLEMENTATION.md`）：
 * - 点位与动态格**唯一来源**是 C1 的 `CINING_POINTS` / `CINING_GATES`，经
 *   `ciningPuzzleLayoutFromPoints()` 传入；本文件不保留 fallback 坐标；
 * - 掌花太监的身份判定、重映影子本体/视锥、钥匙掉落物都由 C3 `enemies` 负责；
 *   这里只读 `flowerIdentity` / `disguiseId` / `echoAvailable`，只调 `startEcho()`；
 * - 静态池水、岸线、宫墙、地面、海棠倒影由 C6 `garden` 画；这里只画动态件；
 * - 周目/存档与状态持久化由 C5 `state` + `ctx.changed()` 负责；
 * - 交互金圈、底部按钮文案（`interactHint`）、顶部目标行由 C2 场景负责。
 */
import Phaser from 'phaser';
import { tileCenter } from '../map/core/room';
import { hasLineOfSight } from '../map/core/vision';
import type { MapPoint } from '../map/types';
import {
  CINING_LION_TARGET,
  ciningBridgeSpan,
  ciningGateOpening,
  ciningLionAlignedFlags,
  ciningLionDirection,
  ciningPuzzleStage,
  completeCiningExit,
  deriveCiningEchoAvailable,
  isCiningNorthArchOpen,
  openCiningFlowerGate,
  pickCiningPuzzleAction,
  raiseCiningBridge,
  rotateCiningLion,
  syncCiningDoubleBolts,
  unlockCiningBellGate,
  type CiningGateOpening,
  type CiningPuzzleActionId,
  type CiningPuzzleLayout,
  type CiningPuzzleStage,
  type CiningPuzzleWorldPoints,
  type CiningTilePoint,
} from '../map/core/cining-puzzle';
import {
  ciningLionWaterNotice,
  ciningPuzzleActionLabel,
  ciningPuzzleObjective,
  ciningQuestRows,
  CINING_PUZZLE_NOTICES,
  CINING_QUEST_DEFS,
  type CiningQuestId,
} from '../story/cining-puzzle';
import { questView, type QuestView } from '../story/quests';
import { audioDirector } from '../audio/audio-director';
import { ciningSfx } from '../audio/cining-sound';
import { CH01_ASSET_KEYS, CH01_KITCHEN_ASSET_KEYS, PALACE_ASSET_KEYS, UI_CLICK_KEY } from '../assets/keys';
import type { CiningAction, CiningContext, CiningPuzzlesApi } from '../scenes/cining-context';
import { CiningLionVisual } from './cining-lion-art';
import { lionChannelEnds, lionHeading } from './cining-lion-turn';
import {
  CINING_PUZZLE_TEXTURES,
  CiningBridgeSeatVisual,
  CiningBridgeVisual,
  CiningDoubleBoltsVisual,
  CiningEchoWindowVisual,
  CiningExitVisual,
  CiningGateVisual,
  CiningLockVisual,
  CiningMirrorVisual,
  CiningWaterways,
  ensureCiningPuzzleTextures,
  type CiningLionWaterLayout,
} from './cining-puzzles-art';

/**
 * C4 只依赖 C3 的这几个只读字段与一个方法（结构类型）。
 *
 * `CiningEnemiesApi` 是场景持有的完整接口；测试可以只传这个子集。
 */
export interface CiningPuzzleEnemies {
  readonly disguiseId: string | null;
  readonly flowerIdentity?: boolean;
  readonly echoAvailable?: boolean;
  startEcho?(): void;
}

/** 场景上下文里 C4 实际用到的最小形状（`CiningContext` 直接满足）。 */
export type CiningPuzzleContext = Pick<
  CiningContext,
  'scene' | 'room' | 'state' | 'player' | 'visible' | 'explored' | 'notify' | 'changed' | 'guideEvent'
> & {
  readonly reduced?: boolean;
  readonly preview?: boolean;
  readonly isWorldPaused?: () => boolean;
  readonly now?: () => number;
};

const LION_INDEX: Partial<Record<CiningPuzzleActionId, 0 | 1 | 2 | 3>> = {
  lion0: 0,
  lion1: 1,
  lion2: 2,
  lion3: 3,
};

const LION_REACH_TILES = 1.85;

function offset(point: MapPoint, dir: { readonly x: number; readonly y: number }, distance: number): MapPoint {
  return { x: point.x + dir.x * distance, y: point.y + dir.y * distance };
}

/** 音效键优先级：优先专用音色，缺资源时退回慈宁宫必带的御膳房/UI 音。 */
type SoundSlot =
  | 'stoneTurn'
  | 'stoneWrong'
  | 'water'
  | 'mirror'
  | 'bell'
  | 'latch'
  | 'door'
  | 'echo'
  | 'reject';

const SOUND_KEYS: Readonly<Record<SoundSlot, readonly string[]>> = {
  stoneTurn: [PALACE_ASSET_KEYS.sfx.rumble, CH01_KITCHEN_ASSET_KEYS.audio.door],
  stoneWrong: [PALACE_ASSET_KEYS.sfx.knock, CH01_KITCHEN_ASSET_KEYS.audio.door],
  water: [PALACE_ASSET_KEYS.sfx.whoosh, CH01_KITCHEN_ASSET_KEYS.audio.door],
  mirror: [PALACE_ASSET_KEYS.sfx.servo, CH01_KITCHEN_ASSET_KEYS.audio.latch],
  bell: [CH01_ASSET_KEYS.audio.chapterChime, CH01_KITCHEN_ASSET_KEYS.audio.latch],
  latch: [CH01_KITCHEN_ASSET_KEYS.audio.latch, UI_CLICK_KEY],
  door: [CH01_KITCHEN_ASSET_KEYS.audio.door, UI_CLICK_KEY],
  echo: [PALACE_ASSET_KEYS.sfx.servo, CH01_KITCHEN_ASSET_KEYS.audio.latch],
  reject: [UI_CLICK_KEY],
};

export class CiningPuzzles implements CiningPuzzlesApi {
  private readonly ctx: CiningPuzzleContext;
  private readonly enemies: CiningPuzzleEnemies;
  private readonly layout: CiningPuzzleLayout;
  private readonly scene: Phaser.Scene;
  private readonly tileSize: number;

  private readonly flowerGate: CiningGateVisual;
  private readonly bellGate: CiningGateVisual;
  private readonly boltGate: CiningGateVisual;
  private readonly archGate: CiningGateVisual | null;
  private readonly exitVisual: CiningExitVisual;
  private readonly mirrorVisual: CiningMirrorVisual;
  private readonly lockVisual: CiningLockVisual;
  private readonly echoWindow: CiningEchoWindowVisual;
  private readonly westSeat: CiningBridgeSeatVisual;
  private readonly eastSeat: CiningBridgeSeatVisual;
  private readonly westBridge: CiningBridgeVisual;
  private readonly eastBridge: CiningBridgeVisual;
  private readonly bolts: CiningDoubleBoltsVisual;
  private readonly lions: CiningLionVisual[];
  private readonly waterways: CiningWaterways;

  private readonly timers: Phaser.Time.TimerEvent[] = [];
  private destroyed = false;
  private stateSignature = '';
  private echoShown = false;

  constructor(
    ctx: CiningPuzzleContext,
    enemies: CiningPuzzleEnemies = { disguiseId: null },
    layout: CiningPuzzleLayout,
  ) {
    if (!layout) throw new Error('慈宁宫 C4 需要 C1 的 CINING_POINTS / CINING_GATES 生成的布局');
    this.ctx = ctx;
    this.enemies = enemies;
    this.layout = layout;
    this.scene = ctx.scene;
    this.tileSize = ctx.room.tileSize;
    if (!(this.tileSize > 0)) throw new Error('慈宁宫 C4：房间 tileSize 无效');
    const reduced = this.reduced;

    ensureCiningPuzzleTextures(this.scene);

    const tile = this.tileSize;
    const flowerOpening = ciningGateOpening(layout.gates.flower);
    const bellOpening = ciningGateOpening(layout.gates.bell);
    const boltOpening = ciningGateOpening(layout.gates.bolts);
    if (!flowerOpening) throw new Error('慈宁宫 C1 CINING_GATES 缺少花门格（westDoor）');
    if (!bellOpening) throw new Error('慈宁宫 C1 CINING_GATES 缺少铃门格（eastDoor）');
    if (!boltOpening) throw new Error('慈宁宫 C1 CINING_GATES 缺少双闩门格（northGate）');
    const archOpening = ciningGateOpening(layout.gates.arch);
    const westSpan = ciningBridgeSpan(layout.gates.westBridge, layout.westBridge);
    const eastSpan = ciningBridgeSpan(layout.gates.eastBridge, layout.eastBridge);
    if (!westSpan) throw new Error('慈宁宫 C1 CINING_GATES 缺少西桥格（westBridge）');
    if (!eastSpan) throw new Error('慈宁宫 C1 CINING_GATES 缺少东桥格（eastBridge）');

    const flowerCenter = this.tilePoint(flowerOpening.center);
    const bellCenter = this.tilePoint(bellOpening.center);
    const boltCenter = this.tilePoint(boltOpening.center);

    this.flowerGate = new CiningGateVisual({
      scene: this.scene,
      gate: flowerOpening,
      center: flowerCenter,
      tileSize: tile,
      leafTexture: CINING_PUZZLE_TEXTURES.gateWoodLeaf,
      openDirection: 'east',
    });
    this.bellGate = new CiningGateVisual({
      scene: this.scene,
      gate: bellOpening,
      center: bellCenter,
      tileSize: tile,
      leafTexture: CINING_PUZZLE_TEXTURES.gateWoodLeaf,
      openDirection: 'west',
    });
    this.boltGate = new CiningGateVisual({
      scene: this.scene,
      gate: boltOpening,
      center: boltCenter,
      tileSize: tile,
      leafTexture: CINING_PUZZLE_TEXTURES.gateWoodLeaf,
      openDirection: 'north',
    });
    this.archGate = archOpening
      ? new CiningGateVisual({
          scene: this.scene,
          gate: archOpening,
          center: this.tilePoint(archOpening.center),
          tileSize: tile,
          leafTexture: CINING_PUZZLE_TEXTURES.gateStoneLeaf,
          openDirection: 'north',
        })
      : null;

    const exitVisualSpec = this.exitGateOpening();
    this.exitVisual = new CiningExitVisual({
      scene: this.scene,
      gate: exitVisualSpec.opening,
      center: exitVisualSpec.center,
      tileSize: tile,
    });

    this.mirrorVisual = new CiningMirrorVisual({
      scene: this.scene,
      at: flowerCenter,
      scale: tile * 0.82,
    });
    this.lockVisual = new CiningLockVisual({
      scene: this.scene,
      at: bellCenter,
      scale: tile * 1.12,
    });
    const echoPoint = this.tilePoint(layout.echo);
    this.echoWindow = new CiningEchoWindowVisual({
      scene: this.scene,
      at: { x: echoPoint.x, y: echoPoint.y - tile * 0.34 },
      scale: tile * 0.9,
    });

    const westSeatPoint = this.tilePoint(layout.westBridge);
    const eastSeatPoint = this.tilePoint(layout.eastBridge);
    this.westSeat = new CiningBridgeSeatVisual({
      scene: this.scene,
      at: { x: westSeatPoint.x - tile * 0.22, y: westSeatPoint.y },
      side: 'west',
      scale: tile,
    });
    this.eastSeat = new CiningBridgeSeatVisual({
      scene: this.scene,
      at: { x: eastSeatPoint.x + tile * 0.22, y: eastSeatPoint.y },
      side: 'east',
      scale: tile,
    });
    this.westBridge = new CiningBridgeVisual({
      scene: this.scene,
      bridge: westSpan,
      tileSize: tile,
      origin: ctx.room.origin,
      surfaceY: 0,
      keySuffix: 'west',
    });
    this.eastBridge = new CiningBridgeVisual({
      scene: this.scene,
      bridge: eastSpan,
      tileSize: tile,
      origin: ctx.room.origin,
      surfaceY: 0,
      keySuffix: 'east',
    });
    this.bolts = new CiningDoubleBoltsVisual({
      scene: this.scene,
      center: boltCenter,
      tileSize: tile,
    });

    const bases = layout.lions.map((entry) => this.tilePoint(entry)) as unknown as [
      MapPoint,
      MapPoint,
      MapPoint,
      MapPoint,
    ];
    // 水槽以 C1 的 CINING_WATERWORKS 为准（每段从上一尊槽尾到下一尊石钵）；
    // 没传水槽数据时才只按四尊基座与正解方向现场取线（同一份 C1 点位，不另存坐标）。
    const outlets = bases.map((base, index) =>
      offset(base, lionHeading(CINING_LION_TARGET[index]!), tile * 0.69),
    );
    const bowls = bases.map((base, index) =>
      offset(base, lionHeading(CINING_LION_TARGET[(index + 3) % 4]!), -tile * 0.9),
    );
    for (const work of layout.waterworks) {
      const first = work.tiles[0];
      const last = work.tiles.at(-1);
      const source = bases[work.from];
      if (!first || !last || !source || !bases[work.to]) continue;
      [outlets[work.from], bowls[work.to]] = lionChannelEnds(source, this.tilePoint(first), this.tilePoint(last));
    }
    const waterLayout: CiningLionWaterLayout = {
      bases,
      outlets: outlets as unknown as CiningLionWaterLayout['outlets'],
      bowls: bowls as unknown as CiningLionWaterLayout['bowls'],
      inlets: bowls as unknown as CiningLionWaterLayout['inlets'],
    };
    this.lions = bases.map(
      (base, index) =>
        new CiningLionVisual({
          scene: this.scene,
          base,
          cell: layout.lions[index]!,
          visible: ctx.visible,
          explored: ctx.explored,
          // tilesInPolygon 不含近身环境光。只在已知、够得到且真能直视的格上补遮挡。
          nearAndKnown: () => {
            const feet = ctx.player.position;
            return Math.hypot(feet.x - base.x, feet.y - base.y) <= tile * LION_REACH_TILES
              && this.isAnchorKnown(`lion${index}` as CiningPuzzleActionId)
              && hasLineOfSight(ctx.room, feet, base);
          },
          targetAngle: (CINING_LION_TARGET[index] ?? 0) * (Math.PI / 2),
          tileSize: tile,
        }),
    );
    this.waterways = new CiningWaterways({ scene: this.scene, layout: waterLayout, tileSize: tile });

    // 初始同步：已经开启/接通的按「直接落位」，不播开场动画。
    this.syncFromState(true, reduced);
    this.stateSignature = this.signature();
  }

  /* ---------------- 坐标 ---------------- */

  private tilePoint(tilePoint: CiningTilePoint | readonly [number, number]): MapPoint {
    return tileCenter(this.ctx.room, tilePoint[0], tilePoint[1]);
  }

  private get reduced(): boolean {
    return this.ctx.reduced === true;
  }

  /**
   * 出口门洞：C1 的 `exit` 是可站格（草稿定稿为 (28,5)），它北面那一行是壁龛
   * （(27..29,4)）；门画在壁龛北侧的墙上，宽度取壁龛行的连续可走宽。
   */
  private exitGateOpening(): { readonly opening: CiningGateOpening; readonly center: MapPoint } {
    const { exit } = this.layout;
    const room = this.ctx.room;
    const alcoveRow = exit[1] - 1;
    const line = room.ascii[alcoveRow] ?? '';
    const walkable = (col: number): boolean => {
      const ch = line[col];
      return ch === '.' || ch === '~' || ch === 'P' || ch === '=';
    };
    let minCol = exit[0];
    let maxCol = exit[0];
    while (walkable(minCol - 1)) minCol -= 1;
    while (walkable(maxCol + 1)) maxCol += 1;
    const cols = maxCol - minCol + 1;
    const centerCol = (minCol + maxCol) / 2;
    const tile = this.tileSize;
    const center = {
      x: room.origin.x + (centerCol + 0.5) * tile,
      y: room.origin.y + (alcoveRow + 0.5) * tile - tile * 0.5,
    };
    return {
      opening: { axis: 'horizontal', cols, rows: 1, widthCells: cols, center: [centerCol, alcoveRow] },
      center,
    };
  }

  /** 当前布局对应的世界坐标锚点（供 `action()` 的半径判定与场景金圈）。 */
  worldPoints(): CiningPuzzleWorldPoints {
    const layout = this.layout;
    const flowerOpening = ciningGateOpening(layout.gates.flower);
    const bellOpening = ciningGateOpening(layout.gates.bell);
    const boltOpening = ciningGateOpening(layout.gates.bolts);
    return {
      mirror: flowerOpening ? this.tilePoint(flowerOpening.center) : this.tilePoint(layout.mirror),
      echo: this.tilePoint(layout.echo),
      lock: bellOpening ? this.tilePoint(bellOpening.center) : this.tilePoint(layout.lock),
      westBridge: this.tilePoint(layout.westBridge),
      eastBridge: this.tilePoint(layout.eastBridge),
      northGate: boltOpening ? this.tilePoint(boltOpening.center) : this.tilePoint(layout.northGate),
      exit: this.tilePoint(layout.exit),
      lions: layout.lions.map((entry) => this.tilePoint(entry)) as unknown as CiningPuzzleWorldPoints['lions'],
    };
  }

  /** 调试/取证快照（不含存档写入）。 */
  debug(): unknown {
    const state = this.ctx.state;
    return {
      stage: ciningPuzzleStage(state),
      westDoor: state.westDoor,
      eastDoor: state.eastDoor,
      westBridge: state.westBridge,
      eastBridge: state.eastBridge,
      northOpen: state.northOpen,
      hasKey: state.hasKey,
      lions: [...state.lions],
      lionAligned: ciningLionAlignedFlags(state.lions),
      archOpen: isCiningNorthArchOpen(state.lions),
      completed: state.completed,
      echoShown: this.echoShown,
    };
  }

  /* ---------------- 场景接口 ---------------- */

  objective(): string {
    return ciningPuzzleObjective(ciningPuzzleStage(this.ctx.state));
  }

  /** 任务星标：只指向当前目标，且目标格必须已可见/已探索（不剧透雾外）。 */
  marker(): MapPoint | null {
    if (this.destroyed) return null;
    const state = this.ctx.state;
    const stage = ciningPuzzleStage(state);
    const target = this.stageTargetTile(stage, state.lions);
    if (!target) return null;
    if (!this.isTileKnown(target)) return null;
    return this.tilePoint(target);
  }

  /**
   * 任务面板/追踪用快照：已完成 + 当前一条；`target` 只在目标格已知时给出世界坐标。
   * 目标未知（还在雾外）时 `target` 为 null，面板不显示星标、也不泄露坐标。
   */
  questViews(): readonly QuestView[] {
    if (this.destroyed) return [];
    return ciningQuestRows(this.ctx.state).map((row) =>
      questView(CINING_QUEST_DEFS[row.id], row.status, this.questTarget(row.id)),
    );
  }

  /** 某个任务当前可指向的世界坐标；目标格未知（雾外）时返回 null。 */
  questTarget(id: CiningQuestId): MapPoint | null {
    if (this.destroyed) return null;
    const ref = CINING_QUEST_DEFS[id].targetRef;
    const tile = this.questRefTile(ref);
    if (!tile || !this.isTargetKnown(tile)) return null;
    return this.tilePoint(tile);
  }

  /** 任务目标引用 → 房格（门阶段取门洞中心，与机关阶段共用同一份 `stageTargetTile`）。 */
  private questRefTile(ref: string | undefined): CiningTilePoint | null {
    const state = this.ctx.state;
    switch (ref) {
      case 'cining.westGate':
        return this.stageTargetTile('westDoor', state.lions);
      case 'cining.westBridge':
        return this.layout.westBridge;
      case 'cining.eastGate':
        return this.stageTargetTile('eastDoor', state.lions);
      case 'cining.eastBridge':
        return this.layout.eastBridge;
      case 'cining.lions':
        return this.stageTargetTile('lions', state.lions);
      case 'cining.exit':
        return this.layout.exit;
      default:
        return null;
    }
  }

  /** 目标格「已知」：自身或四邻已可见/已探索（石狮基座/门格本身不可站，靠邻格判）。 */
  private isTargetKnown(tile: CiningTilePoint): boolean {
    if (this.isTileKnown(tile)) return true;
    const neighbors: readonly CiningTilePoint[] = [
      [tile[0] - 1, tile[1]],
      [tile[0] + 1, tile[1]],
      [tile[0], tile[1] - 1],
      [tile[0], tile[1] + 1],
    ];
    return neighbors.some((entry) => this.isTileKnown(entry));
  }

  action(): CiningAction | null {
    if (this.destroyed) return null;
    const state = this.ctx.state;
    const echoAvailable = this.echoAvailable();
    const points = this.worldPoints();
    const id = pickCiningPuzzleAction({
      feet: this.ctx.player.position,
      points,
      state,
      echoAvailable,
      radii: {
        mirror: this.tileSize * 1.6,
        echo: this.tileSize * 1.55,
        lock: this.tileSize * 1.6,
        bridge: this.tileSize * 1.75,
        lion: this.tileSize * LION_REACH_TILES,
        exit: this.tileSize * 1.7,
      },
    });
    if (!id) return null;
    // 限制雾外信息：交互锚点所在格必须当前可见或曾经探索。
    if (!this.isAnchorKnown(id)) return null;
    const anchor = this.anchorFor(id, points);
    // 不能隔墙交互：脚底到机关锚点之间必须无遮挡（墙/闭合门格会挡住；终点格本身不算）。
    if (!hasLineOfSight(this.ctx.room, this.ctx.player.position, anchor)) return null;
    return {
      label: ciningPuzzleActionLabel(id),
      at: anchor,
      priority: 10,
      run: () => {
        if (!this.destroyed) this.execute(id);
      },
    };
  }

  update(dtMs: number): void {
    if (this.destroyed) return;
    // state 被整体替换（读档/重进）或字段被别人改动时，按新状态落位。
    const sig = this.signature();
    if (sig !== this.stateSignature) {
      this.stateSignature = sig;
      this.syncFromState(true, true);
    }
    const reduced = this.reduced;
    this.westBridge.update(dtMs);
    this.eastBridge.update(dtMs);
    this.bolts.update(dtMs, reduced);
    for (const lion of this.lions) lion.update(dtMs, reduced);
    this.waterways.syncLions(this.lions);
    this.waterways.update(dtMs, reduced);
    this.westSeat.update(dtMs, reduced);
    this.eastSeat.update(dtMs, reduced);
    const echo = this.echoAvailable();
    this.echoWindow.setAvailable(echo);
    this.echoWindow.update(dtMs, reduced);
  }

  /**
   * 四尊石狮的转向动画是否全部落位（邮件 uid=277 第 4 条）：
   * 逻辑上 `state.lions` 在按下瞬间就是对位方向，但视觉还要转完最后 90°（420ms，reduced 下瞬间落位）。
   * 场景在 G7 的常驻触发里传这个信号，动画未落位时 G7 不播。
   */
  get lionsSettled(): boolean {
    return this.lions.every((lion) => lion.settled);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const timer of this.timers) timer.remove(false);
    this.timers.length = 0;
    this.flowerGate.destroy();
    this.bellGate.destroy();
    this.boltGate.destroy();
    this.archGate?.destroy();
    this.exitVisual.destroy();
    this.mirrorVisual.destroy();
    this.lockVisual.destroy();
    this.echoWindow.destroy();
    this.westSeat.destroy();
    this.eastSeat.destroy();
    this.westBridge.destroy();
    this.eastBridge.destroy();
    this.bolts.destroy();
    for (const lion of this.lions) lion.destroy();
    this.lions.length = 0;
    this.waterways.destroy();
  }

  /* ---------------- 判定辅助 ---------------- */

  private flowerIdentity(): boolean {
    if (typeof this.enemies.flowerIdentity === 'boolean') return this.enemies.flowerIdentity;
    return this.enemies.disguiseId === 'flower';
  }

  private echoAvailable(): boolean {
    const state = this.ctx.state;
    if (state.westDoor) return false;
    if (typeof this.enemies.echoAvailable === 'boolean') return this.enemies.echoAvailable;
    return deriveCiningEchoAvailable(state, this.enemies.disguiseId);
  }

  private anchorFor(id: CiningPuzzleActionId, points: CiningPuzzleWorldPoints): MapPoint {
    switch (id) {
      case 'mirror':
        return points.mirror;
      case 'echo':
        return points.echo;
      case 'lock':
        return points.lock;
      case 'westBridge':
        return points.westBridge;
      case 'eastBridge':
        return points.eastBridge;
      case 'exit':
        return points.exit;
      default: {
        const index = LION_INDEX[id] ?? 0;
        return points.lions[index];
      }
    }
  }

  private anchorTile(id: CiningPuzzleActionId): CiningTilePoint {
    const layout = this.layout;
    switch (id) {
      case 'mirror':
        return ciningGateOpening(layout.gates.flower)?.center ?? layout.mirror;
      case 'echo':
        return layout.echo;
      case 'lock':
        return ciningGateOpening(layout.gates.bell)?.center ?? layout.lock;
      case 'westBridge':
        return layout.westBridge;
      case 'eastBridge':
        return layout.eastBridge;
      case 'exit':
        return layout.exit;
      default: {
        const index = LION_INDEX[id] ?? 0;
        return layout.lions[index] ?? layout.lions[0];
      }
    }
  }

  private isTileKnown(tile: CiningTilePoint): boolean {
    const seen = (entry: CiningTilePoint): boolean => {
      const col = Math.floor(entry[0]);
      const row = Math.floor(entry[1]);
      const key = `${col},${row}`;
      return this.ctx.visible.has(key) || this.ctx.explored.has(key);
    };
    return seen(tile);
  }

  private isAnchorKnown(id: CiningPuzzleActionId): boolean {
    const anchor = this.anchorTile(id);
    if (this.isTileKnown(anchor)) return true;
    // 锚点常是不可走物件格（石狮基座 'o'、门格 '#'），视野多边形不一定把物件格本身收进来；
    // 只要它四邻任一格已可见/已探索，就算玩家已经知道眼前这个机关（不泄雾外）。
    const neighbors: readonly CiningTilePoint[] = [
      [anchor[0] - 1, anchor[1]],
      [anchor[0] + 1, anchor[1]],
      [anchor[0], anchor[1] - 1],
      [anchor[0], anchor[1] + 1],
    ];
    if (neighbors.some((entry) => this.isTileKnown(entry))) return true;
    // 镜子/锁的可站格就在门格旁边；站在上面时它也应当已可见/已探索。
    if (id === 'mirror') return this.isTileKnown(this.layout.mirror);
    if (id === 'lock') return this.isTileKnown(this.layout.lock);
    return false;
  }

  private stageTargetTile(stage: CiningPuzzleStage, lions: readonly number[]): CiningTilePoint | null {
    const layout = this.layout;
    switch (stage) {
      case 'westDoor':
        return ciningGateOpening(layout.gates.flower)?.center ?? layout.mirror;
      case 'westBridge':
        return layout.westBridge;
      case 'eastDoor':
        return ciningGateOpening(layout.gates.bell)?.center ?? layout.lock;
      case 'eastBridge':
        return layout.eastBridge;
      case 'lions': {
        const aligned = ciningLionAlignedFlags(lions);
        const index = aligned.findIndex((flag) => !flag);
        return layout.lions[index >= 0 ? index : 0] ?? null;
      }
      case 'exit':
        return layout.exit;
      default:
        return null;
    }
  }

  private signature(): string {
    const s = this.ctx.state;
    return `${s.westDoor ? 1 : 0}${s.eastDoor ? 1 : 0}${s.westBridge ? 1 : 0}${s.eastBridge ? 1 : 0}${s.northOpen ? 1 : 0}${s.completed ? 1 : 0}|${s.lions.join(',')}`;
  }

  /* ---------------- 状态 → 表现 ---------------- */

  private syncFromState(instant: boolean, _reduced: boolean): void {
    const state = this.ctx.state;
    const bothBridges = state.westBridge && state.eastBridge;
    // 两桥与是双闩的唯一条件；读档恢复时如果字段落后于两桥，这里幂等补齐。
    if (state.northOpen !== bothBridges) {
      syncCiningDoubleBolts(state);
    }

    this.flowerGate.setOpen(state.westDoor, instant);
    if (state.westDoor) this.mirrorVisual.setRestored(true);
    this.bellGate.setOpen(state.eastDoor, instant);
    if (state.eastDoor) this.lockVisual.setOpened(true);

    // 半桥视觉 = 真正可走的那一档：C1 `ciningRoom` 的 westDeck/eastDeck 同口径
    // （桥升起且各自门已开）。两个桥无论升没升都显式落位：
    // 未升起 → setRaisedInstant(false)（水下 34px、alpha 0.22、不亮）；升起 → 原位 alpha 1 亮。
    const westRaised = state.westBridge && state.westDoor;
    const eastRaised = state.eastBridge && state.eastDoor;
    this.westBridge.setRaisedInstant(westRaised);
    this.eastBridge.setRaisedInstant(eastRaised);
    if (westRaised) this.westSeat.setRaised(true);
    if (eastRaised) this.eastSeat.setRaised(true);
    this.bolts.setState(state.westBridge, state.eastBridge, true);
    this.boltGate.setOpen(state.northOpen && bothBridges, instant);

    const archOpen = isCiningNorthArchOpen(state.lions);
    this.archGate?.setOpen(archOpen, instant);
    const aligned = ciningLionAlignedFlags(state.lions);
    for (let i = 0; i < this.lions.length; i += 1) {
      const direction = ciningLionDirection(state.lions, i);
      this.lions[i]?.setState(direction, aligned[i] ?? false);
    }
    this.waterways.syncLions(this.lions);
    if (state.completed) this.exitVisual.look(true);
    this.echoWindow.setAvailable(this.echoAvailable());
  }

  /** 同步但不覆盖已经播开的动画（转动/升桥由各自事务直接驱动）。 */
  private refreshDerived(): void {
    const state = this.ctx.state;
    this.waterways.syncLions(this.lions);
    this.bolts.setState(state.westBridge, state.eastBridge, true);
    this.stateSignature = this.signature();
  }

  /* ---------------- 执行交互 ---------------- */

  private execute(id: CiningPuzzleActionId): void {
    switch (id) {
      case 'mirror':
        this.onMirror();
        return;
      case 'echo':
        this.onEcho();
        return;
      case 'lock':
        this.onLock();
        return;
      case 'westBridge':
        this.onBridge('west');
        return;
      case 'eastBridge':
        this.onBridge('east');
        return;
      case 'exit':
        this.onExit();
        return;
      default:
        this.onLion(LION_INDEX[id] ?? 0);
    }
  }

  private onMirror(): void {
    const state = this.ctx.state;
    const identityOk = this.flowerIdentity();
    const result = openCiningFlowerGate(state, identityOk);
    if (!result.ok) {
      this.mirrorVisual.shake();
      this.play('reject', { volume: 0.4, rate: 0.8 });
      this.ctx.notify(
        this.enemies.disguiseId === null
          ? CINING_PUZZLE_NOTICES.mirrorNotDisguised
          : CINING_PUZZLE_NOTICES.mirrorWrongDisguise,
      );
      // 解谜引导 G3-W：首次在花门前照镜被拒（未伪装 / 错身份）时由场景播一次。
      this.ctx.guideEvent?.('mirror-rejected');
      return;
    }
    if (result.reason === 'already-open') return;
    this.mirrorVisual.setRestored(this.reduced, () => {
      this.play('latch', { volume: 0.42, rate: 0.85 });
    });
    this.flowerGate.setOpen(true, this.reduced);
    this.play('mirror', { volume: 0.5, rate: 1.15 });
    this.after(() => this.play('door', { volume: 0.5, rate: 1.05 }), this.reduced ? 40 : 260);
    this.ctx.notify(CINING_PUZZLE_NOTICES.mirrorOpened);
    this.stateSignature = this.signature();
    this.ctx.changed();
  }

  private onEcho(): void {
    if (!this.echoAvailable() || typeof this.enemies.startEcho !== 'function') {
      this.ctx.notify(CINING_PUZZLE_NOTICES.echoUnavailable);
      return;
    }
    this.echoShown = true;
    this.enemies.startEcho();
    this.echoWindow.flash();
    this.play('echo', { volume: 0.42, rate: 1.1 });
    this.ctx.notify(CINING_PUZZLE_NOTICES.echoStarted);
  }

  private onLock(): void {
    const state = this.ctx.state;
    const result = unlockCiningBellGate(state);
    if (!result.ok) {
      this.lockVisual.rattle();
      this.play('reject', { volume: 0.42, rate: 0.78 });
      this.ctx.notify(
        state.keyDrop ? CINING_PUZZLE_NOTICES.lockKeyOnGround : CINING_PUZZLE_NOTICES.lockNoKey,
      );
      // 解谜引导 G3-E：首次无钥开锁被拒时由场景播一次（已先拾钥则走 G3-E 分支 B）。
      this.ctx.guideEvent?.('lock-rejected');
      return;
    }
    if (result.reason === 'already-open') return;
    this.lockVisual.setOpened(this.reduced);
    this.bellGate.setOpen(true, this.reduced);
    this.play('bell', { volume: 0.5, rate: 1.1 });
    this.play('latch', { volume: 0.46, rate: 1.0 });
    this.after(() => this.play('door', { volume: 0.48, rate: 1.0 }), this.reduced ? 40 : 280);
    this.ctx.notify(CINING_PUZZLE_NOTICES.lockOpened);
    this.stateSignature = this.signature();
    this.ctx.changed();
  }

  private onBridge(side: 'west' | 'east'): void {
    const state = this.ctx.state;
    const result = raiseCiningBridge(state, side);
    if (!result.ok) {
      this.ctx.notify(
        side === 'west'
          ? CINING_PUZZLE_NOTICES.westBridgeDoorClosed
          : CINING_PUZZLE_NOTICES.eastBridgeDoorClosed,
      );
      return;
    }
    if (result.reason === 'already-raised') return;
    if (side === 'west') {
      this.westSeat.setRaised(this.reduced);
      this.westBridge.raise(this.reduced);
      this.ctx.notify(CINING_PUZZLE_NOTICES.westBridgeRaised);
    } else {
      this.eastSeat.setRaised(this.reduced);
      this.eastBridge.raise(this.reduced);
      this.ctx.notify(CINING_PUZZLE_NOTICES.eastBridgeRaised);
    }
    this.play('latch', { volume: 0.42, rate: side === 'west' ? 1.08 : 1.22 });
    this.after(() => this.play('water', { volume: 0.38, rate: 1.25 }), this.reduced ? 30 : 200);
    this.refreshDerived();
    if (result.boltsOpenedNow) {
      this.boltGate.setOpen(true, this.reduced);
      this.after(() => {
        this.play('latch', { volume: 0.5, rate: 0.78 });
        this.play('water', { volume: 0.34, rate: 0.9 });
      }, this.reduced ? 60 : 420);
      this.after(
        () => this.ctx.notify(CINING_PUZZLE_NOTICES.bothBridges),
        this.reduced ? 80 : 480,
      );
    }
    this.ctx.changed();
  }

  private onLion(index: 0 | 1 | 2 | 3): void {
    const state = this.ctx.state;
    if (!state.northOpen) {
      // 够不到狮庭时不该出现交互；防御性提示。
      this.ctx.notify(CINING_PUZZLE_NOTICES.lionLocked);
      return;
    }
    const result = rotateCiningLion(state, index);
    if (!result.ok) {
      if (result.reason === 'lions-locked') this.ctx.notify(CINING_PUZZLE_NOTICES.lionLocked);
      return;
    }
    const rotation = result.rotation;
    this.lions[index]?.rotateTo(rotation.to, rotation.aligned, this.reduced);
    this.refreshDerived();
    // 石狮转动与机关同步：与 `rotateTo` 同一拍触发；2026-12-20 邮件 uid=263 起提高可听度
    // （`stoneTenon` 补中高频石磨/石落层，音量 0.6/0.46；减弱动效仍播，静音由 settings 管）。
    this.play('stoneTurn', {
      volume: rotation.aligned ? 0.6 : 0.46,
      rate: rotation.aligned ? 0.82 : 0.62,
    });
    if (rotation.aligned) {
      this.after(() => this.play('water', { volume: 0.4, rate: 1.35 }), this.reduced ? 30 : 240);
    } else {
      this.after(() => this.play('stoneWrong', { volume: 0.32, rate: 0.72 }), this.reduced ? 30 : 180);
    }
    if (rotation.solved) {
      this.ctx.notify(CINING_PUZZLE_NOTICES.lionsSolved);
    } else if (rotation.aligned) {
      this.ctx.notify(ciningLionWaterNotice(index));
    } else {
      this.ctx.notify(CINING_PUZZLE_NOTICES.lionMisaligned);
    }
    if (rotation.archOpenedNow) {
      this.archGate?.setOpen(true, this.reduced);
      this.after(() => {
        this.play('latch', { volume: 0.5, rate: 0.76 });
        this.play('door', { volume: 0.5, rate: 0.85 });
      }, this.reduced ? 80 : 520);
      this.after(
        () => this.ctx.notify(CINING_PUZZLE_NOTICES.northArchOpened),
        this.reduced ? 120 : 640,
      );
    }
    this.ctx.changed();
  }

  private onExit(): void {
    const state = this.ctx.state;
    const result = completeCiningExit(state);
    this.exitVisual.look(this.reduced);
    this.play('bell', { volume: 0.32, rate: 0.7 });
    this.ctx.notify(
      result.reason === 'already-complete'
        ? CINING_PUZZLE_NOTICES.exitRepeat
        : CINING_PUZZLE_NOTICES.exitCompleted,
    );
    if (result.reason === 'completed') {
      this.stateSignature = this.signature();
      this.ctx.changed();
    }
  }

  /* ---------------- 小工具 ---------------- */

  private play(slot: SoundSlot, options: { volume?: number; rate?: number } = {}): void {
    // C6 专用音色（本地 Web Audio 合成）：石榫 / 接水 / 铜铃。
    // 合成不可用（HTML5 音频模式、抛错）时静默回落到下面的资源键兜底，绝不阻断机关。
    try {
      if (!ciningSfx.ready) ciningSfx.attach(this.scene);
      const played =
        slot === 'stoneTurn'
          ? ciningSfx.stoneTenon({
              // onLion 对位时 rate=0.82，错位=0.62：直接由 rate 推「是否对位」。
              aligned: (options.rate ?? 0.62) >= 0.8,
              ...(options.volume === undefined ? {} : { volume: options.volume }),
            })
          : slot === 'water'
            ? ciningSfx.waterIntake({
                ...(options.volume === undefined ? {} : { volume: options.volume }),
                ...(options.rate === undefined ? {} : { rate: options.rate }),
              })
            : slot === 'bell'
              ? ciningSfx.bronzeBell({
                  ...(options.volume === undefined ? {} : { volume: options.volume }),
                  ...(options.rate === undefined ? {} : { rate: options.rate }),
                })
              : false;
      if (played) return;
    } catch {
      // 合成路径异常：当作没播，走兜底键。
    }
    const cache = this.scene.cache.audio;
    for (const key of SOUND_KEYS[slot]) {
      if (!cache.exists(key)) continue;
      audioDirector.playSfxAt(key, options);
      return;
    }
  }

  private after(fn: () => void, delayMs: number): void {
    if (this.destroyed) return;
    const timer = this.scene.time.delayedCall(delayMs, () => {
      if (!this.destroyed) fn();
    });
    this.timers.push(timer);
  }
}
