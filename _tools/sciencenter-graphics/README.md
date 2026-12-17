# Sciencenter graphics

The code behind the three drawn graphics on `/work/sciencenter/`. Jekyll skips folders that start with `_`, so nothing here is published on the site; it lives here so the graphics can be remade or reused for later case studies.

| File | What it does |
| --- | --- |
| `palette.py` | The shared palette, sampled from the exhibit photos |
| `floor_shapes.py` | Draws `floor-shapes.svg`: the seven cut-paper shapes from report photo #3, redrawn as vectors on a 4:3 sheet |
| `geons.py` | Draws `geons.svg`: six simple 3D shapes in an arc around a duck built from them |
| `duck.py` | Draws the reference duck the fitter copies (not shown on the page) |
| `fit.c` | The shape fitter: adds one flat shape at a time (circle, half-circle, square, rectangle or triangle), each found by random search plus hill climbing, in the palette color that best reduces the error. After Michael Fogleman's [primitive](https://github.com/fogleman/primitive) method |
| `render_fit.py` | Turns the fitter's output into the duck frames (`duck-5.svg`, `duck-35.svg`, `duck-100.svg`) |
| `duck-shapes-seed69.txt` | The fit used on the page (seed 69), so the frames can be redrawn exactly |

## Remake the graphics

Needs Python 3 and a C compiler; `rsvg-convert` (librsvg) for PNG exports.

```sh
cd _tools/sciencenter-graphics
python3 floor_shapes.py floor-shapes.svg 1600
python3 geons.py geons.svg 1600 yellow

# Duck frames from the saved fit
for n in 5 35 100; do python3 render_fit.py duck-shapes-seed69.txt 1.33333 $n duck-$n.svg 800; done

# Or run a new fit: reference duck at 300 px, then fit 100 shapes
python3 duck.py duck.svg 300
rsvg-convert duck.svg -o duck.png
python3 -c "from PIL import Image; Image.open('duck.png').convert('RGB').save('duck.ppm')"
gcc -O3 -march=native -ffast-math -o fit fit.c -lm
BGW=12 ./fit duck.ppm 100 69 '#f4efe6' $(python3 -c "from render_fit import COLORS; print(' '.join(COLORS))") > shapes.txt
```

`BGW` is how much it costs the fitter to cover the plain background (12 keeps shapes on the duck). Each seed gives a slightly different set of shapes; try a few and keep the one whose 5-shape frame reads most clearly.

## Reuse for another study

Change the colors in `palette.py` to ones sampled from that study's photos, draw a new reference picture in place of `duck.py`, and run the fitter on it. The shape kit is set in `fit.c` (`randshape`, `inside`).

The written process, from draft to launch, is in the "Case study process" tab of RC_PORTFOLIO_Case Study Drafts.
