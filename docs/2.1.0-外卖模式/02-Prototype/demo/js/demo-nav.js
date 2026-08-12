const DEMO_NAV_GROUPS = typeof VERSION_NAV_GROUPS !== 'undefined' ? VERSION_NAV_GROUPS : [];

function navHref(href) {
  if (typeof resolveVersionNavHref === 'function') {
    return resolveVersionNavHref(href.replace(/^\.\.\/admin\//, 'admin/').replace(/^workbench\//, 'demo/workbench/'));
  }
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
  if (typeof VERSION_NAV_GROUPS !== 'undefined' && typeof bootVersionNav === 'function') {
    var resolvedId = activeId;
    if (typeof resolveDemoNavActiveId === 'function') {
      resolvedId = resolveDemoNavActiveId(activeId || document.body.getAttribute('data-demo-nav') || '');
    }
    if (document.querySelector('.demo-sidebar.version-nav-demo')) {
      if (typeof setVersionNavActive === 'function') setVersionNavActive(resolvedId);
      return;
    }
    bootVersionNav();
    if (typeof setVersionNavActive === 'function') setVersionNavActive(resolvedId);
    return;
  }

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
        <div class="demo-sidebar-title">C 端外卖场景</div>
        <div class="demo-sidebar-sub">外卖取件 + 租车双入口</div>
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
  if (typeof setVersionNavActive === 'function' && document.querySelector('[data-version-nav-id]')) {
    var resolvedId = activeId;
    if (typeof resolveDemoNavActiveId === 'function') {
      resolvedId = resolveDemoNavActiveId(activeId);
    }
    setVersionNavActive(resolvedId);
    return;
  }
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
    try {
      Store.ensureHomeVehicleListDemo(Store.getCommunityId());
      Store.ensureRentableDemoVehicle(Store.getCommunityId());
    } catch (e) {
      console.warn('[demo] ensureVehicles failed', e);
    }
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
      '<a href="home.html" class="btn btn-ghost" style="display:inline-block;padding:8px 20px">返回首页</a>' +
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
