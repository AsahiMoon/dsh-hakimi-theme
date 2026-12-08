# dsh-hakimi-theme

> **这是一份移植作品。** 把 [antigravity-hakimi-theme](https://github.com/qq13113013831-web/antigravity-hakimi-theme)
> （哈基米星轨美化全家桶，为 Google Antigravity 2.0 Desktop 制作）的星轨动态皮肤，
> 移植到 **DeepSeek Harness（DSH）** 的 Web GUI。
> 贴图、SVG 舞台结构、动效配方与配色全部来自上游原作，版权归上游作者所有（MIT）。
> 本仓库只负责「挂载方式」的重写 —— 详见 [与原作的区别](#与原作的区别)。

![星轨皮肤应用到真实 DSH 窗口后的效果：丝绒靛蓝夜空铺底，银河星尘与缓慢自转的星图；左上角紫色丝带、右上角轻摆挂坠、左侧悬浮沙漏、左下角弯月上的睡猫与暖光提灯，右下角是带星盘光环的立绘。](docs/preview-readme.jpg)

---

## 这是什么

给 DSH 换上暗黑丝绒星轨皮肤：整窗铺满的 HiDPI 星空舞台，叠加缓慢自转的星图与占星表、
悬浮沙漏、轻摆挂坠、暖光提灯睡猫、右下角立绘与棱镜卫星环。开关与动效档位集中在
设置 →「星轨皮肤」一页里。

原版是为 Antigravity 写的：它把一段 IIFE 注入 Electron preload，靠 DOM 扫描器
给宿主元素现打 `data-hk-surface` 标记来上色。DSH 是另一套前端（React + CSS 模块 +
`--dsw-*` 设计令牌 + 插槽系统），所以**上色方式必须重写**，而视觉配方原样保留。

## 特性

- **整窗星空舞台**：2,600 颗银河星尘 + 260 颗微星 + 22 颗四角亮星、45° 极浅菱格纹、
  猫猫星座、弯月，全部按 `devicePixelRatio` 原生渲染，2K/4K 下依然锐利。
- **动效**：星图与占星表反向自转、倾斜椭圆行星轨道、周期流星、悬浮沙漏与呼吸光晕、
  轻摆挂坠、睡猫呼吸、提灯暖光、立绘上下浮动与棱镜轨道卫星环。
- **丝绒玻璃 UI**：深星空靛蓝底 + 香槟金描边 + 星云紫输入卡；左栏半透明让星空透上来。
- **侧栏会话列表星轨化**：悬停薄雾、选中行渐变底配香槟金竖条与金边、分组头星尘下划线、
  细金滚动条。
- **开关与动效都在设置页**：设置 →「星轨皮肤」里有皮肤总开关（默认开启）与
  **全动效 / 均衡 / 关闭** 三档，立即生效并记住选择。默认是**全动效**（原版观感）；
  想省资源就切「均衡」，它砍掉的是看不出却持续烧 GPU 的那部分。
  （早先版本把开关放在侧栏底部，但宿主在侧栏折叠 / Windows 标题栏形态下会把那条
  脚行整行隐藏，开关可能根本看不到，所以收进了设置页。）
- **零第三方依赖**：Host 半边是空 `apply()`，渲染全在浏览器侧；卸载即逐条还原。

## 性能

实测数据（Electron `renderer` / `gpu-process` 进程的 CPU 增量，15–20 秒采样多次取稳）：

| 状态 | renderer | gpu |
|---|---|---|
| 插件关闭（基线） | ~57% | ~19% |
| 优化前 | ~80% | ~63% |
| **优化后（均衡档）** | **~67%** | **~30%** |

净开销从 **+23pp / +44pp** 降到 **+10pp / +11pp**。
（表格里的优化后数值是「均衡」档；默认档现在是「全动效」，开销接近优化前那一行，
想要低开销请在设置页切到「均衡」或「关闭」。）

开销来自这几处，也都对应到动效档的取舍上：

1. **SVG `<animateMotion>`（5 处）**——SMIL 走主线程，每处一次独立合成提交。
   构建期拆出，只有「全动效」档才插回。
2. **长期自转**——星图 260s、内环 170s、沙漏环 95s、立绘光环 115s。慢到看不出来，
   但每帧要重组 300+ 个 SVG 元素。均衡档关掉。
3. **`drop-shadow` 挂在会动的贴图上**——无法缓存位图，每帧重做高斯模糊。
4. **整层重绘的位移**——立绘浮动、沙漏浮动、挂坠摆动、睡猫呼吸、散景漂移，
   都会让元素成为独立合成层。均衡档关掉。
5. **常驻 `will-change`**——让元素永久留在独立图层里，均衡档收回。

**保留的动效**：光环呼吸、提灯暖光、流星、星尘闪烁——它们只改 `opacity`，
便宜且是「星空是活的」的主要观感。想要原版全强度就在设置页切到「全动效」。

## 安装

### 从 npm 安装（推荐）

在 DSH 的 **设置 →「插件」→ 添加插件** 里填包名即可：

```
dsh-hakimi-theme
```

已发布在 npm：<https://www.npmjs.com/package/dsh-hakimi-theme>。
npm 安装可一键更新，且不需要授权任何构建脚本——`client.js` 是预构建产物，
包里没有 `prepare` / `postinstall`。

### 从 GitHub 安装（可指定任意 commit）

```
github:AsahiMoon/dsh-hakimi-theme#<40 位 commit>
```

**务必带上 `#<commit>`**，这是 git 安装能自动更新的关键，原因见下节。每次发版后
最新规格由仓库里的脚本打印：

```bash
python print_install_spec.py        # 当前 HEAD
python print_install_spec.py v1.2.0 # 指定 tag
```

### 从本地目录（开发者）

```bash
git clone https://github.com/AsahiMoon/dsh-hakimi-theme.git
cd dsh-hakimi-theme
python build.py       # 若改过 src/ 下的源，重新生成 client.js
dsh plugin --profile <profile> add .
```

也可以在 **插件 → 添加插件** 里选这个目录。
注意：**这样装的是 `link:` 本地路径，DSH 不会给它更新按钮**，改完要自己重建。

### 从源重新构建

`client.js` 是构建产物，里面已经内联了全部 CSS、SVG 与 base64 贴图 ——
**运行时不读 `src/`，也不需要 Python**。改样式后重建：

```bash
python build.py        # src/* → client.js
python make_artwork.py # 重新生成 icon.svg（合成预览图已换成真实截图）
```

## 怎么更新

### 用 npm 装的（有更新按钮）

**设置 →「插件」→ 哈基米星轨皮肤 → 更新**。它会从 npm 拉最新版本。

### 用 GitHub 规格装的（有更新按钮）

**设置 →「插件」→ 哈基米星轨皮肤 → 更新**。它会按已保存的 commit 重新安装，
版本号随之变化。

### 为什么规格必须带 commit

DSH 判断一个 bundle 能否更新，看的是 `dsh-plugin-manager` 里的
`pinnedGitOrigin()`：源的 `#` 之后必须**恰好是一个完整的 40 位 commit**。

| 安装规格 | 能否更新 |
|---|---|
| `github:AsahiMoon/dsh-hakimi-theme` | ✘ 没有 commit |
| `github:AsahiMoon/dsh-hakimi-theme#main` | ✘ 分支名不行 |
| `github:AsahiMoon/dsh-hakimi-theme#v1.1.0` | ✘ tag 也不行 |
| `github:AsahiMoon/dsh-hakimi-theme#<40 位 sha>` | ✔ 唯一可行的形态 |
| `link:E:\...` 本地目录 | ✘ 完全不提供更新 |

用分支名或 tag 装的，插件能用，但**永远看不到更新按钮**——所以要用 commit。

### 已经用旧方式装的怎么办

- **`link:` 本地路径装的**：先「移除」，再用上面的 commit 规格重新「添加插件」。
  之后就有更新按钮了。
- **没带 commit 的 GitHub 规格装的**：同样先「移除」再用带 commit 的规格重装一次。

两种都是一次性操作，之后每次发版点一下「更新」即可。


## 与原作的区别

| | 上游 Antigravity 版 | 本仓库 DSH 版 |
|---|---|---|
| 注入方式 | 字节级改写 `app.asar` 里的 `preload.js` | 正常插件包，`dsh.client` 浏览器侧 bundle |
| 挂载 | 进程启动即执行 | `apply(ctx)` 内 `ctx.effect` 管生命周期，卸载即还原 |
| 上色 | DOM 扫描器现打 `data-hk-surface` 标记 | 覆盖 `--dsw-*` 设计令牌 + 宿主稳定锚点（`data-composer-card`、`role="treeitem"` 等），不猜 CSS 模块哈希 |
| 开关 | 右上角固定药丸 | 设置页「星轨皮肤」+ 动效三档 |
| 素材 | `assets/*.webp` | 同一批图，逐字节保留 |
| 样式表 | `build_theme_css()` 输出 | 同一份样式表逐字节保留（`src/theme.css.txt`） |
| 依赖 | Python 3.10+（仅构建期） | 无 |

**刻意保留**：上游样式表里 `data-hk-surface=*`、`#hakimi-theme-toggle`、
`#hakimi-file-ctxmenu` 那几段在 DSH 下不再匹配任何元素，但为了「素材与配方可追溯」
仍原样保留在 `src/theme.css.txt` 中。

**未移植**：上游附带的「对话文件右键增强」（在资源管理器中显示 / 复制绝对路径 /
复制文件名）与独立的表情包插件 `hakimi-meme/`。前者依赖 Electron 的
`shell:reveal-in-file-picker` 通道，DSH 有自己的文件面板，另起一套意义不大。

## 已知限制

- **只按暗色设计**。宿主若是浅色主题，本插件会强制 `color-scheme: dark` 并把主要表面
  令牌压成深靛蓝，但个别第三方插件的自有配色不一定跟着变。
- **立绘与右栏让位**：右栏展开时立绘按原版公式缩让（`--hk-right-open-p`）。
- 上游的「自定义替换立绘」流程（放 `assets/hero.png` + Pillow 自动转 WebP）在 DSH 版里
  改为直接替换 `assets/hero.webp`，然后 `python build.py`。

## 目录结构

```
dsh-hakimi-theme/
├── client.js              # 构建产物（浏览器侧 bundle，内联 CSS/SVG/贴图）
├── index.js               # Host 半边：空 apply()
├── cordis.patch.yml       # 加载器补丁：插入一行 hakimi-theme
├── package.json           # dsh.bundle.patch + dsh.client 声明
├── icon.svg               # 插件图标（星芒 + 弯月）
├── src/                   # 源
│   ├── theme.css.txt      # 上游样式表（逐字节保留）
│   ├── markup.json        # 上游 SVG 舞台结构
│   ├── surfaces.css       # DSH 适配层（令牌 + 稳定锚点）
│   ├── toggle.css         # 侧栏开关样式（常驻，不随主题卸载）
│   └── client.template.js # 挂载逻辑模板
├── build.py               # 把 src/* 与 assets/* 装配成 client.js
├── make_artwork.py        # 生成 icon.svg
├── assets/                # 上游贴图（7 张 WebP）
├── docs/                  # 插件详情页文档与预览图
└── locale/                # 中英文标题与描述
```

## 致谢与许可

- 原作：**[antigravity-hakimi-theme](https://github.com/qq13113013831-web/antigravity-hakimi-theme)**
  —— 由 **小克**（视觉构图设计）与 **哈基米**（动态渲染与工程实现）联合打造。
  贴图、SVG 舞台与视觉配方均为其成果。
- 本移植：MIT，见 [LICENSE](LICENSE)；素材清单与沿用范围见 [NOTICE.md](NOTICE.md)。

如果喜欢这套皮肤，请去上游仓库点个 Star。
