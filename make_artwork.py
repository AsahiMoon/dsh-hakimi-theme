"""生成插件图标与详情页预览图。

图标：36×36 自包含 SVG（星芒 + 弯月 + 香槟金/星蓝紫，与皮肤同色系）。
预览：640×300 自包含 SVG，把原贴图（背景/立绘/挂坠/沙漏/提灯）以 base64 内嵌，
     叠加星图与边框，几何与原版舞台一致，且不含文字。
"""
from __future__ import annotations

import base64
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
DOCS = ROOT / "docs"
DOCS.mkdir(exist_ok=True)

MANIFEST = json.loads((ASSETS / "manifest.json").read_text(encoding="utf-8"))


def data_url(key: str) -> str:
    info = MANIFEST[key]
    raw = (ASSETS / info["file"]).read_bytes()
    return f"data:image/webp;base64,{base64.b64encode(raw).decode('ascii')}"


def star_points(cx: float, cy: float, tips: int, r_out: float, r_in: float) -> str:
    pts = []
    step = 180.0 / tips
    for i in range(tips * 2):
        ang = math.radians(i * step - 90.0)
        r = r_out if i % 2 == 0 else r_in
        pts.append(f"{cx + r * math.cos(ang):.2f},{cy + r * math.sin(ang):.2f}")
    return " ".join(pts)


def build_icon() -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
  <defs>
    <linearGradient id="hkIconCrescent" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f4dca8"/>
      <stop offset="1" stop-color="#e8bf80"/>
    </linearGradient>
    <linearGradient id="hkIconOrbit" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#96d8ee"/>
      <stop offset="0.5" stop-color="#8f8be8"/>
      <stop offset="1" stop-color="#e896dc"/>
    </linearGradient>
    <mask id="hkIconMoonCut">
      <rect width="36" height="36" fill="#000"/>
      <circle cx="17" cy="19" r="8.4" fill="#fff"/>
      <circle cx="21.4" cy="15.6" r="7.2" fill="#000"/>
    </mask>
  </defs>
  <g fill="none" stroke="url(#hkIconOrbit)" stroke-width="1.1" opacity="0.85">
    <ellipse cx="18" cy="20" rx="14.5" ry="5.6" transform="rotate(-18 18 20)"/>
  </g>
  <rect width="36" height="36" fill="url(#hkIconCrescent)" mask="url(#hkIconMoonCut)"/>
  <polygon points="{star_points(23.4, 11.0, 4, 5.6, 1.5)}" fill="url(#hkIconCrescent)"/>
  <circle cx="11.4" cy="12.2" r="1.15" fill="#cbc7f6"/>
  <circle cx="8.2" cy="22.6" r="0.9" fill="#cbc7f6" opacity="0.8"/>
  <circle cx="29.6" cy="24.4" r="1.0" fill="#e896dc" opacity="0.9"/>
