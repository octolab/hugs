#!/usr/bin/env node
// Makes the files of the kit from what gen.mjs wrote: gen/<name>.png becomes <name>.webp, and with gen/<name>.depth.png
// also <name>.depth.webp. A job of prompts.json with "icon" gets a 64x64 icon, and one with "burst" has its small
// parts, the ones apart from its body, marked as moving. It needs ffmpeg and cwebp.
//
//   node kit/art/make/assets.mjs [--out <folder>] [<name> …]
//
// Without names it makes every picture that gen/ holds. The folder is kit/art unless --out names another.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('./', import.meta.url));
const args = process.argv.slice(2);
const at = args.indexOf('--out');
const out = at < 0 ? join(here, '..') : args[at + 1];
if (!out) throw new Error('--out takes a folder');
const only = at < 0 ? args : [...args.slice(0, at), ...args.slice(at + 2)];
const { images } = JSON.parse(readFileSync(`${here}prompts.json`, 'utf8'));
const pictures = images.filter((job) => !job.name.endsWith('.depth'));
const unknown = only.filter((name) => !pictures.some((job) => job.name === name));
if (unknown.length) throw new Error(`prompts.json has no picture ${unknown.join(', ')}`);
const missing = only.filter((name) => !existsSync(`${here}gen/${name}.png`));
if (missing.length) throw new Error(`gen/ has no ${missing.join(', ')}: run gen.mjs first`);
const JOBS = pictures.filter((job) => (only.length ? only.includes(job.name) : existsSync(`${here}gen/${job.name}.png`)))
  .map((job) => ({ ...job, depth: existsSync(`${here}gen/${job.name}.depth.png`) }));
