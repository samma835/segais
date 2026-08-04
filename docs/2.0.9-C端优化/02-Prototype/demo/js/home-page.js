/** C 端 · 租赁首页（体验优化版） */
var HOME_COPY_V1 = {
  tag: '社区共享运力',
  desc: '快递堆门口、买菜拎不动、下雨不想多走一段？在小区门口装货，选好楼栋房号一键发车，机器人帮您送到单元门口。平均20分钟内送达，省心又省力。',
  step1Desc: '选好送达房号并支付，车辆为您预留',
  step2Title: '门口装货发车',
  step2Desc: '到小区门口放入物品，点击发车即可',
  step3Title: '到家取货',
  step3Desc: '送达后手机提醒，下楼取走就完成',
};
var HOME_COPY_V2 = {
  tag: '多站停靠配送',
  desc: '在小区内规划起点、途径点与终点，车辆从基站出发依次经停，帮您把快递和杂物送到多个点位。按停靠点计费，省心省力。',
  step1Desc: '选好起点、途径点与终点并支付',
  step2Title: '车辆经停配送',
  step2Desc: '车辆从基站出发，依次前往各停靠点',
  step3Title: '到站装卸继续',
  step3Desc: '每站到达后手机提醒，处理完成后点击继续；超时自动前往下一站',
};

var HOME_TABS = [
  { id: 'home', label: '首页', icon: 'home-outlined', href: 'home.html' },
  { id: 'orders', label: '订单', icon: 'file-text-outlined', href: 'orders.html' },
  { id: 'mine', label: '我的', icon: 'user-outlined', href: 'mine.html' },
];

function isHomeV2Community(community) {
  return community && community.perStopPrice != null;
}

function applyHomeCopy(community) {
  var isV2 = isHomeV2Community(community);
  var copy = isV2 ? HOME_COPY_V2 : HOME_COPY_V1;
  var tagEl = document.getElementById('home-intro-tag');
  var descEl = document.getElementById('home-intro-desc');
  if (tagEl) tagEl.textContent = copy.tag;
  if (descEl) descEl.textContent = copy.desc;
  var s1d = document.getElementById('home-step1-desc');
  var s2t = document.getElementById('home-step2-title');
  var s2d = document.getElementById('home-step2-desc');
  var s3t = document.getElementById('home-step3-title');
  var s3d = document.getElementById('home-step3-desc');
  if (s1d) s1d.textContent = copy.step1Desc;
  if (s2t) s2t.textContent = copy.step2Title;
  if (s2d) s2d.textContent = copy.step2Desc;
  if (s3t) s3t.textContent = copy.step3Title;
  if (s3d) s3d.textContent = copy.step3Desc;

  var priceTag = document.getElementById('home-tag-price');
  var stayTag = document.getElementById('home-tag-stay');
  if (priceTag) {
    if (isV2) {
      priceTag.textContent = '按停靠点 ¥' + (community.perStopPrice / 100).toFixed(2) + '/停靠点';
    } else if (community.perUsePrice != null) {
      priceTag.textContent = '按次 ¥' + (community.perUsePrice / 100).toFixed(2);
    }
  }
  if (stayTag) {
    if (isV2) {
      var stayMin = community.waypointStayMinutes != null ? community.waypointStayMinutes : 10;
      stayTag.textContent = '每站最长停留 ' + stayMin + ' 分钟';
    } else {
      stayTag.textContent = community.perUseDurationDesc || '30 分钟内须发车';
    }
  }
}

function rentalEntryHref(targetHref) {
  if (typeof Store !== 'undefined' && Store.isPhoneBound && !Store.isPhoneBound()) {
    return 'bind-phone.html?redirect=' + encodeURIComponent(targetHref);
  }
  return targetHref;
}

function getHomeCreatePage(community) {
  if (community && community.perStopPrice != null) {
    return 'rental-create-waypoints.html';
  }
  return 'rental-create.html';
}

function getOrderSortTime(order) {
  return order.updatedAt || order.paidAt || order.createdAt || 0;
}

