import Phaser from 'phaser';
import { CH01_ASSET_KEYS } from '../assets/keys';
import type { RoomDef } from '../map/types';
import { interactableCenter, isWalkableTile, tileCenter } from '../map/core/room';
import { LAYERS } from '../render/layers';
import { GOLD, makeSceneText } from '../ui/cinematic';
import { setLinearTextures } from '../ui/pixel';

/**
 * 「Zzz」相对郑卿交互点（枕头左侧的床沿）的偏移，单位是设计 px。
 *
 * 基准来自 390×844 截图实测（2026-11-17）：交互点 ≈ (469.1, 412.4)，
 * 床上那颗脑袋的水平中心在 +88（≈557），头发最高点 ≈ y335。
 * 18px 文字里「Zzz」的墨迹半高约 7.5，所以 y 取 -98 → 墨迹底部离头顶 13px、
 * 抬到枕头顶面（y≈332）以上；再往上会离开头顶，再往右下会压枕头/脸。
 */
const ZZZ_OFFSET_X = 129;
const ZZZ_OFFSET_Y = -98;

/**
 * 寝室地图视图（2026-10-25 新地图）：整张 1600×1728 房间图按 720 宽显示，
 * 四张床/书桌/窗/门都在图里，不再单独摆椅子或课程表。
 */
export class Ch01DormRoomView {
  private readonly scene: Phaser.Scene;
  private readonly room: RoomDef;
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private bed: Phaser.GameObjects.Sprite | null = null;
  private quilt: Phaser.GameObjects.Image | null = null;
  private zzz: Phaser.GameObjects.Text | null = null;
  private chair: Phaser.GameObjects.Image | null = null;

  constructor(scene: Phaser.Scene, room: RoomDef, debug = false, evening = false) {
    this.scene = scene;
    this.room = room;

    const key = CH01_ASSET_KEYS.map.dormRoomQ;
    if (scene.textures.exists(key)) {
      setLinearTextures(scene, [key]);
      this.objects.push(
        scene.add
          .image(room.origin.x, room.origin.y, key)
          .setOrigin(0, 0)
          .setDisplaySize(room.size[0] * room.tileSize, room.size[1] * room.tileSize)
          .setDepth(LAYERS.background),
      );
    } else {
      const fallback = scene.add
        .rectangle(
          room.origin.x,
          room.origin.y,
          room.size[0] * room.tileSize,
          room.size[1] * room.tileSize,
          0x211a16,
        )
        .setOrigin(0, 0)
        .setDepth(LAYERS.background);
      this.objects.push(fallback);
      console.warn('[ch01-dorm] 缺少 Q 版寝室房间图，使用纯色占位');
    }

    this.addSleepingZheng();
    this.addInteractiveMarkers(evening);
    if (evening) {
      this.addDusk();
      const key = CH01_ASSET_KEYS.map.chair;
      if (scene.textures.exists(key)) {
        const seat = tileCenter(room, 14, 17);
        this.chair = this.track(scene.add.image(seat.x, seat.y + 4, key)
          .setOrigin(0.5, 1).setScale(0.58).setDepth(LAYERS.props + 10).setVisible(false));
      }
    }
    if (debug) this.drawDebugLayer();
  }

  /** 原图里只有书桌；第五节的椅子随带椅坐姿出现，起身后推回桌下。 */
  setChairVisible(visible: boolean): void {
    this.chair?.setVisible(visible);
  }

  destroy(): void {
    for (const object of this.objects) object.destroy();
    this.objects.length = 0;
  }

  private addDusk(): void {
    const { origin, tileSize, size } = this.room;
    const scale = tileSize / 32;
    this.track(this.scene.add.rectangle(origin.x, origin.y, size[0] * tileSize, size[1] * tileSize, 0x201b48, 0.28)
      .setOrigin(0, 0).setDepth(LAYERS.props + 32));
    // 只点亮寝室源图窗棂里的六块玻璃，不给整面墙盖橘色。
    for (const x of [360, 462, 564]) {
      for (const y of [24, 50]) {
        this.track(this.scene.add.rectangle(origin.x + x * scale, origin.y + y * scale,
          99 * scale, 22 * scale, y === 24 ? 0xf48172 : 0xffc375, 0.76)
          .setOrigin(0, 0).setDepth(LAYERS.props + 33));
      }
    }
  }

  /** 6-C 翻身：呼吸与头顶鼾声标记一起暂停。 */
  stir(reduced: boolean): void {
    const bed = this.bed;
    this.zzz?.setVisible(false);
    if (!bed || reduced) return;
    bed.anims.pause();
    this.scene.tweens.add({ targets: bed, y: bed.y - 3, duration: 180, yoyo: true,
      ease: 'Sine.easeInOut', onComplete: () => bed.anims.resume() });
  }

