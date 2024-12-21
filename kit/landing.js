// The landing: the mark of the hero, the scene of a release, the door that lights up the same block in the machine record,
// and release dates said the way a person says them. All of it replays what the page already holds.
(() => {
  const kit = window.hugs;
  if (!kit) return;
  const { $, $$, calm, type } = kit;

  // The hug of the hero, drawn with light: two hands hold one release, and the release is the five catalogs in one block.
  // The hands come together when the page opens, open again to a pointer that comes near, and let go as the page scrolls on.
  kit.scene?.('hug', ({ data, state, to, paint, out, camera, ease, mix, clamp, oklch }) => {
    const hues = data.hues || []; const began = performance.now();
    const lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
    // a hand is a mitten: two limbs side by side make the flat of the palm, a third is the thumb, and a darker band is the cuff;
    // held and open are its two poses, written for the right hand and mirrored for the left
    const POSE = {
      held: { wrist: [1.62, 0.56, 0.45], tip: [1.36, 2.12, 0.12], from: [1.5, 0.86, 0.62], thumb: [0.62, 1.08, 0.5], flat: 0.5 },
      open: { wrist: [2.15, 0.66, 0.6], tip: [3.02, 2.26, 0.5], from: [2.02, 1.12, 0.8], thumb: [1.36, 1.7, 0.92], flat: 0.22 },
    };
    return () => {
      const time = state.time; const narrow = state.narrow ? 1.12 : 1;
      // how near the pointer is, and how far the hero has gone up the screen
      const near = 1 - clamp(Math.hypot(state.pointer[0] * 1.5, state.pointer[1] * 1.2)); const gone = clamp((state.scroll - 0.62) / 0.3);
      const born = state.still ? 1 : clamp((performance.now() - began - 500) / 900);
      const hold = to('hold', clamp(ease(born) - 0.55 * ease(near) * (state.pointed ? 1 : 0) - 0.9 * gone), 3.2); const grip = ease(hold);
      camera.target = [0, 1.12, 0]; camera.dist = 17 * narrow; camera.fov = 24;
      camera.yaw = 0.3 + state.pointer[0] * 0.3; camera.pitch = 0.27 - state.pointer[1] * 0.12;
      // a plate under it all: it is there to take the shadows and the colour of the release
      out.pillar([0, -0.78, 0.15], 2.4, 0.13, 0.08, paint.ground());
      // the release: five slabs, one for each catalog; it rises a little as the hands let go
      const lift = 2.05 + 0.04 * Math.sin(time * 1.1) + 0.42 * (1 - grip); const spin = 0.42 + 0.2 * Math.sin(time * 0.35) + state.pointer[0] * 0.5 + (1 - grip) * 0.9;
      hues.forEach((hue, index) => {
        const y = lift + ((hues.length - 1) / 2 - index) * (0.3 + 0.1 * (1 - grip));
        out.box([0, y, 0], [0.72, 0.13, 0.72], 0.075, paint.hue(hue, 0.1 + 0.12 * (1 - grip)), { turn: spin, power: 5, reach: 0.5, light: index === 0 || index === 3 });
      });
      // the two hands
      [1, -1].forEach((side) => {
        const bob = 0.04 * Math.sin(time * 1.3 + side);
        const at = (name) => { const p = lerp(POSE.open[name], POSE.held[name], grip); return [p[0] * side, p[1] + bob, p[2]]; };
        const flat = mix(POSE.open.flat, POSE.held.flat, grip); const across = [Math.cos(flat) * 0.27 * side, 0, -Math.sin(flat) * 0.27];
        const move = (p, k) => [p[0] + across[0] * k, p[1], p[2] + across[2] * k];
        const wrist = at('wrist'); const tip = at('tip'); const clay = paint.clay(1.1);
        out.tube(move(wrist, 1), move(tip, 0.82), 0.36, clay);
        out.tube(move(wrist, -1), move(tip, -0.82), 0.36, clay, { melt: 0.26 });
        out.tube(at('from'), at('thumb'), 0.25, clay, { melt: 0.24 });
        const arm = [wrist[0] - tip[0], wrist[1] - tip[1], wrist[2] - tip[2]]; const length = Math.hypot(...arm);
        const down = (p, k) => [p[0] + (arm[0] / length) * k, p[1] + (arm[1] / length) * k, p[2] + (arm[2] / length) * k];
        const cuff = paint.clay(0.6);
        out.tube(down(move(wrist, 0.92), 0.36), down(move(wrist, 0.92), 0.66), 0.4, cuff);
        out.tube(down(move(wrist, -0.92), 0.36), down(move(wrist, -0.92), 0.66), 0.4, cuff, { melt: 0.2 });
      });
      // the light of the release on the palms, and two rims of colour behind the hands
      out.light([0, lift - 0.2, 1.6], [1.0, 0.84, 0.64], 0.8 * grip, 0.8, false);
      out.light([-3.0, 2.4, -2.2], oklch(0.8, 0.2, hues[0] ?? 155), 3.4, 1.2, false);
      out.light([3.0, 2.0, -2.2], oklch(0.74, 0.2, hues[3] ?? 300), 3.6, 1.2, false);
    };
  });

  // The scene of a release: the tag is typed the first time its line comes to the middle of the screen.
  const stage = $('[data-stage]'); const scenes = stage?.closest('[data-scenes]');
  if (stage && scenes && !calm) {
    const term = $('.term-body', stage); let typed = false;
    const play = () => { if (typed || !term) return; typed = true; type(term); };
    setTimeout(() => kit.seen?.([stage], play), 0);
  }

  // The door of the section, drawn with light. The catalogs stand behind it and the three readers in front of it.
  // It opens as the section comes up the screen, its leaf follows the pointer, and its light falls on the card below.
  // The product picked below decides which catalogs stand tall; the channel picked on the card shines through the door.
  kit.scene?.('door', ({ host, data, state, to, paint, out, camera, ease, mix, clamp, label, wake }) => {
    const hubs = data.hubs || []; const section = host.closest('section'); const show = section && $('.lp-show', section);
    let product = data.first; let channel = ''; let lit = -1;
    const flag = $('[data-l="product"]', host);
    const name = () => { const it = data.products?.[product]; if (flag && it) flag.textContent = it.version ? `${it.title} ${it.version}` : it.title; };
    const picked = () => { const card = show && $(`.lp-product[data-panel="${product}"] .door-tabs [aria-selected="true"]`, show); channel = card?.dataset.tab || ''; };
    show?.addEventListener('tab', (event) => {
      if (event.target === show) { product = event.detail; name(); picked(); } else if (event.target.classList?.contains('door-card')) channel = event.detail;
      wake();
    });
    name(); picked();
    const doorAt = [0.6, 0, 1.0]; const W = 0.86; const H = 1.3;
    const seat = (index) => { const a = (index - (hubs.length - 1) / 2) * 0.6 - 0.08; return [doorAt[0] + Math.sin(a) * 4.0, 0, doorAt[2] - Math.cos(a) * 4.0 + 1.0]; };
    return () => {
      const time = state.time; const narrow = state.narrow ? 1.25 : 1; const holds = data.products?.[product]?.holds || [];
      // how far the door is open: the section coming up the screen opens it, the pointer swings the leaf
      const come = ease(clamp((state.scroll - 0.16) / 0.34)); const open = to('open', 0.12 + 1.25 * come + state.pointer[0] * 0.28, 5);
      const glow = clamp((open - 0.1) / 1.2);
      if (section && Math.abs(glow - lit) > 0.01) { lit = glow; section.style.setProperty('--door', glow.toFixed(2)); }
      camera.target = [0.5, 0.85, 0.2]; camera.dist = 21.5 * narrow; camera.fov = 24;
      camera.yaw = 0.62 - 0.34 * come + state.pointer[0] * 0.2; camera.pitch = 0.34 + 0.08 * come - state.pointer[1] * 0.07;
      out.isle([0.5, -0.1, 0.1], [6.3, 2.2, 4.3], 0.1, paint.ground());
      // the catalogs, in an arc behind the door: tall where the product is held, a mark on the ground where it is not
      hubs.forEach((item, index) => {
        const at = seat(index); const held = holds.includes(item.hub); const on = channel === item.hub;
        const rise = ease(to(`h-${item.hub}`, held ? 1 : 0, 3.2 - index * 0.25)); const h = 0.14 + 0.98 * rise; const shine = to(`g-${item.hub}`, on ? 1 : 0, 4);
        out.box([at[0], h, at[2]], [0.42, h, 0.42], 0.065, paint.hue(item.hue, 0.16 * rise + 0.55 * shine + 0.04 * rise * Math.sin(time * 1.7 + index), mix(0.05, 0.16, rise)), { power: 5, reach: 0.6 });
        label(`hub-${item.hub}`, [at[0], 2 * h + 0.46, at[2]], state.narrow ? 0 : 0.45 + 0.55 * rise);
        // the wire from a catalog to the door; the picked one carries the light
        const wire = ease(to(`w-${item.hub}`, held ? 1 : 0, 2.4));
        if (wire > 0.01) { const from = [at[0], 0.04, at[2] + 0.5]; const end = [doorAt[0] + (index - (hubs.length - 1) / 2) * 0.22, 0.04, doorAt[2] - 0.25]; out.tube(from, from.map((v, i) => mix(v, end[i], wire)), 0.04 + 0.02 * shine, paint.hue(item.hue, 0.5 + 1.1 * shine), { light: false }); }
      });
      // the door: a frame that is still being built, a leaf that opens, and the light of what is behind it
      out.box([doorAt[0] - W - 0.09, H, doorAt[2]], [0.09, H, 0.12], 0.04, paint.clay(1.06)); out.box([doorAt[0] + W + 0.09, H, doorAt[2]], [0.09, H, 0.12], 0.04, paint.clay(1.06));
      out.box([doorAt[0], 2 * H + 0.09, doorAt[2]], [W + 0.18, 0.09, 0.12], 0.04, paint.clay(1.06));
      out.box([doorAt[0], H + 0.2, doorAt[2]], [W + 0.34, H + 0.2, 0.2], 0.03, paint.scaffold());
      out.box([doorAt[0] - W + W * Math.cos(open), H - 0.02, doorAt[2] + 0.06 + W * Math.sin(open)], [W, H - 0.03, 0.045], 0.04, paint.clay(1.1), { turn: open });
      out.ball([doorAt[0] - W + 1.62 * W * Math.cos(open) + 0.1 * Math.sin(open), H - 0.1, doorAt[2] + 0.06 + 1.62 * W * Math.sin(open) + 0.1 * Math.cos(open)], 0.075, paint.clay(0.5));
      out.light([doorAt[0], 1.2, doorAt[2] - 0.7], [1.0, 0.74, 0.42], 0.5 + 4.2 * glow, 0.4); out.light([doorAt[0] + 0.2, 0.5, doorAt[2] + 1.1], [1.0, 0.8, 0.52], 1.5 * glow, 0.7);
      label('product', [doorAt[0], 2 * H + 0.1, doorAt[2] + 0.2], 1);
      // the three readers come to the door as it opens: a person, an agent, a program
      const z = doorAt[2] + 3.3 - 0.9 * come; const hop = (n) => 0.06 * Math.abs(Math.sin(time * 1.5 + n));
      out.pillar([doorAt[0] - 1.7, 0.36 + hop(0), z + 0.2], 0.2, 0.36, 0.11, paint.clay(1.05)); out.ball([doorAt[0] - 1.7, 0.96 + hop(0), z + 0.2], 0.22, paint.clay(1.05));
      out.gem([doorAt[0] + 0.1, 0.62 + hop(1), z + 0.5], [0.38, 0.56, 0.38], 0.03, paint.clay(1.05), { turn: time * 0.5 });
      out.box([doorAt[0] + 1.9, 0.36 + hop(2), z], [0.4, 0.32, 0.26], 0.045, paint.clay(1.05), { turn: -0.3 }); out.box([doorAt[0] + 1.9 - 0.255 * Math.sin(0.3), 0.38 + hop(2), z + 0.255 * Math.cos(0.3)], [0.28, 0.19, 0.012], 0.01, paint.ink(), { turn: -0.3 });
      const named = state.narrow ? 0 : come;
      label('person', [doorAt[0] - 1.7, -0.12, z + 0.95], named); label('agent', [doorAt[0] + 0.1, -0.12, z + 1.25], named); label('program', [doorAt[0] + 1.9, -0.12, z + 0.75], named);
    };
  });

  // Pick a channel on the door, and the passport shows the block that channel is in the file.
  $$('.lp-product').forEach((product) => {
    const card = $('.door-card', product); if (!card) return;
    document.documentElement.classList.add('lp-synced');
    const light = (name) => $$('pre[data-chan]', product).forEach((block) => block.classList.toggle('on', block.dataset.chan === name));
    card.addEventListener('tab', (event) => { if (event.target === card) light(event.detail); });
    const first = $('.door-tabs [aria-selected="true"]', card);
    if (first) light(first.dataset.tab);
    // the link above the files opens the file that is shown
    const readers = $('.lp-readers', product); const open = $('[data-file-open]', product);
    readers?.addEventListener('tab', (event) => {
      const file = $(`[data-tab="${event.detail}"]`, readers)?.dataset.file; if (!file || !open) return;
      open.href = file; $('[data-file-name]', open).textContent = file.split('/').pop();
    });
  });

  // Dates of releases, relative to today; the exact day stays in the title.
  const ago = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  $$('time[data-relative]').forEach((el) => {
    const days = Math.round((new Date(el.dateTime) - Date.now()) / 86400000);
    if (Number.isNaN(days) || days > 0) return;
    el.title = el.textContent;
    el.textContent = days > -45 ? ago.format(days, 'day') : days > -540 ? ago.format(Math.round(days / 30), 'month') : ago.format(Math.round(days / 365), 'year');
  });
})();
