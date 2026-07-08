/** 工作台 · B 端三 Tab（中间凸起） */
const WB_TABS = [
  { id: 'wb-orders', label: '订单', icon: 'file-text-outlined', href: 'orders-b.html' },
  { id: 'wb-home', label: '首页', icon: 'home-outlined', href: 'home-compartment.html', mid: true },
  { id: 'wb-mine', label: '我的', icon: 'user-outlined', href: 'mine-b.html' },
];

function renderWorkbenchTab(activeId) {
  const shell = document.querySelector('.phone-shell');
  if (!shell) return;
  const existing = shell.querySelector('.wb-tabbar');
  if (existing) existing.remove();
  const bar = document.createElement('nav');
  bar.className = 'wb-tabbar';
  bar.innerHTML = WB_TABS.map((t) => {
    if (t.mid) {
      return `<a class="wb-tab-item wb-tab-mid${t.id === activeId ? ' active' : ''}" href="${t.href}">
        <span class="wb-tab-circle">${antIcon(t.icon, 24)}</span>
      </a>`;
    }
    return `<a class="wb-tab-item${t.id === activeId ? ' active' : ''}" href="${t.href}">
      <span class="wb-tab-icon">${antIcon(t.icon, 22)}</span>
      <span class="wb-tab-label">${t.label}</span>
    </a>`;
  }).join('');
  shell.appendChild(bar);
}

function renderWorkbenchTop(stationName, title) {
  var page = document.querySelector('.page-wb');
  if (!page) return;
  var hdr = page.querySelector('.wb-topbar');
  if (!hdr) {
    hdr = document.createElement('div');
    hdr.className = 'wb-topbar';
    page.prepend(hdr);
  }
  hdr.innerHTML =
    '<a class="wb-back" href="../mine.html">' + antIcon('left-outlined', 18) + ' 居民端</a>' +
    '<div class="wb-top-title">' + (title || '无人车工作台') + '</div>' +
    '<div class="wb-top-meta">' + stationName + '</div>';
}
