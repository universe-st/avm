#!/usr/bin/env python3
"""像素展示字体（方舟像素 Ark Pixel 12px）缺字表：只读体检，不改任何文件。

做什么
------
用 fontTools 读 `public/fonts/ark-pixel-12px.woff2` 的 cmap，扫 `src/**/*.ts` + `index.html`
里出现过的字符，列出「源码里出现过、但字体里没有」的字符——这些字在像素字标题里会**逐字回落**
到系统黑体，一个标题里夹一个黑体字非常显眼。

所以 `src/theme/avm-tokens.ts` 的 `displayFontFamily(text)` 拿这张表做整串回落：
命中任意一个缺字，整串改用 `AVM_THEME.fontFamily`。

什么时候重跑
------------
- 字体子集换了（`public/fonts/ark-pixel-12px.woff2` 重新生成）；
- 新增了标题 / 标签文案（新增的汉字可能落在字体没覆盖的范围里）。

重跑后把下面打印的常量整行粘回 `src/theme/avm-tokens.ts` 即可。

用法
----
    python3 tools/check-display-font-coverage.py            # 打印缺字表 + 可直接粘贴的常量
    python3 tools/check-display-font-coverage.py --json     # 机器可读

依赖：fontTools + brotli（读 woff2）。缺依赖会明确报错，不静默跳过。
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "public" / "fonts" / "ark-pixel-12px.woff2"
SRC = ROOT / "src"
INDEX = ROOT / "index.html"


def load_cmap(path: Path) -> set[int]:
    try:
        from fontTools.ttLib import TTFont
    except ImportError as error:  # pragma: no cover - 环境问题
        raise SystemExit(f"缺 fontTools：{error}（pip install fonttools brotli）")
    try:
        font = TTFont(str(path))
    except Exception as error:  # noqa: BLE001 - woff2 缺 brotli 时这里会炸
        raise SystemExit(f"读不了字体 {path}：{error}（woff2 需要 brotli）")
    return set(font.getBestCmap().keys())


def source_chars() -> set[str]:
    files = sorted(SRC.rglob("*.ts"))
    if INDEX.exists():
        files.append(INDEX)
    chars: set[str] = set()
    for path in files:
        text = path.read_text(encoding="utf-8", errors="ignore")
        for char in text:
            code = ord(char)
            # 控制字符与空白不算「字」：换行 / 制表 / 全角空格（打字机占位）不在标题里出现。
            if code < 0x20 or code == 0x7F or char.isspace():
                continue
            chars.add(char)
    return chars


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--json", action="store_true", help="机器可读输出")
    args = parser.parse_args()

    if not FONT.exists():
        raise SystemExit(f"找不到字体：{FONT}")
    cmap = load_cmap(FONT)
    chars = source_chars()
    missing = sorted((c for c in chars if ord(c) not in cmap), key=ord)
    table = "".join(missing)

    if args.json:
        print(
            json.dumps(
                {
                    "font": str(FONT.relative_to(ROOT)),
                    "glyphs": len(cmap),
                    "scanned": len(chars),
                    "missing": missing,
                    "missingCount": len(missing),
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0

    print(f"字体 {FONT.relative_to(ROOT)}：cmap {len(cmap)} 个码位")
    print(f"源码扫描：{len(chars)} 个不同字符（src/**/*.ts + index.html）")
    print(f"缺字 {len(missing)} 个：{table}")
    print()
    print("粘回 src/theme/avm-tokens.ts：")
    print(f"export const DISPLAY_FONT_MISSING = '{table}';")
    return 0


if __name__ == "__main__":
    sys.exit(main())