function collectAllOrders() {
  var map = {};
  function add(list) {
    (list || []).forEach(function (o) {
      if (o && o.orderNo) map[o.orderNo] = o;
    });
  }
  if (typeof Store !== 'undefined' && Store.getOrders) add(Store.getOrders());
  if (typeof StoreV2 !== 'undefined' && StoreV2.getOrders) add(StoreV2.getOrders());
  if (typeof seedV2DemoOrders === 'function') {
    var seeds = seedV2DemoOrders();
    Object.keys(seeds).forEach(function (k) { add([seeds[k]]); });
  }
  return Object.keys(map).map(function (k) { return map[k]; });
}

function isOngoingOrder(order) {
  if (!order) return false;
  if (order.orderVersion === 2) return order.status === 'in_progress';
  var rule = ORDER_TAB_FILTER_MAP.ongoing;
  return rule.statuses.indexOf(order.status) >= 0;
}

function getLatestOngoingOrder() {
  var ongoing = collectAllOrders().filter(isOngoingOrder);
  if (!ongoing.length) return null;
  ongoing.sort(function (a, b) { return getOrderSortTime(b) - getOrderSortTime(a); });
  return ongoing[0];
}

function formatOrderRouteSummary(order) {
  if (order.orderVersion === 2 && order.stops && order.stops.length) {
    var first = order.stops[0].displayName;
    var last = order.stops[order.stops.length - 1].displayName;
    if (order.stops.length > 2) {
      return first + ' → … → ' + last;
    }
    return first + ' → ' + last;
  }
  return order.addressText || '查看订单详情';
}

function getOrderDetailHref(order) {
  if (order.orderVersion === 2) {
    return 'rental-detail-waypoints.html?orderNo=' + encodeURIComponent(order.orderNo);
  }
  return 'rental-detail.html?orderNo=' + encodeURIComponent(order.orderNo);
}

function getOrderStatusLabel(order) {
  if (order.orderVersion === 2 && typeof getV2StatusLabel === 'function') {
    return getV2StatusLabel(order.status);
  }
  return typeof statusLabel === 'function' ? statusLabel(order.status) : order.status;
}

function renderOngoingOrderFloat() {
  var container = document.getElementById('ongoing-order-float');
  if (!container) return;
  var order = getLatestOngoingOrder();
  if (!order) {
    container.innerHTML = '';
    container.classList.remove('is-visible');
    document.body.classList.remove('has-ongoing-float');
    return;
  }
  var summary = formatOrderRouteSummary(order);
  var statusText = getOrderStatusLabel(order);
  var href = getOrderDetailHref(order);
  container.classList.add('is-visible');
  document.body.classList.add('has-ongoing-float');
  container.innerHTML =
    '<a class="ongoing-float-card" href="' + href + '" title="查看进行中订单">' +
    '<div class="ongoing-float-body">' +
    '<div class="ongoing-float-top">' +
    '<span class="badge badge-blue ongoing-float-badge">' + statusText + '</span>' +
    '<span class="ongoing-float-meta">' + (order.vehicleName || '') + '</span>' +
    '</div>' +
    '<div class="ongoing-float-route">' + summary + '</div>' +
    '</div>' +
    '<span class="ongoing-float-arrow">' + antIcon('right-outlined', 14) + '</span>' +
    '</a>';
}

function renderHomeTabBar(activeId) {
  var shell = document.querySelector('.phone-shell');
  if (!shell || document.querySelector('.page.no-tab')) return;
  var existing = shell.querySelector('.tab-bar');
  if (existing) existing.remove();
  var bar = document.createElement('nav');
  bar.className = 'tab-bar';
  bar.innerHTML = HOME_TABS.map(function (t) {
    return (
      '<a class="tab-item' +
      (t.id === activeId ? ' active' : '') +
      '" href="' +
      t.href +
      '" data-tab-guard="1">' +
      '<span class="tab-icon">' +
      antIcon(t.icon, 22) +
      '</span>' +
      '<span class="tab-label">' +
      t.label +
      '</span></a>'
    );
  }).join('');
  shell.appendChild(bar);
  bar.querySelectorAll('[data-tab-guard]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!Store.getCommunityId()) {
        e.preventDefault();
        window.location.href = 'community-select.html';
      }
    });
  });
}

