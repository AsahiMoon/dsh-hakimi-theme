"""把真实界面截图处理成仓库里的预览图。

来源是用户在对话里发的截图（2188×1268）。原图 8.3 MB 不适合进仓库，这里：

  docs/preview.png        1280 宽，插件详情页用（上游 skill 建议 ≤1 MiB）
  docs/preview-readme.jpg 1000 宽，README 顶部的展示图

用法：python make_preview.py <截图路径>
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent
DOCS = ROOT / "docs"
DOCS.mkdir(exist_ok=True)


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("用法: python make_preview.py <截图路径>")
    src = Path(sys.argv[1])
    if not src.is_file():
        raise SystemExit(f"找不到截图：{src}")

    im = Image.open(src).convert("RGB")
    print(f"原图: {im.width}x{im.height}  {os.path.getsize(src) / 1048576:.1f}MB")

    def resize(width: int) -> Image.Image:
        height = round(im.height * width / im.width)
        return im.resize((width, height), Image.LANCZOS)

    detail = DOCS / "preview.png"
    resize(1280).save(detail, optimize=True)
    print(f"详情页图: {detail.name}  {os.path.getsize(detail) / 1024:.0f}KB")

    readme = DOCS / "preview-readme.jpg"
    resize(1000).save(readme, quality=88, optimize=True, progressive=True)
    print(f"README 图: {readme.name}  {os.path.getsize(readme) / 1024:.0f}KB")


if __name__ == "__main__":
    main()
