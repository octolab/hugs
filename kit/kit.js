// Hugs kit: the shared behaviour of the line. No dependencies, no network but the page's own files.
// Everything here is an enhancement: the page's head marks <html class="js"> and takes the mark back
// if this file does not load or fails, so a page never hides what only this file can show.
(() => {
  const root = document.documentElement;
  try {
    root.classList.add('js');
    const $ = (sel, el = document) => el.querySelector(sel);
    const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
    const store = {
      get(key) { try { return localStorage.getItem(key); } catch { return null; } },
      set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } },
    };
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const morph = (change) => (document.startViewTransition && !calm ? document.startViewTransition(change) : change());
    const escape = (text) => String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    let uid = 0;
    const idOf = (el, prefix) => { if (!el.id) { uid += 1; el.id = `${prefix}-${uid}`; } return el.id; };

    // One polite voice for what a sighted reader sees change.
    const voice = $('#say');
    const say = (text) => { if (!voice) return; voice.textContent = ''; setTimeout(() => { voice.textContent = text; }, 30); };

    // Theme: the system decides until the reader does.
    $$('[data-theme-toggle]').forEach((button) => button.addEventListener('click', () => {
      const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
      morph(() => { root.dataset.theme = dark ? 'light' : 'dark'; });
      store.set('hugs:theme', dark ? 'light' : 'dark');
      say(dark ? 'Light theme' : 'Dark theme');
    }));

    // Copy: every command carries its own text. If the clipboard says no, the text gets selected instead.
    document.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-copy]');
      if (!button) return;
      event.preventDefault();
      const code = button.closest('.cmd')?.querySelector('code');
      const source = button.dataset.copy || code?.textContent;
      if (!source) return;
      const label = button.dataset.label || button.textContent;
      button.dataset.label = label;
      const flash = (text, done) => { button.classList.toggle('done', done); button.textContent = text; setTimeout(() => { button.classList.remove('done'); button.textContent = label; }, 1600); };
      try { await navigator.clipboard.writeText(source.trim()); flash('copied', true); say('Copied'); } catch {
        if (code) { const range = document.createRange(); range.selectNodeContents(code); const picked = getSelection(); picked.removeAllRanges(); picked.addRange(range); }
        flash('selected', false); say('Could not copy. The command is selected: copy it with the keyboard.');
      }
    });

    // The spotlight follows a mouse over a card; it is decoration, so reduced motion and touch go without.
    if (!calm && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      let frame = 0; let last = null;
      document.addEventListener('pointermove', (event) => {
        last = event;
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          const card = last.target.closest?.('.card');
          if (!card) return;
          const box = card.getBoundingClientRect();
          card.style.setProperty('--mx', `${last.clientX - box.left}px`);
          card.style.setProperty('--my', `${last.clientY - box.top}px`);
        });
      }, { passive: true });
    }

    // Reveal on scroll.
    if ('IntersectionObserver' in window && !calm) {
      const seen = new IntersectionObserver((entries) => entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in'); seen.unobserve(entry.target);
      }), { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
      $$('.reveal').forEach((el) => seen.observe(el));
    } else $$('.reveal').forEach((el) => el.classList.add('in'));

    // Tabs, by the ARIA pattern: one stop for Tab, arrows move and select, Home and End jump.
    // [data-tabs] holds buttons with data-tab; panels with data-panel sit in the same [data-tabs-scope].
    // A panel that is not shown carries data-off; without this file every panel stays open.
    const tabs = (list, onPick) => {
      const scope = list.closest('[data-tabs-scope]') || list.parentElement;
      const buttons = $$('[data-tab]', list);
      const panels = $$('[data-panel]', scope).filter((panel) => panel.closest('[data-tabs-scope]') === scope || !panel.closest('[data-tabs-scope]'));
      const panelOf = (name) => panels.find((panel) => panel.dataset.panel === name);
      // tabs that rewrite one panel instead of showing one of many: that panel is marked data-tabs-shared
      const shared = panels.length ? null : $('[data-tabs-shared]', scope);
      list.setAttribute('role', 'tablist');
      if (shared) shared.setAttribute('role', 'tabpanel');
      buttons.forEach((button) => {
        button.setAttribute('role', 'tab');
        const panel = shared || panelOf(button.dataset.tab);
        if (!panel) return;
        button.setAttribute('aria-controls', idOf(panel, 'panel')); idOf(button, 'tab');
        if (!shared) { panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', button.id); }
      });
      const pick = (name, quiet = false) => {
        buttons.forEach((button) => { const on = button.dataset.tab === name; button.setAttribute('aria-selected', String(on)); button.tabIndex = on ? 0 : -1; if (on && shared) shared.setAttribute('aria-labelledby', button.id); });
        panels.forEach((panel) => { if (panel.dataset.panel === name) panel.removeAttribute('data-off'); else panel.setAttribute('data-off', ''); });
        if (onPick) onPick(name);
        if (!quiet) scope.dispatchEvent(new CustomEvent('tab', { detail: name, bubbles: true }));
      };
      list.addEventListener('click', (event) => { const button = event.target.closest('[data-tab]'); if (button) pick(button.dataset.tab); });
      list.addEventListener('keydown', (event) => {
        const at = buttons.indexOf(document.activeElement); if (at < 0) return;
        const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: buttons.length - 1 }[event.key];
        if (to === undefined) return;
        event.preventDefault();
        const next = buttons[(to + buttons.length) % buttons.length];
        next.focus(); pick(next.dataset.tab);
      });
      const first = buttons.find((button) => button.getAttribute('aria-selected') === 'true') || buttons[0];
      if (first) pick(first.dataset.tab, true);
      return pick;
    };
    $$('[data-tabs]').filter((list) => !list.closest('.pane')).forEach((list) => { list.pick = tabs(list); });

    // The two readers. People see the page; the other view shows what an agent reads at the same address.
    const pane = $('.pane');
    const twins = pane ? JSON.parse(pane.dataset.twins || '[]') : [];
    const loaded = new Map();
    const tint = (text, kind) => {
      const safe = escape(text);
      if (kind !== 'markdown') return safe;
      return safe
        .replace(/^(#{1,6} .*)$/gm, '<span class="h">$1</span>')
        .replace(/^(&gt; .*)$/gm, '<span class="q">$1</span>')
        .replace(/(`[^`\n]+`)/g, '<span class="cd">$1</span>')
        .replace(/(\]\()([^)\s]+)(\))/g, '$1<span class="l">$2</span>$3');
    };
    let asked = 0;
    const showTwin = async (name) => {
      const twin = twins.find((entry) => entry.href === name) || twins[0]; if (!twin) return;
      const mine = ++asked;
      const out = $('pre', pane); const size = $('.size', pane);
      if (!loaded.has(twin.href)) {
        try { const reply = await fetch(twin.href); if (!reply.ok) throw new Error(String(reply.status)); loaded.set(twin.href, await reply.text()); }
        catch { loaded.set(twin.href, `This view needs the page to be served over http.\nOpen ${twin.href} directly.`); }
      }
      if (mine !== asked) return; // a slower answer to an earlier pick must not replace the file picked last
      const text = loaded.get(twin.href);
      out.innerHTML = tint(text, twin.kind);
      size.textContent = `${new Blob([text]).size.toLocaleString('en-US')} bytes`;
      $('[data-twin-open]', pane)?.setAttribute('href', twin.href);
    };
    let pickTwin = null;
    const setView = (view, { remember = true, focus = true } = {}) => {
      if (!pane) return;
      const change = morph(() => {
        root.dataset.view = view;
        $$('[data-view-set]').forEach((button) => { if (button.hasAttribute('aria-pressed')) button.setAttribute('aria-pressed', String(button.dataset.viewSet === view)); });
      });
      if (view === 'agents') { showTwin($('.pane-tabs [aria-selected="true"]', pane)?.dataset.tab); window.scrollTo({ top: 0 }); }
      if (remember) history.replaceState(null, '', view === 'agents' ? '#agents' : location.pathname + location.search);
      if (focus) {
        // the focus moves once the new view is really there: a transition applies the change a frame later
        const land = () => { (view === 'agents' ? $('.pane h2', pane) : $('#main'))?.focus({ preventScroll: true }); };
        if (change?.updateCallbackDone) change.updateCallbackDone.then(land, land); else land();
        say(view === 'agents' ? 'Showing what an agent reads at this address' : 'Showing the page for people');
      }
    };
    if (pane) {
      pickTwin = tabs($('.pane-tabs', pane), showTwin);
      $$('[data-view-set]').forEach((button) => button.addEventListener('click', () => setView(button.dataset.viewSet)));
      if (location.hash === '#agents') setView('agents', { remember: false, focus: false });
    }

    // The palette: every page, product and command of the site, one keystroke away. A combobox over a listbox.
    const dialog = $('dialog.palette');
    if (dialog && dialog.showModal) {
      const items = JSON.parse($('#palette-data')?.textContent || '[]');
      const input = $('input', dialog); const list = $('ul', dialog);
      let at = 0; let shown = [];
      const draw = () => {
        const needle = input.value.trim().toLowerCase();
        shown = items.filter((item) => !needle || `${item.title} ${item.hint || ''} ${item.group || ''} ${item.more || ''}`.toLowerCase().includes(needle)).slice(0, 40);
        at = Math.min(at, Math.max(shown.length - 1, 0));
        list.innerHTML = shown.length
          ? shown.map((item, index) => `<li role="option" id="palette-option-${index}" aria-selected="${index === at}"><a href="${escape(item.href)}" tabindex="-1"><span aria-hidden="true">${escape(item.icon || '→')}</span><span>${escape(item.title)}</span><small>${escape(item.group || '')}</small></a></li>`).join('')
          : '<li class="empty" role="presentation">Nothing here by that name.</li>';
        if (shown.length) input.setAttribute('aria-activedescendant', `palette-option-${at}`); else input.removeAttribute('aria-activedescendant');
        $('[aria-selected="true"]', list)?.scrollIntoView({ block: 'nearest' });
      };
      const go = (item) => { dialog.close(); if (item.view) setView(item.view); else location.href = item.href; };
      const open = () => { if (dialog.open) return; input.value = ''; at = 0; draw(); dialog.showModal(); input.focus(); };
      $$('[data-palette-open]').forEach((button) => button.addEventListener('click', (event) => { event.preventDefault(); open(); }));
      document.addEventListener('keydown', (event) => {
        if (event.key === 'k' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); open(); }
      });
      input.addEventListener('input', () => { at = 0; draw(); });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown') { event.preventDefault(); at = Math.min(at + 1, shown.length - 1); draw(); }
        if (event.key === 'ArrowUp') { event.preventDefault(); at = Math.max(at - 1, 0); draw(); }
        if (event.key === 'Enter' && shown[at]) { event.preventDefault(); go(shown[at]); }
      });
      list.addEventListener('click', (event) => { const option = event.target.closest('[role="option"]'); if (!option) return; const item = shown[[...list.children].indexOf(option)]; if (item?.view) { event.preventDefault(); go(item); } });
      dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    }

    // Filters of a catalog: chips narrow the cards; a card says what it is in data-tags.
    const shelf = $('[data-filter-scope]');
    if (shelf) {
      const cards = $$('[data-tags]', shelf); const count = $('[data-filter-count]'); const search = $('[data-filter-search]');
      const state = new Set();
      let told = 0;
      const apply = () => morph(() => {
        const needle = (search?.value || '').trim().toLowerCase(); let visible = 0;
        cards.forEach((card) => {
          const tags = card.dataset.tags.split(' ');
          const hit = [...state].every((tag) => tags.includes(tag)) && (!needle || card.dataset.text.includes(needle));
          card.hidden = !hit; if (hit) visible += 1;
        });
        $$('[data-group]', shelf).forEach((group) => { group.hidden = !$$('[data-tags]', group).some((card) => !card.hidden); });
        if (count) count.textContent = `${visible} of ${cards.length}`;
        const none = $('[data-filter-none]'); if (none) none.hidden = visible !== 0;
        clearTimeout(told); told = setTimeout(() => say(visible ? `${visible} of ${cards.length} shown` : 'Nothing matches'), 400);
      });
      $$('[data-filter]').forEach((chip) => chip.addEventListener('click', () => {
        const tag = chip.dataset.filter; const on = !state.has(tag);
        if (on) state.add(tag); else state.delete(tag);
        chip.setAttribute('aria-pressed', String(on)); apply();
      }));
      search?.addEventListener('input', apply);
      $$('[data-filter-reset]').forEach((button) => button.addEventListener('click', () => { state.clear(); if (search) search.value = ''; $$('[data-filter]').forEach((chip) => chip.setAttribute('aria-pressed', 'false')); apply(); search?.focus(); }));
    }

    // A terminal that types its lines once it is seen: [data-type] holds <div data-line>.
    // The lines are in the page from the start; typing only replays them.
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    const type = async (term) => {
      const lines = $$('[data-line]', term);
      if (calm) { term.dispatchEvent(new CustomEvent('typed', { bubbles: true })); return; }
      const run = Symbol('run'); term.run = run;
      lines.forEach((line) => { line.dataset.full = line.dataset.full || line.innerHTML; line.style.visibility = 'hidden'; line.style.animation = ''; });
      for (const line of lines) {
        if (term.run !== run) return;
        line.style.visibility = 'visible';
        if (line.classList.contains('p')) {
          const text = line.textContent; line.textContent = ''; line.classList.add('caret');
          for (const ch of text) { if (term.run !== run) break; line.textContent += ch; await wait(12 + Math.random() * 20); }
          line.classList.remove('caret'); line.innerHTML = line.dataset.full;
          await wait(240);
        } else { line.style.animation = 'rise .35s var(--ease) both'; await wait(Number(line.dataset.wait || 150)); }
      }
      if (term.run === run) term.dispatchEvent(new CustomEvent('typed', { bubbles: true }));
    };
    if ('IntersectionObserver' in window) $$('[data-type]').forEach((term) => {
      const seen = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) { seen.disconnect(); type(term); } }, { threshold: 0.4 });
      seen.observe(term);
    });

    window.hugs = { $, $$, morph, calm, setView, say, tabs, type, wait, escape };
  } catch (error) {
    root.classList.remove('js');
    throw error;
  }
})();