if (!JOBS.length) throw new Error('gen/ holds no picture: run gen.mjs first');
const N = 256; const SIZE = 720;
const work = mkdtempSync(join(tmpdir(), 'kit-art-'));
const raw = (file, format, channels) => new Uint8Array(execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${N}:${N}:flags=area`, '-f', 'rawvideo', '-pix_fmt', format, '-'], { maxBuffer: N * N * channels + 1024 }));
const blur = (field, radius, passes = 3) => {
  let a = Float32Array.from(field); let b = new Float32Array(a.length);
  for (let pass = 0; pass < passes; pass += 1) {
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) {
        let sum = 0; let count = 0;
        for (let k = -radius; k <= radius; k += 1) { const xx = x + dx * k; const yy = y + dy * k; if (xx >= 0 && xx < N && yy >= 0 && yy < N) { sum += a[yy * N + xx]; count += 1; } }
        b[y * N + x] = sum / count;
      }
      [a, b] = [b, a];
    }
  }
  return a;
};
// the connected parts of what is drawn, largest first
const parts = (solid) => {
  const label = new Int32Array(N * N); const found = [];
  for (let start = 0; start < N * N; start += 1) {
    if (!solid[start] || label[start]) continue;
    const id = found.length + 1; const stack = [start]; label[start] = id; let area = 0; let x0 = N; let y0 = N; let x1 = 0; let y1 = 0;
    while (stack.length) {
      const at = stack.pop(); const x = at % N; const y = (at - x) / N; area += 1; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx; const yy = y + dy; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const to = yy * N + xx; if (solid[to] && !label[to]) { label[to] = id; stack.push(to); } }
    }
    found.push({ id, area, box: [x0 / N, y0 / N, (x1 + 1) / N, (y1 + 1) / N].map((value) => Number(value.toFixed(3))) });
  }
  return { label, found: found.sort((a, b) => b.area - a.area) };
};

for (const job of JOBS) {
  const picture = `${here}gen/${job.name}.png`;
  execFileSync('cwebp', ['-quiet', '-q', '84', '-alpha_q', '92', '-resize', String(SIZE), String(SIZE), picture, '-o', join(out, `${job.name}.webp`)]);
  const lines = [`${job.name}: ${Math.round(statSync(join(out, `${job.name}.webp`)).size / 1024)} KB`];
  if (job.icon) {
    const icon = join(out, `${job.icon === true ? job.name : job.icon}.icon.png`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', picture, '-vf', 'scale=64:64:flags=lanczos', icon]);
    lines.push(`icon ${Math.round(statSync(icon).size / 1024)} KB`);
  }
  if (job.depth) {
    const rgba = raw(picture, 'rgba', 4); const grey = raw(`${here}gen/${job.name}.depth.png`, 'gray', 1);
    const alpha = new Float32Array(N * N); const solid = new Uint8Array(N * N); const deep = new Float32Array(N * N);
    let both = 0; let either = 0;
    for (let i = 0; i < N * N; i += 1) {
      alpha[i] = rgba[i * 4 + 3] / 255; solid[i] = alpha[i] > 0.3 ? 1 : 0; deep[i] = grey[i] / 255;
      const drawn = deep[i] > 0.08; if (solid[i] && drawn) both += 1; if (solid[i] || drawn) either += 1;
    }
    lines.push(`depth meets the picture at ${(both / either * 100).toFixed(1)}%`);
    // the depth of the picture only, smoothed without letting the empty space pull the edge down
    const weight = blur(solid, 2); const smooth = blur(deep.map((value, i) => value * solid[i]), 2); const edge = blur(alpha, 1, 2);
    let low = 1; let high = 0;
    const depth = smooth.map((value, i) => { const at = weight[i] > 0.02 ? value / weight[i] : 0; if (solid[i]) { low = Math.min(low, at); high = Math.max(high, at); } return at; });
    const { label, found } = parts(solid); const body = found[0]?.id; const small = found.slice(1).filter((part) => part.area > N * N * 0.0006);
    const moving = new Uint8Array(N * N);
    if (job.burst) for (let i = 0; i < N * N; i += 1) if (label[i] && label[i] !== body) moving[i] = 1;
    // from 0.12 to 1 inside the picture
    const level = (i) => 0.12 + 0.88 * (depth[i] - low) / Math.max(high - low, 1e-3);
    // the height is carried out beyond the outline: it holds for HOLD texels and then falls to nothing over FALL more.
    // An outline is then never a cliff, and the shader has no wall to stretch the last pixels of the picture over.
    const HOLD = 2; const FALL = 12;
    let near = new Float32Array(N * N); let far = new Int16Array(N * N).fill(-1); let owner = Uint8Array.from(moving);
    for (let i = 0; i < N * N; i += 1) if (solid[i]) { near[i] = level(i); far[i] = 0; }
    for (let pass = 1; pass <= HOLD + FALL; pass += 1) {
      const nextNear = Float32Array.from(near); const nextFar = Int16Array.from(far); const nextOwner = Uint8Array.from(owner);
      for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) {
        const i = y * N + x; if (far[i] >= 0) continue;
        let sum = 0; let weightSum = 0; let best = 0; let mine = 0;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx; const yy = y + dy; if ((!dx && !dy) || xx < 0 || yy < 0 || xx >= N || yy >= N) continue;
          const j = yy * N + xx; if (far[j] < 0) continue;
          const w = dx && dy ? 0.7 : 1; sum += near[j] * w; weightSum += w; if (w > best) { best = w; mine = owner[j]; }
        }
        if (weightSum) { nextNear[i] = sum / weightSum; nextFar[i] = pass; nextOwner[i] = mine; }
      }
      near = nextNear; far = nextFar; owner = nextOwner;
    }
    const ramp = (steps) => { if (steps < 0) return 0; if (steps <= HOLD) return 1; const t = Math.min(1, (steps - HOLD) / FALL); return 1 - t * t * (3 - 2 * t); };
    const lifted = blur(near.map((value, i) => value * ramp(far[i])), 1, 1);
    const pixels = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i += 1) {
      // red: the height the picture is shifted by; green and blue: the height the light reads, which fades at the outline
      const lit = Math.round(255 * Math.min(1, edge[i] * 1.6) * level(i));
      pixels[i * 4] = Math.round(255 * Math.min(1, solid[i] ? Math.max(lifted[i], level(i) * 0.98) : lifted[i]));
      pixels[i * 4 + 1] = lit; pixels[i * 4 + 2] = lit; pixels[i * 4 + 3] = job.burst && owner[i] && far[i] >= 0 ? 96 : 255;
    }
    const png = join(work, `${job.name}.png`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${N}x${N}`, '-i', '-', png], { input: pixels });
    execFileSync('cwebp', ['-quiet', '-lossless', '-z', '9', '-exact', png, '-o', join(out, `${job.name}.depth.webp`)]);
    lines.push(`depth ${Math.round(statSync(join(out, `${job.name}.depth.webp`)).size / 1024)} KB`, `parts ${JSON.stringify([found[0], ...small].filter(Boolean).map((part) => part.box))}`);
  }
  console.log(lines.join(' · '));
}
rmSync(work, { recursive: true, force: true });
