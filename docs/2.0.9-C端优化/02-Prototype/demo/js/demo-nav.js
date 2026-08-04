const DEMO_NAV_GROUPS = [
  {
    title: '启动门禁',
    items: [
      { id: 'community-select', label: '选择小区·定位正常', href: 'community-select.html', icon: 'environment-outlined' },
      { id: 'community-select-last-near', label: '上次选择·半径内', href: 'community-select.html?last=c2', icon: 'check-circle-outlined' },
      { id: 'community-select-last-far', label: '上次选择·半径外', href: 'community-select.html?last=c4', icon: 'history-outlined' },
      { id: 'community-select-noloc', label: '无定位', href: 'community-select.html?noLoc=1', icon: 'disconnect-outlined' },
    ],
  },
  {
    title: 'C 端三 Tab',
    items: [
      { id: 'home', label: '首页', href: 'home.html', icon: 'home-outlined' },
      { id: 'orders', label: '订单', href: 'orders.html', icon: 'file-text-outlined' },
      { id: 'mine', label: '我的', href: 'mine.html', icon: 'user-outlined' },
      { id: 'mine-unbound', label: '我的·未绑手机', href: 'mine.html?phone=unbound', icon: 'mobile-outlined' },
      { id: 'mine-logged-out', label: '我的·未登录', href: 'mine.html?login=out', icon: 'login-outlined' },
      { id: 'bind-phone', label: '绑定手机号', href: 'bind-phone.html', icon: 'mobile-outlined' },
    ],
  },
  {
    title: '租赁流程',
    items: [
      { id: 'rental-create', label: '下单租车', href: 'rental-create.html?seed=1&vehicleId=v1', icon: 'shopping-cart-outlined' },
      { id: 'rental-detail-pay', label: '订单详情·待支付', href: 'rental-detail.html?status=pending_pay', icon: 'wallet-outlined' },
      { id: 'rental-detail-load', label: '订单详情·待装货', href: 'rental-detail.html?status=pending_load', icon: 'inbox-outlined' },
      { id: 'rental-detail-delivering', label: '订单详情·配送中', href: 'rental-detail.html?status=delivering', icon: 'car-outlined' },
      { id: 'rental-detail-pickup', label: '订单详情·待取货', href: 'rental-detail.html?status=pending_pickup', icon: 'bell-outlined' },
      { id: 'rental-detail-done', label: '订单详情·已完成', href: 'rental-detail.html?status=completed', icon: 'check-circle-outlined' },
      { id: 'rental-detail-cancelled', label: '订单详情·已取消', href: 'rental-detail.html?status=cancelled', icon: 'close-circle-outlined' },
      { id: 'rental-detail-timeout', label: '订单详情·超时关闭', href: 'rental-detail.html?status=timeout_closed', icon: 'clock-circle-outlined' },
      { id: 'plan-purchase', label: '购买套餐', href: 'plan-purchase.html', icon: 'gift-outlined' },
      { id: 'plans-mine', label: '我的套餐', href: 'plans-mine.html', icon: 'wallet-outlined' },
    ],
  },
  {
    title: '运营后台',
    items: [
      { id: 'admin-rental-orders', label: 'C端租赁订单', href: '../admin/rental-orders.html', icon: 'database-outlined' },
    ],
  },
  {
    title: '无人车工作台',
    items: [
      { id: 'wb-vehicles', label: '无人车列表', href: 'workbench/vehicles.html', icon: 'car-outlined' },
      { id: 'wb-home', label: 'B端首页·格口', href: 'workbench/home-compartment.html', icon: 'dashboard-outlined' },
      { id: 'wb-orders', label: 'B端订单', href: 'workbench/orders-b.html', icon: 'file-done-outlined' },
      { id: 'wb-mine', label: 'B端我的', href: 'workbench/mine-b.html', icon: 'user-outlined' },
    ],
  },
];

