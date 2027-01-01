import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  KUNNING_KNEEL_CAST_DIRS,
  kneelKeyFor,
  type KunningKneelCastId,
} from '../src/assets/keys';
import {
  YIELD_GREETINGS,
  YIELD_REACTION,
  YIELD_REACTION_IDLE,
  stepYieldReaction,
  yieldFaceRad,
  yieldGreetingFor,
  yieldGreetingHash,
  type YieldReactionState,
} from '../src/explore/features/enemies/yield';

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), 'utf8');

const FIELD_SRC = read('src/explore/features/enemies/field-enemies.ts');
const YIELD_SRC = read('src/explore/features/enemies/yield.ts');
const GUARDS_SRC = read('src/explore/features/enemies/story-guards.ts');
const WRAPPER_SRC = read('src/world/kunning-enemies.ts');
const DATA_SRC = read('src/maps/ch01-kunning/enemies.ts');
const ACTOR_SRC = read('src/actors/cining-enemy.ts');
const BUBBLE_SRC = read('src/ui/yield-bubble.ts');
const BUNDLES_SRC = read('src/assets/bundles.ts');
const KEYS_SRC = read('src/assets/keys.ts');
const SCENE_CORE_SRC = read('src/world/kunning-scene-core.ts');
const IMPORTER_SRC = read('tools/import-kunning-kneel-stills.py');

/** 旧让路文字字面量：任何代码文件都不许再出现（不扫剧本/注释类文件）。 */
const FORBIDDEN = ['躬身让路', '停步让路'];

const KNEEL_ROOT = 'public/assets/img/character/kunning/kneel';
const KNEEL_MANIFEST = 'assets-src/kunning/kneel/manifest.json';

function pngHeader(path: string): { width: number; height: number; bitDepth: number; colorType: number } {
  const buf = readFileSync(resolve(process.cwd(), path));
  expect(buf.subarray(1, 4).toString('ascii')).toBe('PNG');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24] ?? 0,
    colorType: buf[25] ?? 0,
  };
}

interface KneelDirMetrics {
  readonly key: string;
  readonly url: string;
  readonly turnFrameIndex?: number;
  readonly mirrored?: boolean;
  readonly mirrorOf?: string;
  readonly width: number;
  readonly height: number;
  readonly figureWidth: number;
  readonly figureHeight: number;
  readonly bboxBottom: number;
  readonly bboxCenterX: number;
  readonly bytes: number;
}

interface KneelManifest {
  readonly generator: Record<string, unknown>;
  readonly canvas: { readonly width: number; readonly height: number; readonly bottom: number; readonly centerX: number };
  readonly turnFrameMap?: Record<string, Record<string, number | { readonly frame: number; readonly mirror?: boolean; readonly mirrorOf?: string }>>;
  readonly kinds: Record<KunningKneelCastId, {
    readonly standingHeadWidth: number;
    readonly kneelHeadWidth: number;
    readonly scale: number;
    readonly dirs: Record<string, KneelDirMetrics>;
  }>;
}

let cachedManifest: KneelManifest | null = null;
function manifest(): KneelManifest {
  if (cachedManifest) return cachedManifest;
  cachedManifest = JSON.parse(read(KNEEL_MANIFEST)) as KneelManifest;
  return cachedManifest;
}

