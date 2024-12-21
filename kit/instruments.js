// The instruments of the catalogs: each catalog answers its own question in its own terminal.
// install composes the line, brew walks a package from install to removal,
// go shows one address to its readers, skills speaks the language of your agent.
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

  const views = {
    install(item) {
      const base = `https://install.octolab.org/${item.name}`;
      const fetcher = mode === 'wget' ? `wget -qO- ${base}` : `curl -sSf ${base}`;
      const tail = mode === 'pin' ? ` ${item.tag}` : '';
      const mine = host();
      const fits = !item.platforms || !mine || item.platforms.some((entry) => entry.startsWith(mine));
      const bin = (item.binaries || [item.name])[0];
      return [
        c(item.about), p(`${fetcher} | sh -s -- -b ~/.local/bin${tail}`), gap,
        t(`<span class="c">the script, in order</span>`),
        t(`<span class="ok">1</span> finds ${mode === 'pin' ? `release <span class="k">${esc(item.tag)}</span>` : 'the latest release'} of ${esc(item.repository)}`),
        t(`<span class="ok">2</span> picks the archive of your platform${mine ? `: <span class="k">${OS[mine]}</span>` : ''}`),
        t(`<span class="ok">3</span> checks it against the release’s <span class="k">sha256</span>`),
        t(`<span class="ok">4</span> puts <span class="k">${esc(bin)}</span> into ~/.local/bin`),
        fits ? '' : gap + t(`<span class="meta">no archive for ${OS[mine]}: this tool ships for ${esc(item.platforms.join(', '))}</span>`),
      ].join('');
    },
    brew(item) {
      const kind = item.package === 'cask' ? 'cask' : 'formula';
      const full = `octolab/tap/${item.name}`;
      if (mode === 'service') return item.service
        ? [c('runs as you, on loopback, and comes back after a restart'), p(`brew services start ${full}`), p(`brew services info ${full}`), gap, t(`<span class="ok">●</span> ${esc(item.title)} keeps a page open on your Mac`)].join('')
        : [c(`${item.title} is not a service: nothing to keep running`), p(item.commands[0].command), gap, t('<span class="meta">pick a product marked as a service to see this step</span>')].join('');
      if (mode === 'upgrade') return [c('with everything else you keep in Homebrew'), p('brew update'), p(`brew upgrade --${kind} ${full}`), gap, t(`<span class="c">the tap installs</span> <span class="k">${esc(item.tag)}</span>`)].join('');
      if (mode === 'remove') return [c('leaves nothing behind but your own files'), ...(item.service ? [p(`brew services stop ${full}`)] : []), p(`brew uninstall --${kind} ${full}`), p('brew untap octolab/tap'), gap, t('<span class="c">the last line, only when you want none of the tap</span>')].join('');
      return [c(item.about), p(`brew install --${kind} ${full}`), gap, t(`<span class="c">the full name trusts this package only, not the whole tap:</span> <span class="k">${esc(full)}</span>`)].join('');
    },
    go(item) {
      const path = item.module;
      const repo = `https://github.com/${item.repository}`;
      if (mode === 'go') return [c('the go command asks the same address'), p(`curl -s 'https://${path}?go-get=1' | head`), gap, t(`<span class="s">&lt;meta name="go-import"</span>`), t(`<span class="s">  content="${esc(path)} git ${esc(repo)}"&gt;</span>`), t(`<span class="s">&lt;meta name="go-source" …&gt;</span>`), gap, t('<span class="c">two tags, first in the head: no redirect, no second request</span>')].join('');
      if (mode === 'agent') return [c('an agent reads the twin next to the page'), p(`curl -s ${new URL(`${item.path}index.md`, location.href).href} | head -5`), gap, ...(item.twin || []).map((line) => (line ? t(`<span class="${line.startsWith('#') ? 'k' : 'c'}">${esc(line)}</span>`) : gap))].join('');
      return [c('a person opens the import path in a browser'), p(`open https://${path}`), gap, t(`<span class="tagline">${esc(item.emoji)} ${esc(item.title)}</span>  <span class="k">${esc(item.tag || '')}</span>`), t(`<span class="c">${esc(item.about)}</span>`), gap, p(item.commands[0].command)].join('');
    },
    skills(item) {
      const names = item.skills || [item.name];
      if (mode === 'codex') return [c('once'), p('codex plugin marketplace add octolab/skills'), c(item.about), p(`codex plugin add ${item.name}@octolab`), gap, t(`<span class="c">your agent learns</span> ${names.map((name) => `<span class="k">${esc(item.name)}:${esc(name)}</span>`).join(' ')}`)].join('');
      if (mode === 'skills') return [c('any agent the skills CLI knows'), p(`npx skills add octolab/skills ${names.map((name) => `--skill ${name}`).join(' ')}`), gap, t('<span class="c">add</span> <span class="k">-a claude-code -a codex</span> <span class="c">to choose agents,</span> <span class="k">-g</span> <span class="c">for your user</span>')].join('');
      if (mode === 'binary' && !item.embedded) return [c(`${item.title} does not carry its skill inside a binary`), c('install the skill through your agent instead'), p(`claude plugin install ${item.name}@octolab`)].join('');
      if (mode === 'binary') return [c('the copy that matches the binary, offline'), p(`${item.binary || item.name} skill install`), gap, t(`<span class="c">a skill written for</span> <span class="k">${esc(item.tag)}</span> <span class="c">supports binaries</span> <span class="k">${esc(item.range || 'of its release')}</span>`)].join('');
      return [c('once'), p('claude plugin marketplace add octolab/skills'), c(item.about), p(`claude plugin install ${item.name}@octolab`), gap, t(`<span class="c">your agent learns</span> ${names.map((name) => `<span class="k">${esc(item.name)}:${esc(name)}</span>`).join(' ')}`)].join('');
    },
  };

  const draw = () => {
    const item = data[pick]; if (!item) return;
    out.innerHTML = views[hub](item);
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
