// The changelog: what was published since the version a reader knows, and the log narrowed to one project.
// Both read the list the page already holds; nothing is fetched.
(() => {
  const kit = window.hugs;
  if (!kit) return;
  const { $, $$, escape, morph, say } = kit;
  let data = [];
  try { data = JSON.parse($('#changelog-data')?.textContent || '[]'); } catch { data = []; }
  const short = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });

  const box = $('[data-since]');
  if (box && data.length) {
    const project = $('[data-since-project]', box); const version = $('[data-since-version]', box);
    const says = $('[data-since-says]', box); const list = $('[data-since-list]', box); const whole = $('[data-since-story]', box);
    const story = (name) => data.filter((entry) => entry.p === name && entry.r);
    const versions = () => {
      const items = story(project.value);
      version.innerHTML = items.map((entry) => `<option value="${escape(entry.d)}">${escape(entry.t)}</option>`).join('');
      version.selectedIndex = Math.min(5, items.length - 1);
    };
    const show = () => morph(() => {
      // the link under the list leads to the story of the project that is picked
      if (whole) { whole.href = `catalog/${encodeURIComponent(project.value)}/`; whole.textContent = `The whole story of ${project.value}`; }
      const known = version.selectedOptions[0];
      if (!known) { says.textContent = `${project.value} has no release yet.`; list.innerHTML = ''; return; }
      const items = story(project.value).filter((entry) => entry.d > known.value);
      says.innerHTML = `<b>${items.length}</b> published since <span class="mono">${escape(project.value)} ${escape(known.textContent)}</span>`;
      list.innerHTML = items.map((entry) => `<li><a href="${escape(entry.h)}"><span class="mono">${escape(entry.t)}</span><span>${escape(entry.s)}</span><time datetime="${escape(entry.d)}" class="mono dim">${escape(short.format(new Date(entry.d)))}</time></a></li>`).join('') || '<li class="small muted" style="padding:9px 4px">Nothing newer: you know the latest.</li>';
      say?.(`${items.length} announcements since ${known.textContent}`);
    });
    project?.addEventListener('change', () => { versions(); show(); });
    version?.addEventListener('change', show);
  }

  const filter = $('[data-filter]');
  if (filter) {
    filter.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-project]'); if (!button) return;
      const name = button.dataset.project;
      morph(() => {
        $$('button', filter).forEach((el) => el.setAttribute('aria-pressed', String(el === button)));
        $$('.cl-row').forEach((row) => { row.hidden = Boolean(name) && row.dataset.project !== name; row.classList.add('in'); });
        $$('.cl-month').forEach((month) => { month.hidden = !$$('.cl-row', month).some((row) => !row.hidden); });
      });
      say?.(name ? `Showing ${name}` : 'Showing every project');
    });
  }
})();
