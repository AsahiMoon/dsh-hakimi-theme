/* DSH 插件：哈基米星轨动态皮肤（Antigravity 版移植）。
 *
 * 与原版（注入 Antigravity preload 的一段 IIFE）的差别只在「挂载方式」：
 *   · 原版把 <style> 与 <div id="hakimi-theme-stage"> 直接写进页面，生命周期靠
 *     preload 常驻；这里同样写进页面，但整个生命周期挂在 ctx.effect 上，卸载插件
 *     即逐条还原。
 *   · 原版用 DOM 扫描器给宿主元素打 data-hk-surface 标记来上色；DSH 有稳定锚点
 *     （data-slot / data-composer-card / data-message-bubble）与完整的 --dsw-* 设计
 *     令牌体系，于是配色改用「令牌覆盖 + 稳定锚点」实现（见 DSH_SURFACES_CSS），
 *     视觉配方（丝绒靛蓝玻璃 / 香槟金描边 / 星云紫）与原版逐条对应。
 *   · 原版右上角的 ✦ 开关是固定药丸；这里收进设置页「星轨皮肤」，和动效档位
 *     放在同一处 —— 宿主在侧栏折叠 / Windows 标题栏形态下会把侧栏脚行整行隐藏，
 *     放在侧栏的开关本来就可能看不到。
 * 星空舞台本体（canvas 高清星尘、菱格纹、星座、贴图坐标与动效）与原版同一套代码。
 */