function navHref(href) {
  const inWb = /\/workbench\//.test(window.location.pathname);
  const inAdmin = /\/admin\//.test(window.location.pathname);
  if (inAdmin) {
    if (href.startsWith('../admin/')) return href.replace('../admin/', '');
    if (href.startsWith('workbench/')) return '../demo/' + href;
    if (href.startsWith('../')) return href;
    return '../demo/' + href;
  }
  if (inWb) {
    if (href.startsWith('workbench/')) return href.replace('workbench/', '');
    if (href.startsWith('../admin/')) return href.replace('../admin/', '../../admin/');
    return '../' + href;
  }
  if (href.startsWith('../admin/')) return href.replace('../admin/', '../admin/');
  return href;
}

function renderDemoNav(activeId) {
  if (document.querySelector('.demo-sidebar')) {
    setDemoNavActive(activeId);
    return;
  }
  const aside = document.createElement('aside');
  aside.className = 'demo-sidebar';
  aside.innerHTML = `
    <div class="demo-sidebar-head">
      <div class="demo-sidebar-logo rental">${antIcon('car-outlined', 22)}</div>
      <div>
        <div class="demo-sidebar-title">C 端体验优化</div>
        <div class="demo-sidebar-sub">选择小区定位 + 途径点 + 体验优化</div>
      </div>
    </div>
    <nav class="demo-sidebar-nav">
      ${DEMO_NAV_GROUPS.map(
        (g) => `
        <div class="demo-nav-group">
          <div class="demo-nav-group-title">${g.title}</div>
          ${g.items
            .map(
              (item) => `
            <a class="demo-nav-item${item.id === activeId ? ' active' : ''}" href="${navHref(item.href)}">
              <span class="demo-nav-icon">${antIcon(item.icon, 16)}</span>
              <span class="demo-nav-label">${item.label}</span>
            </a>`
            )
            .join('')}
        </div>`
      ).join('')}
    </nav>
    <div class="demo-sidebar-foot">
      <button type="button" class="demo-reset-btn" onclick="Store.resetDemo()">重置 Demo 数据</button>
    </div>`;
  var layout = document.querySelector('.app-layout');
  if (layout) layout.prepend(aside);
}

function setDemoNavActive(activeId) {
  document.querySelectorAll('.demo-nav-item').forEach((a) => a.classList.remove('active'));
  if (!activeId) return;
  const item = DEMO_NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeId);
  if (!item) return;
  const targetHref = navHref(item.href);
  document.querySelectorAll('.demo-nav-item').forEach((a) => {
    if (a.getAttribute('href') === targetHref) a.classList.add('active');
  });
}

/** 统一 Demo 页初始化：侧边栏 + 小区门禁 + 演示数据保障（内置于 demo-nav，确保必加载） */
function initDemoPage(navId, options = {}) {
  const { requireCommunity = false, seedCommunity = false, ensureVehicles = false } = options;

  renderDemoNav(navId || '');

  if (new URLSearchParams(location.search).get('seed') === '1') {
    if (!Store.getCommunityId()) Store.setCommunityId('c1');
  } else if (seedCommunity && !Store.getCommunityId()) {
    Store.setCommunityId('c1');
  }

  if (requireCommunity) {
    const community = Store.getCommunity();
    if (!Store.getCommunityId() || !community) {
      window.location.href = navHref('community-select.html');
      window.__DEMO_INIT_OK__ = false;
      return false;
    }
  }

  if (ensureVehicles && Store.getCommunityId()) {
    Store.ensureHomeVehicleListDemo(Store.getCommunityId());
    Store.ensureRentableDemoVehicle(Store.getCommunityId());
  }

  window.__DEMO_INIT_OK__ = true;
  return true;
}

function readDemoPageOptions() {
  const body = document.body;
  if (!body) return { navId: '', options: {} };
  var navId = body.getAttribute('data-demo-nav') || '';
  if (navId === 'community-select') {
    const params = new URLSearchParams(location.search);
    if (params.get('noLoc') === '1') navId = 'community-select-noloc';
    else if (params.get('last') === 'c4') navId = 'community-select-last-far';
    else if (params.get('last') === 'c2') navId = 'community-select-last-near';
  }
  return {
    navId: navId,
    options: {
      requireCommunity: body.dataset.requireCommunity === '1',
      seedCommunity: body.dataset.seedCommunity !== '0',
      ensureVehicles: body.dataset.ensureVehicles === '1',
    },
  };
}

