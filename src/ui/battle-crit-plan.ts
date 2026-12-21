/**
 * 战斗「暴击」强化表现纯参数 / 布局（无 Phaser / 无 DOM，Node 单测直接可跑）。
 *
 * 唯一口径（2026-12-21 用户追加反馈「另外，战斗时的暴击最好也明显一些。」）：
 * - 暴击大字固定 `暴击！`（主字 56 / 金层 62 / 红金外圈 68，包围盒 218×82 设计 px），
 *   比旧的 32px 侧边提示大一圈；弹入峰值倍率 1.22；
 * - 暴击伤害数字独立强化为 64px（普通 44px），仍旧是 `-amount` 文本；
 * - `planCritLayout()` 把大字放在目标侧旁/伤害数字旁，避开头顶名字血条与伤害数字，
 *   并夹在 720 设计宽与战场上下边界内；间距按弹入峰值计算，峰值时也不越界/不重叠；
 * - 时间表只在 `CRIT_FX_TIMING`，颜色只用 cinematic 主题令牌（GOLD/DANGER/PAPER/INK）。
 */

export const CRIT_LABEL_TEXT = '暴击！';

export const CRIT_LABEL_STYLE = {
  /** 主字（宣纸白芯）。 */
  mainSize: 56,
  /** 中间金层（鎏金描边字）。 */
  midSize: 62,
  /** 外圈红金层（朱红 + 墨色粗描边）。 */
  rimSize: 68,
  mainStroke: 3,
  midStroke: 6,
  rimStroke: 14,
  /** 弹入峰值倍率（含 Back.easeOut 过冲保险）。 */
  peakScale: 1.22,
  /** 布局用保险倍率：Back.easeOut 实际过冲约 1.30，峰值夹边/避让按 1.34 算。 */
  peakBoundsScale: 1.34,
  /** 暴击伤害数字弹入过冲保险倍率（目标 1.36，实际峰值约 1.46）。 */
  damagePeakScale: 1.48,
  /** 左右/上下安全边。 */
  edgeMargin: 18,
  /** 大字默认中心相对目标头顶上移距离（侧旁摆放时的首选高度）。 */
  aboveHead: 132,
  /** 暴击伤害数字字号。 */
  damageFontSize: 64,
  damageStroke: 14,
  /** 伤害数字与大字之间的安全间距。 */
  sideGap: 12,
  /** 头顶名字/血条占用的保守半宽与上下范围（相对 headPoint）。 */
  nameHalfWidth: 68,
  nameTopOffset: 62,
  nameBottomOffset: 6,
  /** 背袭 + 暴击时的二级小标签字号。 */
  subSize: 22,
  subStroke: 4,
} as const;

export const CRIT_FX_TIMING = {
  /** 暴击大字：弹入 → 回弹 → 停留 → 斜向飞出淡出。 */
  enterMs: 130,
  settleMs: 90,
  holdMs: 300,
  exitMs: 230,
  reducedHoldMs: 560,
  reducedFadeMs: 160,
  /** 暴击伤害数字：放大弹入 → 回弹 → 停留 → 上浮淡出。 */
  numberEnterMs: 150,
  numberSettleMs: 90,
  numberHoldMs: 360,
  numberExitMs: 320,
  reducedNumberHoldMs: 900,
  reducedNumberFadeMs: 260,
  /** 红金特效。 */
  slashMs: 260,
  starburstMs: 360,
  raysMs: 420,
  shockwaveMs: 340,
  sparkMs: 360,
  /** 镜头反馈（reduced 时 screenRumble 跳过、flash 由场景 `!this.reduced` 守卫）。 */
  rumbleMs: 240,
  rumbleIntensity: 0.015,
  flashMs: 110,
  enemyRumbleMs: 250,
  enemyRumbleIntensity: 0.015,
  enemyFlashMs: 120,
  /** 目标受击闪白/烫金时长。 */
  targetFlashMs: 170,
  /** 暴击命中的额外低音强调（复用现有 hit 音变调，不新增资源）。 */
  extraHitVolume: 0.6,
  extraHitRate: 0.72,
} as const;

/** 玩家暴击 → 暖金白闪；敌人暴击 → 暖红闪（RGB，交给 cameras.main.flash）。 */
export const CRIT_FLASH_RGB = {
  player: [236, 196, 120] as const,
  enemy: [214, 84, 70] as const,
} as const;

