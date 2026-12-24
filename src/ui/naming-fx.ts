import Phaser from 'phaser';
import { hashSeed, mulberry32 } from '../dev/random';
import { LAYERS } from '../render/layers';
import { MOTION_TOKENS } from '../theme/avm-tokens';
import { NAMING_GLYPH_RING, namingGlyphLocal } from './naming-fx-geometry';

/**
 * 「命名小白」那一段的**光雾运算**演出（原生层，即用即弃）。
 *
 * 剧本：
 * ```
 * 小白：小白……
 * 旁白：这白色的小家伙似乎陷入了思索，银白色的光雾瞬间在小天使头顶剧烈翻涌，
 *       凝聚成几个不断扭曲、坍塌的复杂数学符号，又猛地消散。
 * 小白：……采纳此命名造成的效率损失……处于可容忍阈值内。
 * 旁白：光雾平息。小天使平静地悬浮着。
 * ```
 *
 * 为什么不用全屏 CG：这一段的主角是**悬浮在寝室里的一只 43px 小精灵**，
 * 整屏 CG 会把房间、光照、角色比例全换掉（2026-11-26 那版命名 CG 就是这个毛病，
 * 用户随即回滚）。这里全部做成 in-scene 的原生层：光雾、符号、光晕都围着她头顶，
 * 镜头、寝室、角色构图一格不动，跳过后也不留下任何东西。
 *
 * 三拍（对应三条行 cue，全部是表现型）：
 * - `flourish`：光雾翻涌 + 符号由淡到亮地凝聚成环；
 * - `collapse`：符号被吸向中心、扭曲坍塌，光雾被搅动；
 * - `settle`：光雾散开淡出、光晕收回——「光雾平息」。
 *
 * 预算：20 团雾 + 10 个符号 + 1 层光晕 + 1 层地面冷光 = 32 个 GameObject（`FX_MAX_OBJECTS` 40 以内）。
 * 全部贴图都是 canvas 径向渐变（不是同心圆 Graphics，不会出色带），按 key 复用。
 * `reduced`（prefers-reduced-motion）：保留静态光雾、地面冷光与符号环，只做淡入淡出。
 *
 * 2026-12-12「全面美化」：2026-11-26 的实机截图里雾几乎不可见、只剩符号环，所以
 * - 雾团 alpha 提到原来的约 2.5 倍；雾不再全挤在环心（那样 ADD 叠出来是一颗白灯泡、符号被吃掉），
 *   而是**均匀铺成一根宽而淡的雾柱**（每团各有自己的高度，叠 2–3 层，亮但不爆）；
 * - 小白脚下的地面加一层**冷光**（压在地砖/家具之上、角色之下），把「银白色的光雾」落到地面上。
 */

const MIST_TEXTURE = '__avm.naming.mist';
const HALO_TEXTURE = '__avm.naming.halo';
const GROUND_TEXTURE = '__avm.naming.ground';

/** 符号表：都是「数学感」而不是「乱码感」的字形，Georgia/serif 都有。 */
const GLYPHS = ['Σ', '∫', '∂', '∞', '≠', '√', 'ℏ', 'π', '∑', '∇'] as const;

/**
 * 雾柱：5 列 × 4 行，**每格一团**（带抖动）。
 *
 * 纯随机撒点会叠出「白灯泡」（实测：某一处 6 团雾的中心重合，ADD 直接爆白）。
 * 分层撒点让密度均匀，任意一点只叠 2–3 团，读出来是一根宽而淡的雾柱。
 */
