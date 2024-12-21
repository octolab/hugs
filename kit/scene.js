// Hugs kit, scenes: a small world drawn with light. A scene is a list of plain solids (a block, a pillar, a ball,
// a tube, a ring, an arch, a gem, an island) set by a script every frame; one fragment shader marches a ray
// through them and shades what it meets: a key light with a soft shadow, the light of the sky, the dark of a corner,
// and the glow of whatever shines. A solid wears its status as a material: what is live is solid, what is being
// built is scaffolding around a ghost, what is a dream is glass. No library, no texture, no request.
// The canvas sits over a still picture of the same scene. The picture stays when WebGL 2 is missing or its context
// is lost; a reader who asked for less motion gets one frame of the last state, drawn once.
(() => {
  const kit = window.hugs;
  if (!kit) return;
  const N = 40; const LIGHTS = 6;
  const FRAGMENT = `#version 300 es
precision highp float;
const int N = ${N};
uniform vec2 uRes; uniform vec3 uEye; uniform mat3 uCam; uniform float uFocal; uniform vec2 uShift;
uniform float uDark; uniform int uCount; uniform vec3 uKey; uniform float uFar;
uniform vec4 uP[N]; uniform vec4 uS[N]; uniform vec4 uM[N]; uniform vec4 uC[N];
uniform int uLights; uniform vec4 uLp[${LIGHTS}]; uniform vec3 uLc[${LIGHTS}];
out vec4 color;
int act[18]; int nAct;

mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float pillar(vec3 p, float R, float h, float r) { vec2 d = vec2(length(p.xz) - R + r, abs(p.y) - h + r); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - r; }
float ball(vec3 p, vec3 r) { float k0 = length(p / r); float k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / max(k1, 1e-4); }
float tube(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - r; }
float frame(vec3 p, vec3 b, float e) {
  p = abs(p) - b; vec3 q = abs(p + e) - e;
  return min(min(length(max(vec3(p.x, q.y, q.z), 0.0)) + min(max(p.x, max(q.y, q.z)), 0.0), length(max(vec3(q.x, p.y, q.z), 0.0)) + min(max(q.x, max(p.y, q.z)), 0.0)), length(max(vec3(q.x, q.y, p.z), 0.0)) + min(max(q.x, max(q.y, p.z)), 0.0));
}
// a part of a ring: sc is the sine and the cosine of half of its angle; it lies flat and opens toward +z
float arc(vec3 p, vec2 sc, float R, float r) { p.x = abs(p.x); float k = (sc.y * p.x > sc.x * p.z) ? dot(p.xz, sc) : length(p.xz); return sqrt(max(dot(p, p) + R * R - 2.0 * R * k, 0.0)) - r; }
// an island: the lower half of a wide ball with a flat top, its edge rounded
float isle(vec3 p, vec3 s, float r) { float d = ball(p, s); float top = p.y; return max(d, top) - r; }

// The distance to one solid. solidOnly: a thing being built shows its scaffolding to the first pass and its body to the glass pass.
float solid(int i, vec3 p, bool body) {
  vec4 P = uP[i]; vec4 S = uS[i]; int shape = int(P.w);
  if (shape == 3) return tube(p, P.xyz, S.xyz, S.w);
  vec3 q = p - P.xyz; float a = uM[i].y; if (a != 0.0) q.xz = turn(a) * q.xz;
  if (shape == 0) return (!body && uM[i].x > 1.5) ? frame(q, S.xyz - S.w, S.w) - S.w * 0.4 : box(q, S.xyz, S.w);
  if (shape == 1) return pillar(q, S.x, S.y, S.w);
  if (shape == 2) return ball(q, S.xyz);
  if (shape == 4) return length(vec2(length(q.xz) - S.x, q.y)) - S.y;
  if (shape == 5) return arc(q, vec2(sin(S.z), cos(S.z)), S.x, S.y);
  if (shape == 6) return length(vec2(length(q.xy) - S.x, q.z)) - S.y;
  if (shape == 7) { vec3 o = abs(q) / S.xyz; return (o.x + o.y + o.z - 1.0) * 0.5774 * min(S.x, min(S.y, S.z)) - S.w; }
  return isle(q, S.xyz, S.w);
}
// which solids a ray can meet: the rest are not asked again along it
void cull(vec3 ro, vec3 rd, float pad) {
  nAct = 0;
  for (int i = 0; i < uCount; i++) {
    if (nAct >= 18) break;
    vec3 c; float r;
    if (int(uP[i].w) == 3) { c = (uP[i].xyz + uS[i].xyz) * 0.5; r = length(uS[i].xyz - uP[i].xyz) * 0.5 + uS[i].w; } else { c = uP[i].xyz; r = length(uS[i].xyz); }
    r += pad + fract(uM[i].z);
    vec3 oc = c - ro; float t = dot(oc, rd); vec3 off = oc - rd * t;
    if (dot(off, off) < r * r && t > -r) act[nAct++] = i;
  }
}
// x: the distance, y: which solid. Glass is not here. A solid may melt into the solids of its own group, the ones
// drawn just before it (uM.z holds the group and, after the point, how soft the joint is); groups never melt together.
vec2 map(vec3 p) {
  float d = 1e5; float id = -1.0; float dg = 1e5; float ig = -1.0; float group = -1.0;
  for (int j = 0; j < nAct; j++) {
    int i = act[j]; if (uM[i].x > 0.5 && uM[i].x < 1.5) continue;
    float di = solid(i, p, false); float g = floor(uM[i].z); float k = uM[i].z - g;
    if (abs(g - group) > 0.5) { if (dg < d) { d = dg; id = ig; } dg = 1e5; group = g; }
    if (k > 0.0 && dg < 1e4) { float h = clamp(0.5 + 0.5 * (dg - di) / k, 0.0, 1.0); if (di < dg) ig = float(i); dg = mix(dg, di, h) - k * h * (1.0 - h); }
    else if (di < dg) { dg = di; ig = float(i); }
  }
  if (dg < d) { d = dg; id = ig; }
  return vec2(d, id);
}
vec2 mapGlass(vec3 p) {
  float d = 1e5; float id = -1.0;
  for (int j = 0; j < nAct; j++) { int i = act[j]; if (uM[i].x < 0.5) continue; float di = solid(i, p, true); if (di < d) { d = di; id = float(i); } }
  return vec2(d, id);
}
vec3 normalAt(vec3 p) { vec2 e = vec2(0.002, -0.002); return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
vec3 normalGlass(vec3 p) { vec2 e = vec2(0.002, -0.002); return normalize(e.xyy * mapGlass(p + e.xyy).x + e.yyx * mapGlass(p + e.yyx).x + e.yxy * mapGlass(p + e.yxy).x + e.xxx * mapGlass(p + e.xxx).x); }
// The shadow of the key light, soft at its edge. Glass throws a shadow too, a lighter one.
float shadow(vec3 ro, vec3 rd) {
  float res = 1.0; float thin = 1.0; float t = 0.05;
  for (int i = 0; i < 26; i++) {
    vec3 p = ro + rd * t; float h = map(p).x; float g = mapGlass(p).x;
    res = min(res, 11.0 * h / t); thin = min(thin, 9.0 * g / t);
    t += clamp(min(h, max(g, 0.05)), 0.04, 0.6); if (res < 0.01 || t > 14.0) break;
  }
  res = clamp(res, 0.0, 1.0); thin = clamp(thin, 0.0, 1.0);
  return res * res * (3.0 - 2.0 * res) * mix(0.62, 1.0, thin * thin * (3.0 - 2.0 * thin));
}
float corner(vec3 p, vec3 n) { float o = 0.0, w = 1.0; for (int i = 1; i <= 5; i++) { float h = 0.09 * float(i); o += (h - map(p + n * h).x) * w; w *= 0.62; } return clamp(1.0 - 1.35 * o, 0.0, 1.0); }
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y - uShift;
  vec3 ro = uEye; vec3 rd = normalize(uCam * vec3(uv, uFocal));
  cull(ro, rd, 0.3);
  float t = 0.0; vec2 hit = vec2(1e5, -1.0); float edge = 1e5; float tEdge = 0.0; bool met = false;
  float px = 2.2 / (uRes.y * uFocal);
  if (nAct > 0) {
    for (int i = 0; i < 80; i++) {
      hit = map(ro + rd * t);
      float cover = hit.x / (t * px + 1e-4); if (cover < edge) { edge = cover; tEdge = t; }
      if (hit.x < 0.0015 * (1.0 + t * 0.08)) { met = true; break; }
      t += hit.x; if (t > uFar) break;
    }
  }
  // the rim of a shape against the page is softened: a ray that passes close is partly covered
  float alpha = met ? 1.0 : 0.0;
  if (!met && edge < 1.0) { met = true; t = tEdge; alpha = 1.0 - edge; hit = map(ro + rd * t); }
  // glass in front of what was met, on the same list of solids
  float tg = 0.0; bool glass = false; vec2 g = vec2(1e5, -1.0);
  float far = met && alpha > 0.99 ? t : uFar;
  for (int i = 0; i < 48; i++) { g = mapGlass(ro + rd * tg); if (g.x < 0.002) { glass = true; break; } tg += g.x; if (tg > far) break; }
  vec3 gn = vec3(0.0); if (glass) gn = normalGlass(ro + rd * tg);

  vec3 sky = mix(vec3(0.74, 0.80, 0.92), vec3(0.30, 0.36, 0.62), uDark);
  vec3 keyTone = mix(vec3(1.0, 0.97, 0.92), vec3(1.0, 0.93, 0.84), uDark);
  vec3 back = normalize(vec3(-uKey.x, 0.3, -uKey.z)); vec3 backTone = mix(vec3(0.78, 0.85, 1.0), vec3(0.5, 0.62, 1.0), uDark);
  vec3 col = vec3(0.0);
  if (met) {
    vec3 p = ro + rd * t; vec3 n = normalAt(p); int i = int(hit.y + 0.5);
    vec3 base = uC[i].rgb; float glow = uC[i].a;
    cull(p + n * 0.02, uKey, 0.35);
    float sh = shadow(p + n * 0.02, uKey); float ao = corner(p, n);
    float diff = max(dot(n, uKey), 0.0);
    float wrap = max(dot(n, uKey) * 0.5 + 0.5, 0.0);
    vec3 light = keyTone * diff * sh * mix(1.4, 1.95, uDark) + sky * (0.42 + 0.38 * n.y) * ao * mix(0.84, 0.5, uDark);
    // a cool light from behind gives the far side of a solid its own edge
    light += backTone * max(dot(n, back), 0.0) * mix(0.26, 0.5, uDark) * ao;
    // light that comes back from the ground, and a little that goes through the clay at the edge of a shadow
    light += keyTone * 0.10 * max(-n.y, 0.0) * ao + keyTone * 0.07 * wrap * ao;
    for (int l = 0; l < uLights; l++) {
      vec3 to = uLp[l].xyz - p; float d2 = dot(to, to); vec3 dir = to * inversesqrt(d2 + 1e-4);
      light += uLc[l] * max(dot(n, dir), 0.0) / (1.0 + d2 * abs(uLp[l].w)) * mix(0.55, 1.0, uDark) * (0.4 + 0.6 * ao);
    }
    float fres = pow(1.0 - max(dot(n, -rd), 0.0), 4.0);
    float spec = pow(max(dot(n, normalize(uKey - rd)), 0.0), 36.0) * sh;
    col = base * light + base * glow * mix(0.9, 1.6, uDark) + spec * 0.16 * keyTone + fres * backTone * 0.3 * ao;
  }
  if (glass) {
    int i = int(g.y + 0.5); vec3 tint = uC[i].rgb; float body = uM[i].w; bool ghost = uM[i].x > 1.5;
    float facing = max(dot(gn, -rd), 0.0); float fres = pow(1.0 - facing, 2.2);
    float spec = pow(max(dot(gn, normalize(uKey - rd)), 0.0), 60.0);
    // what is behind shows through, coloured by the glass; the glass itself has a faint body, a bright rim and a glint
    vec3 through = col * mix(vec3(1.0), tint * 1.1, ghost ? 0.12 : 0.6);
    float top = max(gn.y, 0.0); float lit = max(dot(gn, uKey), 0.0);
    vec3 rim = mix(vec3(0.34, 0.40, 0.52), vec3(0.86, 0.92, 1.0), uDark);
    vec3 own = tint * (0.56 + 0.30 * top + 0.30 * lit + uC[i].a) + rim * fres * 1.1 + keyTone * spec * 1.6;
    float a = clamp((ghost ? 0.04 : 0.46) + top * (ghost ? 0.02 : 0.10) + fres * (ghost ? 0.35 : 0.5) + spec + uC[i].a * 0.5, 0.0, 0.96) * body;
    vec3 sum = own * a + through * alpha * (1.0 - a); float cover = a + alpha * (1.0 - a);
    col = sum / max(cover, 1e-3); alpha = cover;
  }
  // whatever shines has a halo; a halo behind a solid is hidden by it
  vec3 halo = vec3(0.0);
  for (int l = 0; l < uLights; l++) {
    vec3 oc = uLp[l].xyz - ro; float tl = dot(oc, rd); vec3 off = oc - rd * tl; float d2 = dot(off, off);
    float seen = met && alpha > 0.99 ? smoothstep(-0.2, 0.5, t - tl) : 1.0;
    halo += uLc[l] * seen * step(0.0, uLp[l].w) * 0.05 / (0.05 + d2 * 1.6);
  }
  halo *= mix(0.35, 1.0, uDark);
  col = aces(col) + halo * 0.6; col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  float ha = clamp(max(halo.r, max(halo.g, halo.b)) * 0.9, 0.0, 0.6);
  float outA = alpha + (1.0 - alpha) * ha;
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  color = vec4(col * outA, outA);
}`;
  const VERTEX = '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
  const SHAPE = { box: 0, pillar: 1, ball: 2, tube: 3, ring: 4, arc: 5, gate: 6, gem: 7, isle: 8 };
  const calm = kit.calm;
  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const ease = (x) => { const v = clamp(x); return v * v * (3 - 2 * v); };
  const mix = (a, b, t) => a + (b - a) * t;
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  // a colour of the kit, as linear light
  const oklch = (L, C, h) => {
    const a = C * Math.cos((h * Math.PI) / 180); const b = C * Math.sin((h * Math.PI) / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3; const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3; const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => Math.max(0, v));
  };
  const scenes = new Map();

  function mount(host) {
    const define = scenes.get(host.dataset.sc); const canvas = host.querySelector('canvas');
    if (!define || !canvas) return;
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) return;
    const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; } return s; };
    const vertex = shader(gl.VERTEX_SHADER, VERTEX); const fragment = shader(gl.FRAGMENT_SHADER, FRAGMENT);
    if (!vertex || !fragment) return;
    const program = gl.createProgram(); gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const U = Object.fromEntries(['uRes', 'uEye', 'uCam', 'uFocal', 'uShift', 'uDark', 'uCount', 'uKey', 'uFar', 'uP', 'uS', 'uM', 'uC', 'uLights', 'uLp', 'uLc'].map((name) => [name, gl.getUniformLocation(program, name)]));
    const buf = { P: new Float32Array(N * 4), S: new Float32Array(N * 4), M: new Float32Array(N * 4), C: new Float32Array(N * 4), Lp: new Float32Array(LIGHTS * 4), Lc: new Float32Array(LIGHTS * 3) };

    let data = {}; try { data = JSON.parse(host.dataset.scData || '{}'); } catch { /* a scene without data draws its own */ }
    const labels = new Map([...host.querySelectorAll('[data-l]')].map((el) => [el.dataset.l, el]));
    const state = { touched: 0, dark: 1, step: 1, mode: '', scroll: 0, pointer: [0, 0], aim: [0, 0], time: 0, seen: false, lost: false, frame: 0, last: 0, scale: 0, slow: 0, count: 0, lights: 0, still: calm, values: new Map(), moving: false, quiet: 0 };
    // a value that follows its aim: the scene names it, the frame moves it
    const to = (name, aim, rate = 4) => {
      const now = state.values.get(name);
      if (now === undefined || state.still) { state.values.set(name, aim); return aim; }
      const next = now + (aim - now) * (1 - Math.exp(-state.dt * rate));
      const done = Math.abs(aim - next) < 0.0015; if (!done) state.moving = true;
      state.values.set(name, done ? aim : next); return done ? aim : next;
    };
    // the palette of a scene: clay and ink for the theme, a tone of a catalog, and the three materials of a status
    const paint = {
      clay: (tone = 1) => { const v = mix(0.86, 0.80, state.dark) * tone; return { rgb: [v, v * 0.985, v * 0.955], kind: 0 }; },
      ground: (tone = 1) => { const v = Math.min(1, mix(0.56, 0.2, state.dark) * tone); return { rgb: [v, v * 1.01, v * 1.07], kind: 0 }; },
      ink: () => { const v = mix(0.10, 0.92, state.dark); return { rgb: [v, v, v * 1.02], kind: 0 }; },
      hue: (h, glow = 0, c = 0.16) => ({ rgb: oklch(mix(0.66, 0.74, state.dark), c, h), glow, kind: 0 }),
      glass: (h, glow = 0) => ({ rgb: h === undefined ? mix3([0.55, 0.6, 0.72], [0.78, 0.84, 1.0], state.dark) : oklch(mix(0.62, 0.8, state.dark), 0.13, h), glow, kind: 1 }),
      scaffold: (h) => ({ rgb: h === undefined ? (state.dark ? [0.8, 0.82, 0.88] : [0.2, 0.21, 0.25]) : oklch(mix(0.6, 0.78, state.dark), 0.15, h), kind: 2 }),
      // a status as a material
      of: (status, h, glow = 0) => (status === 'dream' ? paint.glass(h) : status === 'building' ? paint.scaffold(h) : h === undefined ? paint.clay() : paint.hue(h, glow)),
    };
    const out = {
      add(shape, p, s, r, material, extra = {}) {
        const i = state.count; if (i >= N) return;
        buf.P.set([p[0], p[1], p[2], SHAPE[shape]], i * 4); buf.S.set([s[0], s[1], s[2], r], i * 4);
        // what is only a dream is glass, and glass gives no light: it may only be a little more present
        const glass = material.kind === 1; const glow = glass ? Math.min(material.glow || 0, 0.3) : material.glow || 0;
        const melt = Math.min(extra.melt || 0, 0.9); if (!melt) state.group += 1;
        buf.M.set([material.kind || 0, extra.turn || 0, state.group + melt, extra.alpha ?? material.alpha ?? 1], i * 4);
        buf.C.set([material.rgb[0], material.rgb[1], material.rgb[2], glow], i * 4);
        state.count += 1;
        if (!glass && glow > 0.25 && extra.light !== false && state.lights < LIGHTS) {
          const c = shape === 'tube' ? [(p[0] + s[0]) / 2, (p[1] + s[1]) / 2, (p[2] + s[2]) / 2] : p; const power = (extra.power ?? 1) * glow;
          buf.Lp.set([c[0], c[1], c[2], extra.reach ?? 0.9], state.lights * 4); buf.Lc.set(material.rgb.map((v) => v * power), state.lights * 3); state.lights += 1;
        }
      },
      box: (p, s, r, m, e) => out.add('box', p, s, r, m, e), pillar: (p, R, h, r, m, e) => out.add('pillar', p, [R, h, R], r, m, e),
      ball: (p, s, m, e) => out.add('ball', p, typeof s === 'number' ? [s, s, s] : s, 0, m, e), tube: (a, b, r, m, e) => out.add('tube', a, b, r, m, e),
      ring: (p, R, r, m, e) => out.add('ring', p, [R, r, R], 0, m, e), arc: (p, R, r, half, m, e) => out.add('arc', p, [R, r, half], 0, m, { ...e, melt: 0 }),
      gate: (p, R, r, m, e) => out.add('gate', p, [R, r, R], 0, m, e), gem: (p, s, r, m, e) => out.add('gem', p, s, r, m, e), isle: (p, s, r, m, e) => out.add('isle', p, s, r, m, e),
      // a light that no solid carries; an unseen one lights the solids and shows no halo of its own
      light(p, rgb, power = 1, reach = 0.9, seen = true) { if (state.lights >= LIGHTS) return; buf.Lp.set([p[0], p[1], p[2], seen ? reach : -reach], state.lights * 4); buf.Lc.set(rgb.map((v) => v * power), state.lights * 3); state.lights += 1; },
    };
    const camera = { target: [0, 0, 0], dist: 20, yaw: 0.6, pitch: 0.5, fov: 24, shift: [0, 0], eye: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, -1], focal: 1 };
    const look = () => {
      const cp = Math.cos(camera.pitch); const dir = [Math.sin(camera.yaw) * cp, Math.sin(camera.pitch), Math.cos(camera.yaw) * cp];
      camera.eye = [camera.target[0] + dir[0] * camera.dist, camera.target[1] + dir[1] * camera.dist, camera.target[2] + dir[2] * camera.dist];
      const f = [-dir[0], -dir[1], -dir[2]]; const rl = Math.hypot(f[2], f[0]) || 1; const r = [-f[2] / rl, 0, f[0] / rl];
      camera.forward = f; camera.right = r; camera.up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      camera.focal = 1 / Math.tan((camera.fov * Math.PI) / 360);
    };
    // where a point of the scene is on the canvas, in CSS pixels
    const project = (p, box) => {
      const v = [p[0] - camera.eye[0], p[1] - camera.eye[1], p[2] - camera.eye[2]];
      const z = v[0] * camera.forward[0] + v[1] * camera.forward[1] + v[2] * camera.forward[2]; if (z <= 0.01) return null;
      const x = ((v[0] * camera.right[0] + v[1] * camera.right[1] + v[2] * camera.right[2]) / z) * camera.focal + camera.shift[0];
      const y = ((v[0] * camera.up[0] + v[1] * camera.up[1] + v[2] * camera.up[2]) / z) * camera.focal + camera.shift[1];
      return [box.width / 2 + (x * box.height) / 2, box.height / 2 - (y * box.height) / 2];
    };
    const tags = []; // labels asked for in this frame
    const coarse = matchMedia('(pointer: coarse)').matches; const sizes = new Map();
    const api = { host, data, state, to, paint, out, camera, ease, mix, mix3, clamp, oklch, wake: () => wake(), label: (name, p, show = 1, opts = {}) => tags.push([name, p, show, opts]) };
    const scene = define(api);

    const read = () => { state.dark = parseFloat(getComputedStyle(canvas).getPropertyValue('--gl-dark')) || 0; wake(); };
    const size = (box) => {
      const most = Math.min(window.devicePixelRatio || 1, 2); if (!state.scale) state.scale = Math.min(most, Math.sqrt((box.width < 520 || coarse ? 0.5e6 : 1.3e6) / Math.max(1, box.width * box.height)));
      const width = Math.max(2, Math.round(box.width * state.scale)); const height = Math.max(2, Math.round(box.height * state.scale));
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; gl.viewport(0, 0, width, height); }
    };
    function draw(now) {
      if (state.lost) return;
      const box = canvas.getBoundingClientRect(); if (box.width < 2 || box.height < 2) return;
      size(box);
      state.dt = state.last ? Math.min(0.05, (now - state.last) / 1000) : 0.016; state.last = now; state.time += state.dt;
      state.moving = false; state.count = 0; state.lights = 0; state.group = 0; tags.length = 0;
      state.pointer[0] = to('px', state.aim[0], 3.5); state.pointer[1] = to('py', state.aim[1], 3.5);
      state.box = box; state.narrow = box.width < 520;
      scene(api); look();
      gl.uniform2f(U.uRes, canvas.width, canvas.height); gl.uniform3fv(U.uEye, camera.eye);
      gl.uniformMatrix3fv(U.uCam, false, [...camera.right, ...camera.up, ...camera.forward]);
      gl.uniform1f(U.uFocal, camera.focal); gl.uniform2fv(U.uShift, camera.shift); gl.uniform1f(U.uDark, state.dark); gl.uniform1i(U.uCount, state.count);
      const key = [-0.6, 0.47, 0.648]; gl.uniform3fv(U.uKey, key); gl.uniform1f(U.uFar, camera.dist * 1.7 + 30);
      gl.uniform4fv(U.uP, buf.P); gl.uniform4fv(U.uS, buf.S); gl.uniform4fv(U.uM, buf.M); gl.uniform4fv(U.uC, buf.C);
      gl.uniform1i(U.uLights, state.lights); gl.uniform4fv(U.uLp, buf.Lp); gl.uniform3fv(U.uLc, buf.Lc);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const shown = new Set(); const placed = [];
      for (const [name, p, show, opts] of tags) {
        const el = labels.get(name); if (!el) continue; shown.add(name);
        const at2 = project(p, box); const visible = show > 0.02 && at2;
        el.style.opacity = visible ? Math.min(1, show).toFixed(3) : '0';
        if (!visible) continue;
        const words = el.textContent; let size = sizes.get(name); if (!size || size[2] !== words) { size = [el.offsetWidth, el.offsetHeight, words]; sizes.set(name, size); }
        const pull = opts.anchor === 'start' ? 0 : opts.anchor === 'end' ? -1 : -0.5; const x = at2[0] + (opts.dx || 0); let y = at2[1] + (opts.dy || 0);
        // a label does not sit on another one: it moves up or down, away from the label that was there first
        const left = x + pull * size[0];
        for (let pass = 0; pass < 2; pass++) for (const other of placed) {
          const room = (size[1] + other.height) / 2 + 5;
          if (left < other.right + 6 && left + size[0] + 6 > other.left && Math.abs(y - other.y) < room) y = y >= other.y ? other.y + room : other.y - room;
        }
        placed.push({ left, right: left + size[0], y, height: size[1] });
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${pull * 100}%, -50%)`;
      }
      labels.forEach((el, name) => { if (!shown.has(name)) el.style.opacity = '0'; });
      if (!host.classList.contains('on')) host.classList.add('on');
    }
    const awake = () => state.seen && !state.lost && !document.hidden;
    // A scene is drawn while it is seen and someone is there. It keeps a steady pace: the time of a frame is taken
    // now and then; when frames take too long the next ones are drawn smaller, and when the smallest canvas is
    // still slow the scene stops moving and is drawn once for every change.
    const loop = (now) => {
      state.tick = (state.tick || 0) + 1; const idle = now - state.touched;
      // a scene left alone comes to rest: nothing is drawn until someone is back
      if (!state.moving && idle > 9000) { state.frame = 0; return; }
      // before that it is drawn every other frame: what is left in it moves slowly
      if (!state.moving && idle > 2500 && state.tick % 2) { state.frame = awake() && !state.still ? requestAnimationFrame(loop) : 0; return; }
      state.drawn = (state.drawn || 0) + 1; const probe = state.drawn < 30 || state.slow > 0 || state.drawn % 24 === 0;
      const began = performance.now(); draw(now);
      if (probe) {
        gl.finish?.(); const took = performance.now() - began;
        state.slow = took > 20 ? state.slow + 1 : Math.max(0, state.slow - 1);
        if (state.slow > 6) { state.slow = 0; if (state.scale > 0.6) state.scale = Math.max(0.6, state.scale * 0.82); else state.still = true; }
      }
      state.frame = awake() && !state.still ? requestAnimationFrame(loop) : 0;
    };
    const wake = () => { state.touched = performance.now(); if (state.still) { if (awake()) { state.last = 0; requestAnimationFrame(draw); } return; } if (!state.frame && awake()) { state.last = 0; state.frame = requestAnimationFrame(loop); } };

    read();
    new MutationObserver(read).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', read);
    new ResizeObserver(() => { state.scale = 0; sizes.clear(); wake(); }).observe(canvas);
    new IntersectionObserver(([entry]) => { state.seen = entry.isIntersecting; if (state.seen) wake(); }, { rootMargin: '120px' }).observe(canvas);
    document.addEventListener('visibilitychange', wake);
    canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); state.lost = true; cancelAnimationFrame(state.frame); state.frame = 0; host.classList.remove('on'); });
    // the step of a story told by scrolling, the way picked on a switch, and how far the block has passed the screen
    const story = host.closest('[data-scenes]'); const steps = story ? story.querySelectorAll('.scenes-steps > li').length : 0;
    state.steps = steps;
    if (story && story.classList.contains('live')) { state.step = Number(story.dataset.step) || 1; story.addEventListener('step', (event) => { state.step = event.detail; wake(); }); } else if (story) state.step = steps;
    const scope = host.closest('[data-tabs-scope]');
    if (scope) { const pick = () => { state.mode = host.closest('[data-mode]')?.dataset.mode || ''; wake(); }; new MutationObserver(pick).observe(host.parentElement, { attributes: true, attributeFilter: ['data-mode'] }); pick(); }
    if (host.dataset.scScroll !== undefined) {
      const track = () => { const box = host.getBoundingClientRect(); const next = clamp((innerHeight - box.top) / (innerHeight + box.height)); if (next !== state.scroll) { state.scroll = next; if (state.seen) wake(); } };
      addEventListener('scroll', track, { passive: true }); addEventListener('resize', track, { passive: true }); track();
    }
    if (!calm && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      addEventListener('pointermove', (event) => {
        if (!state.seen) return; const box = canvas.getBoundingClientRect();
        state.aim = [clamp((event.clientX - box.left - box.width / 2) / (innerWidth / 2), -1, 1), clamp((event.clientY - box.top - box.height / 2) / (innerHeight / 2), -1, 1)]; state.pointed = true; wake();
      }, { passive: true });
    }
    host.scene = api;
  }

  kit.scene = (name, define) => { scenes.set(name, define); document.querySelectorAll(`[data-sc="${name}"]`).forEach((host) => { if (!host.scene) mount(host); }); };
})();