export interface CritPoint {
  readonly x: number;
  readonly y: number;
}

export interface CritRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

/** 暴击大字基础包围盒（未乘弹入峰值）：3 个字 × 外圈字号 + 外圈描边 = 218×82。 */
export function critLabelBox(): { readonly width: number; readonly height: number } {
  const chars = Array.from(CRIT_LABEL_TEXT).length;
  const rim = CRIT_LABEL_STYLE.rimSize;
  return {
    width: chars * rim + CRIT_LABEL_STYLE.rimStroke,
    height: rim + CRIT_LABEL_STYLE.rimStroke,
  };
}

/** 暴击伤害数字尺寸估算（`-amount`；含描边）。 */
export function estimateCritDamageSize(
  text: string,
  fontSize: number = CRIT_LABEL_STYLE.damageFontSize,
): { readonly width: number; readonly height: number } {
  let width = 0;
  for (const ch of Array.from(text)) {
    if (ch === '-') width += fontSize * 0.42;
    else if (ch === '.') width += fontSize * 0.32;
    else if (ch >= '0' && ch <= '9') width += fontSize * 0.62;
    else width += fontSize;
  }
  return {
    width: Math.round(width + CRIT_LABEL_STYLE.damageStroke),
    height: Math.round(fontSize + CRIT_LABEL_STYLE.damageStroke + 4),
  };
}

export interface CritDamagePlan extends CritRect {
  /** 伤害数字中心（`playCritDamageNumber` 容器落点）。 */
  readonly x: number;
  readonly y: number;
  readonly fontSize: number;
  readonly text: string;
  /** 上排头顶空间不足时与普通伤害一致改到内侧肩旁。 */
  readonly tight: boolean;
}

/**
 * 暴击伤害数字落点：沿用普通 `floatDamage` 的 tight 判定，但数字更高（64px）且夹在安全区。
 */
export function planCritDamage(
  head: CritPoint,
  options: {
    readonly fieldTop: number;
    readonly fieldBottom: number;
    readonly designWidth?: number;
    readonly text?: string;
  },
): CritDamagePlan {
  const designWidth = options.designWidth ?? 720;
  const text = options.text ?? '-32';
  const fontSize = CRIT_LABEL_STYLE.damageFontSize;
  const size = estimateCritDamageSize(text, fontSize);
  const halfW = size.width / 2;
  const halfH = size.height / 2;
  const tight = head.y - 88 - 46 < options.fieldTop + 32;
  const rawX = tight ? head.x + (head.x < designWidth / 2 ? 110 : -110) : head.x;
  const rawY = tight ? head.y - 6 : head.y - 104;
  const minX = CRIT_LABEL_STYLE.edgeMargin + halfW;
  const maxX = Math.max(minX, designWidth - CRIT_LABEL_STYLE.edgeMargin - halfW);
  const minY = options.fieldTop + halfH + 4;
  const maxY = Math.max(minY, options.fieldBottom - halfH - 4);
  const x = Math.min(maxX, Math.max(minX, rawX));
  const y = Math.min(maxY, Math.max(minY, rawY));
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: size.width,
    height: size.height,
    left: Math.round(x - halfW),
    right: Math.round(x + halfW),
    top: Math.round(y - halfH),
    bottom: Math.round(y + halfH),
    fontSize,
    text,
    tight,
  };
}

export type CritLabelMode =
  | 'side-right'
  | 'side-left'
  | 'side-right-at-damage'
  | 'side-left-at-damage'
  | 'above-damage'
  | 'below-damage'
  | 'beside-damage-right'
  | 'beside-damage-left'
  | 'fallback';

export interface CritLabelPlan {
  /** 暴击大字容器中心（设计坐标，基础 1× 中心；峰值也绕此点缩放）。 */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** 基础 1× 包围盒。 */
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  /** 弹入峰值（×1.22）包围盒。 */
  readonly peakLeft: number;
  readonly peakRight: number;
  readonly peakTop: number;
  readonly peakBottom: number;
  readonly peakScale: number;
  readonly mode: CritLabelMode;
  readonly damage: CritDamagePlan;
  /** 背袭 + 暴击的二级小标签（容器局部坐标 0, subOffsetY）。 */
  readonly sub?: {
    readonly text: string;
    readonly offsetY: number;
    readonly width: number;
    readonly height: number;
  };
}

