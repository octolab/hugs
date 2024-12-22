// Hugs kit, relief: a picture that has volume. A picture of the kit comes with a map of its depth; one fragment
// shader walks a ray through that depth, so the near parts of the picture move over the far ones when the reader
// moves the pointer or scrolls, and a light that follows the pointer glints on its round forms. A picture may be
// made of layers (the arms around the stack), and a layer may have a part that flies apart (sparkles, sound).
// The still picture stays in the page: it is what shows without WebGL, and for a reader who asked for less motion.
(() => {
  const kit = window.hugs;
  if (!kit) return;
  const { $$, calm } = kit;
  const hosts = $$('[data-relief]');
  if (!hosts.length || calm || !('IntersectionObserver' in window)) return;

  // What moves in each picture. amp: how far the depth pushes; burst: the point small parts fly from;
  // hug: the layer squeezes (arms) or gives (body) when the stack is hugged; clip: the parts of a layer drawn on top.
  const RIGS = {
    install: { amp: 0.085, layers: [{ src: 'install' }] },
    brew: { amp: 0.07, layers: [{ src: 'brew', burst: [0.502, 0.33], beat: 2.6 }] },
    go: { amp: 0.075, layers: [{ src: 'go' }] },
    skills: { amp: 0.085, layers: [{ src: 'skills' }] },
    changelog: { amp: 0.08, layers: [{ src: 'changelog', burst: [0.62, 0.43], beat: 1.7 }] },
    door: { amp: 0.085, layers: [{ src: 'door' }] },
    logo: {
      amp: 0.075, hug: true,
      layers: [
        { src: 'logo-arms', hug: 'arms', lift: 0.7 },
        { src: 'logo-cushions', hug: 'body' },
        { src: 'logo-arms', hug: 'arms', lift: 0.7, clip: [[0.1, 0.5, 0.42, 0.8], [0.58, 0.5, 0.9, 0.8]] },
      ],
    },
  };

  const STEPS = 26;
  const VERTEX = 'attribute vec2 aAt; varying vec2 vUv; void main() { vUv = vec2(aAt.x * 0.5 + 0.5, 0.5 - aAt.y * 0.5); gl_Position = vec4(aAt, 0.0, 1.0); }';
  const FRAGMENT = `precision highp float;
varying vec2 vUv;
uniform sampler2D uColor, uDepth;
uniform mat3 uXf; uniform vec2 uTilt; uniform float uAmp, uPivot, uLift;
uniform vec3 uLight; uniform vec4 uBurst; uniform float uBurstOn;
uniform vec4 uClipA, uClipB; uniform float uClipOn;
uniform float uGloss, uTexel, uDark;
const vec3 BAKED = vec3(-0.42, 0.52, 0.74);

float inside(vec2 uv) { vec2 s = step(vec2(0.0), uv) * step(uv, vec2(1.0)); return s.x * s.y; }
// the texel a point of the layer reads: a moving part is read from where it was before it flew out
vec2 source(vec2 uv, out float fade) {
  fade = 1.0;
  if (uBurstOn < 0.5) return uv;
  vec2 from = uBurst.xy + (uv - uBurst.xy) / uBurst.z;
  if (inside(from) > 0.5 && texture2D(uDepth, from).a < 0.7) { fade = uBurst.w; return from; }
  if (texture2D(uDepth, uv).a < 0.7) { fade = 0.0; }
  return uv;
}
// the depth map holds two heights: red is the one the picture is shifted by, and it goes on a little beyond the outline,
// so that an outline is never a cliff; green is the one the light reads, and it fades at the outline
vec2 heights(vec2 uv) { float fade; vec2 at = source(uv, fade); return texture2D(uDepth, at).rg * step(0.001, fade) * inside(at); }
float height(vec2 uv) { return heights(uv).r; }
float lit(vec2 uv) { return heights(uv).g; }
float box(vec2 uv, vec4 r) { vec2 a = smoothstep(r.xy - 0.012, r.xy + 0.012, uv); vec2 b = 1.0 - smoothstep(r.zw - 0.012, r.zw + 0.012, uv); return a.x * a.y * b.x * b.y; }

void main() {
  vec2 base = (uXf * vec3(vUv, 1.0)).xy;
  vec2 shift = uTilt * uAmp;
  float h = 1.0; vec2 p = base + shift * (1.0 - uPivot + uLift); float d = height(p);
  float ph = h; vec2 pp = p; float pd = d; float stepH = 1.0 / float(${STEPS});
  for (int i = 0; i < ${STEPS}; i++) {
    if (d >= h) break;
    ph = h; pp = p; pd = d;
    h -= stepH; p -= shift * stepH; d = height(p);
  }
  float above = ph - pd; float under = d - h;
  p = mix(pp, p, clamp(above / max(above + under, 1e-4), 0.0, 1.0));
  float fade; vec2 at = source(p, fade);
  vec4 color = texture2D(uColor, at) * fade * inside(at);
  if (uClipOn > 0.5) color *= max(box(at, uClipA), box(at, uClipB));
  if (color.a < 0.004) { gl_FragColor = vec4(0.0); return; }
  float e = uTexel * 2.5;
  float hx = lit(p + vec2(e, 0.0)) - lit(p - vec2(e, 0.0));
  float hy = lit(p + vec2(0.0, e)) - lit(p - vec2(0.0, e));
  vec3 n = normalize(vec3(-hx * 2.6, hy * 2.6, 1.0));
  vec3 baked = normalize(BAKED);
  float relit = clamp(dot(n, uLight) - dot(n, baked), -1.0, 1.0);
  float glint = pow(max(dot(n, normalize(uLight + vec3(0.0, 0.0, 1.0))), 0.0), 64.0);
  vec3 rgb = color.rgb * (1.0 + 0.22 * relit) + vec3(1.0, 0.98, 0.94) * glint * uGloss * color.a;
  // on a dark page a thin light of the picture's own colour holds its edge
  rgb += color.rgb * pow(1.0 - n.z, 2.0) * 0.4 * uDark;
  gl_FragColor = vec4(min(rgb, vec3(color.a)), color.a);
}`;

  const stage = document.createElement('canvas'); stage.width = 64; stage.height = 64;
  const gl = stage.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return;
  const shader = (type, text) => { const made = gl.createShader(type); gl.shaderSource(made, text); gl.compileShader(made); return gl.getShaderParameter(made, gl.COMPILE_STATUS) ? made : null; };
  const vertex = shader(gl.VERTEX_SHADER, VERTEX); const fragment = shader(gl.FRAGMENT_SHADER, FRAGMENT);
  if (!vertex || !fragment) return;
  const program = gl.createProgram(); gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const at = gl.getAttribLocation(program, 'aAt');
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
  const U = {}; for (const name of ['uColor', 'uDepth', 'uXf', 'uTilt', 'uAmp', 'uPivot', 'uLift', 'uLight', 'uBurst', 'uBurstOn', 'uClipA', 'uClipB', 'uClipOn', 'uGloss', 'uTexel', 'uDark']) U[name] = gl.getUniformLocation(program, name);
  gl.uniform1i(U.uColor, 0); gl.uniform1i(U.uDepth, 1);
  let lost = false;
  stage.addEventListener('webglcontextlost', (event) => { event.preventDefault(); lost = true; scenes.forEach((scene) => scene.host.classList.remove('live')); });

  const textures = new Map();
  const texture = (url, premultiply) => {
    if (!textures.has(url)) textures.set(url, new Promise((resolve, reject) => {
      const image = new Image(); image.decoding = 'async';
      image.onload = () => {
        const made = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, made);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        resolve({ made, size: image.naturalWidth });
      };
      image.onerror = reject; image.src = url;
    }));
    return textures.get(url);
  };

  const pointer = { x: innerWidth / 2, y: innerHeight * 0.4, seen: false };
  addEventListener('pointermove', (event) => { if (event.pointerType === 'touch') return; pointer.x = event.clientX; pointer.y = event.clientY; pointer.seen = true; }, { passive: true });
  const dark = () => { const set = document.documentElement.dataset.theme; return set ? set === 'dark' : !matchMedia('(prefers-color-scheme: light)').matches; };

  const scenes = hosts.map((host, index) => {
    const rig = RIGS[host.dataset.relief]; const still = host.querySelector('img');
    if (!rig || !still) return null;
    const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); host.append(canvas);
    const scene = { host, rig, canvas, ctx: canvas.getContext('2d'), layers: null, on: false, phase: index * 1.7, tilt: [0, 0], hug: 0, press: 0, pressV: 0, hover: 0, born: 0 };
    const base = still.currentSrc || still.src; const folder = base.slice(0, base.lastIndexOf('/') + 1);
    scene.load = () => {
      if (scene.loading) return; scene.loading = true;
      Promise.all(rig.layers.map((layer) => Promise.all([texture(`${folder}${layer.src}.webp`, true), texture(`${folder}${layer.src}.depth.webp`, false)])))
        .then((loaded) => { scene.layers = loaded; }).catch(() => { scene.layers = null; });
    };
    const target = host.closest('a, button, .card') || host;
    target.addEventListener('pointerenter', () => { scene.over = true; });
    target.addEventListener('pointerleave', () => { scene.over = false; });
    target.addEventListener('pointerdown', () => { scene.pressV -= 2.2; });
    return scene;
  }).filter(Boolean);
  if (!scenes.length) return;

  const watch = new IntersectionObserver((entries) => entries.forEach((entry) => {
    const scene = scenes.find((one) => one.host === entry.target); if (!scene) return;
    scene.on = entry.isIntersecting; if (scene.on) { scene.load(); wake(); }
  }), { rootMargin: '120px 0px' });
  scenes.forEach((scene) => watch.observe(scene.host));

  // the output point of a layer -> the point of its picture: the inverse of a scale about a pivot
  const scaled = (sx, sy, cx, cy) => [1 / sx, 0, 0, 0, 1 / sy, 0, cx - cx / sx, cy - cy / sy, 1];
  const ease = (value) => value * value * (3 - 2 * value);

  let running = false; let last = 0;
  const frame = (now) => {
    running = false;
    if (lost || document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; const time = now / 1000; const isDark = dark();
    let busy = false;
    for (const scene of scenes) {
      if (!scene.on || !scene.layers) { if (scene.on) busy = true; continue; }
      busy = true;
      const box = scene.host.getBoundingClientRect(); if (box.width < 8) continue;
      const ratio = Math.min(2, devicePixelRatio || 1); const size = Math.min(1024, Math.round(box.width * ratio));
      if (scene.canvas.width !== size) { scene.canvas.width = size; scene.canvas.height = size; }
      if (stage.width < size || stage.height < size) { stage.width = size; stage.height = size; }
      // where the reader looks from: the pointer, the place on the screen, and a slow sway
      const cx = box.left + box.width / 2; const cy = box.top + box.height / 2; const reach = Math.max(box.width * 1.3, 460);
      let tx = Math.sin(time * 0.55 + scene.phase) * 0.14; let ty = Math.cos(time * 0.43 + scene.phase) * 0.1 + (cy / innerHeight - 0.5) * 0.5;
      if (pointer.seen) { tx += Math.max(-1, Math.min(1, (pointer.x - cx) / reach)) * 0.85; ty += Math.max(-1, Math.min(1, (pointer.y - cy) / reach)) * 0.7; }
      const follow = 1 - Math.exp(-dt * 6);
      scene.tilt[0] += (tx - scene.tilt[0]) * follow; scene.tilt[1] += (ty - scene.tilt[1]) * follow;
      scene.hover += ((scene.over ? 1 : 0) - scene.hover) * (1 - Math.exp(-dt * 9));
      // a press is a spring: the picture gives and comes back
      scene.pressV += (-scene.press * 190 - scene.pressV * 11) * dt; scene.press += scene.pressV * dt;
      // the hug: now and then, and while the pointer is over it
      const beat = (time + scene.phase) % 5.2; const pulse = beat < 0.45 ? ease(beat / 0.45) : beat < 1.25 ? 1 : beat < 1.9 ? 1 - ease((beat - 1.25) / 0.65) : 0;
      scene.hug += (Math.max(pulse, scene.over ? 1 : 0) - scene.hug) * (1 - Math.exp(-dt * 10));

      gl.viewport(0, stage.height - size, size, size); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, stage.height - size, size, size); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST);
      const light = [-0.42 + scene.tilt[0] * 1.5, 0.52 - scene.tilt[1] * 1.5, 0.74]; const length = Math.hypot(...light);
      gl.uniform3f(U.uLight, light[0] / length, light[1] / length, light[2] / length);
      gl.uniform2f(U.uTilt, -scene.tilt[0], -scene.tilt[1]); gl.uniform1f(U.uAmp, scene.rig.amp); gl.uniform1f(U.uPivot, 0.55);
      gl.uniform1f(U.uGloss, 0.5 + scene.hover * 0.25); gl.uniform1f(U.uDark, isDark ? 1 : 0);
      scene.rig.layers.forEach((layer, at) => {
        const [color, depth] = scene.layers[at];
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, color.made); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depth.made);
        gl.uniform1f(U.uTexel, 1 / depth.size); gl.uniform1f(U.uLift, (layer.lift || 0) * 0.35);
        const squash = scene.press; const q = scene.hug;
        let xf = scaled(1 + squash * 0.05, 1 - squash * 0.06, 0.5, 0.92);
        if (layer.hug === 'arms') xf = scaled((1 - 0.075 * q) * (1 + squash * 0.05), 1 - squash * 0.06, 0.5, 0.6);
        if (layer.hug === 'body') xf = scaled((1 - 0.04 * q) * (1 + squash * 0.05), (1 + 0.035 * q) * (1 - squash * 0.06), 0.5, 0.9);
        gl.uniformMatrix3fv(U.uXf, false, xf);
        if (layer.burst) {
          const cycle = ((time + scene.phase) / layer.beat) % 1; const out = 0.9 + 0.3 * cycle + scene.hover * 0.06;
          const shown = Math.min(1, cycle / 0.14) * (1 - Math.max(0, (cycle - 0.62) / 0.38));
          gl.uniform4f(U.uBurst, layer.burst[0], layer.burst[1], out, shown); gl.uniform1f(U.uBurstOn, 1);
        } else gl.uniform1f(U.uBurstOn, 0);
        if (layer.clip) { gl.uniform4fv(U.uClipA, layer.clip[0]); gl.uniform4fv(U.uClipB, layer.clip[1]); gl.uniform1f(U.uClipOn, 1); } else gl.uniform1f(U.uClipOn, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      });
      scene.ctx.clearRect(0, 0, size, size); scene.ctx.drawImage(stage, 0, 0, size, size, 0, 0, size, size);
      // the whole picture leans as a body does, floats, and drops a shadow that follows it
      const float = Math.sin(time * 0.9 + scene.phase) * 0.5 + 0.5;
      scene.canvas.style.transform = `translateY(${(-float * 2.4 - scene.hover * 1.5).toFixed(2)}%) rotateY(${(scene.tilt[0] * 13).toFixed(2)}deg) rotateX(${(-scene.tilt[1] * 11).toFixed(2)}deg) scale(${(1 + scene.hover * 0.045).toFixed(4)})`;
      scene.host.style.setProperty('--shade-x', `${(-scene.tilt[0] * 9).toFixed(2)}%`); scene.host.style.setProperty('--shade', (1 - float * 0.16 - scene.hover * 0.1).toFixed(3));
      if (!scene.born) { scene.born = now; scene.host.classList.add('live'); }
    }
    if (busy) wake();
  };
  const wake = () => { if (!running && !lost) { running = true; requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  wake();
})();