/** 页面加载后保底初始化（data-demo-nav 存在时） */
function demoAutoBoot() {
  if (window.__DEMO_INIT_OK__ != null) return window.__DEMO_INIT_OK__;
  if (!document.body || !document.querySelector('.app-layout')) return false;
  const { navId, options } = readDemoPageOptions();
  if (document.body.getAttribute('data-demo-nav') == null) return false;
  return initDemoPage(navId, options);
}

function rentalEntryHref(targetHref) {
  if (typeof Store !== 'undefined' && Store.isPhoneBound && !Store.isPhoneBound()) {
    return 'bind-phone.html?redirect=' + encodeURIComponent(targetHref);
  }
  return targetHref;
}

function getRentalCreatePage(community) {
  if (community && community.perStopPrice != null) {
    return 'rental-create-waypoints.html';
  }
  return 'rental-create.html';
}

function renderHomeVehicleList(communityId) {
  const listEl = document.getElementById('vehicle-list');
  const countEl = document.getElementById('vehicle-count');
  if (!listEl || !countEl || typeof Store.getHomeVehicleList !== 'function') return;

  const community = typeof Store.getCommunity === 'function' ? Store.getCommunity() : null;
  const createPage = getRentalCreatePage(community);

  const homeList = Store.getHomeVehicleList(communityId);
  const rentalVehicles = homeList.rentalVehicles;
  const rentable = homeList.rentable;
  const busy = homeList.busy;

  countEl.textContent = rentable.length ? rentable.length + ' 辆可租' : '暂无空闲';

  if (!rentalVehicles.length) {
    listEl.innerHTML =
      '<div class="card vehicle-empty">' +
      '<div class="empty-icon">' + antIcon('car-outlined', 44) + '</div>' +
      '<h3>暂无车辆可用</h3>' +
      '<p>本小区暂未开放租赁模式车辆<br/>如有疑问请联系 ' + MOCK.operatorPhone + '</p>' +
      '<a href="community-select.html" class="btn btn-ghost" style="display:inline-block;padding:8px 20px">切换小区</a>' +
      '</div>';
    return;
  }

  let html = '';
  let cardIndex = 0;

  function openCard(extraStyle) {
    var style = '';
    if (cardIndex && extraStyle) style = 'margin-top:10px;' + extraStyle;
    else if (cardIndex) style = 'margin-top:10px';
    else if (extraStyle) style = extraStyle;
    cardIndex += 1;
    return style ? '<div class="card" style="' + style + '">' : '<div class="card">';
  }

  rentable.forEach(function (v) {
    html +=
      openCard('') +
      '<div class="vehicle-card-compact">' +
      '<div class="vehicle-thumb">' + antIcon('car-outlined', 32) + '</div>' +
      '<div class="vehicle-info">' +
      '<div class="vehicle-name">' + v.name + '</div>' +
      '<div class="vehicle-meta"><span>SN ' + v.sn + '</span><span>电量 ' + v.batteryPercent + '%</span></div>' +
      '<div style="margin-top:6px"><span class="badge badge-green">可租用</span></div>' +
      '<div class="vehicle-actions"><a href="' + rentalEntryHref(createPage + '?vehicleId=' + v.id) + '" class="btn btn-mint">立即租赁</a></div>' +
      '</div></div></div>';
  });

  busy.forEach(function (v) {
    var badgeText = v.unrentableReason || '忙碌';
    var badgeCls = badgeText === '使用中' ? 'badge-orange' : 'badge-gray';
    html +=
      openCard('opacity:.92') +
      '<div class="vehicle-card-compact">' +
      '<div class="vehicle-thumb" style="opacity:.75">' + antIcon('car-outlined', 32) + '</div>' +
      '<div class="vehicle-info">' +
      '<div class="vehicle-name">' + v.name + '</div>' +
      '<div class="vehicle-meta"><span>SN ' + v.sn + '</span><span>电量 ' + v.batteryPercent + '%</span></div>' +
      '<div style="margin-top:6px"><span class="badge ' + badgeCls + '">' + badgeText + '</span></div>' +
      '<div class="vehicle-actions"><button type="button" class="btn btn-ghost disabled" disabled>暂不可租</button></div>' +
      '</div></div></div>';
  });

  listEl.innerHTML = html;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', demoAutoBoot);
} else {
  demoAutoBoot();
}