const PUFF_COLUMNS = 5;
const PUFF_ROWS = 4;
const PUFF_COUNT = PUFF_COLUMNS * PUFF_ROWS;
/** 雾柱的横向铺开 / 高度（设计 px）。 */
const PUFF_SPREAD = 240;
const PUFF_COLUMN_HEIGHT = 200;
/** 雾柱底边在锚点上方多少（设计 px）：压到符号环的上沿，雾从这里「凝」出符号。 */
const PUFF_COLUMN_BASE = 50;
/** 单团雾上下翻涌的行程（设计 px）。 */
const PUFF_RISE_MIN = 30;
const PUFF_RISE_SPREAD = 30;
/** 单团雾的峰值 alpha 区间（ADD 叠在一起才成形）。 */
const PUFF_PEAK_MIN = 0.24;
const PUFF_PEAK_SPREAD = 0.1;
/** 翻涌的谷底 = 峰值 × 该系数：雾永远不淡到 0，「银白色的光雾」才一直看得见。 */
const PUFF_TROUGH = 0.45;
/** 地面冷光：显示尺寸（设计 px）、峰值 alpha、呼吸谷底系数、坍塌那一拍的脉冲峰值。 */
const GROUND_WIDTH = 440;
const GROUND_HEIGHT = 160;
const GROUND_ALPHA = 0.78;
const GROUND_BREATH = 0.72;
const GROUND_PULSE_ALPHA = 0.95;

/**
 * 符号环的几何在 `naming-fx-geometry.ts`（纯函数、有单测）：环心抬到小白头顶上方
 * `lift` 处，椭圆半径/压扁/字号一起保证**任何摆动相位下符号都不压到她的本体**
 * （旧数值 36–92 / 环心只抬 48px，下沿符号直接盖住她的脸）。
 */
const GLYPH_SIZE = { min: 28, spread: 12 } as const;

export interface NamingFxOptions {
  readonly scene: Phaser.Scene;
  /** 场景里那只小白（贴图已经加载、已经显示）。 */
  readonly xiaobai: Phaser.GameObjects.Image;
  /**
   * 小白脚下的地面 y（世界坐标）：地面冷光的落点。
   *
   * 由场景按 `CH01_STAND_HEAD_CENTER_OFFSET` 换算（小白是浮空的，精灵中心不等于脚底）。
   */
  readonly groundY: number;
  readonly reduced?: boolean;
  readonly seed?: number;
}

export class NamingFxRig {
  private readonly scene: Phaser.Scene;
  private readonly xiaobai: Phaser.GameObjects.Image;
  private readonly reduced: boolean;
  private readonly random: () => number;
  /** 光雾锚点：小白头顶上方一点（不跟随 bob，短时间看不出差）。 */
  private readonly anchor: { readonly x: number; readonly y: number };
  /** 地面冷光的落点（小白脚下的地面）。 */
  private readonly groundY: number;

  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly tweens: Phaser.Tweens.Tween[] = [];
  private readonly timers: Phaser.Time.TimerEvent[] = [];
  private puffs: Phaser.GameObjects.Image[] = [];
  private glyphLayer: Phaser.GameObjects.Container | null = null;
  private glyphs: Phaser.GameObjects.Text[] = [];
  private halo: Phaser.GameObjects.Image | null = null;
  private groundGlow: Phaser.GameObjects.Image | null = null;

  private active = false;
  private disposed = false;

  constructor(options: NamingFxOptions) {
    this.scene = options.scene;
    this.xiaobai = options.xiaobai;
    this.reduced = options.reduced ?? false;
    this.random = mulberry32(hashSeed(`avm.naming:${options.seed ?? 0}`));
    this.anchor = { x: this.xiaobai.x, y: this.xiaobai.y - 34 };
    this.groundY = options.groundY;
  }

  /** 光雾翻涌 + 符号凝聚。重复调用是空操作。 */
  flourish(): void {
    if (this.disposed || this.active) return;
    this.active = true;
    this.ensureTextures();
    this.buildGroundGlow();
    this.buildHalo();
    this.buildPuffs();
    this.buildGlyphs();
  }