  /** 从睡床原帧抠出白色翻边与格纹，床脚固定，只拉高肩头。读档和跳过直接落终态。 */
  tuckIn(animate: boolean): void {
    const bed = this.bed;
    this.zzz?.setVisible(true);
    if (!bed) return;
    const key = '__avm.dorm.quilt';
    if (!this.scene.textures.exists(key)) {
      const texture = this.scene.textures.createCanvas(key, 288, 356);
      if (!texture) return;
      const ctx = texture.context;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(5, 31);
      ctx.bezierCurveTo(18, 6, 58, 18, 108, 11);
      ctx.bezierCurveTo(184, -1, 266, 2, 282, 26);
      ctx.lineTo(273, 355);
      ctx.lineTo(16, 355);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(bed.texture.getSourceImage() as CanvasImageSource, 0, -300);
      ctx.restore();
      texture.refresh();
    }
    const scale = this.room.tileSize / 32;
    const quilt = this.quilt ??= this.track(this.scene.add.image(bed.x + 144 * scale, bed.y + 656 * scale, key)
      .setOrigin(0.5, 1).setScale(scale).setDepth(LAYERS.props + 31));
    this.scene.tweens.killTweensOf(quilt);
    const raised = scale * (1 + 27 / 356);
    if (!animate) quilt.setScale(scale, raised);
    else this.scene.tweens.add({ targets: quilt, scaleY: raised, duration: 480, ease: 'Sine.easeInOut' });
  }

  /** 郑卿睡在北窗下那张床：4 帧呼吸动画。
   *
   * 这张精灵是「整张床 + 人」，比例按 9×22 格烘死（图 288×704）；
   * 房间图里的空床是 9×15 格，两者不是同一套比例，所以不能按床格缩精灵，
   * 否则人会被压扁/浮到枕头上方。保持 9×22 的原始显示比例即可——它比床大一圈，
   * 靠 alpha 顶部（约 19% 透明）自然收进床区。
   */
  private addSleepingZheng(): void {
    const key = CH01_ASSET_KEYS.map.bedZheng;
    if (!this.scene.textures.exists(key)) return;
    const texture = this.scene.textures.get(key);
    for (let i = 0; i < 4; i += 1) {
      if (!texture.has(String(i))) texture.add(i, 0, i * 288, 0, 288, 704);
    }
    if (!this.scene.anims.exists('ch01.bed_zheng')) {
      this.scene.anims.create({
        key: 'ch01.bed_zheng',
        frames: [0, 1, 2, 3].map((frame) => ({ key, frame })),
        frameRate: 3,
        repeat: -1,
      });
    }
    setLinearTextures(this.scene, [key]);
    const sprite = this.track(
      this.scene.add
        .sprite(this.room.origin.x + 21 * this.room.tileSize, this.room.origin.y + 5 * this.room.tileSize, key, 0)
        .setOrigin(0, 0)
        .setDisplaySize(this.room.tileSize * 9, this.room.tileSize * 22)
        .setDepth(LAYERS.props + 30),
    );
    this.bed = sprite;
    sprite.play('ch01.bed_zheng');
  }

  private track<T extends Phaser.GameObjects.GameObject>(object: T): T {
    this.objects.push(object);
    return object;
  }

  private addInteractiveMarkers(evening: boolean): void {
    const graphics = this.track(this.scene.add.graphics().setDepth(LAYERS.markers));
    for (const item of this.room.interactables) {
      if (evening || (item.id !== 'zheng' && item.id !== 'phone')) continue;
      const at = interactableCenter(this.room, item);
      graphics.fillStyle(GOLD, 0.55);
      graphics.fillCircle(at.x + 18, at.y - 14, 3);
      graphics.lineStyle(1, GOLD, 0.35);
      graphics.strokeCircle(at.x + 18, at.y - 14, 8);
    }

    // Zzz 贴着睡着郑卿的头顶右上方，而不是交互 marker、也不再钉在床中央
    // （旧位置是 tileCenter(25,6)+(22,-12)，比头顶高出 100 多设计 px，像浮在墙上的装饰）。
    const zheng = this.room.interactables.find((item) => item.id === 'zheng');
    const anchor = zheng ? interactableCenter(this.room, zheng) : tileCenter(this.room, 25, 6);
    const zzz = this.track(
      makeSceneText(this.scene, anchor.x + ZZZ_OFFSET_X, anchor.y + ZZZ_OFFSET_Y, 'Zzz', {
        size: 18,
        color: GOLD,
        alpha: 0.65,
        depth: LAYERS.markers + 20,
      }),
    );
    this.zzz = zzz;
    this.scene.tweens.add({
      targets: zzz,
      y: zzz.y - 8,
      alpha: 0.25,
      duration: 1300,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private drawDebugLayer(): void {
    const graphics = this.track(this.scene.add.graphics().setDepth(LAYERS.debug));
    for (let row = 0; row < this.room.size[1]; row += 1) {
      for (let col = 0; col < this.room.size[0]; col += 1) {
        if (isWalkableTile(this.room, col, row)) continue;
        graphics.fillStyle(0xc0392b, 0.18);
        graphics.fillRect(
          this.room.origin.x + col * this.room.tileSize,
          this.room.origin.y + row * this.room.tileSize,
          this.room.tileSize,
          this.room.tileSize,
        );
      }
    }
    for (const item of this.room.interactables) {
      const at = interactableCenter(this.room, item);
      graphics.lineStyle(1, 0xd8b76a, 0.7);
      graphics.strokeCircle(at.x, at.y, item.radius ?? 100);
    }
  }
}