</svg>
"""


def build_preview() -> str:
    backdrop = data_url("backdrop")
    hero = data_url("hero")
    pendant = data_url("pendant")
    hourglass = data_url("hourglass")
    cat = data_url("cat")
    lantern = data_url("lantern")
    ribbon = data_url("ribbon")

    # 星图：与原版同一套圆心与半径比例，缩到预览画布中央偏左
    cx, cy, r = 232.0, 168.0, 96.0
    r2, r3, r4 = r * 0.84, r * 0.72, r * 0.46
    rings = "".join(
        f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{rr:.1f}" fill="none" stroke="#8f8be8" '
        f'stroke-opacity="{op}" stroke-width="0.6"/>'
        for rr, op in ((r, 0.46), (r - 2, 0.18), (r2, 0.44), (r3, 0.22))
    )
    ticks = "".join(
        f'<line x1="{cx + r * math.cos(2 * math.pi * k / 48):.1f}" '
        f'y1="{cy + r * math.sin(2 * math.pi * k / 48):.1f}" '
        f'x2="{cx + (r + (4.6 if k % 6 == 0 else 2.0)) * math.cos(2 * math.pi * k / 48):.1f}" '
        f'y2="{cy + (r + (4.6 if k % 6 == 0 else 2.0)) * math.sin(2 * math.pi * k / 48):.1f}" '
        f'stroke="#edd5a2" stroke-opacity="0.4" stroke-width="0.55"/>'
        for k in range(48)
    )
    zodiac = "".join(
        f'<line x1="{cx + r3 * math.cos(2 * math.pi * k / 12):.1f}" '
        f'y1="{cy + r3 * math.sin(2 * math.pi * k / 12):.1f}" '
        f'x2="{cx + r2 * math.cos(2 * math.pi * k / 12):.1f}" '
        f'y2="{cy + r2 * math.sin(2 * math.pi * k / 12):.1f}" '
        f'stroke="#8f8be8" stroke-opacity="0.36" stroke-width="0.5"/>'
        for k in range(12)
    )
    inner = (
        f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r4:.1f}" fill="none" stroke="#8f8be8" '
        f'stroke-opacity="0.4" stroke-width="0.6" stroke-dasharray="2 4"/>'
    )
    orbit = (
        f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{r * 0.95:.1f}" ry="{r * 0.36:.1f}" '
        f'transform="rotate(-18 {cx:.1f} {cy:.1f})" fill="none" stroke="#8f8be8" '
        f'stroke-opacity="0.3" stroke-width="0.6" stroke-dasharray="3 3"/>'
    )
    planets = (
        f'<circle cx="{cx + r * 0.78:.1f}" cy="{cy + r * 0.30:.1f}" r="2.2" fill="#e896dc" fill-opacity="0.8"/>'
        f'<circle cx="{cx - r * 0.62:.1f}" cy="{cy - r * 0.42:.1f}" r="1.8" fill="#edd5a2" fill-opacity="0.8"/>'
    )

    # 舞台里的星尘：确定性的伪随机，保证每次生成同一张图
    seed = 7

    def rnd() -> float:
        nonlocal seed
        seed = (seed * 1103515245 + 12345) & 0x7FFFFFFF
        return seed / 0x7FFFFFFF

    dust = []
    for _ in range(150):
        x = 24 + rnd() * 592
        y = 16 + rnd() * 268
        rr = 0.4 + rnd() * 0.9
        col = ["#f3e6c8", "#8f8be8", "#edd5a2", "#e896dc"][int(rnd() * 4)]
        op = 0.25 + rnd() * 0.55
        dust.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rr:.2f}" fill="{col}" fill-opacity="{op:.2f}"/>')

    bright = "".join(
        f'<polygon points="{star_points(x, y, 4, rr, rr * 0.26)}" fill="{col}" fill-opacity="0.9"/>'
        for x, y, rr, col in (
            (96, 52, 3.4, "#edd5a2"),
            (318, 40, 2.8, "#f3e6c8"),
            (150, 250, 3.0, "#e896dc"),
            (556, 232, 2.6, "#edd5a2"),
            (486, 46, 2.2, "#f3e6c8"),
        )
    )

    # 猫猫星座（原版里在星尘画布左上角的那一组）
    catpts = [(0, 26), (4, 0), (20, 16), (42, 16), (58, 0), (62, 26), (55, 48), (31, 59), (7, 48)]
    ox, oy, csc = 44.0, 66.0, 0.72
    catpath = " ".join(
        f"{'M' if i == 0 else 'L'}{ox + p[0] * csc:.1f},{oy + p[1] * csc:.1f}"
        for i, p in enumerate(catpts)
    ) + " Z"
    catconst = (
        f'<path d="{catpath}" fill="none" stroke="#f3e6c8" stroke-opacity="0.42" stroke-width="0.55"/>'
        + "".join(
            f'<polygon points="{star_points(ox + p[0] * csc, oy + p[1] * csc, 4, 2.6, 0.7)}" fill="#f3e6c8" fill-opacity="0.9"/>'
            for p in catpts
        )
    )

    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="640" height="300" viewBox="0 0 640 300">
  <defs>
    <radialGradient id="hkPvAura" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#e896dc" stop-opacity="0.42"/>
      <stop offset="0.5" stop-color="#e896dc" stop-opacity="0.16"/>
      <stop offset="1" stop-color="#100f25" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="hkPvOrbit" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#96d8ee"/>
      <stop offset="0.4" stop-color="#9294ee"/>
      <stop offset="0.72" stop-color="#eb96de"/>
      <stop offset="1" stop-color="#f4dca8"/>
    </linearGradient>
    <linearGradient id="hkPvVeil" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#0e0d22" stop-opacity="0"/>
      <stop offset="0.16" stop-color="#0e0d22" stop-opacity="0.34"/>
      <stop offset="0.5" stop-color="#0e0d22" stop-opacity="0.44"/>
      <stop offset="0.84" stop-color="#0e0d22" stop-opacity="0.34"/>
      <stop offset="1" stop-color="#0e0d22" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="hkPvClip"><rect width="640" height="300"/></clipPath>
  </defs>
  <g clip-path="url(#hkPvClip)">
    <rect width="640" height="300" fill="#100f25"/>
    <image href="{backdrop}" x="0" y="0" width="640" height="300" preserveAspectRatio="xMidYMid slice"/>

    {rings}
    {ticks}
    {zodiac}
    {inner}
    {orbit}
    {planets}

    {''.join(dust)}
    {bright}
    {catconst}

    <rect x="88" y="34" width="300" height="232" fill="url(#hkPvVeil)"/>

    <image href="{ribbon}" x="14" y="12" height="52" width="{52 * 363 / 340:.0f}" preserveAspectRatio="xMinYMin meet"/>
    <image href="{pendant}" x="586" y="10" height="64" width="{64 * 304 / 360:.0f}" preserveAspectRatio="xMinYMin meet"/>
    <image href="{hourglass}" x="98" y="150" height="66" width="{66 * 220 / 320:.0f}" preserveAspectRatio="xMinYMin meet"/>
    <image href="{cat}" x="20" y="232" height="52" width="{52 * 313 / 340:.0f}" preserveAspectRatio="xMinYMin meet"/>
    <image href="{lantern}" x="92" y="244" height="42" width="{42 * 174 / 280:.0f}" preserveAspectRatio="xMinYMin meet"/>

    <circle cx="486" cy="132" r="150" fill="url(#hkPvAura)"/>
    <ellipse cx="486" cy="176" rx="122" ry="38" transform="rotate(-21 486 176)" fill="none" stroke="url(#hkPvOrbit)" stroke-opacity="0.62" stroke-width="1.4"/>
    <ellipse cx="486" cy="176" rx="138" ry="45" transform="rotate(-21 486 176)" fill="none" stroke="url(#hkPvOrbit)" stroke-opacity="0.42" stroke-width="0.9" stroke-dasharray="5 4"/>
    <image href="{hero}" x="404" y="52" height="248" width="{248 * 714 / 828:.0f}" preserveAspectRatio="xMidYMax meet"/>

    <rect x="5" y="5" width="630" height="290" rx="5" fill="none" stroke="#ecd4a2" stroke-opacity="0.44" stroke-width="0.9"/>
    <rect x="9" y="9" width="622" height="282" rx="3.5" fill="none" stroke="#ecd4a2" stroke-opacity="0.2" stroke-width="0.7"/>
    <polygon points="{star_points(14, 14, 4, 4.6, 1.3)}" fill="#edd5a2" fill-opacity="0.85"/>
    <polygon points="{star_points(626, 14, 4, 4.6, 1.3)}" fill="#edd5a2" fill-opacity="0.85"/>
    <polygon points="{star_points(14, 286, 4, 4.6, 1.3)}" fill="#edd5a2" fill-opacity="0.85"/>
    <polygon points="{star_points(626, 286, 4, 4.6, 1.3)}" fill="#edd5a2" fill-opacity="0.85"/>
  </g>
</svg>
"""


def main() -> None:
    icon = build_icon()
    (ROOT / "icon.svg").write_text(icon, encoding="utf-8")
    print(f"icon.svg ({len(icon)} B)")

    preview = build_preview()
    (DOCS / "preview.svg").write_text(preview, encoding="utf-8")
    print(f"docs/preview.svg ({len(preview) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
