#!/usr/bin/env node
// Asks the OpenAI Images API for the named jobs of prompts.json and writes what it returns to gen/<name>.png.
// A job with "ref" is an edit of those pictures; a path in "ref" is read from this folder. gen/ is not kept in git.
//
//   OPENAI_API_KEY=… node kit/art/make/gen.mjs <name> [<name> …]
//
// Every picture is paid for, so there is no way to ask for all of them at once.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const key = process.env.OPENAI_API_KEY;
if (!key) throw new Error('OPENAI_API_KEY is not set');
const here = fileURLToPath(new URL('./', import.meta.url));
const { style, images } = JSON.parse(readFileSync(`${here}prompts.json`, 'utf8'));
const only = process.argv.slice(2);
if (only.length === 0) throw new Error('name the jobs to run: every picture is paid for');
const unknown = only.filter((name) => !images.some((job) => job.name === name));
if (unknown.length) throw new Error(`prompts.json has no job ${unknown.join(', ')}`);
const TYPES = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
mkdirSync(`${here}gen`, { recursive: true });

const results = await Promise.all(images.filter((job) => only.includes(job.name)).map(async (job) => {
  const started = Date.now();
  const fields = { model: 'gpt-image-2.6-sunburst', prompt: `${job.prompt} ${style[job.style || 'glossy']}`, size: '1024x1024', quality: 'high', background: job.background ?? 'transparent', output_format: 'png', n: 1 };
  try {
    let response;
    if (job.ref) {
      const form = new FormData();
      for (const [name, value] of Object.entries(fields)) form.append(name, String(value));
      for (const ref of [].concat(job.ref)) form.append('image[]', new Blob([readFileSync(`${here}${ref}`)], { type: TYPES[extname(ref)] || 'image/png' }), ref.split('/').pop());
      response = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form });
    } else {
      response = await fetch('https://api.openai.com/v1/images/generations', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(fields) });
    }
    const answer = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(answer.error ?? answer).slice(0, 400));
    writeFileSync(`${here}gen/${job.name}.png`, Buffer.from(answer.data[0].b64_json, 'base64'));
    console.log(`ok ${job.name} ${Math.round((Date.now() - started) / 1000)}s`);
    return true;
  } catch (error) {
    console.error(`failed ${job.name}: ${error.message}`);
    return false;
  }
}));
if (results.includes(false)) process.exitCode = 1;
