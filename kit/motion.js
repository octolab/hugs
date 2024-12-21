// Hugs kit, motion: what moves on a page. Each part replays what the page already holds; a reader who asked
// for less motion gets the last frame of everything.
(() => {
  const kit = window.hugs;
  if (!kit) return;
  const { $, $$, calm } = kit;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const seen = (elements, enter, options = { rootMargin: '0px 0px -8% 0px', threshold: 0.1 }) => {
    if (!('IntersectionObserver' in window)) { elements.forEach((el) => enter(el)); return; }
    const watch = new IntersectionObserver((entries) => entries.forEach((entry) => { if (entry.isIntersecting) { watch.unobserve(entry.target); enter(entry.target); } }), options);
    elements.forEach((el) => watch.observe(el));
  };

  // A heading enters by words. The text is split in place, so a copy of the page keeps the sentence.
  $$('.words').forEach((el) => {
    if (calm) { el.classList.add('in'); return; }
    let index = 0;
    const split = (node) => [...node.childNodes].forEach((child) => {
      if (child.nodeType === 3) {
        const parts = child.textContent.split(/(\s+)/); const piece = document.createDocumentFragment();
        parts.forEach((part) => { if (!part.trim()) { piece.append(part); return; } const span = document.createElement('span'); span.style.setProperty('--w', index++); span.dataset.word = ''; span.textContent = part; piece.append(span); });
        child.replaceWith(piece);
      } else if (child.nodeType === 1 && !child.children.length) { child.style.setProperty('--w', index++); child.dataset.word = ''; } else if (child.nodeType === 1) split(child);
    });
    split(el);
  });
  seen($$('.words:not(.in)'), (el) => el.classList.add('in'));
  seen($$('.draw'), (el) => el.classList.add('in'));
  $$('.draw path, .draw line, .draw circle.ring').forEach((shape) => shape.setAttribute('pathLength', '1'));

  // A card leans to the pointer.
  if (fine && !calm) {
    $$('.tilt').forEach((card) => {
      card.addEventListener('pointermove', (event) => {
        const box = card.getBoundingClientRect();
        card.classList.add('live');
        card.style.setProperty('--rx', ((event.clientX - box.left) / box.width * 2 - 1).toFixed(3));
        card.style.setProperty('--ry', ((event.clientY - box.top) / box.height * 2 - 1).toFixed(3));
      }, { passive: true });
      card.addEventListener('pointerleave', () => { card.classList.remove('live'); card.style.setProperty('--rx', 0); card.style.setProperty('--ry', 0); });
    });
  }

  // A row that keeps moving holds its items twice; the second run is hidden from a screen reader.
  $$('.ticker').forEach((ticker) => {
    const track = $('.ticker-track', ticker); if (!track || calm || track.children.length < 4) return;
    [...track.children].forEach((item) => { const copy = item.cloneNode(true); copy.setAttribute('aria-hidden', 'true'); $$('a, button', copy).forEach((el) => { el.tabIndex = -1; }); track.append(copy); });
    ticker.classList.add('run');
  });

  // A number counts up once, when it is seen.
  const format = new Intl.NumberFormat('en');
  seen($$('[data-count]'), (el) => {
    const end = Number(el.dataset.count); if (calm || !Number.isFinite(end)) return;
    const start = performance.now(); const span = 900 + Math.min(900, end * 4);
    const tick = (now) => { const at = Math.min(1, (now - start) / span); el.textContent = format.format(Math.round(end * (1 - Math.pow(1 - at, 4)))); if (at < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });

  // A story told by scrolling: the line in the middle of the screen is the step the picture shows.
  $$('[data-scenes]').forEach((scenes) => {
    const stage = $('.scenes-stage', scenes); const steps = $$('.scenes-steps > li', scenes);
    // a reader who asked for less motion gets the whole picture and a plain list of lines
    if (!stage || !steps.length || calm || !('IntersectionObserver' in window)) return;
    scenes.classList.add('live');
    const show = (step) => {
      steps.forEach((el) => el.classList.toggle('on', el === step));
      const index = steps.indexOf(step) + 1;
      stage.dataset.step = index; scenes.dataset.step = index;
      // a part of the picture that arrives at a step stays for the steps after it
      steps.forEach((_, at) => stage.classList.toggle(`at${at + 1}`, index > at));
      scenes.dispatchEvent(new CustomEvent('step', { detail: index, bubbles: true }));
    };
    // Side by side, the line in the middle of the screen is the one that is read. On a narrow screen the picture
    // stays on top and the lines pass under it, so the line that is read is the one in the room below the picture.
    const narrow = matchMedia('(max-width: 860px)'); let watch = null;
    const observe = () => {
      watch?.disconnect();
      watch = new IntersectionObserver((entries) => entries.forEach((entry) => { if (entry.isIntersecting) show(entry.target); }), { rootMargin: narrow.matches ? '-53.5% 0px -45.5% 0px' : '-46% 0px -46% 0px', threshold: 0 });
      steps.forEach((step) => watch.observe(step));
    };
    show(steps[0]); observe(); narrow.addEventListener('change', observe);
  });

  // The height of the bar, for what sticks under it.
  const bar = $('.bar');
  if (bar) { const set = () => document.documentElement.style.setProperty('--bar-h', `${bar.offsetHeight}px`); set(); addEventListener('resize', set, { passive: true }); }

  kit.seen = seen;
})();
