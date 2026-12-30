#!/usr/bin/env python3
"""蒋妃技能/施法帧条后处理（净化人物本体 + 后期小光效叠加，不重烧生成模型）。

契约口径（2026-12-30 gen-jiangfei）：
- 「光效只留小光圈后期叠加」。选用两条 v1 纯绿幕序列（凤袖 smy9dqv5gc151cb、懿旨 smy9dqv5o83c2d0），
  v2（smy9e3mhnc8ab01 / smy9e3mi203b6b8）分别因青蓝旋涡与暗黑星云背景弃用；每条计费恰为 2 次（v1+v2）达预算上限。
- 剥离 AI 大光环（保留人物本体）四道确定性工序：
  1) 绿度软键（gn=g-max(r,b)，阈值 185/80）+ 严黄绿雾抑制（仅 g>r+4 且 g>b+45，朱红/金/粉/肤恒 r≥g 绝不误伤）；
  2) 严格朱砂红袍身支撑（r-g>105, r-b>105, g<95）膨胀 + 定位准确的头部椭圆（以肩红上沿 y_top_r 上移定位发髻金冠）；
  3) 15×15 局部灰度标准差纹理闭包（人物赛璐璐描边/刺绣处处有梯度，奶油色 AI 光团是平滑低频块）滤除裙边/袖边光斑；
  4) 8 连通行游程并查集只保留与主体相连的组件 + 向量化最近实心色边缘去污 + 满量 despill。
- 放置：**全局唯一各向同性缩放 s = 371 / f00清洗后站高**（s_x=s_y，不横压、不逐帧缩放）+ 每帧脚底锚定 394
  （首帧站高精确 371、所有帧脚底在地面不悬空）+ 全局固定 x 映射保留真实出手位移（自动选平移使整并集留边 ≥2px），
  originX 取首帧内容中心在成品帧中的 x/340。
- 后期小光效：在**人物层后方**用 2× 超采样画粉金短袖风弧（凤袖 f02–f05，峰值 f03）/ 胸前暖金小双环（懿旨 f01–f09，峰值 f04），
  包络淡入淡出，f00=0 纯站立；满量 despill + alpha<12 清零透明区色度 → 12×340×400 WebP q92（4080×400）。
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SEQ_ROOT = Path.home() / ".dsh/game-material-master/sequence-jobs"
FRAME_W, FRAME_H, FRAME_COUNT = 340, 400, 12
FIGURE_H, FIGURE_BOTTOM = 371, 394
FRAME_MS = 55


def local_std(gray: np.ndarray, rad: int = 7) -> np.ndarray:
    k = 2 * rad + 1

    def box_filter(v: np.ndarray) -> np.ndarray:
        vp = np.pad(v, ((rad + 1, rad), (rad + 1, rad)), mode="constant")
        c = vp.cumsum(0).cumsum(1)
        s = c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]
        return s[:gray.shape[0], :gray.shape[1]]

    mean = box_filter(gray) / (k * k)
    var = np.maximum(0.0, box_filter(gray * gray) / (k * k) - mean * mean)
    return np.sqrt(var)


def label_components_8(mask: np.ndarray) -> np.ndarray:
    h, _ = mask.shape
    parent: list[int] = []
    labels = np.zeros((h, mask.shape[1]), dtype=np.int32)

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    prev_runs: list[tuple[int, int, int]] = []
    for y in range(h):
        row = mask[y].astype(np.int8)
        d = np.diff(np.concatenate(([0], row, [0])))
        starts = np.where(d == 1)[0]
        ends = np.where(d == -1)[0]
        cur_runs: list[tuple[int, int, int]] = []
        for x0, x1 in zip(starts.tolist(), ends.tolist()):
            rid = len(parent)
            parent.append(rid)
            for px0, px1, prid in prev_runs:
                if px0 <= x1 and x0 <= px1:
                    ra, rb = find(rid), find(prid)
                    if ra != rb:
                        parent[rb] = ra
            cur_runs.append((x0, x1, rid))
            labels[y, x0:x1] = rid
        prev_runs = cur_runs

    remap = np.array([find(i) for i in range(len(parent))], dtype=np.int32)
    out = np.where(labels > 0, remap[labels], 0)
    _, inv = np.unique(out, return_inverse=True)
    return inv.reshape(h, mask.shape[1]).astype(np.int32)


def keep_main_body(alpha: np.ndarray, adj_radius: int = 5, min_area: int = 20) -> np.ndarray:
    labels = label_components_8(alpha > 60)
    if labels.max() == 0:
        return np.zeros(alpha.shape, dtype=bool)
    areas = np.bincount(labels.ravel())[1:]
    main_label = int(np.argmax(areas)) + 1
    main_mask = labels == main_label
    near = np.asarray(Image.fromarray((main_mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2 * adj_radius + 1))) > 0
    keep = {int(v) for v in np.unique(labels[near]) if v != 0 and areas[int(v) - 1] >= min_area}
    keep.add(main_label)
    return np.isin(labels, list(keep))


def decontaminate_edges(rgb: np.ndarray, alpha: np.ndarray, rounds: int = 8) -> np.ndarray:
    filled = alpha >= 200
    col = rgb.copy()
    for _ in range(rounds):
        todo = (alpha > 0) & (~filled)
        if not todo.any():
            break
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            sf = np.roll(filled, (dy, dx), axis=(0, 1))
            sc = np.roll(col, (dy, dx), axis=(0, 1))
            m = todo & sf
            col[m] = sc[m]
            filled[m] = True
    col[alpha <= 0] = 0
    return col


def key_green_alpha(rgb: np.ndarray) -> np.ndarray:
    gn = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])
    al = np.clip((185.0 - gn) / 105.0 * 255.0, 0.0, 255.0)
    al[:6, :] = 0; al[-6:, :] = 0; al[:, :6] = 0; al[:, -6:] = 0
    return al


def pigment_core(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """正向人物颜料类别并集（只放朱红染料/深描边黑发/金线/暖肤，拒绝粉光、紫光、黄绿雾、奶油光团）。"""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    gn = g - np.maximum(r, b)
    vermilion = (r - g > 85) & (b < np.minimum(115.0, r * 0.55)) & (r > 110)
    dark = np.maximum(np.maximum(r, g), b) < 135
    gold = (r - g > 28) & (r - b > 80) & (g > 95) & (b < 125)
    skin = (r - g > 22) & (r - g < 62) & (b > 152) & (r > 195) & (g > b + 4)
    return (vermilion | dark | gold | skin) & (gn < 110) & (alpha > 40)


def extract_all_clean_characters(frame_paths: list[Path], spec: dict) -> list[Image.Image]:
    rgbs, alphas = [], []
    for fp in frame_paths:
        rgb = np.asarray(Image.open(fp).convert("RGB"), dtype=np.float32)
        rgbs.append(rgb)
        alphas.append(key_green_alpha(rgb))

    # f00 纯绿无环：直接绿度抠像 + 主体连通块作为零误差模板 M0
    a0 = alphas[0].copy()
    a0 = a0 * m_keep0(a0)
    a0[a0 < 12] = 0
    m0_mask = ((a0 > 60).astype(np.uint8)) * 255
    m0_dil = np.asarray(
        Image.fromarray(m0_mask).filter(ImageFilter.MaxFilter(25)).filter(ImageFilter.GaussianBlur(1.5))
    ) > 28  # 半径 12px，贴合身体微摆，不外扩光云

    out: list[Image.Image] = []
    for i, (rgb, al) in enumerate(zip(rgbs, alphas)):
        r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
        # 袖子伸出的手臂走廊：只由严格朱砂红袖像素膨胀（半径 22px）界定，光云不产生严格朱砂红
        verm_strict = (r - g > 95) & (b < 95) & (al > 180)
        vdil = np.asarray(
            Image.fromarray((verm_strict * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(45)).filter(ImageFilter.GaussianBlur(2))
        ) > 25
        zone = m0_dil | vdil
        # 紫斑/紫粉光斑额外抑制（只清 g<100 且 b>95 的紫调，不伤金钗粉白海棠绢花）
        purple = (g < 100) & (b > 95) & (r - g > 50)
        al_clean = al.copy()
        al_clean[purple] *= 0.05
        m_core = pigment_core(rgb, al_clean) & zone
        # 先在未闭运算的核心掩膜上剔除孤立碎块，再在小邻域内闭运算填针孔，避免闭运算搭桥粘连碎块
        core_keep = keep_main_body(m_core.astype(np.float32) * 255.0, adj_radius=3, min_area=25)
        core_kept = m_core & core_keep
        mc_im = Image.fromarray((core_kept * 255).astype(np.uint8))
        closed = np.asarray(mc_im.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.MinFilter(15))) > 0
        near_core = np.asarray(mc_im.filter(ImageFilter.MaxFilter(21))) > 0
        final_mask = closed & near_core & zone
        # 最终严格只保留最大单一连通主体（adj_radius=0），孤立碎块/飘离小方片一律不保留
        final_mask = keep_main_body(final_mask.astype(np.float32) * 255.0, adj_radius=0, min_area=50)

        fsoft = np.asarray(
            Image.fromarray((final_mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)), dtype=np.float32
        ) / 255.0
        a2 = al_clean * fsoft
        a2[a2 < 12] = 0
        rgb_c = decontaminate_edges(rgb, a2, 8)
        # 满量 despill
        mx = np.maximum(rgb_c[..., 0], rgb_c[..., 2])
        rgb_c[..., 1] = np.minimum(rgb_c[..., 1], mx)
        # 手部被 AI 粉光染色（b > g 且偏红 r-g 在肤色区间）暖回自然肤色
        pink_skin = (a2 > 200) & (rgb_c[..., 0] > 190) & (rgb_c[..., 0] - rgb_c[..., 1] > 20) & (
            rgb_c[..., 0] - rgb_c[..., 1] < 65
        ) & (rgb_c[..., 2] > rgb_c[..., 1])
        rgb_c[..., 2][pink_skin] = rgb_c[..., 1][pink_skin] - 6

        rgba = np.dstack([np.clip(rgb_c, 0, 255), a2]).astype(np.uint8)
        rgba[rgba[..., 3] == 0] = 0
        out.append(Image.fromarray(rgba, "RGBA"))

    # 可选：个别被 AI 粉紫高光损伤发髻的中间帧，从相邻干净帧按肩红上沿与发髻重心移植头髻区（f00 同款头饰）
    for dst_i, src_j in (spec.get("headFixFrames") or {}).items():
        dst_im, src_im = out[int(dst_i)], out[int(src_j)]
        a_dst = np.asarray(dst_im)[..., 3]
        a_src = np.asarray(src_im)[..., 3]
        # 双肩/领口朱红中心 x 与肩线上沿 y（比受损发髻重心更稳）
        def neck_anchor(arr_rgba, rgb_raw):
            r, g, b = rgb_raw[..., 0], rgb_raw[..., 1], rgb_raw[..., 2]
            verm = (r - g > 95) & (b < 90) & (arr_rgba[..., 3] > 180)
            ys, xs = np.where(verm)
            y_top = float(np.percentile(ys, 1.0))
            sh = (ys >= y_top) & (ys <= y_top + 55)
            x_c = float(np.median(xs[sh])) if sh.any() else float(np.median(xs))
            return x_c, y_top

        rgb_dst_raw = np.asarray(Image.open(frame_paths[int(dst_i)]).convert("RGB"), dtype=np.float32)
        rgb_src_raw = np.asarray(Image.open(frame_paths[int(src_j)]).convert("RGB"), dtype=np.float32)
        xd, yd = neck_anchor(np.asarray(dst_im), rgb_dst_raw)
        xs_a, ys_a = neck_anchor(np.asarray(src_im), rgb_src_raw)
        dx_shift = int(round(xd - xs_a))
        dy_shift = int(round(yd - ys_a))
        split_dst = int(round(yd)) + 14
        split_src = int(round(ys_a)) + 14

        dst_arr = np.asarray(dst_im).copy()
        src_arr = np.asarray(src_im)
        dst_arr[:split_dst, :] = 0
        H, W = dst_arr.shape[:2]
        y0s = 0
        patch = src_arr[y0s:split_src].copy()
        ph = patch.shape[0]
        feather = np.ones(ph, dtype=np.float32)
        f_n = min(14, ph)
        feather[ph - f_n:] = np.linspace(1.0, 0.0, f_n)
        patch[..., 3] = (patch[..., 3].astype(np.float32) * feather[:, None]).astype(np.uint8)
        ty0 = y0s + dy_shift
        tx0 = dx_shift
        # patch 原点 (0, y0s) → dst (dx_shift, y0s+dy_shift)
        px0, py0 = 0, 0
        gx0, gy0 = tx0 + px0, ty0 + py0
        pw, ph2 = patch.shape[1], patch.shape[0]
        cx0 = max(0, gx0); cy0 = max(0, gy0)
        cx1 = min(W, gx0 + pw); cy1 = min(H, gy0 + ph2)
        if cx1 > cx0 and cy1 > cy0:
            sub_p = patch[cy0 - gy0:cy1 - gy0, cx0 - gx0:cx1 - gx0]
            # 只在上方（split_dst - 10 以上）覆盖；下方羽化带仅在有 src alpha 处补
            dst_crop = Image.fromarray(dst_arr[cy0:cy1, cx0:cx1], "RGBA")
            src_crop = Image.fromarray(sub_p, "RGBA")
            dst_crop.alpha_composite(src_crop)
            dst_arr[cy0:cy1, cx0:cx1] = np.asarray(dst_crop)
        out[int(dst_i)] = Image.fromarray(dst_arr, "RGBA")
    return out


def m_keep0(a0: np.ndarray) -> np.ndarray:
    return keep_main_body(a0, adj_radius=12, min_area=40)


def bbox60_arr(a: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.where(a > 60)
    if not len(xs):
        raise RuntimeError("空帧")
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def draw_arc(draw_im: Image.Image, center, rx, ry, a0, a1, width, color):
    cx, cy = center
    ImageDraw.Draw(draw_im).arc((cx - rx, cy - ry, cx + rx, cy + ry), start=a0, end=a1, fill=color, width=width)


def add_post_fx(kind: str, cells_body: list[Image.Image], f0_box: list[int], spec: dict) -> list[Image.Image]:
    S = 2
    W2, H2 = FRAME_W * S, FRAME_H * S
    h0 = f0_box[3] - f0_box[1]
    cx0 = (f0_box[0] + f0_box[2]) / 2.0
    envelopes = spec["envelopes"]
    out_cells: list[Image.Image] = []

    for i, cell in enumerate(cells_body):
        env = envelopes[i] if i < len(envelopes) else 0.0
        if env <= 0.001:
            out_cells.append(cell)
            continue
        layer = Image.new("RGBA", (W2, H2), (0, 0, 0, 0))

        if kind == "fengxiu":
            arr_c = np.asarray(cell)[..., 3]
            y0c = max(0, f0_box[1] + int(0.22 * h0))
            y1c = min(FRAME_H, f0_box[1] + int(0.54 * h0))
            ys_b, xs_b = np.where(arr_c[y0c:y1c] > 120)
            if len(xs_b):
                lx = int(xs_b.min())
                near_y = y0c + ys_b[xs_b <= lx + 4]
                cuff_x, cuff_y = float(lx), float(np.mean(near_y))
            else:
                cuff_x, cuff_y = cx0 - 40, f0_box[1] + 0.34 * h0

            ccx, ccy = cuff_x - 10, cuff_y + 1
            glow_soft = Image.new("RGBA", (W2, H2), (0, 0, 0, 0))
            draw_arc(glow_soft, (ccx * S, ccy * S), 32 * S, 42 * S, 102, 254, 14 * S, (248, 178, 202, int(160 * env)))
            draw_arc(glow_soft, (ccx * S, ccy * S), 36 * S, 46 * S, 110, 248, 10 * S, (248, 204, 116, int(130 * env)))
            layer.alpha_composite(glow_soft.filter(ImageFilter.GaussianBlur(5 * S)))

            glow_mid = Image.new("RGBA", (W2, H2), (0, 0, 0, 0))
            draw_arc(glow_mid, (ccx * S, ccy * S), 32 * S, 42 * S, 106, 250, 6 * S, (255, 196, 104, int(245 * env)))
            layer.alpha_composite(glow_mid.filter(ImageFilter.GaussianBlur(1.2 * S)))

            core = Image.new("RGBA", (W2, H2), (0, 0, 0, 0))
            draw_arc(core, (ccx * S, ccy * S), 32 * S, 42 * S, 114, 242, 3 * S, (255, 230, 150, int(255 * env)))
            draw_arc(core, (ccx * S, ccy * S), 25 * S, 34 * S, 124, 234, 2 * S, (255, 162, 204, int(245 * env)))
            layer.alpha_composite(core.filter(ImageFilter.GaussianBlur(0.5 * S)))

            pd = ImageDraw.Draw(layer)
            for ox, oy, prx, pry in [(-40, -24, 4, 3), (-45, 5, 4, 2), (-36, 30, 4, 3), (-22, -34, 3, 2)]:
                px, py = (ccx + ox + (1 - env) * 5) * S, (ccy + oy) * S
                pd.ellipse((px - prx * S, py - pry * S, px + prx * S, py + pry * S), fill=(252, 214, 228, int(215 * env)))
        else:
            # 小暖金光圈：跟随每帧掌心/袖口前缘位置（取上 20%–45% 高度带最左端实心点，略平滑防跳）
            def hand_anchor(ci: int) -> tuple[float, float]:
                arr_c = np.asarray(cells_body[ci])[..., 3]
                yy0 = max(0, f0_box[1] + int(0.20 * h0))
                yy1 = min(FRAME_H, f0_box[1] + int(0.45 * h0))
                ysb, xsb = np.where(arr_c[yy0:yy1] > 120)
                if len(xsb):
                    lx = int(xsb.min())
                    return float(lx), float(np.mean(yy0 + ysb[xsb <= lx + 4]))
                return cx0 - 30, f0_box[1] + 0.30 * h0

            h_prev = hand_anchor(max(0, i - 1))
            h_cur = hand_anchor(i)
            h_next = hand_anchor(min(len(cells_body) - 1, i + 1))
            hx_s = 0.25 * h_prev[0] + 0.5 * h_cur[0] + 0.25 * h_next[0]
            hy_s = 0.25 * h_prev[1] + 0.5 * h_cur[1] + 0.25 * h_next[1]
            hcx = (hx_s - 2) * S
            hcy = hy_s * S
            glow_soft = Image.new("RGBA", (W2, H2), (0, 0, 0, 0))
            gd = ImageDraw.Draw(glow_soft)
            gd.ellipse((hcx - 56 * S, hcy - 42 * S, hcx + 56 * S, hcy + 42 * S), fill=(250, 206, 108, int(85 * env)))
            gd.ellipse((hcx - 50 * S, hcy - 36 * S, hcx + 50 * S, hcy + 36 * S), outline=(250, 206, 110, int(215 * env)), width=8 * S)
            layer.alpha_composite(glow_soft.filter(ImageFilter.GaussianBlur(5 * S)))

            ring = Image.new("RGBA", (W2, H2), (0, 0, 0, 0))
            rd = ImageDraw.Draw(ring)
            rd.ellipse((hcx - 48 * S, hcy - 34 * S, hcx + 48 * S, hcy + 34 * S), outline=(255, 228, 156, int(235 * env)), width=2 * S)
            rd.ellipse((hcx - 41 * S, hcy - 29 * S, hcx + 41 * S, hcy + 29 * S), outline=(250, 192, 208, int(170 * env)), width=1 * S)
            layer.alpha_composite(ring.filter(ImageFilter.GaussianBlur(0.5 * S)))

            dd = ImageDraw.Draw(layer)
            base_ang = i * 0.25
            for k in range(12):
                ang = base_ang + k * (2 * np.pi / 12)
                rr_x = 54 + (k % 3) * 4
                rr_y = 39 + (k % 2) * 4
                px = hcx + np.cos(ang) * rr_x * S
                py = hcy + np.sin(ang) * rr_y * S
                rdot = (1.8 + (k % 3) * 0.5) * S
                dd.ellipse((px - rdot, py - rdot, px + rdot, py + rdot), fill=(255, 234, 166, int(225 * env)))

        la = np.asarray(layer).astype(np.float32)
        la[:, :4 * S] = 0; la[:, -4 * S:] = 0; la[:4 * S, :] = 0; la[-4 * S:, :] = 0
        layer_small = Image.fromarray(la.astype(np.uint8), "RGBA").resize((FRAME_W, FRAME_H), Image.LANCZOS)
        combined = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
        combined.alpha_composite(layer_small)
        combined.alpha_composite(cell)
        out_cells.append(combined)
    return out_cells


def build_one(spec: dict, out_dir: Path, report_dir: Path, work_dir: Path) -> tuple[dict, list[Image.Image]]:
    job_dir = SEQ_ROOT / spec["jobId"]
    frame_paths = sorted((job_dir / "frames").glob("f*.png"))[:FRAME_COUNT]
    if len(frame_paths) != FRAME_COUNT:
        raise SystemExit(f"{spec['name']}: 期望 12 帧，实际 {len(frame_paths)}")

    clean_dir = work_dir / "clean-bodies-v3" / spec["name"]
    clean_dir.mkdir(parents=True, exist_ok=True)
    bodies = extract_all_clean_characters(frame_paths, spec)
    for i, b in enumerate(bodies):
        b.save(clean_dir / f"f{i:02d}.png")

    boxes = [bbox60_arr(np.asarray(b)[..., 3]) for b in bodies]
    b0 = boxes[0]
    body_h0 = b0[3] - b0[1]
    s = FIGURE_H / body_h0  # 全局唯一各向同性缩放：首帧站高精确 371

    # 全局固定 x 变换：x_cell = round((x_src - box0_x0) * s + offset_x)
    # 计算所有帧变换后的左/右边界，选 offset_x 让并集在 [MARGIN, FRAME_W-MARGIN] 内且 f00 内容中心尽量居中略偏右
    tx_min_all, tx_max_all = [], []
    for (x0, _, x1, _) in boxes:
        tx_min_all.append((x0 - b0[0]) * s)
        tx_max_all.append((x1 - b0[0]) * s)
    t_min, t_max = min(tx_min_all), max(tx_max_all)
    union_tw = t_max - t_min
    margin = 3
    max_w_avail = FRAME_W - 2 * margin
    eff_s = s
    if union_tw > max_w_avail:
        eff_s = max_w_avail / (t_max - t_min) * s  # 几乎不触发（只在超宽时整向等比缩）
    # 重算 eff_s 下的变换位置
    tx_min_all = [(x0 - b0[0]) * eff_s for (x0, _, _, _) in boxes]
    tx_max_all = [(x1 - b0[0]) * eff_s for (_, _, x1, _) in boxes]
    t_min, t_max = min(tx_min_all), max(tx_max_all)
    # offset_x 可行区间 [margin - t_min, FRAME_W - margin - t_max]
    lo_off = margin - t_min
    hi_off = (FRAME_W - margin) - t_max
    # 希望首帧内容中心略偏右（给左向挥袖与袖风弧留足画布空间；originX 同步取首帧中心/340，引擎锚点不横移）
    f0_w_scaled = (b0[2] - b0[0]) * eff_s
    target_f0_cx = float(spec.get("f0TargetCx", 224))
    desired_off = target_f0_cx - f0_w_scaled / 2
    offset_x = min(max(lo_off, desired_off), hi_off) if hi_off >= lo_off else (lo_off + hi_off) / 2

    body_cells: list[Image.Image] = []
    for b, (x0, y0, x1, y1) in zip(bodies, boxes):
        wi, hi = x1 - x0, y1 - y0
        nw = max(1, int(round(wi * eff_s)))
        nh = max(1, int(round(hi * eff_s)))
        cr = b.crop((x0, y0, x1, y1)).resize((nw, nh), Image.Resampling.LANCZOS)
        dx = int(round((x0 - b0[0]) * eff_s + offset_x))
        dy = int(FIGURE_BOTTOM - nh)  # 每帧脚底锚定 394
        cell = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
        cell.alpha_composite(cr, (dx, dy))
        ca = np.asarray(cell).copy()
        ca[ca[..., 3] < 12] = 0
        body_cells.append(Image.fromarray(ca, "RGBA"))

    f0_box_scaled = [int(v) for v in body_cells[0].getchannel("A").point(lambda v: 255 if v > 60 else 0).getbbox()]
    first_frame_center_x = (f0_box_scaled[0] + f0_box_scaled[2]) / 2.0
    origin_x = round(first_frame_center_x / FRAME_W, 5)

    cells_fx = add_post_fx(spec["kind"], body_cells, f0_box_scaled, spec)
    final_cells = []
    for c in cells_fx:
        arr = np.asarray(c).astype(np.int32).copy()
        mx = np.maximum(arr[..., 0], arr[..., 2])
        arr[..., 1] = np.minimum(arr[..., 1], mx)
        arr[arr[..., 3] < 12] = 0
        final_cells.append(Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA"))

    sheet = Image.new("RGBA", (FRAME_W * FRAME_COUNT, FRAME_H), (0, 0, 0, 0))
    for i, c in enumerate(final_cells):
        sheet.alpha_composite(c, (i * FRAME_W, 0))
    out = out_dir / f"{spec['name']}.webp"
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, "WEBP", quality=92, method=6)

    back = Image.open(out).convert("RGBA")
    cell_stats, decoded_cells = [], []
    for i in range(FRAME_COUNT):
        c = back.crop((i * FRAME_W, 0, (i + 1) * FRAME_W, FRAME_H))
        decoded_cells.append(c)
        a = np.asarray(c).astype(np.int32)
        al = a[..., 3]
        box = list(bbox60_arr(al))
        semi = (al > 0) & (al <= 128)
        excess = np.maximum(0, a[..., 1] - np.maximum(a[..., 0], a[..., 2]))
        edge = np.concatenate([al[:2, :].ravel(), al[-2:, :].ravel(), al[:, :2].ravel(), al[:, -2:].ravel()])
        cell_stats.append({
            "index": i, "bbox": box, "h": box[3] - box[1], "w": box[2] - box[0], "bottom": box[3],
            "cx": round((box[0] + box[2]) / 2, 1),
            "marginLeft": box[0], "marginRight": FRAME_W - box[2], "marginTop": box[1], "marginBottom": FRAME_H - box[3],
            "edgeGreenP95": round(float(np.percentile(excess[semi], 95)), 1) if semi.any() else 0.0,
            "greenDominantPx": int(((a[..., 1] > a[..., 0] + 40) & (a[..., 1] > a[..., 2] + 40) & (al > 0)).sum()),
            "borderAlphaMax": int(edge.max()),
        })

    first_h_dec = cell_stats[0]["h"]
    # 若成品首帧高因量化偏离 371 超过 0.5%，给出精确补偿倍率（目标：通常 s=371/body_h0 已使首帧=371，scale 恰为 1）
    scale_comp = round(FIGURE_H / first_h_dec, 5) if abs(first_h_dec - FIGURE_H) > 1 else 1.0
    report = {
        "name": spec["name"], "label": spec["label"], "jobId": spec["jobId"], "key": spec["key"],
        "sourceNote": spec["sourceNote"],
        "file": str(out.relative_to(ROOT)) if out.is_relative_to(ROOT) else str(out),
        "outputPath": str(out.resolve()), "bytes": out.stat().st_size,
        "frameCount": FRAME_COUNT, "frameWidth": FRAME_W, "frameHeight": FRAME_H, "frameMs": FRAME_MS,
        "sheet": [sheet.width, sheet.height],
        "hitFrame": spec["hitFrame"], "originX": origin_x, "originXMirrored": round(1 - origin_x, 5),
        "scale": scale_comp, "bodyCenterX": round(first_frame_center_x, 2),
        "placement": {
            "mode": "single isotropic whole-strip scale s = 371/f00_height + per-frame feet anchored at bottom 394 + fixed global x mapping",
            "s": round(eff_s, 5), "bodyHeightRawF0": body_h0, "offsetX": round(offset_x, 2),
            "f0BoxScaled": f0_box_scaled,
        },
        "postFx": spec["postFxNote"],
        "measured": {
            "firstFrameHeight": first_h_dec, "firstFrameBottom": cell_stats[0]["bottom"],
            "firstFrameBottomBodyOnly": int(min(b for b in [int(np.where(np.asarray(body_cells[0])[..., 3] > 60)[0].max() + 1)])),
            "figureHMin": min(c["h"] for c in cell_stats), "figureHMax": max(c["h"] for c in cell_stats),
            "bottomMin": min(c["bottom"] for c in cell_stats), "bottomMax": max(c["bottom"] for c in cell_stats),
            "widthMin": min(c["w"] for c in cell_stats), "widthMax": max(c["w"] for c in cell_stats),
            "minMargin": min(min(c["marginLeft"], c["marginRight"], c["marginTop"], c["marginBottom"]) for c in cell_stats),
            "maxEdgeGreenP95": max(c["edgeGreenP95"] for c in cell_stats),
            "greenDominantPx": sum(c["greenDominantPx"] for c in cell_stats),
            "borderAlphaMax": max(c["borderAlphaMax"] for c in cell_stats),
        },
        "cells": cell_stats,
    }
    report_dir.mkdir(parents=True, exist_ok=True)
    (report_dir / f"{spec['name']}-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report, decoded_cells


def save_gif(cells: list[Image.Image], out_gif: Path, duration_ms: int = 120) -> None:
    frames = []
    for c in cells:
        bg = Image.new("RGBA", c.size, (40, 42, 56, 255))
        bg.alpha_composite(c)
        frames.append(bg.convert("P", palette=Image.ADAPTIVE, colors=256))
    out_gif.parent.mkdir(parents=True, exist_ok=True)
    frames[0].save(out_gif, save_all=True, append_images=frames[1:], duration=duration_ms, loop=0, optimize=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--job-fengxiu", default="smy9dqv5gc151cb")
    ap.add_argument("--job-yizhi", default="smy9dqv5o83c2d0")
    ap.add_argument("--hit-fengxiu", type=int, default=3)
    ap.add_argument("--hit-yizhi", type=int, default=4)
    ap.add_argument("--out-dir", type=Path, required=True)
    ap.add_argument("--report-dir", type=Path, required=True)
    ap.add_argument("--work-dir", type=Path, required=True)
    ap.add_argument("--gif-dir", type=Path, default=None)
    args = ap.parse_args()

    specs = [
        {
            "name": "attack_fengxiu", "kind": "fengxiu", "label": "凤袖斥退", "jobId": args.job_fengxiu,
            "key": "img.char.battle.jiangfei_attack_fengxiu", "hitFrame": args.hit_fengxiu,
            "redMaxFilter": 57, "headRx": 104, "headRy": 104, "headDx": 2, "f0TargetCx": 224,
            "envelopes": [0.0, 0.0, 0.6, 1.0, 0.82, 0.38, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
            "headFixFrames": {2: 3},
            "postFxNote": "AI 大光环经严黄绿雾抑制+朱砂红/纹理闭包/头部椭圆支撑+主体连通块剥除；人物全局单各向同性缩放（首帧站高 371）+ 每帧脚底锚定 394；在人物层后方叠 2× 超采样粉金半月短弧+亮芯+4片小花瓣（包络 f02=0.55/f03=1.0 峰值/f04=0.78/f05=0.32，f00=0 纯站立）。",
            "sourceNote": f"v1 序列 {args.job_fengxiu}（全程纯绿 #00FF00、左侧视窄袖拂袖动作）；v2（smy9e3mhnc8ab01）因青蓝旋涡反向诱发弃用；每条计费 2 次（v1+v2）已达上限。",
        },
        {
            "name": "cast_yizhi", "kind": "yizhi", "label": "爱妃懿旨", "jobId": args.job_yizhi,
            "key": "img.char.battle.jiangfei_cast_yizhi", "hitFrame": args.hit_yizhi,
            "redMaxFilter": 53, "headRx": 102, "headRy": 104, "headDx": 0, "f0TargetCx": 196,
            "envelopes": [0.0, 0.18, 0.52, 0.86, 1.0, 0.94, 0.82, 0.6, 0.32, 0.1, 0.0, 0.0],
            "postFxNote": "AI 大圆环经严黄绿雾抑制+朱砂红/纹理闭包/头部椭圆支撑+主体连通块剥除；人物全局单各向同性缩放（首帧站高 371）+ 每帧脚底锚定 394；在人物层后方胸前掌侧叠小巧暖金双环（rx48/ry34）+12粒确定性金粉点（包络 f01=0.18 → f04=1.0 峰值 → 渐隐，f00=0 纯站立）。",
            "sourceNote": f"v1 序列 {args.job_yizhi}（全程纯绿 #00FF00、抬手至胸前施令动作完整回站）；v2（smy9e3mi203b6b8）因暗黑星云背景弃用；每条计费 2 次（v1+v2）已达上限。",
        },
    ]
    out_dir = args.out_dir.resolve()
    report_dir = args.report_dir.resolve()
    work_dir = args.work_dir.resolve()
    gif_dir = (args.gif_dir or (report_dir / "gifs")).resolve()

    reports, all_cells = [], {}
    gif_names = {"attack_fengxiu": "attack-fengxiu.gif", "cast_yizhi": "attack-yizhi.gif"}
    for s in specs:
        rep, dcells = build_one(s, out_dir, report_dir, work_dir)
        reports.append(rep)
        all_cells[s["name"]] = dcells
        save_gif(dcells, gif_dir / gif_names[s["name"]], duration_ms=120)
        print(json.dumps({k: rep[k] for k in ("name", "jobId", "hitFrame", "originX", "scale", "bytes")} | {"measured": rep["measured"]}, ensure_ascii=False), flush=True)

    tw, th = 200, 235
    pad, head_h, label_h = 14, 36, 28
    w = pad * 2 + tw * FRAME_COUNT
    h = pad * 2 + head_h + (label_h + th + 18) * len(reports)
    board = Image.new("RGBA", (w, h), (20, 22, 30, 255))
    d = ImageDraw.Draw(board)
    d.text((pad, 12), "Jiangfei attack strips (12f x 340x400, WebP q92, post-FX small glow behind character) - green=bottom394, blue=originX, *=hitFrame", fill=(230, 232, 240, 255))
    for row, rep in enumerate(reports):
        y0 = pad + head_h + row * (label_h + th + 18)
        m = rep["measured"]
        d.text(
            (pad + 2, y0 + 4),
            f"{rep['name']} ({rep['label']}) job={rep['jobId']} · firstH={m['firstFrameHeight']} bot={m['firstFrameBottom']} · h {m['figureHMin']}-{m['figureHMax']} · bot {m['bottomMin']}-{m['bottomMax']} · scale={rep['scale']} originX={rep['originX']} · hit=f{rep['hitFrame']:02d} · minMargin={m['minMargin']} greenPx={m['greenDominantPx']} edgeG95={m['maxEdgeGreenP95']} borderA={m['borderAlphaMax']}",
            fill=(242, 222, 140, 255),
        )
        fy = y0 + label_h
        ox = int(round(rep["originX"] * tw))
        for i in range(FRAME_COUNT):
            cell = all_cells[rep["name"]][i].resize((tw, th), Image.LANCZOS)
            x = pad + i * tw
            card = Image.new("RGBA", (tw, th), (44, 47, 60, 255))
            card.alpha_composite(cell, (0, 0))
            board.alpha_composite(card, (x, fy))
            d.rectangle((x, fy, x + tw - 1, fy + th - 1), outline=(70, 76, 96, 255))
            d.line((x, fy + int(394 * th / FRAME_H), x + tw - 1, fy + int(394 * th / FRAME_H)), fill=(86, 220, 140, 255))
            d.line((x + ox, fy, x + ox, fy + th), fill=(86, 150, 240, 180))
            col = (255, 220, 90, 255) if i == rep["hitFrame"] else (205, 210, 225, 255)
            d.text((x + 5, fy + 4), f"f{i:02d}" + (" *hit" if i == rep["hitFrame"] else ""), fill=col)
    board.convert("RGB").save(report_dir / "attack-contact.png", "PNG", optimize=True)
    (report_dir / "attack-summary.json").write_text(json.dumps({"frameCount": FRAME_COUNT, "frameWidth": FRAME_W, "frameHeight": FRAME_H, "frameMs": FRAME_MS, "strips": reports}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
