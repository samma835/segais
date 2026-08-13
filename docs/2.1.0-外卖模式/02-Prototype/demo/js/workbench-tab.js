/** 工作台 · 底部 Tab（本期精简） */
const WB_TABS = [
  { id: 'wb-vehicles', label: '无人车', icon: 'car-outlined', href: 'vehicles.html' },
  { id: 'wb-home', label: '格口', icon: 'home-outlined', href: 'home-compartment.html', mid: true },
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
