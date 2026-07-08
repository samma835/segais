/** C 端 · 3 Tab */
const TABS = [
  { id: 'home', label: '首页', icon: 'home-outlined', href: 'home.html' },
  { id: 'orders', label: '订单', icon: 'file-text-outlined', href: 'orders.html' },
  { id: 'mine', label: '我的', icon: 'user-outlined', href: 'mine.html' },
];

function renderTabBar(activeId) {
  const shell = document.querySelector('.phone-shell');
  if (!shell || document.querySelector('.page.no-tab')) return;
  const existing = shell.querySelector('.tab-bar');
  if (existing) existing.remove();
  const bar = document.createElement('nav');
  bar.className = 'tab-bar';
  bar.innerHTML = TABS.map(
    (t) => `
    <a class="tab-item${t.id === activeId ? ' active' : ''}" href="${t.href}" data-tab-guard="1">
      <span class="tab-icon">${antIcon(t.icon, 22)}</span>
      <span class="tab-label">${t.label}</span>
    </a>`
  ).join('');
  shell.appendChild(bar);
  bar.querySelectorAll('[data-tab-guard]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (!Store.getCommunityId()) {
        e.preventDefault();
        window.location.href = 'community-select.html';
      }
    });
  });
}

function guardCommunityOnLoad() {
  const page = document.querySelector('.page[data-require-community]');
  if (page && !Store.getCommunityId()) {
    window.location.href = 'community-select.html';
  }
}
