/** C 端 · 首页（双场景入口） */
function initHomePage() {
  if (new URLSearchParams(location.search).get('seed') === '1' || !Store.getCommunityId()) {
    Store.setCommunityId('c1');
  }
  var community = Store.getCommunity();
  if (!community) {
    Store.setCommunityId('c1');
    community = Store.getCommunity();
  }
  Store.ensureHomeVehicleListDemo(Store.getCommunityId());

  var navLoc = document.getElementById('nav-loc');
  if (navLoc) {
    navLoc.href = 'community-select.html';
    navLoc.innerHTML = community.name + ' ' + antIcon('down-outlined', 12);
  }
  renderOngoingOrderFloat();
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

function isRentalOngoingOrder(order) {
  if (!order || order.businessType === 'takeout') return false;
  if (order.orderVersion === 2) return order.status === 'in_progress';
  var rule = ORDER_TAB_FILTER_MAP.ongoing;
  return rule.statuses.indexOf(order.status) >= 0;
}

function isTakeoutFloatOrder(order) {
  if (!order || order.businessType !== 'takeout') return false;
  return HOME_FLOAT_TAKEOUT_STATUSES.indexOf(order.status) >= 0;
}

function isHomeFloatOrder(order) {
  return isTakeoutFloatOrder(order) || isRentalOngoingOrder(order);
}

function getOrderSortTime(order) {
  return new Date(order.updatedAt || order.paidAt || order.createdAt).getTime();
}

function getLatestHomeFloatOrder() {
  var eligible = collectAllOrders().filter(isHomeFloatOrder);
  if (!eligible.length) return null;
  eligible.sort(function (a, b) { return getOrderSortTime(b) - getOrderSortTime(a); });
  return eligible[0];
}

function formatFloatRouteSummary(order) {
  if (order.businessType === 'takeout') {
    return order.addressText || '查看订单详情';
  }
  if (order.orderVersion === 2 && order.stops && order.stops.length) {
    var first = order.stops[0].displayName;
    var last = order.stops[order.stops.length - 1].displayName;
    if (order.stops.length > 2) return first + ' → … → ' + last;
    return first + ' → ' + last;
  }
  return order.addressText || order.departureText || '查看订单详情';
}

function getFloatOrderHref(order) {
  if (order.businessType === 'takeout') return orderDetailHref(order);
  if (order.orderVersion === 2) {
    return 'rental-detail-waypoints.html?orderNo=' + encodeURIComponent(order.orderNo);
  }
  return 'rental-detail.html?orderNo=' + encodeURIComponent(order.orderNo);
}

function getFloatStatusText(order) {
  if (typeof orderDisplayStatusLabel === 'function') return orderDisplayStatusLabel(order);
  if (order.businessType === 'takeout') {
    var text = takeoutListStatusLabel(order.status);
    var sub = takeoutSubStatusLabel(order.status);
    if (order.status === 'pending_pay') return '待支付';
    return sub ? text + '·' + sub : text;
  }
  if (order.orderVersion === 2 && typeof getV2StatusLabel === 'function') {
    return getV2StatusLabel(order.status);
  }
  return typeof statusLabel === 'function' ? statusLabel(order.status) : '—';
}

function renderOngoingOrderFloat() {
  var container = document.getElementById('ongoing-order-float');
  if (!container) return;
  var order = getLatestHomeFloatOrder();
  if (!order) {
    container.classList.remove('is-visible');
    container.innerHTML = '';
    document.body.classList.remove('has-ongoing-float');
    return;
  }
  var href = getFloatOrderHref(order);
  var statusText = getFloatStatusText(order);
  var summary = formatFloatRouteSummary(order);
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

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHomePage);
} else {
  initHomePage();
}
