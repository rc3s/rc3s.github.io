/* Primitive-style shape fit (after Michael Fogleman's "primitive" method):
 * add one opaque shape at a time, each found by random search + hill climbing,
 * choosing the palette color that most reduces squared error.
 * Shapes are limited to the exhibit's 2D kit: circle, half-circle, square,
 * rectangle, triangle. Colors are limited to the palette given on the command line.
 *
 * usage: fit target.ppm N seed bg_hex hex1 hex2 ...   > shapes.txt
 * output lines: type cx cy a b c d e f palette_index   (target-pixel units)
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>

enum { CIRCLE, HALF, SQUARE, RECT, TRI, NTYPES };
static const char *TNAME[] = {"circle", "half", "square", "rect", "tri"};

typedef struct { int type; float p[6]; } Shape;
/* circle: cx cy r | half: cx cy r ang | square: cx cy s ang | rect: cx cy w h ang | tri: x1 y1 x2 y2 x3 y3 */

static int W, H, NPAL;
static float *T, *C;           /* target, current: W*H*3 floats */
static float *WT;              /* per-pixel weight: background pixels cost more to cover */
static float BGW = 4.0f;
static float PAL[32][3];
static uint64_t rs = 88172645463325252ULL;
static inline uint64_t xr(void){ rs ^= rs << 13; rs ^= rs >> 7; rs ^= rs << 17; return rs; }
static inline float fr(void){ return (xr() >> 11) * (1.0 / 9007199254740992.0); }
static inline float gr(void){ float u = fr() + 1e-7f, v = fr(); return sqrtf(-2*logf(u)) * cosf(6.2831853f*v); }

static void hex(const char *h, float *c){ unsigned v; sscanf(h[0]=='#'?h+1:h, "%x", &v);
  c[0] = (v>>16)&255; c[1] = (v>>8)&255; c[2] = v&255; }

static int valid(const Shape *s){
  const float *p = s->p; float m = 2.5f, M = (float)(W > H ? W : H);
  switch (s->type){
  case CIRCLE: return p[2] >= m && p[2] <= M*0.6f && p[0] > -p[2]*0.5f && p[0] < W+p[2]*0.5f && p[1] > -p[2]*0.5f && p[1] < H+p[2]*0.5f;
  case HALF:   return p[2] >= m*1.4f && p[2] <= M*0.6f && p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H;
  case SQUARE: return p[2] >= m*1.6f && p[2] <= M*0.9f && p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H;
  case RECT: { if (p[2] < m*1.6f || p[3] < m*1.6f || p[2] > M || p[3] > M) return 0;
    float a = p[2] > p[3] ? p[2]/p[3] : p[3]/p[2]; return a <= 5 && p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H; }
  case TRI: {
    float x[3] = {p[0],p[2],p[4]}, y[3] = {p[1],p[3],p[5]};
    float area = fabsf((x[1]-x[0])*(y[2]-y[0]) - (x[2]-x[0])*(y[1]-y[0])) * 0.5f;
    if (area < 8) return 0;
    for (int i = 0; i < 3; i++){ /* min angle 20 degrees: keeps them cuttable */
      int j = (i+1)%3, k = (i+2)%3;
      float ax = x[j]-x[i], ay = y[j]-y[i], bx = x[k]-x[i], by = y[k]-y[i];
      float c = (ax*bx + ay*by) / (sqrtf(ax*ax+ay*ay)*sqrtf(bx*bx+by*by) + 1e-6f);
      if (c > 0.9397f) return 0; }
    for (int i = 0; i < 3; i++) if (x[i] < -W*0.2f || x[i] > W*1.2f || y[i] < -H*0.2f || y[i] > H*1.2f) return 0;
    return 1; }
  }
  return 0;
}

