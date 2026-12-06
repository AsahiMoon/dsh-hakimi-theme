# 素材来源与署名

本插件是 [antigravity-hakimi-theme](https://github.com/qq13113013831-web/antigravity-hakimi-theme)
（「哈基米星轨美化全家桶」，MIT License）向 DeepSeek Harness 的移植。

## 直接沿用上游的部分（逐字节未改）

| 路径 | 内容 | 上游来源 |
|---|---|---|
| `assets/*.webp` | 背景、立绘、丝带、挂坠、沙漏、睡猫、提灯共 7 张贴图 | `assets/`（`manifest.json` 同尺寸） |
| `src/theme.css.txt` | 星轨舞台的样式表（舞台层、贴图坐标、动效关键帧） | `hakimi_theme_patch.py` 的 `build_theme_css()` 输出 |
| `src/markup.json` | SVG 舞台结构：星图、占星表、立绘光环、外框 | 同上，`build_celestial_chart_svg()` / `build_astrolabe_svg_inner()` 等的输出 |

上游的 `data-hk-surface` 语义标注、`#hakimi-theme-toggle`、
`#hakimi-file-ctxmenu` 文件右键子系统属于「注入 Antigravity preload」的形态，
在本插件里不再匹配任何元素，仅作素材归档保留。

## 本插件新增

- `src/surfaces.css`：把上游的视觉配方（丝绒靛蓝、香槟金描边、星云紫玻璃）
  翻译成 DSH 的设计令牌与稳定锚点。
- `src/toggle.css`、`src/client.template.js`、`build.py`、`make_artwork.py`、
  `index.js`、`icon.svg`、`docs/`：DSH 侧的挂载形态、开关、构建与图标。

## 许可

上游与本插件同为 MIT。上游版权声明见 `LICENSE`。