  /** 符号被吸向中心、扭曲坍塌（「又猛地消散」）。幂等。 */
  collapse(): void {
    if (this.disposed || !this.active) return;
    const layer = this.glyphLayer;
    if (layer) {
      // 先停掉环的整体旋转，否则 tween 会跟「吸向中心」抢 x/y。
      this.scene.tweens.killTweensOf(layer);
    }
    this.glyphs.forEach((glyph, index) => {
      this.scene.tweens.killTweensOf(glyph);
      if (this.reduced) {
        glyph.setAlpha(0);
        return;
      }
      this.addTween(
        this.scene.tweens.add({
          targets: glyph,
          x: glyph.x * 0.16,
          y: glyph.y * 0.16,
          scale: 0.2,
          angle: glyph.angle + 70,
          alpha: 0,
          duration: 280 + index * 16,
          delay: index * 14,
          ease: 'Back.easeIn',
        }),
      );
    });
    // 光雾被搅动：向外鼓一圈再收，别让「坍塌」只发生在符号上。
    // 收完之后留一层很淡的余雾（不回到 0），到「平息」那一拍才散干净。
    if (!this.reduced) {
      this.puffs.forEach((puff, index) => {
        this.scene.tweens.killTweensOf(puff);
        const dx = puff.x + (this.random() - 0.5) * 26;
        const dy = puff.y - 6 - this.random() * 18;
        const boosted = Math.min(0.34, Math.max(puff.alpha, 0.1) + 0.12);
        this.addTween(
          this.scene.tweens.add({
            targets: puff,
            x: dx,
            y: dy,
            scale: puff.scale * 1.12,
            alpha: boosted,
            duration: 240 + index * 12,
            ease: 'Sine.easeOut',
            onComplete: () => {
              if (this.disposed || !puff.active) return;
              this.addTween(
                this.scene.tweens.add({
                  targets: puff,
                  alpha: Math.min(0.12, boosted * 0.45),
                  duration: 520,
                  ease: 'Sine.easeInOut',
                }),
              );
            },
          }),
        );
      });
      // 地面冷光跟着亮一下再回落（「又猛地消散」的那一拍）。
      const ground = this.groundGlow;
      if (ground) {
        this.scene.tweens.killTweensOf(ground);
        this.addTween(
          this.scene.tweens.add({
            targets: ground,
            alpha: { from: GROUND_PULSE_ALPHA, to: GROUND_ALPHA },
            duration: 420,
            ease: 'Sine.easeOut',
          }),
        );
      }
    }
  }

  /** 光雾平息：整束雾散开淡出、光晕收回，随后自毁。幂等。 */
  settle(): void {
    if (this.disposed || !this.active) return;
    this.active = false;
    const fade = this.reduced ? 0 : 300;
    for (const puff of this.puffs) {
      this.scene.tweens.killTweensOf(puff);
      this.addTween(
        this.scene.tweens.add({
          targets: puff,
          alpha: 0,
          scale: puff.scale * (this.reduced ? 1 : 1.35),
          duration: fade,
          ease: 'Sine.easeOut',
        }),
      );
    }
    if (this.halo) {
      this.scene.tweens.killTweensOf(this.halo);
      this.addTween(
        this.scene.tweens.add({
          targets: this.halo,
          alpha: 0,
          scale: this.halo.scale * 1.1,
          duration: fade,
          ease: 'Sine.easeOut',
        }),
      );
    }
    if (this.groundGlow) {
      this.scene.tweens.killTweensOf(this.groundGlow);
      this.addTween(
        this.scene.tweens.add({
          targets: this.groundGlow,
          alpha: 0,
          duration: fade,
          ease: 'Sine.easeOut',
        }),
      );
    }
    this.timers.push(
      this.scene.time.delayedCall(fade + 60, () => {
        this.destroy();
      }),
    );
  }

