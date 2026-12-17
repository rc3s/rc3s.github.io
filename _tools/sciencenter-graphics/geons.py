"""(b) Geon graphic, direction B in A's paper style: a row of simple geons,
then geons assembling into a rubber duck. Flat cut-paper fills, 2-3 tones per
geon for volume, no outlines, no labels. 4:3 (800x600 viewBox).
Original drawing: no published geon figure is copied, only the idea.
usage: geons.py out.svg px variant   (variant: yellow | matched)"""
import sys, colorsys
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from palette import PALETTE as P, PAPER, INK

def tone(hexc, f):
    """f > 0 lightens toward white, f < 0 darkens."""
    r, g, b = (int(hexc[i:i+2], 16) for i in (1, 3, 5))
    if f >= 0:
        r, g, b = (round(v + (255 - v) * f) for v in (r, g, b))
    elif r > 200 and g > 150 and b < 120:  # yellows shade toward warm ochre, not olive
        t = -f
        r, g, b = (round(v + (w - v) * t * 1.6) for v, w in zip((r, g, b), (122, 58, 16)))
    else:
        r, g, b = (round(v * (1 + f)) for v in (r, g, b))
    return f"#{r:02x}{g:02x}{b:02x}"

def brick(x, y, s, c):
    k = s / 90
    def p(pts): return " ".join(f"{x+a*k:.1f},{y+b*k:.1f}" for a, b in pts)
    return (f'<polygon points="{p([(-45,-25),(-25,-45),(45,-45),(25,-25)])}" fill="{tone(c,.35)}"/>'
            f'<polygon points="{p([(25,-25),(45,-45),(45,25),(25,45)])}" fill="{tone(c,-.25)}"/>'
            f'<polygon points="{p([(-45,-25),(25,-25),(25,45),(-45,45)])}" fill="{c}"/>')

def cylinder(x, y, s, c, h=70, r=35):
    k = s / 90; h *= k; r *= k; ry = r * 0.32
    return (f'<path d="M{x-r},{y-h/2} L{x-r},{y+h/2} A{r},{ry} 0 0 0 {x+r},{y+h/2} L{x+r},{y-h/2} Z" fill="{c}"/>'
            f'<path d="M{x+r*0.35},{y-h/2} L{x+r*0.35},{y+h/2+ry*0.93} A{r},{ry} 0 0 0 {x+r},{y+h/2} L{x+r},{y-h/2} Z" fill="{tone(c,-.22)}"/>'
            f'<ellipse cx="{x}" cy="{y-h/2}" rx="{r}" ry="{ry}" fill="{tone(c,.35)}"/>')

def cone(x, y, s, c):
    k = s / 90; r = 40 * k; ry = 12 * k; top = y - 50 * k; base = y + 35 * k
    return (f'<path d="M{x},{top} L{x-r},{base} A{r},{ry} 0 0 0 {x+r},{base} Z" fill="{c}"/>'
            f'<path d="M{x},{top} L{x+r*0.2},{base+ry} A{r},{ry} 0 0 0 {x+r},{base} Z" fill="{tone(c,-.22)}"/>')

def sphere(x, y, s, c, cid):
    r = 42 * s / 90
    return (f'<clipPath id="{cid}"><circle cx="{x}" cy="{y}" r="{r}"/></clipPath>'
            f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/>'
            f'<circle cx="{x+r*0.62}" cy="{y+r*0.7}" r="{r*0.9}" fill="{tone(c,-.18)}" clip-path="url(#{cid})"/>'
            f'<ellipse cx="{x-r*0.38}" cy="{y-r*0.4}" rx="{r*0.28}" ry="{r*0.16}" fill="{tone(c,.5)}" transform="rotate(-35 {x-r*0.38} {y-r*0.4})"/>')

def wedge(x, y, s, c):
    k = s / 90
    def p(pts): return " ".join(f"{x+a*k:.1f},{y+b*k:.1f}" for a, b in pts)
    return (f'<polygon points="{p([(-45,40),(-20,-40),(45,-25),(20,55)])}" fill="{tone(c,.28)}"/>'
            f'<polygon points="{p([(-45,40),(20,55),(-20,-40)])}" fill="{c}"/>'
            f'<polygon points="{p([(20,55),(45,-25),(45,40)])}" fill="{tone(c,-.25)}"/>')