function renderHomeVehicleList(communityId) {
  var listEl = document.getElementById('vehicle-list');
  var countEl = document.getElementById('vehicle-count');
  if (!listEl || !countEl || typeof Store.getHomeVehicleList !== 'function') return;

  var community = typeof Store.getCommunity === 'function' ? Store.getCommunity() : null;
  var createPage = getHomeCreatePage(community);
  var communitySelectHref = 'community-select.html';

  var homeList = Store.getHomeVehicleList(communityId);
  var rentalVehicles = homeList.rentalVehicles;
  var rentable = homeList.rentable;
  var busy = homeList.busy;

  countEl.textContent = rentable.length ? rentable.length + ' 辆可租' : '暂无空闲';

  if (!rentalVehicles.length) {
    listEl.innerHTML =
      '<div class="card vehicle-empty">' +
      '<div class="empty-icon">' +
      antIcon('car-outlined', 44) +
      '</div>' +
      '<h3>暂无车辆可用</h3>' +
      '<p>本小区暂未开放租赁模式车辆<br/>如有疑问请联系 ' +
      MOCK.operatorPhone +
      '</p>' +
      '<a href="' +
      communitySelectHref +
      '" class="btn btn-ghost" style="display:inline-block;padding:8px 20px">切换小区</a>' +
      '</div>';
    return;
  }

  var html = '';
  var cardIndex = 0;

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
      '<div class="vehicle-thumb">' +
      antIcon('car-outlined', 32) +
      '</div>' +
      '<div class="vehicle-info">' +
      '<div class="vehicle-name">' +
      v.name +
      '</div>' +
      '<div class="vehicle-meta"><span>SN ' +
      v.sn +
      '</span><span>电量 ' +
      v.batteryPercent +
      '%</span></div>' +
      '<div style="margin-top:6px"><span class="badge badge-green">可租用</span></div>' +
      '<div class="vehicle-actions"><a href="' +
      rentalEntryHref(createPage + '?vehicleId=' + v.id) +
      '" class="btn btn-mint">立即租赁</a></div>' +
      '</div></div></div>';
  });

  busy.forEach(function (v) {
    var badgeText = v.unrentableReason || '忙碌';
    var badgeCls = badgeText === '使用中' ? 'badge-orange' : 'badge-gray';
    html +=
      openCard('opacity:.92') +
      '<div class="vehicle-card-compact">' +
      '<div class="vehicle-thumb" style="opacity:.75">' +
      antIcon('car-outlined', 32) +
      '</div>' +
      '<div class="vehicle-info">' +
      '<div class="vehicle-name">' +
      v.name +
      '</div>' +
      '<div class="vehicle-meta"><span>SN ' +
      v.sn +
      '</span><span>电量 ' +
      v.batteryPercent +
      '%</span></div>' +
      '<div style="margin-top:6px"><span class="badge ' +
      badgeCls +
      '">' +
      badgeText +
      '</span></div>' +
      '<div class="vehicle-actions"><button type="button" class="btn btn-ghost disabled" disabled>暂不可租</button></div>' +
      '</div></div></div>';
  });

  listEl.innerHTML = html;
}

function initHomePage() {
  if (new URLSearchParams(location.search).get('seed') === '1') {
    if (!Store.getCommunityId()) Store.setCommunityId('c1');
  } else if (!Store.getCommunityId()) {
    Store.setCommunityId('c1');
  }

  var community = Store.getCommunity();
  if (!Store.getCommunityId() || !community) {
    window.location.href = 'community-select.html';
    return false;
  }

  Store.ensureHomeVehicleListDemo(Store.getCommunityId());
  Store.ensureRentableDemoVehicle(Store.getCommunityId());

  renderHomeTabBar('home');

  var navLoc = document.getElementById('nav-loc');
  if (navLoc) {
    navLoc.href = 'community-select.html';
    navLoc.innerHTML = community.name + ' ' + antIcon('down-outlined', 12);
  }
  applyHomeCopy(community);
  renderHomeVehicleList(community.id);
  renderOngoingOrderFloat();
  return true;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHomePage);
} else {
  initHomePage();
}
