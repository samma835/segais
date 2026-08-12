/** 本版本原型统一侧栏 · 设备运营模式-20260805 */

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
      if (status === 'delivering') return 'takeout-detail-delivering';
      if (status === 'pending_pickup') return 'takeout-detail-pickup';
    }
    if (bodyId === 'mine') {
      if (params.get('phone') === 'unbound') return 'mine-unbound';
      if (params.get('login') === 'out') return 'mine-logged-out';
    }
    if (bodyId === 'vehicle-load' && params.get('demoStatus') === 'delivering') {
      return 'vehicle-load-delivering';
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

  if (/\/admin\/C端订单/.test(path)) return 'admin-c-orders';
  if (/\/admin\/设备列表/.test(path)) return 'admin-devices';
  if (/\/admin\/设备详情/.test(path)) {
    if (sn === 'SN-T9-002') return 'admin-detail-busy';
    return 'admin-detail-idle';
  }
  if (/\/workbench\/vehicles/.test(path)) return 'wb-vehicles';
  if (/\/workbench\/home-compartment/.test(path)) return 'wb-home';
  if (/\/demo\/index\.html/.test(path) || /\/demo\/?$/.test(path)) return 'demo-hub';
  if (/\/prototype\/index\.html/.test(path) || /\/prototype\/?$/.test(path)) return 'version-index';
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

function renderVersionNavAdmin(activeId) {
  var app = document.getElementById('app');
  if (!app || app.querySelector('.version-nav-sidebar-admin')) {
    setVersionNavActive(activeId);
    return;
  }

  if (!app.querySelector('.version-nav-main') && !app.querySelector('.main')) {
    var wrap = document.createElement('div');
    wrap.className = 'version-nav-main';
    while (app.firstChild) wrap.appendChild(app.firstChild);
    app.appendChild(wrap);
  }
  app.classList.add('version-nav-admin-layout');

  var meta = VERSION_NAV_META || {};
  var aside = document.createElement('aside');
  aside.className = 'version-nav-sidebar-admin sidebar';
  aside.innerHTML =
    '<div class="sidebar-logo">' +
    '<div><div class="sidebar-logo-text">' +
    (meta.title || '原型导航') +
    '</div>' +
    (meta.badge ? '<div class="sidebar-badge">' + meta.badge + '</div>' : '') +
    '</div></div>' +
    '<div class="sidebar-scroll">' +
    (VERSION_NAV_GROUPS || [])
      .map(function (g) {
        return (
          '<div class="group-label">' +
          g.title +
          '</div>' +
          (g.items || [])
            .map(function (item) {
              var active = item.id === activeId ? ' active' : '';
              return (
                '<a class="menu-item' +
                active +
                '" data-version-nav-id="' +
                item.id +
                '" href="' +
                resolveVersionNavHref(item.href) +
                '">' +
                (item.label || '') +
                '</a>'
              );
            })
            .join('')
        );
      })
      .join('') +
    '</div>' +
    '<div class="menu-foot">仅本版本页面<br/>' +
    (meta.versionDir || '') +
    '</div>';

  app.insertBefore(aside, app.firstChild);
}

function renderVersionNavDemo(activeId) {
  if (document.querySelector('.demo-sidebar.version-nav-demo')) {
    setVersionNavActive(activeId);
    return;
  }

  var meta = VERSION_NAV_META || {};
  var aside = document.createElement('aside');
  aside.className = 'demo-sidebar version-nav-demo';
  aside.innerHTML =
    '<div class="demo-sidebar-head">' +
    '<div class="demo-sidebar-logo rental">' +
    (typeof antIcon === 'function' ? antIcon('car-outlined', 20) : '') +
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
                (typeof antIcon === 'function' ? antIcon(item.icon || 'link-outlined', 16) : '') +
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
    '<button type="button" class="demo-reset-btn" onclick="typeof Store!==\'undefined\'&&Store.resetDemo&&Store.resetDemo()">重置 Demo 数据</button>' +
    '<a class="demo-reset-btn demo-sidebar-home" href="' +
    resolveVersionNavHref('index.html') +
    '">版本首页</a></div>';

  document.body.classList.add('has-demo-sidebar');
  var layout = document.querySelector('.app-layout');
  if (layout) layout.prepend(aside);
  else document.body.prepend(aside);
}

function renderVersionNavHub(activeId) {
  if (document.querySelector('.version-nav-hub')) {
    setVersionNavActive(activeId);
    return;
  }

  var meta = VERSION_NAV_META || {};
  document.body.classList.add('version-nav-hub-body');
  var aside = document.createElement('aside');
  aside.className = 'version-nav-hub';
  aside.innerHTML =
    '<div class="version-nav-hub-head"><strong>' +
    (meta.title || '原型导航') +
    '</strong><span>' +
    (meta.badge || '') +
    '</span></div>' +
    (VERSION_NAV_GROUPS || [])
      .map(function (g) {
        return (
          '<div class="version-nav-hub-group"><div class="version-nav-hub-group-title">' +
          g.title +
          '</div>' +
          (g.items || [])
            .map(function (item) {
              var active = item.id === activeId ? ' active' : '';
              return (
                '<a class="version-nav-hub-item' +
                active +
                '" data-version-nav-id="' +
                item.id +
                '" href="' +
                resolveVersionNavHref(item.href) +
                '">' +
                (item.label || '') +
                '</a>'
              );
            })
            .join('') +
          '</div>'
        );
      })
      .join('') +
    '<div class="version-nav-hub-foot">' +
    (meta.versionDir || '') +
    '</div>';

  var wrap = document.querySelector('.wrap') || document.body;
  if (wrap === document.body) {
    document.body.insertBefore(aside, document.body.firstChild);
  } else {
    wrap.parentNode.insertBefore(aside, wrap);
    wrap.classList.add('version-nav-hub-main');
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

  if (theme === 'hub' || zone === 'prototype-index' || (zone === 'demo' && /\/index\.html/.test(location.pathname))) {
    renderVersionNavHub(activeId);
    return;
  }
  if (zone === 'admin') {
    renderVersionNavAdmin(activeId);
    return;
  }
  if (zone === 'workbench' || zone === 'demo') {
    renderVersionNavDemo(activeId);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootVersionNav);
} else {
  bootVersionNav();
}
