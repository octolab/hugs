// The instruments of the catalogs: each catalog answers its own question in its own terminal.
// install composes the line, brew walks a package from install to removal,
// go shows one address to its readers, skills speaks the language of your agent.
// The commands are the records' own, as the plan of each product holds them.
(() => {
  const box = document.querySelector('[data-instrument]');
  if (!box) return;
  const hub = box.dataset.instrument;
  const data = JSON.parse(box.querySelector('[data-instrument-data]').textContent);
  const out = box.querySelector('[data-instrument-out]');
  const where = box.querySelector('[data-instrument-where]');
  const esc = (text) => String(text).replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
  let pick = 0;
  let mode = box.querySelector('[data-tab]').dataset.tab;

  // a line may break after a slash of an address, never inside a name
  const p = (text) => `<div class="ln p">${esc(text).split(/(\s+)/).map((piece) => { const cut = piece.replace(/([^:/\s])\/(?=[^/\s])/g, '$1/<wbr>'); return /\S-\S/.test(piece) ? `<span class="nb">${cut}</span>` : cut; }).join('')}</div>`;
  const c = (text) => `<div class="ln c"># ${esc(text)}</div>`;
  const t = (html) => `<div class="ln">${html}</div>`;
  const gap = '<div class="gap"></div>';

  const host = () => {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod|Android|Mobile/.test(ua)) return null; // a phone is not where the line would run
    const os = /Mac/.test(ua) ? 'darwin' : /Win/.test(ua) ? 'windows' : /Linux|X11/.test(ua) ? 'linux' : null;
    return os;
  };
  const OS = { darwin: 'macOS', linux: 'Linux', windows: 'Windows' };

  // every command comes from the plan of the record, way by way: the instrument names none of its own
  const wayOf = (item, id) => item.ways.find((entry) => entry.id === id);
  const none = (role) => c(`the record gives no command to ${role}`);
  const views = {
    install(item) {
      const chosen = wayOf(item, mode === 'wget' ? 'wget' : 'curl') || item.ways[0];
      const line = mode === 'pin' ? chosen.pin : chosen.install;
      const mine = host();
      const fits = !item.platforms || !mine || item.platforms.some((entry) => entry.startsWith(mine));
      const bin = (item.binaries || [item.name])[0];
      return [
        c(item.about), line ? p(line) : none('pin a release'), gap,
        t(`<span class="c">the script, in order</span>`),
        t(`<span class="ok">1</span> finds ${mode === 'pin' ? `release <span class="k">${esc(item.tag)}</span>` : 'the latest release'} of ${esc(item.repository)}`),
        t(`<span class="ok">2</span> picks the archive of your platform${mine ? `: <span class="k">${OS[mine]}</span>` : ''}`),
        t(`<span class="ok">3</span> checks it against the release’s <span class="k">sha256</span>`),
        t(`<span class="ok">4</span> puts <span class="k">${esc(bin)}</span> into ~/.local/bin`),
        fits ? '' : gap + t(`<span class="meta">no archive for ${OS[mine]}: this tool ships for ${esc(item.platforms.join(', '))}</span>`),
      ].join('');
    },
    brew(item) {
      const way = item.ways[0];
      if (mode === 'service') return way.start
        ? [c('runs as you, on loopback, and comes back after a restart'), p(way.start), gap, t(`<span class="ok">●</span> ${esc(item.title)} keeps a page open on your Mac`)].join('')
        : [c(`${item.title} is not a service: nothing to keep running`), p(way.install), gap, t('<span class="meta">pick a product marked as a service to see this step</span>')].join('');
      if (mode === 'upgrade') return [c('with everything else you keep in Homebrew'), way.update ? p(way.update) : none('upgrade'), gap, t(`<span class="c">the tap installs</span> <span class="k">${esc(item.tag)}</span>`)].join('');
      if (mode === 'remove') return [c('leaves nothing behind but your own files'), ...(way.stop ? [p(way.stop)] : []), way.remove ? p(way.remove) : none('remove')].join('');
      return [c(item.about), p(way.install), gap, t('<span class="c">the full name trusts this package only, not the whole tap</span>')].join('');
    },
    go(item) {
      const path = item.module;
      const repo = `https://github.com/${item.repository}`;
      if (mode === 'go') return [c('the go command asks the same address'), t(`<span class="c">GET https://${esc(path)}?go-get=1</span>`), gap, t(`<span class="s">&lt;meta name="go-import"</span>`), t(`<span class="s">  content="${esc(path)} git ${esc(repo)}"&gt;</span>`), t(`<span class="s">&lt;meta name="go-source" …&gt;</span>`), gap, t('<span class="c">two tags, first in the head: no redirect, no second request</span>')].join('');
      if (mode === 'agent') return [c('an agent reads the twin next to the page'), t(`<span class="c">GET ${esc(new URL(`${item.path}index.md`, location.href).href)}</span>`), gap, ...(item.twin || []).map((line) => (line ? t(`<span class="${line.startsWith('#') ? 'k' : 'c'}">${esc(line)}</span>`) : gap))].join('');
      return [c('a person opens the import path in a browser'), t(`<span class="c">https://${esc(path)}</span>`), gap, t(`<span class="tagline">${esc(item.emoji)} ${esc(item.title)}</span>  <span class="k">${esc(item.tag || '')}</span>`), t(`<span class="c">${esc(item.about)}</span>`), gap, ...item.ways.map((way) => p(way.install))].join('');
    },
    skills(item) {
      const names = item.skills || [item.name];
      const learns = t(`<span class="c">your agent learns</span> ${names.map((name) => `<span class="k">${esc(item.name)}:${esc(name)}</span>`).join(' ')}`);
      const chosen = wayOf(item, mode);
      if (mode === 'binary' && !chosen) return [c(`${item.title} does not carry its skill inside a binary`), c('install the skill through your agent instead'), p(item.ways[0].install)].join('');
      if (mode === 'binary') return [c('the copy that matches the binary, offline'), p(chosen.install), gap, t(`<span class="c">a skill written for</span> <span class="k">${esc(item.tag)}</span> <span class="c">supports binaries</span> <span class="k">${esc(item.range || 'of its release')}</span>`)].join('');
      if (!chosen) return [c(item.about), none('install through this agent')].join('');
      return [c(item.about), p(chosen.install), gap, learns].join('');
    },
  };

  const draw = () => {
    const item = data[pick]; if (!item) return;
    out.innerHTML = item.primary
      ? [c(item.primary.instructions), ...(item.primary.guide ? [t(esc(item.primary.guide))] : [])].join('')
      : views[hub](item);
    [...out.children].forEach((line, index) => line.style.setProperty('--n', index));
    where.textContent = item.tag || '';
  };
  box.addEventListener('tab', (event) => { mode = event.detail; draw(); });
  box.addEventListener('click', (event) => {
    const k = event.target.closest('[data-pick]');
    if (k) { pick = Number(k.dataset.pick); box.querySelectorAll('[data-pick]').forEach((button) => button.setAttribute('aria-pressed', String(button === k))); draw(); }
  });
  draw();
  box.dataset.ready = '';
})();