describe('让路反应纯逻辑（接近 / 滞回 / 淡入淡出）', () => {
  it('接近阈值 3.0 格才跪；已跪后要到 > 4.5 格才起身（滞回）', () => {
    let state: YieldReactionState = YIELD_REACTION_IDLE;
    // 3.01 格不触发
    state = stepYieldReaction(state, { active: true, distanceTiles: 3.01, dtMs: 16 });
    expect(state.near).toBe(false);
    expect(state.bubbleAlpha).toBe(0);
    // 3.0 格进入
    state = stepYieldReaction(state, { active: true, distanceTiles: 3.0, dtMs: 16 });
    expect(state.near).toBe(true);
    // 4.4 格仍跪着（> 3.0 但 < 4.5，靠滞回保持）
    state = stepYieldReaction(state, { active: true, distanceTiles: 4.4, dtMs: 16 });
    expect(state.near).toBe(true);
    // 4.5 格（含）仍保持
    state = stepYieldReaction(state, { active: true, distanceTiles: 4.5, dtMs: 16 });
    expect(state.near).toBe(true);
    // 4.51 格起身
    state = stepYieldReaction(state, { active: true, distanceTiles: 4.51, dtMs: 16 });
    expect(state.near).toBe(false);
    // 起身后 3.5 格不会重新触发（必须重新 ≤ 3.0）
    state = stepYieldReaction(state, { active: true, distanceTiles: 3.5, dtMs: 16 });
    expect(state.near).toBe(false);
    state = stepYieldReaction(state, { active: true, distanceTiles: 2.9, dtMs: 16 });
    expect(state.near).toBe(true);
  });

  it('非蒋妃形态立即起身；距离非法按无穷远处理，不会误跪', () => {
    let state = stepYieldReaction(YIELD_REACTION_IDLE, { active: true, distanceTiles: 1, dtMs: 16 });
    expect(state.near).toBe(true);
    state = stepYieldReaction(state, { active: false, distanceTiles: 1, dtMs: 16 });
    expect(state.near).toBe(false);
    const bad = stepYieldReaction(YIELD_REACTION_IDLE, { active: true, distanceTiles: Number.NaN, dtMs: 16 });
    expect(bad.near).toBe(false);
    expect(bad.bubbleAlpha).toBe(0);
  });

  it('气泡透明度单调淡入到 1、离开后单调淡出到 0；reduced（fadeMs=0）直显直隐', () => {
    let state: YieldReactionState = YIELD_REACTION_IDLE;
    let prev = 0;
    for (let i = 0; i < 12; i += 1) {
      state = stepYieldReaction(state, { active: true, distanceTiles: 2, dtMs: 40 });
      expect(state.near).toBe(true);
      expect(state.bubbleAlpha).toBeGreaterThanOrEqual(prev);
      expect(state.bubbleAlpha).toBeLessThanOrEqual(1);
      prev = state.bubbleAlpha;
    }
    expect(state.bubbleAlpha).toBe(1);

    prev = 1;
    for (let i = 0; i < 12; i += 1) {
      state = stepYieldReaction(state, { active: true, distanceTiles: 9, dtMs: 40 });
      expect(state.near).toBe(false);
      expect(state.bubbleAlpha).toBeLessThanOrEqual(prev);
      expect(state.bubbleAlpha).toBeGreaterThanOrEqual(0);
      prev = state.bubbleAlpha;
    }
    expect(state.bubbleAlpha).toBe(0);

    const instant = stepYieldReaction(YIELD_REACTION_IDLE, {
      active: true,
      distanceTiles: 1,
      dtMs: 0,
      fadeMs: 0,
    });
    expect(instant).toEqual({ near: true, bubbleAlpha: 1 });
  });

  it('阈值是可配置常量：near < far，淡出与层级位于角色之上、HUD/过场之下', () => {
    expect(YIELD_REACTION.nearTiles).toBeGreaterThan(0);
    expect(YIELD_REACTION.farTiles).toBeGreaterThan(YIELD_REACTION.nearTiles);
    expect(YIELD_REACTION.fadeMs).toBeGreaterThan(0);
    // 角色 depth 1000–1900，过场 4000+，Compose UI 10000
    expect(YIELD_REACTION.depth).toBeGreaterThan(1900);
    expect(YIELD_REACTION.depth).toBeLessThan(4000);
  });
});