function overlaps(a: CritRect, b: CritRect, pad = 0): boolean {
  return !(
    a.right + pad <= b.left
    || a.left - pad >= b.right
    || a.bottom + pad <= b.top
    || a.top - pad >= b.bottom
  );
}

function overlapArea(a: CritRect, b: CritRect): number {
  const w = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const h = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return w * h;
}

/** 背袭 + 暴击的二级小标签文本（与 strokeBadge 语义一致，但不重复写「暴击」）。 */
export function critSubLabel(backstabMultiplier?: number): string {
  return `背袭 ×${Math.max(1, backstabMultiplier ?? 1.5)}`;
}

/**
 * 暴击大字布局：优先放在目标侧旁（避开头顶名字/血条与暴击伤害数字），
 * 放不下时依次尝试伤害数字旁/正上/正下；全过程夹在 720 设计宽与战场上下边界内。
 */
export function planCritLayout(input: {
  /** 目标脚底/头顶中心 x（`headPoint.x`）。 */
  readonly x: number;
  /** 目标头顶 y（`headPoint.y`）。 */
  readonly headY: number;
  readonly fieldTop: number;
  readonly fieldBottom: number;
  readonly designWidth?: number;
  readonly damageText?: string;
  readonly backstabMultiplier?: number;
  readonly hasBackstab?: boolean;
}): CritLabelPlan {
  const designWidth = input.designWidth ?? 720;
  const damage = planCritDamage(
    { x: input.x, y: input.headY },
    {
      fieldTop: input.fieldTop,
      fieldBottom: input.fieldBottom,
      designWidth,
      ...(input.damageText === undefined ? {} : { text: input.damageText }),
    },
  );
  const box = critLabelBox();
  const peakScale = CRIT_LABEL_STYLE.peakScale;
  const boundsScale = CRIT_LABEL_STYLE.peakBoundsScale;
  const peakW = box.width * boundsScale;
  const peakH = box.height * boundsScale;
  const halfW = peakW / 2;
  const halfH = peakH / 2;
  const minCX = CRIT_LABEL_STYLE.edgeMargin + halfW;
  const maxCX = Math.max(minCX, designWidth - CRIT_LABEL_STYLE.edgeMargin - halfW);
  const minCY = input.fieldTop + halfH + 4;
  const maxCY = Math.max(minCY, input.fieldBottom - halfH - 4);
  const clampX = (v: number): number => (maxCX <= minCX
    ? designWidth / 2
    : Math.min(maxCX, Math.max(minCX, v)));
  const clampY = (v: number): number => Math.min(maxCY, Math.max(minCY, v));

  // 伤害数字弹入也会过冲（目标 1.36，实际峰值约 1.46）：避让按放大后的包围盒算。
  const dmgScale = CRIT_LABEL_STYLE.damagePeakScale;
  const damageRect: CritRect = {
    left: damage.x - (damage.width * dmgScale) / 2,
    right: damage.x + (damage.width * dmgScale) / 2,
    top: damage.y - (damage.height * dmgScale) / 2,
    bottom: damage.y + (damage.height * dmgScale) / 2,
    width: damage.width * dmgScale,
    height: damage.height * dmgScale,
  };
  const nameRect: CritRect = {
    left: input.x - CRIT_LABEL_STYLE.nameHalfWidth,
    right: input.x + CRIT_LABEL_STYLE.nameHalfWidth,
    top: input.headY - CRIT_LABEL_STYLE.nameTopOffset,
    bottom: input.headY - CRIT_LABEL_STYLE.nameBottomOffset,
    width: CRIT_LABEL_STYLE.nameHalfWidth * 2,
    height: CRIT_LABEL_STYLE.nameTopOffset - CRIT_LABEL_STYLE.nameBottomOffset,
  };
  const gap = CRIT_LABEL_STYLE.sideGap;
  const preferredY = input.headY - CRIT_LABEL_STYLE.aboveHead;
  const rightClear = Math.max(input.x + CRIT_LABEL_STYLE.nameHalfWidth, damageRect.right) + gap + halfW;
  const leftClear = Math.min(input.x - CRIT_LABEL_STYLE.nameHalfWidth, damageRect.left) - gap - halfW;
  const candidates: Array<{ mode: CritLabelMode; cx: number; cy: number }> = [
    { mode: 'side-right', cx: rightClear, cy: preferredY },
    { mode: 'side-left', cx: leftClear, cy: preferredY },
    { mode: 'side-right-at-damage', cx: rightClear, cy: damage.y },
    { mode: 'side-left-at-damage', cx: leftClear, cy: damage.y },
    { mode: 'above-damage', cx: input.x, cy: damageRect.top - halfH - 10 },
    { mode: 'below-damage', cx: input.x, cy: damageRect.bottom + halfH + 10 },
    // 头顶上方塞不下时，侧旁下移到名字/血条带以下（仍贴着目标）。
    { mode: 'side-right', cx: rightClear, cy: nameRect.bottom + halfH + 12 },
    { mode: 'side-left', cx: leftClear, cy: nameRect.bottom + halfH + 12 },
    { mode: 'beside-damage-right', cx: damageRect.right + gap + halfW, cy: damage.y },
    { mode: 'beside-damage-left', cx: damageRect.left - gap - halfW, cy: damage.y },
  ];

  interface Scored {
    readonly mode: CritLabelMode;
    readonly cx: number;
    readonly cy: number;
    readonly rect: CritRect;
    readonly penalty: number;
  }
  const score = (spec: { mode: CritLabelMode; cx: number; cy: number }, index: number): Scored => {
    const cx = clampX(spec.cx);
    const cy = clampY(spec.cy);
    const rect: CritRect = {
      left: cx - halfW,
      right: cx + halfW,
      top: cy - halfH,
      bottom: cy + halfH,
      width: peakW,
      height: peakH,
    };
    let penalty = index * 0.01; // 同分时保持候选优先级
    if (overlaps(rect, damageRect, 8)) penalty += 100000 + overlapArea(rect, damageRect) * 10;
    if (overlaps(rect, nameRect, 2)) penalty += 80000 + overlapArea(rect, nameRect) * 10;
    if (rect.left < 0) penalty += (0 - rect.left) * 1000;
    if (rect.right > designWidth) penalty += (rect.right - designWidth) * 1000;
    if (rect.top < input.fieldTop) penalty += (input.fieldTop - rect.top) * 1000;
    if (rect.bottom > input.fieldBottom) penalty += (rect.bottom - input.fieldBottom) * 1000;
    return { ...spec, cx, cy, rect, penalty };
  };
  const scored = candidates.map(score);
  let chosen = scored[0]!;
  for (const item of scored) {
    if (item.penalty < chosen.penalty) chosen = item;
  }
  // 若所有候选都有碰撞（极端矮布局），明确标 fallback 便于测试定位。
  const clean = chosen.penalty <= 0.5;
  const mode: CritLabelMode = clean ? chosen.mode : 'fallback';
  const baseHalfW = box.width / 2;
  const baseHalfH = box.height / 2;
  const subText = input.hasBackstab === true
    ? critSubLabel(input.backstabMultiplier)
    : undefined;
  const subWidth = subText ? estimateCritDamageSize(subText, CRIT_LABEL_STYLE.subSize).width : 0;
  const subHeight = subText ? estimateCritDamageSize(subText, CRIT_LABEL_STYLE.subSize).height : 0;
  return {
    x: Math.round(chosen.cx),
    y: Math.round(chosen.cy),
    width: box.width,
    height: box.height,
    left: Math.round(chosen.cx - baseHalfW),
    right: Math.round(chosen.cx + baseHalfW),
    top: Math.round(chosen.cy - baseHalfH),
    bottom: Math.round(chosen.cy + baseHalfH),
    peakLeft: Math.round(chosen.rect.left),
    peakRight: Math.round(chosen.rect.right),
    peakTop: Math.round(chosen.rect.top),
    peakBottom: Math.round(chosen.rect.bottom),
    peakScale,
    mode,
    damage,
    ...(subText
      ? {
          sub: {
            text: subText,
            offsetY: Math.round(box.height / 2 + 20),
            width: subWidth,
            height: subHeight,
          },
        }
      : {}),
  };
}
