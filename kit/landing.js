// The landing: the scene of a release, the door and the catalogs round it, the door that lights up the same block in the machine record,
// and release dates said the way a person says them. All of it replays what the page already holds.
(() => {
  const kit = window.hugs;
  if (!kit) return;
  const { $, $$, calm, type } = kit;

  // The scene of a release: the tag is typed the first time its line comes to the middle of the screen.
  const stage = $('[data-stage]'); const scenes = stage?.closest('[data-scenes]');
  if (stage && scenes && !calm) {
    const term = $('.term-body', stage); let typed = false;
    const play = () => { if (typed || !term) return; typed = true; type(term); };
    setTimeout(() => kit.seen?.([stage], play), 0);
  }

  // The door of the section: the catalogs stand round it. The product picked below lights the catalogs that hold it,
  // and the channel picked on its card is the one whose light runs to the door.
  const doorway = $('[data-doorway]');
  if (doorway) {
    const section = doorway.closest('section'); const show = section && $('.lp-show', section);
    const holds = JSON.parse(doorway.dataset.doorway || '{}'); const tag = $('[data-dw-tag]', doorway);
    let product = Object.keys(holds)[0];
    const channel = () => (show && $(`.lp-product[data-panel="${product}"] .door-tabs [aria-selected="true"]`, show)?.dataset.tab) || '';
    const pick = (picked) => {
      const it = holds[product]; if (!it) return;
      if (tag) tag.textContent = it.version ? `${it.title} ${it.version}` : it.title;
      $$('[data-dw-hub]', doorway).forEach((hub) => { hub.classList.toggle('on', it.holds.includes(hub.dataset.dwHub)); hub.classList.toggle('picked', hub.dataset.dwHub === picked); });
      $$('[data-dw-wire]', doorway).forEach((wire) => { wire.classList.toggle('on', it.holds.includes(wire.dataset.dwWire)); wire.classList.toggle('picked', wire.dataset.dwWire === picked); });
    };
    show?.addEventListener('tab', (event) => {
      if (event.target === show) { product = event.detail; pick(channel()); } else if (event.target.classList?.contains('door-card')) pick(event.detail);
    });
    pick(channel());
    const open = () => { doorway.classList.remove('wait'); section?.style.setProperty('--door', '1'); };
    if (kit.seen && !calm) { doorway.classList.add('wait'); kit.seen([doorway], open); } else open();
  }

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
