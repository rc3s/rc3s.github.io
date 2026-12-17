"""Turn fit.c output into SVG frames: the first N shapes, painted in order,
each with a small cut-paper shadow. usage: render_fit.py shapes.txt scale N out.svg px"""
import sys, math
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from palette import PALETTE as P, PAPER, WHITE, INK

from duck import YEL_SHADE, YEL_LIGHT, YEL_DEEP, ORANGE_DEEP
# The duck uses only its own papers from the kit: yellow, sign orange, ink and
# four yellow/orange tones. Pink and kraft were dropped (2026-12-16): the fit
# used them as stray slivers along the duck's base.
COLORS = [P["yellow"], P["sign_orange"], INK, YEL_SHADE, YEL_LIGHT, YEL_DEEP, ORANGE_DEEP]

def shape_el(t, p, s):
    p = [v * s for v in p]
    if t == "circle":
        return f'<circle cx="{p[0]:.1f}" cy="{p[1]:.1f}" r="{p[2]:.1f}"/>'
    if t == "half":
        cx, cy, r, a = p[0], p[1], p[2], p[3] / s
        a0, a1 = a - math.pi / 2, a + math.pi / 2
        return (f'<path d="M{cx + r*math.cos(a0):.1f},{cy + r*math.sin(a0):.1f} '
                f'A{r:.1f},{r:.1f} 0 0 1 {cx + r*math.cos(a1):.1f},{cy + r*math.sin(a1):.1f} Z"/>')
    if t in ("square", "rect"):
        if t == "square":
            cx, cy, w, h, a = p[0], p[1], p[2], p[2], p[3] / s
        else:
            cx, cy, w, h, a = p[0], p[1], p[2], p[3], p[4] / s
        return (f'<rect x="{cx-w/2:.1f}" y="{cy-h/2:.1f}" width="{w:.1f}" height="{h:.1f}" '
                f'transform="rotate({math.degrees(a):.1f} {cx:.1f} {cy:.1f})"/>')
    if t == "tri":
        return f'<polygon points="{p[0]:.1f},{p[1]:.1f} {p[2]:.1f},{p[3]:.1f} {p[4]:.1f},{p[5]:.1f}"/>'

def load(path):
    out = []
    for line in open(path):
        f = line.split()
        out.append((f[0], [float(v) for v in f[1:7]], int(f[7])))
    return out

def svg(shapes, scale, n, px, size=400, shadow=True):
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{px}" height="{px}">',
         f'<rect width="{size}" height="{size}" fill="{PAPER}"/>']
    for t, p, c in shapes[:n]:
        el = shape_el(t, p, scale)
        big = (p[2] if t in ("circle","half","square") else (p[2]*p[3])**0.5 if t == "rect"
               else abs((p[2]-p[0])*(p[5]-p[1])-(p[4]-p[0])*(p[3]-p[1]))**0.5) * scale
        if shadow and big > 14:
            o.append(f'<g transform="translate(1.6,2.2)" fill="#3c2814" fill-opacity="0.12">{el}</g>')
        o.append(el.replace("<", f'<', 1).replace("/>", f' fill="{COLORS[c]}"/>', 1))
    o.append('</svg>')
    return "\n".join(o)

if __name__ == "__main__":
    shapes = load(sys.argv[1])
    open(sys.argv[4], "w").write(svg(shapes, float(sys.argv[2]), int(sys.argv[3]), int(sys.argv[5])))