static void bbox(const Shape *s, int *x0, int *y0, int *x1, int *y1){
  const float *p = s->p; float a, b, c, d;
  if (s->type == TRI){ a = fminf(p[0], fminf(p[2], p[4])); c = fmaxf(p[0], fmaxf(p[2], p[4]));
    b = fminf(p[1], fminf(p[3], p[5])); d = fmaxf(p[1], fmaxf(p[3], p[5])); }
  else { float r = s->type == CIRCLE || s->type == HALF ? p[2] : s->type == SQUARE ? p[2]*0.7072f : 0.5f*sqrtf(p[2]*p[2]+p[3]*p[3]);
    a = p[0]-r; c = p[0]+r; b = p[1]-r; d = p[1]+r; }
  *x0 = a < 0 ? 0 : (int)a; *y0 = b < 0 ? 0 : (int)b;
  *x1 = c >= W ? W-1 : (int)c; *y1 = d >= H ? H-1 : (int)d;
}

static inline int inside(const Shape *s, float x, float y){
  const float *p = s->p;
  switch (s->type){
  case CIRCLE: { float dx = x-p[0], dy = y-p[1]; return dx*dx + dy*dy <= p[2]*p[2]; }
  case HALF: { float dx = x-p[0], dy = y-p[1]; return dx*dx + dy*dy <= p[2]*p[2] && dx*cosf(p[3]) + dy*sinf(p[3]) >= 0; }
  case SQUARE: case RECT: {
    float ang = s->type == SQUARE ? p[3] : p[4], w = p[2], h = s->type == SQUARE ? p[2] : p[3];
    float dx = x-p[0], dy = y-p[1], c = cosf(ang), sn = sinf(ang);
    float u = dx*c + dy*sn, v = -dx*sn + dy*c; return fabsf(u) <= w*0.5f && fabsf(v) <= h*0.5f; }
  case TRI: {
    float d1 = (x-p[2])*(p[1]-p[3]) - (p[0]-p[2])*(y-p[3]);
    float d2 = (x-p[4])*(p[3]-p[5]) - (p[2]-p[4])*(y-p[5]);
    float d3 = (x-p[0])*(p[5]-p[1]) - (p[4]-p[0])*(y-p[1]);
    int neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0; return !(neg && pos); }
  }
  return 0;
}

/* change in total squared error if s is painted in its best palette color */
static float score(const Shape *s, int *best_col){
  int x0, y0, x1, y1; bbox(s, &x0, &y0, &x1, &y1);
  double St[3] = {0,0,0}, Stt = 0, e0 = 0, n = 0; long cnt = 0;
  float trig[2] = {0,0}; (void)trig;
  for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++){
    if (!inside(s, x+0.5f, y+0.5f)) continue;
    const float *t = T + 3*(y*W+x), *c = C + 3*(y*W+x);
    float w = WT[y*W+x];
    for (int k = 0; k < 3; k++){ float d = t[k]-c[k]; e0 += w*d*d; St[k] += w*t[k]; Stt += w*t[k]*t[k]; }
    n += w; cnt++; }
  if (cnt < 4) { *best_col = 0; return 1e30f; }
  double best = 1e300; int bi = 0;
  for (int i = 0; i < NPAL; i++){
    double e1 = Stt + n*(PAL[i][0]*PAL[i][0] + PAL[i][1]*PAL[i][1] + PAL[i][2]*PAL[i][2])
              - 2*(PAL[i][0]*St[0] + PAL[i][1]*St[1] + PAL[i][2]*St[2]);
    if (e1 < best){ best = e1; bi = i; } }
  *best_col = bi; return (float)(best - e0);
}

static void randshape(Shape *s){
  do {
    s->type = xr() % NTYPES; float cx = fr()*W, cy = fr()*H, z = 3 + fr()*fr()*W*0.45f;
    float *p = s->p;
    switch (s->type){
    case CIRCLE: p[0]=cx; p[1]=cy; p[2]=z; break;
    case HALF: p[0]=cx; p[1]=cy; p[2]=z*1.2f; p[3]=fr()*6.2831853f; break;
    case SQUARE: p[0]=cx; p[1]=cy; p[2]=z*1.6f; p[3]=fr()*1.5707963f; break;
    case RECT: p[0]=cx; p[1]=cy; p[2]=z*(0.5f+2*fr()); p[3]=z*(0.5f+2*fr()); p[4]=fr()*3.1415926f; break;
    case TRI: for (int i = 0; i < 3; i++){ p[2*i] = cx + gr()*z; p[2*i+1] = cy + gr()*z; } break;
    }
  } while (!valid(s));
}