def horn(x, y, s, c):
    """curved cylinder: a thick arc with a lit end cap."""
    k = s / 90
    def q(a, b): return f"{x+a*k:.1f},{y+b*k:.1f}"
    return (f'<path d="M{q(-42,40)} C{q(-42,-30)} {q(10,-48)} {q(42,-30)} L{q(30,-6)} '
            f'C{q(8,-22)} {q(-18,-8)} {q(-16,40)} Z" fill="{c}"/>'
            f'<path d="M{q(-16,40)} C{q(-18,-8)} {q(8,-22)} {q(30,-6)} L{q(24,6)} C{q(6,-6)} {q(-8,8)} {q(-8,40)} Z" fill="{tone(c,-.22)}"/>'
            f'<ellipse cx="{x+36*k:.1f}" cy="{y-18*k:.1f}" rx="{7*k:.1f}" ry="{13.5*k:.1f}" fill="{tone(c,.4)}" transform="rotate(-25 {x+36*k:.1f} {y-18*k:.1f})"/>'
            f'<ellipse cx="{x-29*k:.1f}" cy="{y+40*k:.1f}" rx="{13.5*k:.1f}" ry="{4.5*k:.1f}" fill="{tone(c,-.35)}"/>')

def svg(px, variant="yellow"):
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="{px}" height="{px*3//4}" role="img" '
         f'aria-label="A row of simple 3D shapes, a block, cylinder, cone, sphere, wedge and curved tube, '
         f'above a rubber duck built from the same kinds of shapes">',
         f'<rect width="800" height="600" fill="{PAPER}"/>']
    # row of geons, each on its own small shadow
    row = [(brick, P["paper_blue"]), (cylinder, P["green"]), (cone, P["sign_orange"]),
           (sphere, P["yellow"]), (wedge, P["brick_red"]), (horn, P["cyan"])]
    import math
    arc = [(-170, 'side'), (-138, ''), (-106, ''), (-74, ''), (-42, ''), (-10, 'side')]
    for i, (fn, c) in enumerate(row):
        a = math.radians(arc[i][0])
        x, y = 400 + 330 * math.cos(a), 470 + 380 * math.sin(a)
        o.append(f'<ellipse cx="{x+4:.1f}" cy="{y+54:.1f}" rx="46" ry="7" fill="#3c2814" fill-opacity="0.10"/>')
        o.append(fn(x, y, 92, c, f"s{i}") if fn is sphere else fn(x, y, 92, c))
    # the duck, built from geons and drawn slightly apart, as if assembling
    Y, O = P["yellow"], P["sign_orange"]
    body_c = P["green"] if variant == "matched" else Y
    tail_c = P["brick_red"] if variant == "matched" else Y
    o.append('<g transform="translate(400,402) scale(1.12) translate(-436,-404)">')
    o.append('<ellipse cx="395" cy="522" rx="190" ry="14" fill="#3c2814" fill-opacity="0.10"/>')
    # tail: wedge, tipped up at the back
    o.append(f'<g transform="translate(270,380) rotate(-40) scale(.86)">{wedge(0,0,90,tail_c)}</g>')
    # body: a short, fat cylinder lying on its side, lit end cap facing left
    bx0, bx1, by, br = 300, 478, 452, 66
    o.append(f'<path d="M{bx0},{by-br} L{bx1},{by-br} A28,{br} 0 0 1 {bx1},{by+br} L{bx0},{by+br} Z" fill="{body_c}"/>')
    o.append(f'<path d="M{bx0},{by+br*0.4} L{bx1+24},{by+br*0.4} A28,{br} 0 0 1 {bx1},{by+br} L{bx0},{by+br} Z" fill="{tone(body_c,-.2)}"/>')
    o.append(f'<ellipse cx="{bx0}" cy="{by}" rx="28" ry="{br}" fill="{tone(body_c,.3)}"/>')
    # wing: a flattened sphere laid on the body
    o.append(sphere(0, 0, 90, tone(body_c, -.1), "wing").replace('<circle', '<circle', 1)
             .join([f'<g transform="translate(398,444) scale(1.45,.72)">', '</g>']))
    # head: sphere, floating a little above the body
    o.append(sphere(500, 335, 122, Y, "head"))
    # beak: cone lying on its side, pointing right, a little apart from the head
    o.append(f'<g transform="translate(588,341) rotate(90) scale(.48,.6)">{cone(0,0,90,O)}</g>')
    # eye: a small ink sphere
    o.append(f'<circle cx="522" cy="315" r="8" fill="{INK}"/><circle cx="524.5" cy="312.5" r="2.6" fill="#fffdf8"/>')
    # assembly cue: short paper strips trailing the head and beak
    for (x1, y1, x2, y2) in [(418, 281, 440, 289), (412, 303, 434, 307), (628, 313, 648, 309), (630, 331, 652, 331)]:
        o.append(f'<path d="M{x1},{y1} L{x2},{y2}" stroke="{P["kraft"]}" stroke-width="5" stroke-linecap="round"/>')
    o.append('</g>')
    o.append('</svg>')
    return "\n".join(o)

if __name__ == "__main__":
    px = int(sys.argv[2]) if len(sys.argv) > 2 else 800
    v = sys.argv[3] if len(sys.argv) > 3 else "yellow"
    open(sys.argv[1], "w").write(svg(px, v))
