// Tabs and answers already come in pairs from the build. Start each product at its first tab.
(() => {
  const box = document.querySelector('[data-instrument]');
  if (!box) return;
  const products = box.querySelectorAll('[data-tabs-scope]');
  const picks = box.querySelectorAll('[data-pick]');
  picks.forEach((button, index) => button.addEventListener('click', () => {
    if (!products[index].hidden) return;
    products.forEach((product, i) => { product.hidden = i !== index; });
    picks.forEach((pick) => pick.setAttribute('aria-pressed', String(pick === button)));
    const tabs = products[index].querySelector('[data-tabs]');
    tabs.pick(tabs.querySelector('[data-tab]').dataset.tab);
  }));
  box.dataset.ready = '';

  const host = () => {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod|Android|Mobile/.test(ua)) return null; // a phone is not where the line would run
    const os = /Mac/.test(ua) ? 'darwin' : /Win/.test(ua) ? 'windows' : /Linux|X11/.test(ua) ? 'linux' : null;
    return os;
  };
  const OS = { darwin: 'macOS', linux: 'Linux', windows: 'Windows' };

  const mine = host();
  if (!mine) return;
  box.querySelectorAll('[data-platform]').forEach((node) => { node.textContent = ': ' + OS[mine]; });
  box.querySelectorAll('[data-archives]').forEach((node) => {
    if (node.dataset.archives.split(' ').some((entry) => entry.split('/')[0] === mine)) return;
    node.textContent = 'no archive for ' + OS[mine] + ': ' + node.textContent;
    node.hidden = false;
  });
})();
