/** 本版本原型统一侧栏 · C端外卖场景-越凡逻辑-20260814 */

function versionNavZone() {
  var path = window.location.pathname || '';
  if (/\/admin\//.test(path)) return 'admin';
  if (/\/demo\/workbench\//.test(path)) return 'workbench';
  if (/\/demo\//.test(path)) return 'demo';
  if (/\/prototype\//.test(path)) return 'prototype-index';
  return 'unknown';
}

function resolveVersionNavHref(href) {
  var zone = versionNavZone();
  if (zone === 'admin') {
    if (href === 'index.html') return '../index.html';
    if (href.startsWith('admin/')) return href.slice('admin/'.length);
    if (href.startsWith('demo/')) return '../' + href;
    return href;
  }
  if (zone === 'workbench') {
    if (href === 'index.html') return '../../index.html';
    if (href.startsWith('admin/')) return '../../' + href;
    if (href.startsWith('demo/workbench/')) return href.slice('demo/workbench/'.length);
    if (href.startsWith('demo/')) return '../' + href.slice('demo/'.length);
    return href;
  }
  if (zone === 'demo') {
    if (href === 'index.html') return '../index.html';
    if (href.startsWith('admin/')) return '../' + href;
    if (href.startsWith('demo/')) return href.slice('demo/'.length);
    return href;
  }
  return href;
}

function resolveDemoNavActiveId(bodyId) {
  if (!bodyId) return '';
  try {
    var params = new URLSearchParams(window.location.search);
    if (bodyId === 'community-select') {
      if (params.get('noLoc') === '1') return 'community-select-noloc';
      if (params.get('last') === 'c4') return 'community-select-last-far';
      if (params.get('last') === 'c2') return 'community-select-last-near';
    }
    if (bodyId === 'takeout-detail-load') {
      var status = params.get('status');
      if (status === 'DELIVERING') return 'takeout-detail-delivering';
      if (status === 'PENDING_PICKUP') return 'takeout-detail-pickup';
    }
    if (bodyId === 'mine') {
      if (params.get('phone') === 'unbound') return 'mine-unbound';
      if (params.get('login') === 'out') return 'mine-logged-out';
    }
    if (bodyId === 'takeout-home' && params.get('community') === 'c5') {
      return 'takeout-home-no-service';
    }
    if (bodyId === 'vehicle-load' && (params.get('demoStatus') === 'DELIVERING' || params.get('demoStatus') === 'delivering')) {
      return 'vehicle-load-delivering';
    }
    if (bodyId === 'vehicle-load' && params.get('demoStatus') === 'PENDING_LOAD' && params.get('demoLoadOpen') === '1') {
      if (params.get('demoRole') === 'guest') return 'vehicle-load-loading-guest';
      return 'vehicle-load-loading-rider';
    }
    if (bodyId === 'takeout-address' || bodyId === 'takeout-address-edit') {
      return 'takeout-address';
    }
  } catch (e) {
    /* ignore */
  }
  return bodyId;
}

function detectVersionNavActiveId() {
  var bodyId =
    document.body &&
    (document.body.getAttribute('data-version-nav') || document.body.getAttribute('data-demo-nav'));
  if (bodyId) return resolveDemoNavActiveId(bodyId);

  var path = window.location.pathname || '';
  var sn = '';
  try {
    sn = new URLSearchParams(window.location.search).get('sn') || '';
  } catch (e) {
    /* ignore */
  }

  if (/\/admin\/C端外卖订单/.test(path)) return 'admin-c-takeout-orders';
  if (/\/admin\/C端用户/.test(path)) return 'admin-c-users';
  if (/\/admin\/C端订单/.test(path)) return 'admin-c-orders';
  if (/\/admin\/小区列表/.test(path)) return 'admin-communities';
  if (/\/admin\/设备列表/.test(path)) return 'admin-devices';
  if (/\/admin\/设备详情/.test(path)) return 'admin-devices';
  if (/\/workbench\/vehicles/.test(path)) return 'wb-vehicles';
  if (/\/workbench\/home-compartment/.test(path)) return 'wb-home';
  if (/\/demo\/index\.html/.test(path) || /\/demo\/?$/.test(path)) return 'demo-hub';
  if (/\/index\.html/.test(path) && !/\/demo\//.test(path)) return 'version-index';
  return '';
}

function versionNavFlatItems() {
  return (VERSION_NAV_GROUPS || []).flatMap(function (g) {
    return g.items || [];
  });
}

function setVersionNavActive(activeId) {
  document.querySelectorAll('[data-version-nav-id]').forEach(function (el) {
    el.classList.toggle('active', el.getAttribute('data-version-nav-id') === activeId);
  });
}

function versionNavIcon(name, size) {
  size = size || 16;
  if (typeof antIcon === 'function') return antIcon(name, size);
  return (
    '<iconify-icon icon="ant-design:' +
    (name || 'link-outlined') +
    '" width="' +
    size +
    '" height="' +
    size +
    '"></iconify-icon>'
  );
}

var DEMO_TAKEOUT_PRICE_STORAGE_KEY = 'demo_takeout_price_tier';

function getSidebarTakeoutPriceTier() {
  try {
    var tier = localStorage.getItem(DEMO_TAKEOUT_PRICE_STORAGE_KEY);
    return tier === 'paid' ? 'paid' : 'zero';
  } catch (e) {
    return 'zero';
  }
}

function setSidebarTakeoutPriceTier(tierId) {
  try {
    localStorage.setItem(DEMO_TAKEOUT_PRICE_STORAGE_KEY, tierId === 'paid' ? 'paid' : 'zero');
  } catch (e) { /* ignore */ }
}

function buildDemoPriceTierSidebarHtml() {
  var tier = getSidebarTakeoutPriceTier();
  return (
    '<div class="demo-sidebar-price-tier">' +
    '<div class="demo-sidebar-price-tier-label">演示配送费</div>' +
    '<div class="demo-sidebar-price-tier-tabs">' +
    '<button type="button" class="demo-sidebar-price-tab' +
    (tier === 'zero' ? ' active' : '') +
    '" data-demo-price-tier="zero">0 元</button>' +
    '<button type="button" class="demo-sidebar-price-tab' +
    (tier === 'paid' ? ' active' : '') +
    '" data-demo-price-tier="paid">1 元</button>' +
    '</div>' +
    '<p class="demo-sidebar-price-tier-hint">切换后新建订单生效</p>' +
    '</div>'
  );
}

function bindDemoPriceTierSidebar() {
  document.querySelectorAll('[data-demo-price-tier]').forEach(function (btn) {
    btn.onclick = function () {
      var next = btn.getAttribute('data-demo-price-tier');
      if (next === getSidebarTakeoutPriceTier()) return;
      setSidebarTakeoutPriceTier(next);
      location.reload();
    };
  });
}

function buildVersionNavSidebarHtml(activeId) {
  var meta = VERSION_NAV_META || {};
  return (
    '<div class="demo-sidebar-head">' +
    '<div class="demo-sidebar-logo rental">' +
    versionNavIcon('shopping-outlined', 20) +
    '</div>' +
    '<div><div class="demo-sidebar-title">' +
    (meta.title || '原型导航') +
    '</div>' +
    '<div class="demo-sidebar-sub">' +
    (meta.badge || meta.versionDir || '') +
    '</div></div></div>' +
    '<nav class="demo-sidebar-nav">' +
    (VERSION_NAV_GROUPS || [])
      .map(function (g) {
        return (
          '<div class="demo-nav-group"><div class="demo-nav-group-title">' +
          g.title +
          '</div>' +
          (g.items || [])
            .map(function (item) {
              var active = item.id === activeId ? ' active' : '';
              return (
                '<a class="demo-nav-item' +
                active +
                '" data-version-nav-id="' +
                item.id +
                '" href="' +
                resolveVersionNavHref(item.href) +
                '">' +
                '<span class="demo-nav-icon">' +
                versionNavIcon(item.icon || 'link-outlined', 16) +
                '</span>' +
                '<span class="demo-nav-label">' +
                (item.label || '') +
                '</span></a>'
              );
            })
            .join('') +
          '</div>'
        );
      })
      .join('') +
    '</nav>' +
    '<div class="demo-sidebar-foot">' +
    buildDemoPriceTierSidebarHtml() +
    (typeof Store !== 'undefined' && Store.resetDemo
      ? '<button type="button" class="demo-reset-btn" onclick="Store.resetDemo()">重置 Demo 数据</button>'
      : '') +
    '<a class="demo-reset-btn demo-sidebar-home" href="' +
    resolveVersionNavHref('index.html') +
    '">版本首页</a>' +
    '<div class="version-nav-sidebar-dir">' +
    (meta.versionDir || '') +
    '</div></div>'
  );
}

function ensureVersionNavSidebar(activeId) {
  var aside = document.querySelector('.version-nav-sidebar');
  if (aside) {
    setVersionNavActive(activeId);
    return aside;
  }

  aside = document.createElement('aside');
  aside.className = 'demo-sidebar version-nav-sidebar';
  aside.innerHTML = buildVersionNavSidebarHtml(activeId);
  return aside;
}

function renderVersionNavAdmin(activeId) {
  var app = document.getElementById('app');
  if (!app) return;

  var aside = ensureVersionNavSidebar(activeId);
  if (!app.querySelector('.version-nav-sidebar')) {
    aside.classList.add('version-nav-sidebar--admin');
    app.insertBefore(aside, app.firstChild);
    app.classList.add('version-nav-admin-layout');
    if (!app.querySelector('.version-nav-main') && app.querySelector('.main')) {
      app.querySelector('.main').classList.add('version-nav-main');
    }
  }
  setVersionNavActive(activeId);
}

function renderVersionNavDemo(activeId) {
  if (document.querySelector('.version-nav-sidebar')) {
    setVersionNavActive(activeId);
    return;
  }

  var aside = ensureVersionNavSidebar(activeId);
  document.body.classList.add('has-demo-sidebar');
  var layout = document.querySelector('.app-layout');
  if (layout) layout.prepend(aside);
  else document.body.prepend(aside);
}

function renderVersionNavHub(activeId) {
  if (document.querySelector('.version-nav-sidebar')) {
    setVersionNavActive(activeId);
    return;
  }

  document.body.classList.add('version-nav-hub-body');
  var aside = ensureVersionNavSidebar(activeId);
  aside.classList.add('version-nav-sidebar--hub');

  var wrap = document.querySelector('.wrap');
  if (wrap) {
    document.body.insertBefore(aside, wrap);
    wrap.classList.add('version-nav-hub-main');
  } else {
    document.body.insertBefore(aside, document.body.firstChild);
  }
}

function shouldBootVersionNav() {
  var body = document.body;
  if (!body || typeof VERSION_NAV_GROUPS === 'undefined') return false;
  if (body.getAttribute('data-version-nav')) return true;
  if (body.getAttribute('data-demo-nav')) return true;
  if (body.getAttribute('data-version-nav-theme')) return true;
  if (body.hasAttribute('data-version-nav-auto')) return true;
  var zone = versionNavZone();
  if (zone === 'admin' || zone === 'workbench') return true;
  if (zone === 'prototype-index') return true;
  if (zone === 'demo' && /\/index\.html/.test(location.pathname)) return true;
  if (zone === 'demo' && body.querySelector('.app-layout')) return true;
  return false;
}

function bootVersionNav() {
  if (!shouldBootVersionNav()) return;
  var activeId = detectVersionNavActiveId();
  var zone = versionNavZone();
  var theme = (document.body && document.body.getAttribute('data-version-nav-theme')) || '';

  if (theme === 'hub' || (zone === 'demo' && /\/index\.html/.test(location.pathname))) {
    renderVersionNavHub(activeId);
    bindDemoPriceTierSidebar();
    return;
  }
  if (zone === 'prototype-index' || (zone === 'unknown' && /\/02-Prototype\/index\.html/.test(location.pathname))) {
    renderVersionNavHub(activeId);
    bindDemoPriceTierSidebar();
    return;
  }
  if (zone === 'admin') {
    renderVersionNavAdmin(activeId);
    bindDemoPriceTierSidebar();
    return;
  }
  if (zone === 'workbench' || zone === 'demo') {
    renderVersionNavDemo(activeId);
  }
  bindDemoPriceTierSidebar();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootVersionNav);
} else {
  bootVersionNav();
}
