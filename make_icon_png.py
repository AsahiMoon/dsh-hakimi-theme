# 用 Pillow 直接画一张与 icon.svg 同构的 PNG（180x180，列表约 96px 显示，方形最清楚）
# 不依赖 SVG 渲染器：Pillow 支持多边形与椭圆，这套图形（弯月 + 星芒 + 轨道 + 星点）足够。
from PIL import Image, ImageDraw, ImageFilter
import math

S = 180
SS = 4                      # 超采样抗锯齿
W = S * SS
img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

def sc(v):  # 把 36 单位的坐标换算到画布
    return v / 36 * W

# 配色（与 icon.svg 一致）
CREAM = (244, 220, 168, 255)
CREAM2 = (232, 191, 128, 255)
VIOLET = (143, 139, 232, 255)
PINK = (232, 150, 220, 255)

# 1) 倾斜椭圆轨道
cx, cy = sc(18), sc(20)
rx, ry = sc(14.5), sc(5.6)
box = [cx - rx, cy - ry, cx + rx, cy + ry]
d.ellipse(box, outline=VIOLET, width=int(1.1 * SS))

# 2) 弯月：大圆挖掉一个小圆
moon = Image.new("RGBA", (W, W), (0, 0, 0, 0))
md = ImageDraw.Draw(moon)
r = sc(8.4)
mx, my = sc(17), sc(19)
md.ellipse([mx - r, my - r, mx + r, my + r], fill=CREAM)
cut = sc(7.2)
cx2, cy2 = sc(21.4), sc(15.6)
md.ellipse([cx2 - cut, cy2 - cut, cx2 + cut, cy2 + cut], fill=(0, 0, 0, 0))
img.alpha_composite(moon)
d = ImageDraw.Draw(img)

# 3) 四角星芒（23.4, 11.0），外径 5.6、内径 1.5
def star4(cx, cy, r_out, r_in, color):
    pts = []
    for i in range(8):
        ang = math.radians(i * 45 - 90)
        rr = r_out if i % 2 == 0 else r_in
        pts.append((cx + rr * math.cos(ang), cy + rr * math.sin(ang)))
    d.polygon(pts, fill=color)

star4(sc(23.4), sc(11.0), sc(5.6), sc(1.5), CREAM)

# 4) 星点
for x, y, rr, col in [(11.4, 12.2, 1.15, (203,199,246,255)),
                      (8.2, 22.6, 0.9, (203,199,246,204)),
                      (29.6, 24.4, 1.0, (232,150,220,230))]:
    d.ellipse([sc(x)-sc(rr), sc(y)-sc(rr), sc(x)+sc(rr), sc(y)+sc(rr)], fill=col)

img = img.resize((S, S), Image.LANCZOS)
img.save("icon-180.png")
print("icon-180.png", img.size, f"{len(open('icon-180.png','rb').read())/1024:.1f}KB")