describe('敬语台词按 NPC id 确定性分配', () => {
  it('金吾卫池含「参见娘娘」、太监池含「娘娘万福金安」，且各句都落回本类池', () => {
    expect(YIELD_GREETINGS.guard).toContain('参见娘娘');
    expect(YIELD_GREETINGS.eunuch).toContain('娘娘万福金安');
    expect(YIELD_GREETINGS.guard.length).toBeGreaterThanOrEqual(2);
    expect(YIELD_GREETINGS.eunuch.length).toBeGreaterThanOrEqual(2);
    const guardIds = ['yangxin.guard.0', 'yangxin.guard.1', 'edict.guard.0', 'edict.guard.1', 'court.guard.0', 'court.guard.1', 'backlane.guard'];
    for (const id of guardIds) {
      const line = yieldGreetingFor(id, 'guard');
      expect(YIELD_GREETINGS.guard).toContain(line);
      expect(line).toBe(yieldGreetingFor(id, 'guard'));
    }
    const eunuchIds = ['south.0', 'hydrangea', 'west.alley', 'edict.eunuch', 'court.eunuch', 'yangxin.eunuch'];
    for (const id of eunuchIds) {
      const line = yieldGreetingFor(id, 'eunuch');
      expect(YIELD_GREETINGS.eunuch).toContain(line);
      expect(line).toBe(yieldGreetingFor(id, 'eunuch'));
    }
    // 两池互不串：金吾卫不会说太监池的「娘娘万福金安」，太监不会说「参见娘娘金安」等更高阶敬语
    for (const id of guardIds) expect(YIELD_GREETINGS.eunuch).not.toContain(yieldGreetingFor(id, 'guard'));
  });

  it('哈希稳定（FNV-1a）且非全同：场景里的稳定 id 能覆盖两池多句', () => {
    expect(yieldGreetingHash('yangxin.guard.0')).toBe(yieldGreetingHash('yangxin.guard.0'));
    expect(yieldGreetingHash('a')).not.toBe(yieldGreetingHash('b'));
    const guardSet = new Set(['yangxin.guard.0', 'yangxin.guard.1', 'edict.guard.0', 'edict.guard.1'].map((id) => yieldGreetingFor(id, 'guard')));
    const eunuchSet = new Set(['south.0', 'hydrangea', 'edict.eunuch', 'yangxin.eunuch'].map((id) => yieldGreetingFor(id, 'eunuch')));
    expect(guardSet.size).toBeGreaterThanOrEqual(2);
    expect(eunuchSet.size).toBeGreaterThanOrEqual(2);
  });
});

