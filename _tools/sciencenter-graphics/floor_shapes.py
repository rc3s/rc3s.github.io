"""(a) Floor shapes: vector redraw of the seven cut shapes in report image #3.
Coordinates are traced from the photo's geometry (1050x1400 frame), then set
on a plain paper sheet. Flat fills, a soft offset shadow, no outlines."""
import sys
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from palette import PALETTE as P, PAPER

def poly(pts):
    return "M" + " L".join(f"{x},{y}" for x, y in pts) + " Z"

shapes = [
    # (name, path d, fill)
    ("blue rectangle", poly([(105, 455), (260, 460), (255, 868), (88, 865)]), P["paper_blue"]),
    ("orange triangle", poly([(470, 430), (615, 503), (405, 570)]), P["sign_orange"]),
    ("green quadrilateral", poly([(657, 518), (877, 615), (882, 985), (675, 1093)]), P["green"]),
    ("red square", poly([(352, 688), (568, 688), (575, 893), (358, 903)]), P["brick_red"]),
    ("pink triangle", poly([(193, 980), (382, 1018), (255, 1145)]), P["pink"]),
    ("yellow circle", "M470,1050 a75,72 0 1,0 150,0 a75,72 0 1,0 -150,0 Z", P["yellow"]),
    # cyan rounded piece: flat slanted base, rounded top-left and right shoulder
    ("cyan rounded piece",
     "M602,340 C618,300 632,268 650,255 C662,246 680,244 700,248 L812,276 "
     "C838,284 852,312 855,345 L852,420 Z", P["cyan"]),
]
# the cyan piece is two sheets joined; the seam shows as a second, slightly
# deeper cyan sheet tucked under the left part (cut-paper layering, not a line)
seam = ("M602,340 C618,300 632,268 650,255 C662,246 680,244 697,249 "
        "C714,282 712,332 687,367 Z")

OFFSETS = {"blue rectangle": (0, -40), "orange triangle": (40, -65), "green quadrilateral": (230, -88),
           "red square": (60, -70), "pink triangle": (-20, -140), "yellow circle": (100, -120),
           "cyan rounded piece": (150, -20)}

def svg(width_px):
    vb = (-2, 177, 1204, 903)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(map(str, vb))}" '
           f'width="{width_px}" height="{round(width_px * vb[3] / vb[2])}" role="img" '
           f'aria-label="Seven cut-paper shapes: a blue rectangle, orange triangle, green quadrilateral, '
           f'red square, pink triangle, yellow circle and a cyan rounded piece">',
           f'<rect x="{vb[0]}" y="{vb[1]}" width="{vb[2]}" height="{vb[3]}" fill="{PAPER}"/>',
           '<g transform="translate(7,9)" fill="#3c2814" fill-opacity="0.13">']
    out += [f'<path d="{d}" transform="translate{OFFSETS[n]}"/>' for n, d, _ in shapes]
    out.append('</g>')
    for name, d, fill in shapes:
        t = f'translate{OFFSETS[name]}'
        out.append(f'<path d="{d}" fill="{fill}" transform="{t}"><title>{name}</title></path>')
        if name.startswith("cyan"):
            out.append(f'<path d="{seam}" fill="#22b6df" transform="{t}"/>')
    out.append('</svg>')
    return "\n".join(out)

if __name__ == "__main__":
    w = int(sys.argv[2]) if len(sys.argv) > 2 else 600
    open(sys.argv[1], "w").write(svg(w))