  /** 立刻拆干净（跳过 / 收尾 / 场景 shutdown）。幂等。 */
  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.active = false;
    for (const timer of this.timers) timer.remove();
    this.timers.length = 0;
    for (const tween of this.tweens) tween.remove();
    this.tweens.length = 0;
    for (const object of this.objects) {
      if (object.active) object.destroy();
    }
    this.objects.length = 0;
    this.puffs = [];
    this.glyphs = [];
    this.glyphLayer = null;
    this.halo = null;
    this.groundGlow = null;
  }

  // ---------------------------------------------------------------- 建层

  /**
   * 地面冷光：小白脚下一片冷蓝的椭圆光斑（canvas 径向渐变，ADD）。
   *
   * depth = `LAYERS.props + 3`：压在地砖 / 家具之上、角色（`characterDepth()` ≥ 1000）之下，
   * 所以是「照在地上」而不是罩在人身上。
   *
   * 先 420ms 淡入，再在 `GROUND_ALPHA × GROUND_BREATH ↔ GROUND_ALPHA` 之间呼吸——
   * **不呼吸到 0**（实测从 0 起呼吸时，一半的时间里地面上什么都没有）。
   * 呼吸周期取 `MOTION_TOKENS.breathAltMs`（1180），和头顶光晕（520）错开。
   */
  private buildGroundGlow(): void {
    const glow = this.scene.add
      .image(this.xiaobai.x, this.groundY, GROUND_TEXTURE)
      .setDisplaySize(GROUND_WIDTH, GROUND_HEIGHT)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(LAYERS.props + 3)
      .setAlpha(this.reduced ? GROUND_ALPHA : 0);
    this.groundGlow = glow;
    this.objects.push(glow);
    if (this.reduced) return;
    this.addTween(
      this.scene.tweens.add({
        targets: glow,
        alpha: { from: 0, to: GROUND_ALPHA },
        duration: 420,
        ease: 'Sine.easeOut',
        onComplete: () => {
          if (this.disposed || !glow.active) return;
          this.addTween(
            this.scene.tweens.add({
              targets: glow,
              alpha: { from: GROUND_ALPHA * GROUND_BREATH, to: GROUND_ALPHA },
              duration: MOTION_TOKENS.breathAltMs,
              ease: 'Sine.easeInOut',
              yoyo: true,
              repeat: -1,
            }),
          );
        },
      }),
    );
  }

  private buildHalo(): void {
    const halo = this.scene.add
      .image(this.xiaobai.x, this.xiaobai.y, HALO_TEXTURE)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(LAYERS.effects - 5)
      .setScale(0.86)
      .setAlpha(0);
    this.halo = halo;
    this.objects.push(halo);
    if (this.reduced) {
      halo.setAlpha(0.26);
      return;
    }
    this.addTween(
      this.scene.tweens.add({
        targets: halo,
        alpha: { from: 0.06, to: 0.32 },
        scale: { from: 0.86, to: 1.1 },
        duration: 520,
        ease: 'Sine.easeOut',
        yoyo: true,
        repeat: -1,
        hold: 180,
      }),
    );
  }

  /**
   * 光雾：一团团软白雾在头顶上方翻涌。
   *
   * 位置/尺寸/时长的随机全部来自固定 seed（`src/dev/random.ts`），
   * 同一局重播这段时雾形一致，不会每次长得不一样。
   *
   * 2026-12-12 实机复盘（三次都踩了「白灯泡」）：
   * - 雾**不能**全挤在符号环的环心：环的半径 36–92，20 团雾全从环心往上长时 ADD 叠成一颗白灯泡，
   *   符号被吃掉；
   * - 也不能全堆在同一个高度再一起升：那样任何时刻都是「底部一坨」；
   * - 纯随机撒点同样会叠出亮斑（某一处 6 团中心重合）。
   * 所以雾柱**分层**（5 列 × 4 行，每格一团 + 抖动），每团在自己的格子里上下翻涌 + 淡入淡出：
   * 整根雾柱密度均匀、任意一点只叠 2–3 团，亮但不爆，才读得出「银白色的光雾」。
   */
  private buildPuffs(): void {
    const { scene, anchor, random, reduced } = this;
    const columnBase = anchor.y - PUFF_COLUMN_BASE;
    const cellWidth = PUFF_SPREAD / PUFF_COLUMNS;
    const cellHeight = PUFF_COLUMN_HEIGHT / PUFF_ROWS;
    for (let i = 0; i < PUFF_COUNT; i += 1) {
      const column = i % PUFF_COLUMNS;
      const row = Math.floor(i / PUFF_COLUMNS);
      // 抖动留在格子内（0.15–0.85），不越格：越格就又叠回「一团」。
      const homeX = anchor.x - PUFF_SPREAD / 2 + (column + 0.15 + random() * 0.7) * cellWidth;
      const fromY = columnBase - (row + 0.15 + random() * 0.7) * cellHeight;
      const rise = PUFF_RISE_MIN + random() * PUFF_RISE_SPREAD;
      const puff = scene.add
        .image(homeX, fromY, MIST_TEXTURE)
        // 偏冷的天蓝：寝室里本来就有一道暖色窗光（`addLightShaft`），纯白雾叠上去
        // 会和窗光糊成一团暖白光斑，反而看不出「银白色的光雾」。
        .setTint(0xcfe4ff)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(LAYERS.effects + 6)
        .setScale(0.8 + random() * 0.4)
        .setAngle(random() * 360)
        .setAlpha(0);
      this.puffs.push(puff);
      this.objects.push(puff);

      // 单团雾的峰值：2026-11-26 实机截图里 0.055–0.13 淡到几乎看不见，
      // 提到 0.24–0.34（分层之后 2–3 团叠在一起才成形；再亮就会变成一颗白灯泡）。
      const peak = PUFF_PEAK_MIN + random() * PUFF_PEAK_SPREAD;
      // 谷底不是 0：每团雾都留一层底，「翻涌」是明暗起伏而不是一团团消失。
      const trough = peak * PUFF_TROUGH;
      const drift = (random() - 0.5) * 40;
      if (reduced) {
        // 静态构图：雾停在各自格子的中位，不升不散（信息还在，运动去掉）。
        puff
          .setPosition(homeX + drift * 0.3, fromY - rise * 0.5)
          .setScale(puff.scale * 1.2)
          .setAlpha(peak);
        continue;
      }
      // 先淡入到谷底（整根雾柱一起出现会像「啪」地贴上去），再开始各自的呼吸。
      this.addTween(
        scene.tweens.add({
          targets: puff,
          alpha: { from: 0, to: trough },
          duration: 360,
          delay: random() * 240,
          ease: 'Sine.easeOut',
          onComplete: () => {
            if (this.disposed || !puff.active) return;
            this.addTween(
              scene.tweens.add({
                targets: puff,
                x: homeX + drift,
                y: fromY - rise,
                angle: puff.angle + (random() - 0.5) * 120,
                scale: puff.scale * (1.15 + random() * 0.2),
                alpha: { from: trough, to: peak },
                // 周期与相位都错开：同一拍里总有雾在亮、也有雾在淡，才像「翻涌」。
                duration: 760 + random() * 620,
                ease: 'Sine.easeInOut',
                yoyo: true,
                hold: 120,
                repeat: -1,
              }),
            );
          },
        }),
      );
    }
  }

  /** 符号环：一圈数学符号绕头顶缓慢转，坍塌时被吸向中心。 */
  private buildGlyphs(): void {
    const { scene, random, reduced } = this;
    // 环心以精灵中心为基准（不是雾柱锚点）：几何与单测的 `namingGlyphLocal` / `namingGlyphOffset` 同一口径。
    const layer = scene.add
      .container(this.xiaobai.x, this.xiaobai.y - NAMING_GLYPH_RING.lift)
      .setDepth(LAYERS.effects + 10);
    this.glyphLayer = layer;
    this.objects.push(layer);

    for (const [i, glyphText] of GLYPHS.entries()) {
      const angle = (i / GLYPHS.length) * Math.PI * 2 + (random() - 0.5) * 0.22;
      const radius = NAMING_GLYPH_RING.minRadius + random() * (NAMING_GLYPH_RING.maxRadius - NAMING_GLYPH_RING.minRadius);
      const size = GLYPH_SIZE.min + Math.round(random() * GLYPH_SIZE.spread);
      // 环容器原点 = 环心；局部落点只用环心坐标（lift 已体现在容器的 y 上）。
      const offset = namingGlyphLocal(angle, radius);
      const glyph = scene.add
        .text(offset.x, offset.y, glyphText, {
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSize: `${size}px`,
          color: '#f4f9ff',
          stroke: '#1b2738',
          strokeThickness: 3,
          align: 'center',
        })
        .setOrigin(0.5)
        .setResolution(2)
        // 符号用普通混合 + 深色描边：ADD 叠在暖木头上会糊成一片白。
        .setShadow(0, 0, '#9cc6ff', 14, true, true)
        .setAngle(-14 + random() * 28)
        .setAlpha(0);
      layer.add(glyph);
      this.glyphs.push(glyph);

      const spin = (random() - 0.5) * 36;
      if (reduced) {
        glyph.setAlpha(0.9);
        continue;
      }
      this.addTween(
        scene.tweens.add({
          targets: glyph,
          alpha: { from: 0, to: 0.92 },
          scale: { from: 0.55, to: 1 },
          angle: glyph.angle + spin,
          duration: 340 + random() * 220,
          delay: i * 55,
          ease: 'Sine.easeOut',
        }),
      );
      // 每张符号自己轻轻呼吸，避免整圈像一张静止贴图。
      this.addTween(
        scene.tweens.add({
          targets: glyph,
          scale: 1.12,
          duration: 620 + random() * 320,
          delay: 400 + i * 55,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        }),
      );
    }

    if (!reduced) {
      this.addTween(
        scene.tweens.add({
          targets: layer,
          angle: 26,
          duration: 1600,
          ease: 'Sine.easeInOut',
          yoyo: true,
          repeat: -1,
        }),
      );
    }
  }

  private addTween(tween: Phaser.Tweens.Tween): void {
    this.tweens.push(tween);
  }

  /**
   * 三张 canvas 径向渐变贴图：雾团、光晕、地面冷光。
   *
   * 用贴图而不是一叠同心圆 Graphics：同心圆在软边缘上会露色带（黑场胁迫 v1 踩过）。
   */
  private ensureTextures(): void {
    const { scene } = this;
    if (!scene.textures.exists(MIST_TEXTURE)) {
      const texture = scene.textures.createCanvas(MIST_TEXTURE, 128, 128);
      if (texture) {
        const ctx = texture.context;
        const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        gradient.addColorStop(0, 'rgba(238, 246, 255, 0.85)');
        gradient.addColorStop(0.42, 'rgba(206, 226, 255, 0.46)');
        gradient.addColorStop(1, 'rgba(170, 200, 255, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 128, 128);
        texture.refresh();
      }
    }
    if (!scene.textures.exists(HALO_TEXTURE)) {
      const texture = scene.textures.createCanvas(HALO_TEXTURE, 192, 192);
      if (texture) {
        const ctx = texture.context;
        const gradient = ctx.createRadialGradient(96, 96, 0, 96, 96, 96);
        gradient.addColorStop(0, 'rgba(226, 240, 255, 0.62)');
        gradient.addColorStop(0.5, 'rgba(168, 202, 255, 0.22)');
        gradient.addColorStop(1, 'rgba(120, 160, 230, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 192, 192);
        texture.refresh();
      }
    }
    if (!scene.textures.exists(GROUND_TEXTURE)) {
      const texture = scene.textures.createCanvas(GROUND_TEXTURE, 192, 192);
      if (texture) {
        const ctx = texture.context;
        const gradient = ctx.createRadialGradient(96, 96, 0, 96, 96, 96);
        gradient.addColorStop(0, 'rgba(176, 210, 255, 0.6)');
        gradient.addColorStop(0.5, 'rgba(124, 172, 242, 0.24)');
        gradient.addColorStop(1, 'rgba(90, 140, 220, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 192, 192);
        texture.refresh();
      }
    }
  }
}