describe('源码接线：删除旧让路文字，改为漫画气泡 + 跪姿', () => {
  it('旧「躬身让路 / 停步让路」字面量与 mark 样式文字机制彻底清除', () => {
    for (const [name, src] of [
      ['field-enemies.ts', FIELD_SRC],
      ['yield.ts', YIELD_SRC],
      ['story-guards.ts', GUARDS_SRC],
      ['kunning-enemies.ts', WRAPPER_SRC],
      ['maps/ch01-kunning/enemies.ts', DATA_SRC],
      ['yield-bubble.ts', BUBBLE_SRC],
    ] as const) {
      for (const word of FORBIDDEN) expect(src, `${name} 不应含 ${word}`).not.toContain(word);
    }
    expect(FIELD_SRC).not.toContain('markText');
    expect(FIELD_SRC).not.toContain('guardMarkText');
    expect(FIELD_SRC).not.toContain('ensureMarks');
    expect(FIELD_SRC).not.toContain('positionMark');
    expect(FIELD_SRC).not.toContain('entry.mark');
    expect(GUARDS_SRC).not.toContain('markText');
    expect(WRAPPER_SRC).not.toContain('markText');
    expect(DATA_SRC).not.toContain('markText');
  });

  it('yield 路径走气泡 + 跪姿：stepYieldReaction / YieldBubble / setKneeling / 敬语', () => {
    expect(FIELD_SRC).toContain("import { YieldBubble } from '../../../ui/yield-bubble';");
    expect(FIELD_SRC).toContain('stepYieldReaction(');
    expect(FIELD_SRC).toContain('yieldGreetingFor(');
    expect(FIELD_SRC).toContain('new YieldBubble(this.ctx.scene)');
    expect(FIELD_SRC).toContain('entry.actor.setKneeling(reaction.near, yieldFaceRad(entry.unit.position, this.ctx.player.position))');
    expect(FIELD_SRC).toContain('guard.actor.setKneeling(reaction.near, yieldFaceRad(guard.position, this.ctx.player.position))');
    expect(FIELD_SRC).toContain("this.syncYieldBubble(key, entry.unit.position, entry.actor.reveal)");
    expect(FIELD_SRC).toContain("this.syncYieldBubble(key, guard.position, guard.actor.reveal)");
    // 只在 reveal === 'full' 时显示气泡（未探索 / 剪影不弹）
    expect(FIELD_SRC).toContain("const visible = this.yieldActive && reveal === 'full';");
    // yield 形态仍收起警觉气泡
    expect(FIELD_SRC).toContain('entry.actor.syncAlertBubble(false)');
    // 退出蒋妃形态立即起身 + 收气泡
    expect(FIELD_SRC).toContain('for (const entry of this.live) entry.actor.setKneeling(false);');
    expect(FIELD_SRC).toContain('for (const guard of this.guards) guard.actor.setKneeling(false);');
    // 清理：销毁气泡（重建 / 摘怪 / 整体 destroy）
    expect(FIELD_SRC).toContain('this.disposeYieldFx(`live:${entry.spec.id}`)');
    expect(FIELD_SRC).toContain('this.disposeYieldFx(`live:${live.spec.id}`)');
    expect(FIELD_SRC).toContain('this.disposeAllYieldFx()');
    // 对话 / 剧本冻结帧仍推进让路表现（用户截图就是门禁对话打开时的跪迎 + 气泡）
    expect(FIELD_SRC).toContain('updateYieldPresentation(dtMs: number): void {');
    expect(FIELD_SRC).toContain('this.updateYieldActors(dt);');
    expect(FIELD_SRC).toContain('this.updateGuards(dt);');
    expect(SCENE_CORE_SRC).toContain('this.enemies?.updateYieldPresentation(Math.min(100, Math.max(0, delta)))');
  });

  it('跪迎时必须面向蒋妃（不是沿用巡逻朝向）：yieldFaceRad 四/八向口径 + 演员按朝向取 kneel 贴图', () => {
    const npc = { x: 0, y: 0 };
    expect(yieldFaceRad(npc, { x: 10, y: 0 })).toBeCloseTo(0, 6); // 蒋妃在右 → 朝右
    expect(yieldFaceRad(npc, { x: 0, y: 10 })).toBeCloseTo(Math.PI / 2, 6); // 蒋妃在下 → 朝下
    expect(Math.abs(yieldFaceRad(npc, { x: -10, y: 0 }))).toBeCloseTo(Math.PI, 6); // 蒋妃在左 → 朝左
    expect(yieldFaceRad(npc, { x: 0, y: -10 })).toBeCloseTo(-Math.PI / 2, 6); // 蒋妃在上 → 朝上
    expect(yieldFaceRad(npc, { x: 10, y: 10 })).toBeCloseTo(Math.PI / 4, 6); // 右下 → downRight
    expect(ACTOR_SRC).toContain('private kneelFacingKey: CastDir | null = null;');
    expect(ACTOR_SRC).toContain("this.kneelFacingKey = this.kneeling && typeof faceRad === 'number' && Number.isFinite(faceRad)");
    expect(ACTOR_SRC).toContain('? directionFromRad(faceRad)');
    expect(ACTOR_SRC).toContain('const dir = castDir(this.cast, this.kneelFacingKey ?? this.facingKey);');
    expect(FIELD_SRC).toContain('kneelFacing: entry.actor.kneelFacing');
    expect(FIELD_SRC).toContain('kneelFacing: guard.actor.kneelFacing');
  });

  it('漫画气泡：浅底 + 粗描边 + 朝下小尾巴 + 置于 effects 之上/HUD 之下', () => {
    expect(BUBBLE_SRC).toContain('fillRoundedRect');
    expect(BUBBLE_SRC).toContain('strokeRoundedRect');
    expect(BUBBLE_SRC).toContain('fillTriangle');
    expect(BUBBLE_SRC).toContain('lineBetween');
    expect(BUBBLE_SRC).toContain('setDepth(LAYERS.effects + 2)');
    expect(YIELD_REACTION.depth).toBe(3002);
    expect(YIELD_REACTION.fill).toBeGreaterThan(0xf0f0f0);
    expect(YIELD_REACTION.tailHeight).toBeGreaterThan(0);
    expect(YIELD_REACTION.fontSize).toBeGreaterThanOrEqual(28);
  });

  it('CiningEnemyActor：保留站/走贴图并支持切跪迎静帧，八向换图', () => {
    expect(ACTOR_SRC).toContain('KUNNING_KNEEL_CAST');
    expect(ACTOR_SRC).toContain('setKneeling(on: boolean, faceRad?: number)');
    expect(ACTOR_SRC).toContain('if (this.kneeling) {');
    expect(ACTOR_SRC).toContain('const key = this.kneelCast[dir];');
    expect(ACTOR_SRC).toContain('this.pose.apply(key, undefined, castScale(this.cast, dir));');
    // 站姿 / 行走贴图仍在
    expect(ACTOR_SRC).toContain('this.cast.still[dir]');
    expect(ACTOR_SRC).toContain('this.cast.walk[dir]');
  });
});