window.__ModuleLoader__.load({
  id: 'dsh-hakimi-theme',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /* 构建期注入（build.py） */
    const THEME_CSS = __THEME_CSS__;
    const SURFACES_CSS = __SURFACES_CSS__;
    const PERF_CSS = __PERF_CSS__;
    const DARK_FALLBACK_CSS = __DARK_FALLBACK_CSS__;
    const SETTINGS_CSS = __SETTINGS_CSS__;
    const MARKUP = __MARKUP__;
    /* 构建期拆出的 SMIL 片段：{ 舞台子树键: [片段…] }，全动效档插回。 */
    const SMIL_SNIPPETS = __SMIL__;
    const ASSETS = __ASSETS__;

    const STAGE_ID = 'hakimi-theme-stage';
    const SETTINGS_STYLE_ID = 'dsh-hakimi-settings-style';
    const STORAGE_KEY = 'dsh_hakimi_star_orbit_theme_v1';
    const MOTION_KEY = 'dsh_hakimi_star_orbit_motion_v1';
    const CHANGE_EVENT = 'dsh-hakimi-theme-change';
    const MOTION_EVENT = 'dsh-hakimi-theme-motion';
    const OWN_IDS = new Set([STAGE_ID]);

    /* 动效档位：full = 原版全强度（默认），normal = 均衡，off = 全静止。 */
    const MOTION_MODES = ['full', 'normal', 'off'];
    const DEFAULT_MOTION = 'full';

    /* 星空 canvas 的 DPR 上限。canvas 的像素数与内存按 dpr² 增长：
       1920×1080 在 DPR1 是 8MB，DPR2 是 32MB，DPR3 是 71MB；4K 屏 DPR3 则 285MB。
       2 在 2K/4K 上都已足够锐利，因此默认封顶 2（原版是 3）。

       ⚠️ 这条上限在 **Electron 桌面壳** 里意义更大：Windows 的 125% 缩放会让
       devicePixelRatio 变成 1.25，像素数比 100% 缩放的浏览器多 56%，而桌面壳
       的合成路径（隐藏标题栏 + 自绘拖拽区）比浏览器多一层，于是同一页面在
       客户端里更吃 GPU。这个上限把这条路堵住。 */
    const MAX_DPR = 2;

    /* 星尘画布单独用更低的上限。
       它是 2600 颗亚像素级的尘埃，密度高、单点小，视觉上对分辨率极不敏感；
       但它是整窗 canvas，像素数直接等于绘制与纹理上传成本。在 DPR>1 时把它
       封到 1，像素数立减到 1/dpr²（1.25 缩放时省 36%，2 时省 75%），
       肉眼几乎看不出差别 —— 而主画布（背景光晕）仍用 MAX_DPR 保持柔和。 */
    const STARS_MAX_DPR = 1;
    const MOTION_LABELS = { full: '全动效', normal: '均衡', off: '关闭' };

    /* 每个 SMIL 来源子树对应的舞台承载元素。 */
    const SMIL_HOSTS = {
      BG_SVG: '.hk-svg-bg',
      HERO_BACK_SVG: '.hk-hero-unit .hk-halo-back',
      HERO_FRONT_SVG: '.hk-hero-unit .hk-halo-front',
    };

    /* 稳定的开关回调引用：组件必须是稳定函数类型，否则每次 slot 重渲染都会
       unmount/remount 整颗按钮（宿主实测 20+ 次/秒）。 */
    const toggleRef = { current: function () {} };

    function isEnabled() {
      try {
        return window.localStorage.getItem(STORAGE_KEY) !== '0';
      } catch (e) {
        return true;
      }
    }

    /* 动效档位。新用户与存量用户（没有这个键）都按 full 走 —— 也就是原版
       全强度观感。想要省资源的人在设置页切「均衡」或「关闭」。 */
    function getMotion() {
      try {
        const raw = window.localStorage.getItem(MOTION_KEY);
        if (raw && MOTION_MODES.indexOf(raw) !== -1) return raw;
      } catch (e) { /* 隐私模式忽略 */ }
      return DEFAULT_MOTION;
    }

    function setMotion(mode) {
      const next = MOTION_MODES.indexOf(mode) === -1 ? DEFAULT_MOTION : mode;
      try {
        window.localStorage.setItem(MOTION_KEY, next);
      } catch (e) { /* 隐私模式忽略 */ }
      applyMotion(next);
      window.dispatchEvent(new CustomEvent(MOTION_EVENT, { detail: next }));
      return next;
    }

    /* 档位落到 <html data-hk-motion>，样式在 perf.css 里分流。 */
    function applyMotion(mode) {
      document.documentElement.setAttribute('data-hk-motion', mode);
    }

    function applyEnabledFlag(on) {
      document.documentElement.classList.toggle('hakimi-theme-on', on);
      const body = document.body;
      if (!body) return;
      if (on) body.setAttribute('data-hakimi-theme', '');
      else body.removeAttribute('data-hakimi-theme');
    }

    /* ---------------- 星空渲染：与原版 renderCrispStarfield 同源 ---------------- */

    function mulberry32(seed) {
      let a = seed >>> 0;
      return function () {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function drawStar4(ctx, x, y, r, col, thin) {
      const k2 = thin === undefined ? 0.28 : thin;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const ang = (Math.PI / 2) * Math.floor(k / 2) + (k % 2 ? Math.PI / 4 : 0) - Math.PI / 2;
        const rr = (k % 2 === 0) ? r : r * k2;
        const px = x + rr * Math.cos(ang);
        const py = y + rr * Math.sin(ang);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
    }

    function createStarfield(canvas) {
      let lastKey = '';
      /* 菱格纹用的离屏画布**复用一块**并与主画布同尺寸，而不是每次重绘新建。
         原来每帧 new 一块 pw×ph 的画布：在 2K/DPR2 下主画布 56MB，那块又是一个
         56MB，峰值直接翻倍；尺寸变化时旧的那块要等 GC 才回收，期间两份同时存在。
         复用后峰值只剩一份。 */
      let trellis = null;
      let moonCv = null;
      return function render(stageW, stageH) {
        if (!canvas || stageW < 10 || stageH < 10) return;
        /* 星尘用 STARS_MAX_DPR（1）：像素数掉一个数量级，观感几乎不变。 */
        const dpr = Math.min(window.devicePixelRatio || 1, STARS_MAX_DPR);
        const key = stageW + 'x' + stageH + '@' + dpr;
        if (key === lastKey) return;
        lastKey = key;

        const pw = Math.round(stageW * dpr);
        const ph = Math.round(stageH * dpr);
        canvas.width = pw;
        canvas.height = ph;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, pw, ph);

        /* 与 SVG preserveAspectRatio="xMidYMid slice" 同一 1600x1000 逻辑空间 */
        const W = 1600;
        const H = 1000;
        const scale = Math.max(pw / W, ph / H);
        const offX = (pw - W * scale) * 0.5;
        const offY = (ph - H * scale) * 0.5;

        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(scale, scale);

        /* 1. 45° 极浅菱格纹 + 细金点，中心径向擦除 */
        if (!trellis) trellis = document.createElement('canvas');
        const trCv = trellis;
        if (trCv.width !== pw || trCv.height !== ph) {
          trCv.width = pw;
          trCv.height = ph;
        }
        const tctx = trCv.getContext('2d');
        if (tctx) {
          tctx.setTransform(1, 0, 0, 1, 0, 0);
          tctx.clearRect(0, 0, pw, ph);
          tctx.translate(offX, offY);
          tctx.scale(scale, scale);
          const step = 70;
          tctx.strokeStyle = 'rgba(143, 139, 232, 0.068)';
          tctx.lineWidth = 0.55 / Math.max(1, scale * 0.55);
          tctx.beginPath();
          for (let k = -H; k <= W + H; k += step) {
            tctx.moveTo(k, 0);
            tctx.lineTo(k + H, H);
            tctx.moveTo(k, 0);
            tctx.lineTo(k - H, H);
          }
          tctx.stroke();
          tctx.fillStyle = 'rgba(237, 213, 162, 0.13)';
          for (let i = 0; i <= Math.floor(W / step) + 1; i++) {
            for (let j = 0; j <= Math.floor(H / step) + 1; j++) {
              for (const off of [[0, 0], [step / 2, step / 2]]) {
                tctx.beginPath();
                tctx.arc(i * step + off[0], j * step + off[1], 1.15, 0, Math.PI * 2);
                tctx.fill();
              }
            }
          }
          tctx.globalCompositeOperation = 'destination-out';
          const mg = tctx.createRadialGradient(704, 470, 120, 704, 470, 590);
          mg.addColorStop(0, 'rgba(0,0,0,1)');
          mg.addColorStop(0.42, 'rgba(0,0,0,0.88)');
          mg.addColorStop(1, 'rgba(0,0,0,0)');
          tctx.fillStyle = mg;
          tctx.fillRect(-200, -200, W + 400, H + 400);
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(trCv, 0, 0);
          ctx.restore();
        }

        /* 2. 2,600 颗银河星尘 */
        const rand = mulberry32(7);
        const gauss = function () {
          const u = Math.max(1e-7, rand());
          const v = rand();
          return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
        };
        const ax = 90;
        const ay = 70;
        const bx = 1351;
        const by = 503;
        const dist = Math.hypot(bx - ax, by - ay);
        const ux = (bx - ax) / dist;
        const uy = (by - ay) / dist;
        const nx = -uy;
        const ny = ux;
        const cols = [[243, 230, 200], [143, 139, 232], [237, 213, 162], [232, 150, 220]];
        const radii = [0.55, 0.65, 0.85, 1.05, 1.4];

        for (let i = 0; i < 2600; i++) {
          const s = Math.pow(rand(), 0.8);
          const off = gauss() * 55 * (0.6 + 0.6 * Math.sin(s * Math.PI));
          const x = ax + ux * dist * s + nx * off;
          const y = ay + uy * dist * s + ny * off;
          if (x < 0 || x > W || y < 0 || y > H) continue;
          if (x > 430 && x < 1170 && y > 110 && y < 860 && rand() < 0.75) continue;
          const r = radii[Math.floor(rand() * radii.length)];
          const c = cols[Math.floor(rand() * cols.length)];
          const al = (60 + rand() * 140) / 255;
          ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + al.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }

        /* 3. 260 颗细碎微星 + 22 颗四角亮星 */
        const sr = [0.65, 0.85, 1.15];
        for (let i = 0; i < 260; i++) {
          const x = rand() * W;
          const y = rand() * H;
          const r = sr[Math.floor(rand() * sr.length)];
          const al = (75 + rand() * 135) / 255;
          ctx.fillStyle = 'rgba(243,230,200,' + al.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        const starCols = ['rgba(237,213,162,0.88)', 'rgba(243,230,200,0.88)', 'rgba(232,150,220,0.86)'];
        for (let i = 0; i < 22; i++) {
          const x = 40 + rand() * (W - 80);
          const y = 40 + rand() * (H - 80);
          const r = 4.2 + rand() * 5.0;
          drawStar4(ctx, x, y, r, starCols[Math.floor(rand() * starCols.length)], 0.28);
        }

        /* 4. 猫猫星座 */
        const ox = 195;
        const oy = 152;
        const csc = 0.90;
        const cat = [[0, 60], [8, 0], [45, 38], [95, 38], [132, 0], [140, 60], [125, 110], [70, 135], [15, 110]]
          .map(function (p) { return [ox + p[0] * csc, oy + p[1] * csc]; });
        ctx.strokeStyle = 'rgba(243,230,200,0.47)';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        cat.forEach(function (p, idx) {
          if (idx === 0) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        });
        ctx.closePath();
        ctx.stroke();
        for (const p of cat) drawStar4(ctx, p[0], p[1], 7.8, 'rgba(243,230,200,0.95)', 0.28);
        drawStar4(ctx, ox + 48 * csc, oy + 78 * csc, 4.2, 'rgba(237,213,162,0.92)', 0.28);
        drawStar4(ctx, ox + 92 * csc, oy + 78 * csc, 4.2, 'rgba(237,213,162,0.92)', 0.28);

        /* 5. 弯月与双星 —— 120×120 的小画布，同样复用一块。 */
        if (!moonCv) {
          moonCv = document.createElement('canvas');
          moonCv.width = 120;
          moonCv.height = 120;
        }
        const mc = moonCv;
        const mctx = mc.getContext('2d');
        if (mctx) {
          mctx.setTransform(1, 0, 0, 1, 0, 0);
          mctx.globalCompositeOperation = 'source-over';
          mctx.clearRect(0, 0, 120, 120);
          mctx.fillStyle = 'rgba(243,230,200,0.88)';
          mctx.beginPath();
          mctx.arc(60, 60, 22, 0, Math.PI * 2);
          mctx.fill();
          mctx.globalCompositeOperation = 'destination-out';
          mctx.beginPath();
          mctx.arc(70, 50, 19, 0, Math.PI * 2);
          mctx.fill();
          mctx.globalCompositeOperation = 'source-over';
          ctx.drawImage(mc, 1150 - 60, 150 - 60);
        }
        drawStar4(ctx, 1134, 124, 6.2, 'rgba(237,213,162,0.92)', 0.28);
        drawStar4(ctx, 1168, 174, 4.0, 'rgba(232,150,220,0.88)', 0.28);

        ctx.restore();
      };
    }

    /* 贴图直接落成 <img>，不走 canvas：
       · canvas 需要 createImageBitmap 异步解码，任何一次失败都只剩一张空白布，
         界面看不出错（立绘曾经就是这样消失的）；
       · <img> 的解码失败会在元素上留下可诊断的 error，且能复用浏览器缓存。
       原版用 canvas 是为了和 SVG 共用一个坐标系，这里 container queries 已经
       把同样的坐标公式搬到 CSS 里，<img> 宽度写 100% 即可等比贴合。 */
    function paintCutout(img, asset) {
      if (!img || !asset) return;
      img.src = 'data:image/webp;base64,' + asset.b64;
      img.width = asset.w;
      img.height = asset.h;
      img.decoding = 'async';
      img.draggable = false;
      img.addEventListener('error', function () {
        console.warn('[dsh-hakimi-theme] 贴图解码失败:', img.className, asset.w + 'x' + asset.h);
      }, { once: true });
    }

    /* ---------------- 动效档位：SMIL 恢复 ---------------- */

    /* 构建期把 5 处 <animateMotion> 拆了出来（SMIL 走主线程，每处一次合成提交）。
       全动效档把它们装回去：按所属子树找到承载元素，往它的末尾插即可 ——
       animateMotion 是 SVG 的动画子元素，插在同级末尾浏览器都能认。 */
    function syncSmil(stage, mode) {
      const has = stage.querySelectorAll('animateMotion').length > 0;
      if (mode === 'full') {
        if (has) return;
        for (const key of Object.keys(SMIL_SNIPPETS)) {
          /* 子树键形如 'BG_SVG' / 'HERO_BACK_SVG'，对应舞台里的承载元素：
             BG_SVG → 星图与星尘所在的 <svg class="hk-svg-bg">
             HERO_BACK_SVG / HERO_FRONT_SVG → 立绘前后两层光环 */
          const host = SMIL_HOSTS[key] ? stage.querySelector(SMIL_HOSTS[key]) : null;
          if (!host) continue;
          for (const snippet of SMIL_SNIPPETS[key]) {
            host.insertAdjacentHTML('beforeend', snippet);
          }
        }
        return;
      }
      if (!has) return;
      for (const node of Array.from(stage.querySelectorAll('animateMotion'))) node.remove();
    }

    /* ---------------- 舞台几何 ---------------- */

    /* 退化路径：没有会话容器时（比如没选会话的空白页），退回
       「左栏右边界 → 右栏左边界」。左栏只接受宽度像侧栏的祖先（≤ 45% 视口宽），
       否则会一路找到整窗的 .frame。 */
    function sidebarRightEdge(vw) {
      const el = document.querySelector('[data-slot="sidebar"]');
      if (!el) return 0;
      const limit = Math.max(240, Math.round(vw * 0.45));
      let best = 0;
      let cur = el;
      for (let depth = 0; depth < 4 && cur && cur !== document.body; depth++) {
        const r = cur.getBoundingClientRect();
        if (r.width >= 1 && r.width <= limit && r.height >= 1 && r.left <= 8) {
          best = Math.max(best, Math.round(r.right));
        }
        if (best > 0 && r.width > limit) break;
        cur = cur.parentElement;
      }
      return best;
    }

    /* 右侧让路：右栏只在自己占据网格列（宽度像样）时才算界线；它零宽悬在
       中间列外侧时不能拿它的 left，否则聊天列会被压成一条缝。 */
    function chatColumnRight(left, vw) {
      let right = vw;
      const panel = document.querySelector('[data-sidebar-right-panel][data-sidebar-right-open]');
      if (panel) {
        const r = panel.getBoundingClientRect();
        if (r.width >= 120 && r.left > left + 80 && r.left < vw - 1) right = Math.min(right, Math.round(r.left));
      }
      const bar = document.querySelector('[data-rightbar-col]');
      if (bar) {
        const r = bar.getBoundingClientRect();
        if (r.width >= 120 && r.left > left + 80 && r.left < right) right = Math.min(right, Math.round(r.left));
      }
      return right;
    }

    /* 桌面壳把标题栏横条画在 AppFrame 的 padding-top 上；舞台从它下面开始，
       免得星空被标题栏压掉一截。 */
    function windowChromeTop() {
      const overlay = document.querySelector('[data-shell-overlay]');
      const frame = overlay && overlay.parentElement;
      if (!frame) return 0;
      const px = parseFloat(getComputedStyle(frame).paddingTop);
      return Number.isFinite(px) && px > 0 ? Math.round(px) : 0;
    }

    /* 聊天正文列的左边界与宽度。
     * 宿主的正文不是「占满聊天列」，而是居中、宽度
     *   clamp(680px, 聊天列宽 × 0.64, 920px)
     * （ConversationRoot：--dsh-chat-content-width）。立绘如果只贴着窗口右缘，
     * 窄窗口或大正文列时必然压到文字上 —— 所以要把正文列量出来，让护眼带与
     * 立绘都以它为基准。
     * 优先读宿主自己发布的 --dsh-chat-content-width（它才是正文真实的渲染宽度），
     * 读不到再退回 0.64 比例。 */
    function chatTextColumn(chatLeft, chatRight) {
      let width = 0;
      const anchor = document.querySelector('[data-conversation-content]')
        || document.querySelector('[data-slot="main.conversation"]');
      if (anchor) {
        const raw = getComputedStyle(anchor).getPropertyValue('--dsh-chat-content-width').trim();
        const px = parseFloat(raw);
        if (Number.isFinite(px) && px > 0) width = px;
      }
      const columnWidth = Math.max(0, chatRight - chatLeft);
      if (width <= 0 && columnWidth > 0) {
        width = Math.min(920, Math.max(680, columnWidth * 0.64));
      }
      width = Math.min(width, columnWidth);
      /* 正文列在聊天列里居中 */
      const center = chatLeft + columnWidth / 2;
      const left = Math.round(center - width / 2);
      return { left: left, right: Math.round(left + width), width: Math.round(width) };
    }

    /* 原版的 --hk-right-open-p 是 0→1 的连续进度（右栏展开多少、立绘与光环就缩让
       多少），不是布尔值。这里沿用它的参考宽度公式，保证立绘让位的节奏一致。 */
    function rightOpenProgress(vw, rightPaneLeft) {
      if (rightPaneLeft >= vw - 1) return 0;
      const openW = Math.max(0, vw - rightPaneLeft);
      const refW = Math.min(460, Math.max(260, vw * 0.22));
      return Math.round(Math.min(1, openW / refW) * 1000) / 1000;
    }

    function computeStageBox() {
      const vw = window.innerWidth || 1920;
      const vh = window.innerHeight || 1080;
      const top = windowChromeTop();

      /* 舞台铺满**整个窗口**，不是只铺聊天列——丝带、沙漏、睡猫、立绘本来就该
         落在窗口四角，左栏靠半透明渐变透出星空。
         但立绘不能压在正文上，所以要把「正文列右边界」一并算出来交给 CSS：
         立绘的可用宽度 = max(0, 正文列右侧 → 窗口右缘) 的那条空白带。 */
      const chatLeft = sidebarRightEdge(vw);
      const chatRight = chatColumnRight(chatLeft, vw);
      const text = chatTextColumn(chatLeft, chatRight);

      const left = 0;
      const right = vw;
      return {
        left: left,
        top: top,
        width: Math.max(1, right - left),
        height: Math.max(1, vh - top),
        progress: rightOpenProgress(vw, chatRight),
        /* 正文列（相对舞台左缘的坐标，舞台左缘恒为 0） */
        textLeft: text.left,
        textRight: text.right,
        textWidth: text.width,
      };
    }

    /* 挂载星空舞台。返回 null 表示「此刻还挂不了」（HTML 尚未建好），
       调用方必须据此重试，不能当成已挂载。 */
    function mount() {
      if (!document.body || !document.head || document.getElementById(STAGE_ID)) return null;
      const style = document.createElement('style');
      style.id = 'hakimi-theme-style';
      style.dataset.plugin = 'dsh-hakimi-theme';
      style.textContent = THEME_CSS;
      document.head.append(style);

      const surfaces = document.createElement('style');
      surfaces.id = 'dsh-hakimi-surfaces';
      surfaces.dataset.plugin = 'dsh-hakimi-theme';
      surfaces.textContent = SURFACES_CSS;
      document.head.append(surfaces);

      /* 性能层最后注入，用来覆盖原版昂贵的写法（详见 src/perf.css）。 */
      const perf = document.createElement('style');
      perf.id = 'dsh-hakimi-perf';
      perf.dataset.plugin = 'dsh-hakimi-theme';
      perf.textContent = PERF_CSS;
      document.head.append(perf);

      /* 浅色宿主的兜底令牌表（源码见 src/dark-fallback.css）。 */
      const darkFallback = document.createElement('style');
      darkFallback.id = 'dsh-hakimi-dark-fallback';
      darkFallback.dataset.plugin = 'dsh-hakimi-theme';
      darkFallback.textContent = DARK_FALLBACK_CSS;
      document.head.append(darkFallback);

      const stage = document.createElement('div');
      stage.id = STAGE_ID;
      stage.setAttribute('aria-hidden', 'true');
      stage.innerHTML =
        '<canvas class="hk-bg-canvas" data-asset="backdrop"></canvas>' +
        '<canvas class="hk-stars-canvas"></canvas>' +
        MARKUP.BG_SVG +
        '<div class="hk-meteor"></div>' +
        '<div class="hk-props-layer">' +
        '  <img class="hk-prop hk-ribbon" data-asset="ribbon" alt="" aria-hidden="true">' +
        '  <div class="hk-pendant-wrap"><div class="hk-pendant-cord"></div><img class="hk-pendant" data-asset="pendant" alt="" aria-hidden="true"></div>' +
        '  <div class="hk-hourglass-unit">' +
        '    <div class="hk-hg-thread"></div>' +
        MARKUP.HG_ANCHOR_SVG +
        '    <div class="hk-hg-glow"></div>' +
        MARKUP.HG_RING_SVG +
        '    <img class="hk-hourglass" data-asset="hourglass" alt="" aria-hidden="true">' +
        '  </div>' +
        '  <div class="hk-bl-group">' +
        '    <img class="hk-cat" data-asset="cat" alt="" aria-hidden="true">' +
        '    <div class="hk-lantern-wrap"><div class="hk-lantern-glow"></div><img class="hk-lantern" data-asset="lantern" alt="" aria-hidden="true"></div>' +
        '  </div>' +
        '  <div class="hk-hero-unit">' +
        MARKUP.HERO_BACK_SVG +
        '    <img class="hk-hero" data-asset="hero" alt="" aria-hidden="true">' +
        MARKUP.HERO_FRONT_SVG +
        '  </div>' +
        '</div>' +
        MARKUP.BOKEH_HTML +
        '<div class="hk-reading-veil"></div>' +
        MARKUP.FRAME_SVG;
      document.body.prepend(stage);

      /* 背景是唯一还需要 canvas 的贴图：它必须铺满舞台且不被裁切。 */
      const backdrop = stage.querySelector('.hk-bg-canvas');
      if (backdrop) {
        const asset = ASSETS.backdrop;
        if (asset) {
          backdrop.width = asset.w;
          backdrop.height = asset.h;
          const img = new Image();
          img.decoding = 'async';
          img.onload = function () {
            const ctx = backdrop.getContext('2d');
            if (!ctx) return;
            ctx.clearRect(0, 0, asset.w, asset.h);
            ctx.drawImage(img, 0, 0, asset.w, asset.h);
          };
          img.onerror = function () {
            console.warn('[dsh-hakimi-theme] 背景贴图解码失败');
          };
          img.src = 'data:image/webp;base64,' + asset.b64;
        }
      }

      stage.querySelectorAll('img[data-asset]').forEach(function (img) {
        paintCutout(img, ASSETS[img.getAttribute('data-asset')]);
      });

      /* 按当前档位决定是否插回 SMIL（全动效档才需要）。 */
      syncSmil(stage, getMotion());

      const renderStars = createStarfield(stage.querySelector('.hk-stars-canvas'));
      const state = { left: -1, width: -1, height: -1, progress: -1 };
      let reported = false;
      let lastRender = { w: -1, h: -1 };

      let raf = 0;
      let timer = 0;
      let starTimer = 0;
      /* 本函数建立的所有 observer，dispose 时统一断开。 */
      const observers = [];
      /* 侧栏展开/收起是一次约 300ms 的 grid-template-columns 过渡，宿主每一帧
         都在 reflow。这段时间里我们如果跟着量 DOM，就会把一次正常的过渡拖成
         卡顿：computeStageBox 要连续调用十几个 getBoundingClientRect 与
         getComputedStyle（都是强制同步布局），再写 7 个 CSS 变量。 */
      let transiting = 0;

      function schedule() {
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          clearTimeout(timer);
          timer = setTimeout(sync, 60);
        });
      }

      function sync() {
        /* 过渡期间什么都不做。
           舞台铺满整窗（left:0, width:vw），侧栏展开时舞台的几何本来就完全不变 ——
           变的只是压在上面的侧栏宽度。
           原来的写法会在过渡中每帧重写舞台的 width，而 width 一改，里面那张
           整窗画布就得重新缩放采样；在 Electron 桌面壳的多一层合成路径上，
           这一步就是肉眼可见的卡顿（这也是「网页不卡、客户端卡」的机械原因）。
           既然几何不变，最省的做法是一次 style 都不写：浏览器可以把整块舞台
           当静态图层直接复用。过渡结束后 endTransit() 会做一次完整量测补齐。 */
        if (transiting) return;
        const box = computeStageBox();
        if (box.left !== state.left || box.width !== state.width || box.height !== state.height) {
          stage.style.left = box.left + 'px';
          stage.style.top = box.top + 'px';
          stage.style.width = box.width + 'px';
          stage.style.height = box.height + 'px';
          state.left = box.left;
          state.width = box.width;
          state.height = box.height;
          clearTimeout(starTimer);
          starTimer = setTimeout(function () {
            starTimer = 0;
            if (lastRender.w === state.width && lastRender.h === state.height) return;
            lastRender = { w: state.width, h: state.height };
            renderStars(state.width, state.height);
          }, 180);
        }
        if (box.progress !== state.progress) {
          state.progress = box.progress;
          stage.style.setProperty('--hk-right-open-p', String(box.progress));
        }

        /* 把正文列交给 CSS。立绘与护眼带都以它为准，而不是以窗口为准，
           这样立绘只占正文右侧的空白带，不会压到文字。 */
        stage.style.setProperty('--hk-text-left', box.textLeft + 'px');
        stage.style.setProperty('--hk-text-right', box.textRight + 'px');
        stage.style.setProperty('--hk-text-width', box.textWidth + 'px');
        /* 正文右侧的空白带有多宽：立绘最多占这么多（再留一点呼吸空间）。
           立绘盒靠原版的 height + aspect-ratio 定尺寸，所以只能用 max-width
           去夹；浏览器会按比例缩高度，714:828 不变形。 */
        const gutter = Math.max(0, box.width - box.textRight);
        const heroMaxWidth = Math.max(0, gutter - 16);
        stage.style.setProperty('--hk-right-gutter', gutter + 'px');
        stage.style.setProperty('--hk-hero-max-width', heroMaxWidth + 'px');
        /* 空白带窄到放不下立绘时直接收起：缩成一小团色块反而更碍眼，让位给正文。 */
        const heroUnit = stage.querySelector('.hk-hero-unit');
        if (heroUnit) {
          if (gutter < 180) heroUnit.setAttribute('data-hk-hero-hidden', '1');
          else heroUnit.removeAttribute('data-hk-hero-hidden');
        }
        /* 正文左侧的空白带：护眼带往左的最远可达点。 */
        stage.style.setProperty('--hk-left-gutter', Math.max(0, box.textLeft) + 'px');

        /* 首次量到的舞台矩形留一份，方便现场核对。 */
        if (!reported) {
          reported = true;
          window.__dshHakimiTheme = { stage: box, viewport: { w: window.innerWidth, h: window.innerHeight } };
          console.log('[dsh-hakimi-theme] 舞台矩形', box);
        }
      }
      const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
      if (observer) {
        observer.observe(document.documentElement);
        const sideEl = document.querySelector('[data-slot="sidebar"]');
        if (sideEl) observer.observe(sideEl);
        const barEl = document.querySelector('[data-rightbar-col]');
        if (barEl) observer.observe(barEl);
      }

      /* 侧栏过渡检测。
         宿主用 grid-template-columns 的 transition 做展开/收起（AppFrame），
         并在这期间给 .frame 挂 data-animating。那是逐帧 reflow 的过渡 ——
         我们只需要跟着左边界走，不该在这段时间做整包量测。
         除了盯 data-animating，还兜一层 transitionrun/transitionend：
         transitionend 在 grid-template-columns 上不一定每次都冒出来
         （中途被打断就不会），所以再用一个上限计时器确保一定会恢复。 */
      let transitTimer = 0;
      function beginTransit() {
        transiting = 1;
        /* 让舞台在过渡期间退出重绘路径（详见 perf.css 里同名选择器）。
           浏览器于是可以复用上一帧纹理、只做位图平移。 */
        stage.setAttribute('data-hk-transit', '1');
        clearTimeout(transitTimer);
        /* 过渡时长来自宿主的 --ds-transition-duration-slow，读不到就按 400ms。 */
        const raw = getComputedStyle(document.documentElement).getPropertyValue('--ds-transition-duration-slow').trim();
        const ms = parseFloat(raw);
        transitTimer = setTimeout(endTransit, Number.isFinite(ms) && ms > 0 ? ms + 120 : 400);
      }
      function endTransit() {
        clearTimeout(transitTimer);
        transitTimer = 0;
        if (!transiting) return;
        transiting = 0;
        stage.removeAttribute('data-hk-transit');
        schedule();
      }

      const frameEl = document.querySelector('[data-shell-overlay]');
      const frameRoot = frameEl && frameEl.parentElement;
      if (frameRoot) {
        const frameObs = new MutationObserver(function () {
          if (frameRoot.hasAttribute('data-animating')) beginTransit();
          else endTransit();
        });
        frameObs.observe(frameRoot, { attributes: true, attributeFilter: ['data-animating'] });
        observers.push(frameObs);
      }

      /* 只盯真正会改变聊天列宽度的那两个属性；类名/内联样式每帧都在变，
         挂在整棵子树上会白白唤醒观察器。宽度变化由 ResizeObserver 负责。
         childList 仍然要留着（切换会话、打开面板都会换节点），但不能续期去抖，
         否则流式输出期间每秒几十次变更会让 sync 永远等不到静默期。 */
      const mutations = new MutationObserver(function (records) {
        for (const rec of records) {
          if (rec.target && OWN_IDS.has(rec.target.id)) continue;
          if (raf) return;
          schedule();
          return;
        }
      });
      mutations.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-sidebar-right-open', 'data-sidebar-collapsed'],
      });
      window.addEventListener('resize', schedule, { passive: true });

      sync();

      return function dispose() {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
        clearTimeout(starTimer);
        clearTimeout(transitTimer);
        if (observer) observer.disconnect();
        mutations.disconnect();
        for (const o of observers) o.disconnect();
        window.removeEventListener('resize', schedule);
        const current = document.getElementById(STAGE_ID);
        if (current) current.remove();
        const themeTag = document.getElementById('hakimi-theme-style');
        if (themeTag) themeTag.remove();
        const surfacesTag = document.getElementById('dsh-hakimi-surfaces');
        if (surfacesTag) surfacesTag.remove();
        const perfTag = document.getElementById('dsh-hakimi-perf');
        if (perfTag) perfTag.remove();
        const darkTag = document.getElementById('dsh-hakimi-dark-fallback');
        if (darkTag) darkTag.remove();
        if (window.__dshHakimiTheme) delete window.__dshHakimiTheme;
      };
    }

    /* ---------------- 设置页：皮肤开关 + 动效档位 ---------------- */

    const MOTION_HINTS = {
      full: '全动效（默认）：原版全强度，所有动画开启，包括星图缓慢自转、行星巡游、立绘浮动与散景漂移。GPU 占用最高。',
      normal: '均衡：保留光环呼吸、提灯暖光、流星与星尘闪烁；关掉看不出来的长期自转与整层重绘的位移。',
      off: '关闭：画面完全静止，占用最低。适合远程桌面、核显或省电场景。',
    };

    function MotionSettings() {
      const [mode, setMode] = React.useState(getMotion());
      const [on, setOn] = React.useState(isEnabled());
      React.useEffect(function () {
        const motionListener = function (event) {
          setMode(event && event.detail ? event.detail : getMotion());
        };
        const skinListener = function () { setOn(isEnabled()); };
        const storage = function () {
          setMode(getMotion());
          setOn(isEnabled());
        };
        window.addEventListener(MOTION_EVENT, motionListener);
        window.addEventListener(CHANGE_EVENT, skinListener);
        window.addEventListener('storage', storage);
        return function () {
          window.removeEventListener(MOTION_EVENT, motionListener);
          window.removeEventListener(CHANGE_EVENT, skinListener);
          window.removeEventListener('storage', storage);
        };
      }, []);

      return h('div', { className: 'hk-settings' }, [
        h('h2', { key: 'title', className: 'hk-settings-title' }, '星轨皮肤'),

        /* 皮肤开关。原本是侧栏底部那颗 ✦ 药丸；挪到这里以后，
           侧栏折叠/Windows 标题栏隐藏脚行时也照样能开关。 */
        h('div', { key: 'skin', className: 'hk-skin-row' }, [
          h('div', { key: 'text', className: 'hk-skin-text' }, [
            h('div', { key: 'name', className: 'hk-motion-name' }, '启用星轨皮肤'),
            h('div', { key: 'hint', className: 'hk-motion-hint' },
              on ? '皮肤已启用。关闭后界面逐条还原为原版外观。' : '当前使用原版外观。'),
          ]),
          h('button', {
            key: 'switch',
            type: 'button',
            role: 'switch',
            'aria-checked': on,
            'aria-label': '星轨皮肤',
            className: 'hk-skin-switch' + (on ? ' is-on' : ''),
            onClick: function () { toggleRef.current(); },
          }, h('span', { key: 'knob', className: 'hk-skin-knob' })),
        ]),

        h('div', { key: 'group', className: 'hk-settings-group', role: 'radiogroup', 'aria-label': '动效' }, [
          h('div', { key: 'label', className: 'hk-settings-label' }, '动效'),
          ...MOTION_MODES.map(function (id) {
            const active = id === mode;
            return h('button', {
              key: id,
              type: 'button',
              role: 'radio',
              'aria-checked': active,
              'aria-disabled': on ? undefined : 'true',
              className: 'hk-motion-option' + (active ? ' is-active' : '') + (on ? '' : ' is-disabled'),
              onClick: function () { setMode(setMotion(id)); },
            }, [
              h('span', { key: 'name', className: 'hk-motion-name' }, MOTION_LABELS[id]),
              h('span', { key: 'hint', className: 'hk-motion-hint' }, MOTION_HINTS[id]),
            ]);
          }),
        ]),
        h('p', { key: 'note', className: 'hk-settings-note' },
          '切换立即生效并记住选择。系统若开启了「减弱动态效果」，无论选哪档都会静止。'
          + '皮肤关闭时动效档位不影响界面，重新开启后按当前档位生效。'),
      ]);
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        let disposeStage = null;
        let fadeTimer = 0;
        let pendingMount = 0;

        /* 关掉时的淡出：原版样式表给了 0.32s 的 opacity 过渡，但直接 remove
           会把它整段跳过（先摘 class 再移除元素）。这里等过渡走完再卸。 */
        function stopStage(immediate) {
          if (pendingMount) {
            clearTimeout(pendingMount);
            pendingMount = 0;
          }
          if (!disposeStage) return;
          if (immediate) {
            const dispose = disposeStage;
            disposeStage = null;
            clearTimeout(fadeTimer);
            dispose();
            return;
          }
          clearTimeout(fadeTimer);
          fadeTimer = setTimeout(function () {
            fadeTimer = 0;
            const dispose = disposeStage;
            disposeStage = null;
            if (dispose) dispose();
          }, 340);
        }

        function startStage() {
          if (disposeStage) return;
          clearTimeout(fadeTimer);
          fadeTimer = 0;
          const dispose = mount();
          if (dispose !== null) {
            disposeStage = dispose;
            return;
          }
          /* HTML 还没建好：等一会儿再看。旧的空函数兜底会把「已挂载」记成成功，
             从此不再重试，于是状态是开、界面却没有星空，只能手动关一次再开。 */
          if (pendingMount) return;
          let attempts = 0;
          const retry = function () {
            pendingMount = 0;
            if (!isEnabled()) return;
            if (document.body && document.head) {
              const next = mount();
              if (next !== null) {
                disposeStage = next;
                return;
              }
            }
            attempts += 1;
            if (attempts > 120) return;
            pendingMount = setTimeout(retry, 50);
          };
          pendingMount = setTimeout(retry, 50);
        }

        function applyState(on) {
          applyEnabledFlag(on);
          if (on) startStage();
          else stopStage(false);
        }

        function toggle() {
          const next = !isEnabled();
          try {
            window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
          } catch (e) { /* 隐私模式忽略 */ }
          if (next) {
            startStage();
            /* 先挂舞台再上色：贴图解码与首帧星尘落在同一帧里，配色不会先跳。 */
            applyEnabledFlag(true);
          } else {
            /* 先淡出（摘掉控制显隐的 class），等过渡结束再摘令牌与 body 属性。 */
            document.documentElement.classList.remove('hakimi-theme-on');
            clearTimeout(fadeTimer);
            fadeTimer = setTimeout(function () {
              fadeTimer = 0;
              if (isEnabled()) return;
              applyEnabledFlag(false);
              stopStage(true);
            }, 340);
          }
          window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
        }

        toggleRef.current = toggle;

        /* 动效档位：先落属性再挂舞台，挂载时才能按档位决定是否插回 SMIL。 */
        applyMotion(getMotion());

        /* 档位变化时同步 SMIL：全动效档需要把那 5 处 animateMotion 装回去。 */
        ctx.effect(function () {
          const listener = function (event) {
            const mode = event && event.detail ? event.detail : getMotion();
            const stageEl = document.getElementById(STAGE_ID);
            if (stageEl) syncSmil(stageEl, mode);
          };
          window.addEventListener(MOTION_EVENT, listener);
          return function () { window.removeEventListener(MOTION_EVENT, listener); };
        }, 'dsh-hakimi-theme: 动效档位');

        /* 开关样式常驻：它不随舞台生死，否则关掉皮肤后按钮会退回裸 button。 */
        ctx.effect(function () {
          let tag = document.getElementById(SETTINGS_STYLE_ID);
          if (!tag) {
            tag = document.createElement('style');
            tag.id = SETTINGS_STYLE_ID;
            tag.dataset.plugin = 'dsh-hakimi-theme';
            tag.textContent = SETTINGS_CSS;
            document.head.append(tag);
          }
          return function () {
            const current = document.getElementById(SETTINGS_STYLE_ID);
            if (current) current.remove();
          };
        }, 'dsh-hakimi-theme: 开关样式');

        applyState(isEnabled());

        ctx.effect(function () {
          return function () {
            toggleRef.current = function () {};
            clearTimeout(fadeTimer);
            fadeTimer = 0;
            if (pendingMount) {
              clearTimeout(pendingMount);
              pendingMount = 0;
            }
            stopStage(true);
            applyEnabledFlag(false);
          };
        }, 'dsh-hakimi-theme: 星空舞台生命周期');

        const slots = ctx.get('slots');
        if (slots !== undefined) {
          /* 开关与动效档位都收在设置页里，侧栏底部不再挂按钮：
             · 宿主在侧栏折叠 / Windows 标题栏形态下会把整条脚行 display:none，
               那颗按钮本来就可能看不见；
             · 两个入口同时存在容易出现「一边开、一边没刷新」的错觉。
             设置页是插件自己的页面，任何时候都进得去。 */
          ctx.effect(function () {
            return slots.inject('settings.section', function () {
              return slots.register(
                { name: 'settings.section', id: 'hakimi-theme', order: 22, label: '星轨皮肤' },
                MotionSettings,
              );
            });
          }, 'dsh-hakimi-theme: 设置页');
        }
      },
    };
  },
});
