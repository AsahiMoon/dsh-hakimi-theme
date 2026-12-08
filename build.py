"""把原版 Antigravity 皮肤素材与样式装配成 DSH 插件包的 client 产物。

原版仓库的注入脚本 `hakimi_theme_patch.py` 负责「把一段 IIFE 塞进 preload」；
这里只复用它的**样式与素材生成函数**，输出一个 DSH 的浏览器侧 bundle：

    src/theme.css.txt       ← build_theme_css()          （原版样式表，逐字节保留）
    src/markup.json         ← BG_SVG / HERO_* / FRAME_SVG …（原版 SVG 舞台结构）
    assets/*.webp           ← 原版贴图（背景 / 立绘 / 挂坠 / 沙漏 / 睡猫 / 提灯 / 丝带）
    src/surfaces.css        ← 手写的 DSH 适配层（令牌 + 稳定锚点）
    src/client.template.js  ← 手写的挂载逻辑，占位符在此处被真实数据替换

运行： python build.py
"""
from __future__ import annotations

import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
ASSETS_DIR = ROOT / "assets"

THEME_CSS = (SRC / "theme.css.txt").read_text(encoding="utf-8")
SURFACES_CSS = (SRC / "surfaces.css").read_text(encoding="utf-8")
SETTINGS_CSS = (SRC / "settings.css").read_text(encoding="utf-8")
PERF_CSS = (SRC / "perf.css").read_text(encoding="utf-8")
DARK_FALLBACK_CSS = (SRC / "dark-fallback.css").read_text(encoding="utf-8")
MARKUP = json.loads((SRC / "markup.json").read_text(encoding="utf-8"))
MANIFEST = json.loads((ASSETS_DIR / "manifest.json").read_text(encoding="utf-8"))


def split_smil(markup: dict):
    """把 SVG 里的 SMIL 动画拆出来，供「全动效」档按需插回。

    <animateMotion> 由浏览器主线程逐帧推进，且每个都是一次独立的合成提交；
    本插件有 5 处（星图 2 + 立绘光环 3），是渲染进程 CPU 的主要来源之一。
    默认档（normal）不插回；用户在全强度档里再装回去。
    返回 (清理后的 markup, 恢复表)。恢复表按「所属舞台子树 → 片段列表」组织，
    客户端往对应子树末尾 append 即可复原 —— animateMotion 是 SVG 动画子元素，
    插在同级末尾浏览器都能认。"""
    pattern = re.compile(r"<animateMotion\b[^>]*?/>", re.S)
    cleaned = {}
    restore = {}
    total = 0
    for key, value in markup.items():
        snippets = pattern.findall(value)
        if snippets:
            restore[key] = snippets
            total += len(snippets)
        cleaned[key] = pattern.sub("", value)
    print(f"已拆出 SMIL animateMotion：{total} 处（全动效档可插回）")
    return cleaned, restore


def load_assets() -> dict:
    """原版 load_assets()：贴图按清单读成 base64，浏览器侧再解回 canvas。"""
    assets = {}
    for key, info in MANIFEST.items():
        path = ASSETS_DIR / info["file"]
        if not path.is_file():
            raise FileNotFoundError(f"缺少素材文件：{path}")
        assets[key] = {
            "w": int(info["w"]),
            "h": int(info["h"]),
            "b64": base64.b64encode(path.read_bytes()).decode("ascii"),
        }
    return assets


def main() -> None:
    assets = load_assets()
    markup, smil = split_smil(MARKUP)
    template = (SRC / "client.template.js").read_text(encoding="utf-8")

    def js_json(value: object) -> str:
        # 内嵌 JSON：转义 </script> 之外的危险序列，并保证 UTF-8 原样可读
        text = json.dumps(value, ensure_ascii=False)
        return text.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029").replace("</", "<\\/")

    out = template
    out = out.replace("__THEME_CSS__", js_json(THEME_CSS))
    out = out.replace("__SURFACES_CSS__", js_json(SURFACES_CSS))
    out = out.replace("__PERF_CSS__", js_json(PERF_CSS))
    out = out.replace("__DARK_FALLBACK_CSS__", js_json(DARK_FALLBACK_CSS))
    out = out.replace("__SETTINGS_CSS__", js_json(SETTINGS_CSS))
    out = out.replace("__MARKUP__", js_json(markup))
    out = out.replace("__SMIL__", js_json(smil))
    out = out.replace("__ASSETS__", js_json(assets))

    for placeholder in ("__THEME_CSS__", "__SURFACES_CSS__", "__PERF_CSS__", "__DARK_FALLBACK_CSS__", "__SETTINGS_CSS__", "__MARKUP__", "__SMIL__", "__ASSETS__"):
        if placeholder in out:
            raise RuntimeError(f"占位符未替换：{placeholder}")

    target = ROOT / "client.js"
    target.write_text(out, encoding="utf-8")
    print(f"client.js 已生成：{target} ({len(out) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