describe('跪迎素材：key / bundle / 画布尺寸 / 帧数 / 脚底基准', () => {
  it('16 个新 key（金吾卫、太监 × 8 向）命名遵循现有规范且进 ch01.kunning bundle', () => {
    expect(KUNNING_KNEEL_CAST_DIRS).toHaveLength(8);
    for (const kind of ['guard', 'eunuch'] as const) {
      const keys = new Set<string>();
      for (const dir of KUNNING_KNEEL_CAST_DIRS) {
        const key = kneelKeyFor(kind, dir);
        expect(key).toBe(`img.char.kunning.kneel_${kind}_${dir.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}`);
        keys.add(key);
        expect(BUNDLES_SRC).toContain(`key: '${key}'`);
        expect(BUNDLES_SRC).toContain(`url: 'assets/img/character/kunning/kneel/${kind}_${dir.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}.png'`);
        expect(KEYS_SRC).toContain('KUNNING_KNEEL_CAST');
        expect(existsSync(resolve(process.cwd(), KNEEL_ROOT, `${kind}_${dir.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}.png`))).toBe(true);
      }
      expect(keys.size).toBe(8);
    }
    // 每个 key 在 bundles.ts 只登记一次
    for (const kind of ['guard', 'eunuch'] as const) {
      for (const dir of KUNNING_KNEEL_CAST_DIRS) {
        const key = kneelKeyFor(kind, dir);
        const count = BUNDLES_SRC.split(`'${key}'`).length - 1;
        expect(count).toBe(1);
      }
    }
  });

  it('成品 PNG 为 224×400 RGBA、人物非空；catalog 字节数对得上', () => {
    const catalog = JSON.parse(read('src/assets/catalog.gen.json')) as Record<string, { bytes: number }>;
    for (const kind of ['guard', 'eunuch'] as const) {
      for (const dir of KUNNING_KNEEL_CAST_DIRS) {
        const snake = dir.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
        const file = `${KNEEL_ROOT}/${kind}_${snake}.png`;
        const header = pngHeader(file);
        expect(header.width).toBe(224);
        expect(header.height).toBe(400);
        expect(header.bitDepth).toBe(8);
        expect(header.colorType).toBe(6); // RGBA
        expect(statSync(resolve(process.cwd(), file)).size).toBeGreaterThan(20_000);
        const url = `assets/img/character/kunning/kneel/${kind}_${snake}.png`;
        expect(catalog[url]?.bytes).toBe(statSync(resolve(process.cwd(), file)).size);
      }
    }
  });

  it('导入清单：底边 394、水平中心 112、跪姿比站立矮（不是站姿贴图改名）', () => {
    const m = manifest();
    expect(m.canvas).toEqual({ width: 224, height: 400, bottom: 394, centerX: 112 });
    for (const kind of ['guard', 'eunuch'] as const) {
      const entry = m.kinds[kind];
      expect(entry.scale).toBeGreaterThan(0);
      expect(entry.standingHeadWidth).toBeGreaterThan(0);
      expect(entry.kneelHeadWidth).toBeGreaterThan(0);
      const dirs = Object.keys(entry.dirs);
      expect(dirs).toHaveLength(8);
      let sumHeight = 0;
      for (const dir of dirs) {
        const d = entry.dirs[dir]!;
        expect(Math.abs(d.bboxBottom - 394), `${kind} ${dir} 底边`).toBeLessThanOrEqual(3);
        expect(Math.abs(d.bboxCenterX - 112), `${kind} ${dir} 中心`).toBeLessThanOrEqual(6);
        expect(d.width).toBe(224);
        expect(d.height).toBe(400);
        expect(d.figureWidth).toBeGreaterThan(40);
        expect(d.figureWidth).toBeLessThanOrEqual(222);
        expect(d.figureHeight).toBeGreaterThan(120);
        expect(d.figureHeight).toBeLessThan(330);
        sumHeight += d.figureHeight;
      }
      expect(sumHeight / dirs.length).toBeLessThan(371);
    }
  });

  it('朝向映射修正（uid=297 + 追加反馈）：真实帧取图 + 太监无朝左帧的左向水平镜像', () => {
    const m = manifest();
    expect(m.turnFrameMap).toBeDefined();
    const map = JSON.parse(read('assets-src/kunning/kneel/turn-map.json')) as Record<string, unknown>;
    const snakeOf = (dir: string): string => dir.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    const specOf = (kind: 'guard' | 'eunuch', snake: string): { frame: number; mirror: boolean; mirrorOf?: string } => {
      const raw = (map[kind] as Record<string, unknown>)[snake];
      if (typeof raw === 'number') return { frame: raw, mirror: false };
      const o = raw as { frame?: number; mirror?: boolean; mirrorOf?: string } | undefined;
      if (!o || typeof o.frame !== 'number') throw new Error(`turn-map.json 缺 ${kind} ${snake} 帧号`);
      return { frame: o.frame, mirror: o.mirror === true, ...(o.mirrorOf ? { mirrorOf: o.mirrorOf } : {}) };
    };
    for (const kind of ['guard', 'eunuch'] as const) {
      const entry = m.kinds[kind];
      const pairs = new Set<string>();
      for (const dir of KUNNING_KNEEL_CAST_DIRS) {
        const snake = snakeOf(dir);
        const s = specOf(kind, snake);
        const d = entry.dirs[snake]!;
        expect(d.turnFrameIndex, `${kind} ${dir} 必须记录来源帧`).toBe(s.frame);
        expect(d.mirrored === true, `${kind} ${dir} 的镜像标记必须写进 manifest`).toBe(s.mirror);
        if (s.mirror) expect(d.mirrorOf, `${kind} ${dir} 必须记录镜像来源方向`).toBe(s.mirrorOf);
        // 同帧 + 同镜像才算复用；8 个方向的（帧号, 镜像）组合互不相同
        pairs.add(`${s.frame}:${s.mirror}`);
      }
      expect(pairs.size).toBe(8);
    }
    // 金吾卫 turn.mp4 是完整双向转圈：8 向全是真实帧，left=10 / right=21，正反都在
    for (const dir of KUNNING_KNEEL_CAST_DIRS) {
      expect(specOf('guard', snakeOf(dir)).mirror).toBe(false);
    }
    expect(specOf('guard', 'left')).toMatchObject({ frame: 10, mirror: false });
    expect(specOf('guard', 'right')).toMatchObject({ frame: 21, mirror: false });
    // 太监 turn.mp4 只向右转再转回：32 帧里没有朝左帧（旧版 left=idx22 与 right=idx12 实际都朝右，所以「修正后」看起来和原来一样）。
    // 现在 right=12 真帧；left 必须水平镜像自 right（同帧 12，mirror:true），不再拿 idx22 那种同样朝右的帧充数。
    expect(specOf('eunuch', 'right')).toMatchObject({ frame: 12, mirror: false });
    expect(specOf('eunuch', 'left')).toMatchObject({ frame: 12, mirror: true, mirrorOf: 'right' });
    for (const [l, r] of [['down_left', 'down_right'], ['left', 'right'], ['up_left', 'up_right']] as const) {
      expect(specOf('eunuch', l)).toMatchObject({ frame: specOf('eunuch', r).frame, mirror: true, mirrorOf: r });
      const ld = m.kinds.eunuch.dirs[l]!;
      const rd = m.kinds.eunuch.dirs[r]!;
      expect(ld.turnFrameIndex).toBe(rd.turnFrameIndex);
      expect(ld.mirrored).toBe(true);
      expect(rd.mirrored).not.toBe(true);
      // 实物：左右两张成品 PNG 都存在且不是同一字节（镜像后方向相反）
      expect(readFileSync(resolve(process.cwd(), `public/assets/img/character/kunning/kneel/eunuch_${l}.png`))
        .equals(readFileSync(resolve(process.cwd(), `public/assets/img/character/kunning/kneel/eunuch_${r}.png`)))).toBe(false);
    }
    // 机制护栏：importer 必须按 mirror 标记真正做水平翻转，并把 mirrored / mirrorOf 写进清单
    expect(IMPORTER_SRC).toContain('rgba = np.ascontiguousarray(rgba[:, ::-1, :])');
    expect(IMPORTER_SRC).toContain('"mirrored": mirror');
    expect(IMPORTER_SRC).toContain('"mirrorOf": mirror_of');
  });
});