static void mutate(Shape *s){
  float *p = s->p; int tries = 0; Shape o = *s;
  do {
    *s = o; float sc = 1 + W/40.0f;
    switch (s->type){
    case CIRCLE: { int i = xr()%3; p[i] += gr()*sc; break; }
    case HALF: { int i = xr()%4; p[i] += i == 3 ? gr()*0.35f : gr()*sc; break; }
    case SQUARE: { int i = xr()%4; p[i] += i == 3 ? gr()*0.25f : gr()*sc; break; }
    case RECT: { int i = xr()%5; p[i] += i == 4 ? gr()*0.25f : gr()*sc; break; }
    case TRI: { int i = xr()%3; p[2*i] += gr()*sc; p[2*i+1] += gr()*sc; break; }
    }
  } while (!valid(s) && ++tries < 50);
  if (!valid(s)) *s = o;
}

static void paint(const Shape *s, const float *col){
  int x0, y0, x1, y1; bbox(s, &x0, &y0, &x1, &y1);
  for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++)
    if (inside(s, x+0.5f, y+0.5f)) memcpy(C + 3*(y*W+x), col, 12);
}

int main(int argc, char **argv){
  if (argc < 6){ fprintf(stderr, "usage: fit target.ppm N seed bg hex...\n"); return 1; }
  FILE *f = fopen(argv[1], "rb"); int mx; if (!f || fscanf(f, "P6 %d %d %d", &W, &H, &mx) != 3) return 1; fgetc(f);
  unsigned char *buf = malloc(W*H*3); if (fread(buf, 1, W*H*3, f) != (size_t)(W*H*3)) return 1; fclose(f);
  T = malloc(sizeof(float)*W*H*3); C = malloc(sizeof(float)*W*H*3);
  for (int i = 0; i < W*H*3; i++) T[i] = buf[i];
  int N = atoi(argv[2]); rs ^= (uint64_t)atoll(argv[3]) * 2654435761ULL; for (int i = 0; i < 20; i++) xr();
  float bg[3]; hex(argv[4], bg); for (int i = 0; i < W*H; i++) memcpy(C + 3*i, bg, 12);
  if (getenv("BGW")) BGW = atof(getenv("BGW"));
  WT = malloc(sizeof(float)*W*H);
  for (int i = 0; i < W*H; i++){ float d = 0; for (int k = 0; k < 3; k++){ float e = T[3*i+k]-bg[k]; d += e*e; }
    WT[i] = d < 12*12 ? BGW : 1.0f; }
  NPAL = argc - 5; for (int i = 0; i < NPAL; i++) hex(argv[5+i], PAL[i]);

  for (int n = 0; n < N; n++){
    Shape best; float bestd = 1e30f; int bestc = 0;
    for (int restart = 0; restart < 3 || (bestd >= 0 && restart < 40); restart++){
      Shape s; float sd = 1e30f; int sc_;
      for (int i = 0; i < 400; i++){ Shape r; randshape(&r); int c; float d = score(&r, &c); if (d < sd){ sd = d; s = r; sc_ = c; } }
      for (int age = 0; age < 120; age++){ Shape m = s; mutate(&m); int c; float d = score(&m, &c);
        if (d < sd){ sd = d; s = m; sc_ = c; age = -1; } }
      if (sd < bestd){ bestd = sd; best = s; bestc = sc_; }
    }
    if (bestd >= 0){ fprintf(stderr, "no improving shape at %d\n", n); break; }
    paint(&best, PAL[bestc]);
    printf("%s", TNAME[best.type]); for (int k = 0; k < 6; k++) printf(" %.3f", best.p[k]); printf(" %d\n", bestc);
    fflush(stdout);
  }
  return 0;
}
