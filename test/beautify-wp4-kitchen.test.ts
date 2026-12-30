import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAYERS, SCREEN_LAYERS } from '../src/render/layers';
import { castVisionPolygon } from '../src/map/core/vision';
import { CH01_KITCHEN_ROOM } from '../src/map/rooms/ch01-kitchen';
import { tileCenter } from '../src/map/core/room';

/**
 * WP4（第一章第二节 · 御膳房探索）美化守则，2026-12-12「全面美化」。
 *
 * 这一轮只改表现层，所以这里全是**源码契约 + 纯几何**的护栏（不启动 Phaser）：
 * 每个用例都对应一条「不许退化」的口径，抄近路（整体调亮暗幕、给墙自发光、
 * 把 ?/! 写回纯文字、三个键各写各的宽度……）都会红。
 */

const scene = (readFileSync('src/scenes/ch01-kitchen-scene.ts', 'utf8') + '\n' + readFileSync('src/explore/features/kitchen/kitchen-core.ts', 'utf8').replace(/\bprotected (?!override\b)/g, 'private ').replace(/\bKitchenSceneCore\./g,'Ch01KitchenScene.').replace(/this\.patrolFailSpotted\(/g,'this.failSpotted(').replace(/this\.patrolExpel\(\)/g,'this.expel()').replace(/this\.patrolBeginEncounter\(/g,'this.beginEncounter(').replace(/this\.patrolNpcSeen\(/g,'this.npcSeen(').replace(/this\.patrolInCameraView\(/g,'this.inCameraView(').replace(/this\.patrolScriptedAct/g,'this.isScriptedAct').replace(/this\.patrolTrackingAct/g,'this.isTrackingAct').replace(/this\.pairFail\(/g,'this.fail(').replace(/this\.pairExitHide\(\)/g,'this.exitHide()').replace(/this\.pairRestoreControl\(\)/g,'this.restoreControl()').replace(/this\.pairRevealAround\(/g,'this.revealAround(').replace(/this\.questCanOpen\(\)/g,'this.kitchenCanOpenQuests()').replace(/this\.questGuidePoint\(/g,'this.guideTargetPoint(').replace(/this\.debugNearChest\(\)/g,'this.findNearChest()').replace(/this\.debugNearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.nearTarget\(\)/g,'this.findAttackTarget()').replace(/this\.nearEngagement\(/g,'this.engagementFor(').replace(/this\.nearChest\(\)/g,'this.findNearChest()').replace(/this\.nearGroundDrop\(\)/g,'this.findNearGroundDrop()').replace(/this\.debugInteract\(/g,'this.handleInteractable('));
const base = readFileSync('src/explore/explore-scene.ts', 'utf8');
const hud = readFileSync('src/ui/ch01-kitchen-hud.ts', 'utf8');
const enemy = readFileSync('src/actors/kitchen-enemy.ts', 'utf8');
const pair = readFileSync('src/actors/pair-actor.ts', 'utf8');
const roomView = readFileSync('src/world/ch01-kitchen-room-view.ts', 'utf8');
const geometry = readFileSync('src/ui/quest-marker-geometry.ts', 'utf8');
const alertBarUi = readFileSync('src/ui/explore-alert-bar.ts', 'utf8');
const alertBarPlan = readFileSync('src/ui/explore-alert-bar-plan.ts', 'utf8');

/** 去掉注释，只留代码（注释里会提到被禁止的写法）。 */
const code = (source: string): string =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

/** `private xxx(` 到下一个 `private`/`\n  }` 之间的方法体（粗粒度，够用来断言「这段里有某句」）。 */
function method(source: string, signature: string, span = 5000): string {
  const at = source.indexOf(signature);
  expect(at, `找不到 ${signature}`).toBeGreaterThanOrEqual(0);
  return source.slice(at, at + span);
}

describe('任务 2 · 警觉条下移 + 底衬（邮件 uid=286 起统一在公共组件）', () => {
  it('整块压在页眉（149）与「有动静」那行字（149–177）之下，不再和页眉三行挤在一起', () => {
    const top = Number(alertBarPlan.match(/plateTop: (\d+),/)?.[1] ?? -1);
    expect(top).toBeGreaterThanOrEqual(178);
    // 旧值 116 落在页眉第三行（「任务 ›」标签）那一带。
    expect(alertBarPlan).not.toMatch(/plateTop: 116/);
    // 御膳房改为消费公共组件（慈宁宫同一组件，见 test/explore-alert-bar-unified.test.ts）。
    expect(base).toContain('new ExploreAlertBar(this,');
    const body = method(scene, 'private drawAlertMeter(): void {');
    expect(base).toContain('this.alertBar = new ExploreAlertBar(this, { reduced: () => this.reduced });');
    expect(body).toContain('bar.sync({');
    expect(body).toContain('safeTop: this.mvvm.root.safeAreaInsets.top');
  });

  it('底衬只取主题令牌（surface / border / surfaceHover / textMuted），不写十六进制', () => {
    expect(alertBarUi).toContain('AVM_THEME.colors.surface');
    expect(alertBarUi).toContain('AVM_THEME.colors.border');
    expect(alertBarUi).toContain('AVM_THEME.colors.surfaceHover');
    expect(alertBarUi).toContain('AVM_THEME.colors.textMuted');
    // 分档填充色（青/黄/橙/红）是这一版之前就有的语义色，原样保留。
    expect(alertBarPlan).toContain('critical: 0xff5a4a');
    expect(alertBarPlan).not.toMatch(/#[0-9a-fA-F]{6}\b/);
  });

  it('屏幕层不变：仍在 SCREEN_LAYERS.stamp、setScrollFactor(0)，分档与 reduced 不呼吸不动', () => {
    expect(alertBarUi).toContain('SCREEN_LAYERS.stamp');
    expect(alertBarUi).toContain('.setScrollFactor(0)');
    expect(alertBarPlan).toContain("if (colorAssist || reduced || stage !== 'critical') return 1;");
  });
});

describe('任务 3 · NPC 脚影 + 头顶气泡', () => {
  it('巡逻怪与老麦/老肯都用 addContactShadow，脚影压在地面之上、角色与迷雾之下', () => {
    for (const source of [enemy, pair]) {
      expect(source).toContain("import { addContactShadow } from '../ui/fx-kit';");
      expect(source).toContain('addContactShadow(scene, {');
      // 不在角色容器里：容器 depth 是 characterDepth()，会把脚影顶到角色上面。
      expect(source).not.toMatch(/this\.container\.add\(\[[^\]]*this\.shadow/);
      expect(source).toContain('this.shadow.destroy();');
    }
  });

  it('?/! 用 emotion-bubble（钉住模式），不再是 24px 纯文字', () => {
    expect(enemy).toContain("import { EmotionBubble } from '../ui/emotion-bubble';");
    expect(enemy).toContain('new EmotionBubble(scene, reduced)');
    expect(enemy).toContain('pinned: true');
    expect(enemy).toContain("this.bubble.show(want === 'alert' ? 'surprised' : 'confused'");
    // 旧实现是一条 Text（`this.alert`），不许回来。
    expect(code(enemy)).not.toContain('this.alert');
    expect(code(enemy)).not.toContain('makeSceneText(scene, 0, alertY');
  });

  it('只读 PatrolUnit 的 phase / alert，不改 PatrolUnit.alert', () => {
    const sync = code(enemy);
    expect(sync).toContain("this.unit.phase === 'chase'");
    expect(sync).toContain('this.unit.alert > 0.1');
    expect(sync).not.toMatch(/unit\.(alert|alertValue|phaseValue)\s*=/);
  });

  it('名字牌保留（PairActor.topY 依赖它），门卫仍然不出场', () => {
    expect(enemy).toContain('makeSceneText(scene, 0, labelY');
    expect(pair).toContain('get topY(): number');
    expect(pair).toContain('this.label.getBounds().top');
    expect(pair).toContain('this.label.setVisible(!on)');
    expect(scene).not.toContain('spawnGateGuard');
    expect(scene).toContain('new KitchenEnemy(this, this.room, def, this.reduced)');
  });
});

describe('任务 4 · 底部三键', () => {
  it('三个键同一个组件、热区按布局分配；图标统一走基座 UI_ICON_KEYS', () => {
    expect(hud).toContain('actionLayout(controls, KEY_HEIGHT, KEY_GAP, !TOUCH)');
    expect(hud).toContain('const KEY_HEIGHT = TOUCH?.action ?? 64;');
    expect(hud).toContain('const KEY_GAP = TOUCH?.gap ?? 8;');
    // 三键都走 actionKey()（它在内部统一 width / height / padding / 图标尺寸）。
    expect(hud.match(/actionKey\(/g)?.length).toBe(4); // 1 处定义 + 3 处调用
    const helper = method(hud, 'function actionKey(', 3400);
    expect(helper).toContain("position: 'absolute', ...slot");
    expect(helper).toContain('iconButton(readLabel, icon, {');
    for (const key of ['sneak', 'backstab', 'interact']) {
      expect(hud).toContain(`UI_ICON_KEYS.${key}`);
    }
    // 旧的「按钮外 20px 小图」不许回来。
    expect(hud).not.toContain('CH01_KITCHEN_ASSET_KEYS.ui.footprints');
    expect(hud).not.toContain('CH01_KITCHEN_ASSET_KEYS.ui.dagger');
    expect(hud).not.toContain('CH01_KITCHEN_ASSET_KEYS.ui.screen');
  });

  it('邮件 265：背刺 10 秒变身同一槽位变成「恢复」；第四幕剧本善变仍隐藏并留同尺寸占位，另外两键不跳位', () => {
    expect(hud).toContain('attackSlotPresentation(');
    expect(hud).toContain('backstabDisguise: model.stealthDisguised.value');
    expect(hud).toContain('scriptDisguise: model.disguised.value');
    expect(hud).toContain("visible: () => attackSlot().mode === 'hidden'");
    expect(hud).toContain("position: 'absolute', ...slots.attack");
  });

  it('interactHint() 仍是唯一的世界提示文案入口：HUD 里不出现键位文案', () => {
    expect(hud).not.toContain('interactHint(');
    // A08：动作名由六态映射给出，键位仍由 interactHint() 拼；HUD 只渲染 ref。
    expect(scene).toContain('interactHint(attackVerbFor(');
    expect(scene).toContain('attackLabel.value = interactHint(attackVerbFor(');
  });

  it('HUD 颜色只取主题令牌（经 cssColor），不写十六进制', () => {
    expect(code(hud)).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    expect(hud).toContain('cssColor(AVM_THEME.colors.danger)');
    expect(hud).toContain('cssColor(AVM_THEME.colors.focusRing)');
  });
});

describe('任务 5 · 暗幕台阶', () => {
  it('FOG_RT_SCALE 保持 8（4 倍实测超预算），台阶改用直边羽化', () => {
    expect(scene).toContain('private static readonly FOG_RT_SCALE = 8;');
    expect(scene).toContain('private featherVisionEdges(');
    // 只在暗幕上羽化：探索遮罩是只增不减的累积层（2026-12-12 实机「黑色辐射状阴影」）。
    expect(scene).toContain("if (surface === 'fog') this.featherVisionEdges(ctx, polygon, origin);");
    const feather = code(method(scene, 'private featherVisionEdges(', 3200));
    expect(feather).toContain("ctx.globalCompositeOperation = 'source-over';");
    expect(feather).toContain('ctx.clip();');
  });

  it('探索遮罩绝不羽化：`mask` 表面只写白，不擦白（只增不减）', () => {
    // 唯一调用点：carveVision() 里写遮罩的那一笔，必须仍带 'mask'。
    expect(scene).toContain("this.paintVision(mctx, polygon, '255,255,255', 'mask');");
    const paint = code(method(scene, 'private paintVision(', 4200));
    // 羽化那一笔必须在 `surface === 'fog'` 的分支里（旧代码对 mask 也做了 destination-out 擦白，
    // 每转一个方向就在遮罩上留下一条 30px 楔形缝 → 暗幕里的一地放射状黑纹）。
    expect(paint).toContain("if (surface === 'fog') this.featherVisionEdges(ctx, polygon, origin);");
    // featherVisionEdges 里不许再出现「按 surface 决定 composite/颜色」的旧分支。
    const feather = code(method(scene, 'private featherVisionEdges(', 3200));
    expect(feather).not.toContain("surface === 'fog' ?");
    expect(feather).not.toContain("surface: 'fog' | 'mask'");
    expect(feather).not.toContain("rgba(${color}");
  });

  it('羽化补的墨不比「已探索但看不见」的背景更黑（否则就是一条地上黑线）', () => {
    const feather = code(method(scene, 'private featherVisionEdges(', 3200));
    // 补墨（source-over 全黑）之后必须用探索遮罩按 EXPLORED_DIM 把这条带提回来，
    // 直边终值才会等于「已探索压暗」的 0.28，过渡带从背景暗度平滑升到全亮。
    expect(feather).toContain('ctx.globalCompositeOperation = \'destination-out\';');
    expect(feather).toContain('ctx.globalAlpha = Ch01KitchenScene.EXPLORED_DIM;');
    expect(feather).toContain('ctx.drawImage(mask.getSourceImage() as CanvasImageSource, 0, 0);');
    // 只削已经补上的墨：必须在补墨之后、且 clip 仍在（restore 之前）。
    const restoreAt = feather.lastIndexOf('ctx.restore();');
    expect(feather.indexOf('EXPLORED_DIM')).toBeLessThan(restoreAt);
    expect(feather.indexOf('source-over')).toBeLessThan(feather.indexOf('EXPLORED_DIM'));
  });

  it('口径不动：points / floorPoints / wallTiles 的用法与底色、压暗档一个字没改', () => {
    expect(scene).toContain(
      'tilesInPolygon(this.room, player.position, polygon.points, polygon.wallTiles)',
    );
    const paint = method(scene, 'private paintVision(', 4200);
    expect(paint).toContain('for (const point of polygon.floorPoints)');
    expect(paint).toContain('for (const wall of polygon.wallTiles)');
    expect(paint).toContain('const size = this.room.tileSize / Ch01KitchenScene.FOG_RT_SCALE;');
    expect(scene).toContain("ctx.fillStyle = '#05060a';");
    expect(scene).toContain('EXPLORED_DIM = 0.72');
    // 雾在角色之下。
    expect(LAYERS.fog).toBeLessThan(LAYERS.characters);
  });

  it('羽化带只往扇形里收：两条直边的法线都指向扇形内部', () => {
    // 场景里的公式（源码契约）+ 用同一公式在真实多边形上验方向。
    const feather = code(method(scene, 'private featherVisionEdges(', 3200));
    expect(feather).toContain('normals.push({ x: (sign * -ey) / length, y: (sign * ex) / length });');
    const origin = tileCenter(CH01_KITCHEN_ROOM, 15, 36);
    for (const heading of [-Math.PI / 2, 0, Math.PI / 2, Math.PI, -Math.PI / 4]) {
      const polygon = castVisionPolygon(CH01_KITCHEN_ROOM, origin, heading, {
        fovDeg: 120,
        range: 1500,
        ambientRange: 240,
        rays: 96,
      });
      const first = polygon.floorPoints[0];
      const last = polygon.floorPoints[polygon.floorPoints.length - 1];
      if (!first || !last) throw new Error('多边形缺顶点');
      // 扇形内部的一个参考点：正中那条射线上 100px。
      const inside = { x: origin.x + Math.cos(heading) * 100, y: origin.y + Math.sin(heading) * 100 };
      for (const [end, sign] of [
        [first, 1],
        [last, -1],
      ] as const) {
        const ex = end.x - origin.x;
        const ey = end.y - origin.y;
        const length = Math.hypot(ex, ey);
        if (length < 1) continue;
        const normal = { x: (sign * -ey) / length, y: (sign * ex) / length };
        const dot = normal.x * (inside.x - origin.x) + normal.y * (inside.y - origin.y);
        expect(dot, `heading=${heading} sign=${sign}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('任务 6 · 视锥描边与门光', () => {
  it('巡逻视锥有描边；暖色是巡逻、淡青是老麦老肯，两套色相分得开', () => {
    const cones = method(scene, 'private updateCones(dt: number): void {', 2200);
    expect(cones).toContain('graphics.lineStyle(2, color, edgeAlpha);');
    expect(cones).toContain('graphics.strokePath();');
    expect(cones).toContain("enemy.phase === 'chase' ? 0xff4d4d : enemy.phase === 'suspicious' ? 0xff9d4d : 0xffc96b");
    expect(scene).toContain('const PAIR_CONE_COLOR = 0x8fe6ff;');
    const pairCones = method(scene, 'private drawPairCones(', 1400);
    expect(pairCones).toContain('graphics.fillStyle(PAIR_CONE_COLOR, 0.13);');
    expect(pairCones).toContain('graphics.lineStyle(2, PAIR_CONE_COLOR, 0.28);');
    // 淡青 vs 暖金：红通道差得足够远（青 ≈ 0x8f，暖金 ≈ 0xff）。
    expect((PAIR_CONE_COLOR_HEX >> 16) & 0xff).toBeLessThan(0xb0);
  });

  it('门光是 canvas 渐变（纵向由亮到暗 + 两侧羽化），不是整块平涂', () => {
    const door = method(scene, 'private showDoorLight(): void {', 1200);
    expect(door).toContain('Phaser.BlendModes.ADD');
    expect(door).toContain('.setDepth(LAYERS.props + 6)');
    expect(door).toContain('this.time.delayedCall(320, clear);');
    const texture = method(scene, 'private ensureDoorLightTexture(): string {', 2200);
    expect(texture).toContain('ctx.createLinearGradient(0, 0, 0, height)');
    expect(texture).toContain("ctx.globalCompositeOperation = 'destination-in';");
    expect(code(door)).not.toContain('fillStyle(0xffe0a8, 0.2)');
  });
});

describe('任务 7 · 区域名 / 地标字', () => {
  it('正式画面不画：只在 ?debug=1 下叠（区域名在右上角「地图」里已有）', () => {
    const ctor = method(roomView, 'constructor(scene: Phaser.Scene', 2200);
    expect(ctor).toMatch(/if \(debug\) \{\s*this\.drawZones\(\);\s*this\.drawLandmarks\(\);\s*this\.drawDebugLayer\(\);\s*\}/);
    // 方法本身留着（调试用），但不再无条件调用。
    expect(roomView).toContain('private drawZones(): void {');
    expect(roomView).toContain('private drawLandmarks(): void {');
  });
});

describe('任务 8 · 旋涡转场', () => {
  it('转场期间冻结世界、隐藏 Compose 与原生屏幕层，收尾 onShutdown 里 warp.destroy()', () => {
    // 页面显隐 / 转场销毁迁到公共 ExploreScene（场景经 onShutdown 钩子参与收尾）。
    expect(base).toContain('this.page?.setVisible(false);');
    expect(base).toContain('this.warp?.destroy();');
    // 基类 hardPaused() 含 warping → update 世界推进段在转场中整体冻结。
    expect(base.slice(base.indexOf('protected hardPaused(): boolean'), base.indexOf('private setSneak('))).toContain('|| this.warping');
    const update = method(scene, 'override update(time: number, delta: number): void {', 3400);
    expect(update).toContain('this.hardPaused()');
    // 警觉条 / 追兵箭头是屏幕层：每帧重画时必须把 `warping` 算进「不显示」。
    const meter = method(scene, 'private drawAlertMeter(): void {', 900);
    expect(meter).toContain('!this.warping');
    expect(base).toContain('this.alertBar?.hide();');
    const hints = method(scene, 'private drawChaseHints(): void {', 600);
    expect(hints).toContain('this.warping');
    // 追踪标记同样收掉（syncQuestMarkers 的 blocked 列表）。
    expect(method(scene, 'private syncQuestMarkers(): void {', 1800)).toContain('this.warping');
    // 摇杆也是原生屏幕层：转场里整只藏掉（`VirtualJoystick` 没有公开的显隐接口，场景直接动它的两块 Graphics）。
    const enter = method(base, '  private enterBattleWithWarp(', 1800);
    expect(enter).toContain('this.setJoystickVisible(false);');
    expect(enter).toContain('this.setJoystickVisible(true);');
    // 压边用基座的冷光软边，不再是黑色矩形（黑压黑等于没画，§2.20）。
    const warp = readFileSync('src/ui/dream-warp.ts', 'utf8');
    expect(warp).toContain("import { addEdgeLight } from './fx-kit';");
    expect(warp).toContain('addEdgeLight(scene, {');
    expect(code(warp)).not.toContain('0x03060c');
    // 箭头是屏幕层最下面一档，没动。
    expect(SCREEN_LAYERS.questArrow).toBeLessThan(SCREEN_LAYERS.portrait);
    expect(geometry).toContain('export const QUEST_EDGE_INSET');
  });
});

/** 老麦/老肯视锥的颜色（从源码里读，别在测试里抄一份）。 */
const PAIR_CONE_COLOR_HEX = Number(
  `0x${scene.match(/const PAIR_CONE_COLOR = 0x([0-9a-fA-F]{6});/)?.[1] ?? '000000'}`,
);
