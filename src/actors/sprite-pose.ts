/**
 * 角色贴图/缩放的幂等写入器。
 *
 * 探索场景里玩家与巡逻每帧都在同步姿态；Phaser 4 的 `setTexture()` 每次都会
 * 查纹理表、重算帧尺寸和显示原点。大多数帧里「站着的方向」「同一个行走帧」
 * 根本没变。这里记住上一次成功写入的 `(key, frame, scale)`，相同的帧只做
 * 位置/深度更新，不再重复触发贴图帧的重建。
 *
 * 如果有绕过本类的直接 `sprite.setTexture()`（例如偷袭串帧），调用方必须
 * 调 `reset()`，下次 `apply()` 才会强制写回。
 */
export interface PoseTarget {
  setTexture(key: string, frame?: string | number): unknown;
  setScale(x: number, y?: number): unknown;
}

export class SpritePose {
  private key: string | null = null;
  private frame: string | number | undefined;
  private scale = Number.NaN;

  constructor(private readonly sprite: PoseTarget) {}

  apply(key: string, frame: string | number | undefined, scale: number): void {
    if (this.key !== key || this.frame !== frame) {
      this.sprite.setTexture(key, frame);
      this.key = key;
      this.frame = frame;
    }
    if (!Object.is(this.scale, scale)) {
      this.sprite.setScale(scale);
      this.scale = scale;
    }
  }

  reset(): void {
    this.key = null;
    this.frame = undefined;
    this.scale = Number.NaN;
  }
}
