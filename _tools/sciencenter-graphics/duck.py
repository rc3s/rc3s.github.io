"""(c) Reference duck: an original cut-paper rubber duck in exhibit yellow and
orange, with layered tones (shade, highlight, ground shadow) so the shape fit
has detail to converge on. 400x400 viewBox, facing right."""
import sys
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from palette import PALETTE as P, PAPER, INK, WHITE

YEL = P["yellow"]
YEL_SHADE = "#e4b421"
YEL_DEEP = "#cf9a1c"
YEL_LIGHT = "#fcec86"
ORANGE = P["sign_orange"]
ORANGE_DEEP = "#c95a17"

BODY = ("M66,166 C94,184 118,200 152,206 C204,212 262,200 302,210 "
        "C332,220 344,250 336,276 C324,316 278,336 214,338 "
        "C166,340 122,330 102,302 C84,276 84,242 98,224 "
        "C82,208 70,190 66,166 Z")

def svg(px):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="{px}" height="{px}" role="img" aria-label="A yellow rubber duck made of cut paper">
<defs><clipPath id="body"><path d="{BODY}"/></clipPath>
<clipPath id="head"><circle cx="268" cy="150" r="64"/></clipPath></defs>
<rect width="400" height="400" fill="{PAPER}"/>
<path d="{BODY}" fill="{YEL}"/>
<g clip-path="url(#body)">
  <ellipse cx="214" cy="352" rx="190" ry="62" fill="{YEL_SHADE}"/>
  <ellipse cx="160" cy="222" rx="70" ry="14" fill="{YEL_LIGHT}" transform="rotate(4 160 222)"/>
</g>
<circle cx="268" cy="150" r="64" fill="{YEL}"/>
<g clip-path="url(#head)">
  <circle cx="322" cy="212" r="70" fill="{YEL_SHADE}"/>
  <ellipse cx="240" cy="112" rx="26" ry="13" fill="{YEL_LIGHT}" transform="rotate(-35 240 112)"/>
</g>
<path d="M146,246 C176,214 236,214 266,236 C252,280 200,292 164,280 C148,272 142,260 146,246 Z" fill="{YEL_DEEP}" transform="translate(4,6)"/>
<path d="M146,246 C176,214 236,214 266,236 C252,280 200,292 164,280 C148,272 142,260 146,246 Z" fill="{YEL_SHADE}"/>
<path d="M318,150 C346,146 372,152 380,166 C362,174 340,176 316,170 Z" fill="{ORANGE}"/>
<path d="M316,170 C340,176 362,174 378,170 C366,186 342,190 320,182 Z" fill="{ORANGE_DEEP}"/>
<circle cx="286" cy="130" r="10" fill="{INK}"/>
<circle cx="289.5" cy="126.5" r="3.2" fill="{WHITE}"/>
</svg>'''

if __name__ == "__main__":
    px = int(sys.argv[2]) if len(sys.argv) > 2 else 400
    open(sys.argv[1], "w").write(svg(px))
