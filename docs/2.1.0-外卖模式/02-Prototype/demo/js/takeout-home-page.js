/** 我要取外卖 · 车辆列表 */
var TAKEOUT_VEHICLE_THUMB = 'assets/rental-home/images/79793c2c8881edc44f61d25d4a32d907.png';

var TAKEOUT_HOME_COPY = {
  heroTitle: '外卖送到家，不用下楼取',
  heroDesc: '无需接触外卖员，无人车直送房间门口，安全省心',
  step1Desc: '选择送达房间并支付',
  step2Desc: '将开门码备注给外卖员，扫码装货发车',
  step3Desc: '无人车送至房间门口，到站扫码开门取走外卖',
  tagCode: '开门码装货取货',
  tagRoom: '送达房间门口',
};

function applyTakeoutHomeCopy() {
  var titleEl = document.getElementById('takeout-hero-title');
  var descEl = document.getElementById('takeout-hero-desc');
  if (titleEl) titleEl.textContent = TAKEOUT_HOME_COPY.heroTitle;
  if (descEl) descEl.textContent = TAKEOUT_HOME_COPY.heroDesc;
  var s1 = document.getElementById('takeout-step1-desc');
  var s2 = document.getElementById('takeout-step2-desc');
  var s3 = document.getElementById('takeout-step3-desc');
  if (s1) s1.textContent = TAKEOUT_HOME_COPY.step1Desc;
  if (s2) s2.textContent = TAKEOUT_HOME_COPY.step2Desc;
  if (s3) s3.textContent = TAKEOUT_HOME_COPY.step3Desc;
  var codeTag = document.getElementById('takeout-tag-code');
  var roomTag = document.getElementById('takeout-tag-room');
  if (codeTag) codeTag.textContent = TAKEOUT_HOME_COPY.tagCode;
  if (roomTag) roomTag.textContent = TAKEOUT_HOME_COPY.tagRoom;
}

function updateTakeoutPriceTag(vehicles) {
  var priceTag = document.getElementById('takeout-tag-price');
  if (!priceTag) return;
  var prices = (vehicles || [])
    .map(function (v) { return v.perDeliveryPrice; })
    .filter(function (p) { return p != null && p > 0; });
  if (!prices.length) {
    priceTag.textContent = '按单计费';
    return;
  }
  var minPrice = Math.min.apply(null, prices);
  priceTag.textContent = '¥' + formatFenToYuan(minPrice) + '/单';
}

function takeoutBusyStatusLabel(reason) {
  if (!reason) return '使用中';
  if (reason.indexOf('离线') >= 0) return '离线';
  if (reason.indexOf('装货') >= 0 || reason.indexOf('配送') >= 0) return '使用中';
  return reason;
}

function getTakeoutOrderHref(vehicleId) {
  var target = 'takeout-create.html?vehicleId=' + encodeURIComponent(vehicleId);
  if (Store.isPhoneBound()) return target;
  return 'bind-phone.html?redirect=' + encodeURIComponent(target);
}

function renderTakeoutVehicleCard(vehicle, available) {
  var battery = vehicle.batteryPercent != null ? vehicle.batteryPercent + '%' : '—';
  var meta = 'SN ' + vehicle.sn + '｜电量' + battery;
  var statusClass = available ? 'available' : 'busy';
  var statusText = available ? '可下单' : takeoutBusyStatusLabel(vehicle.takeoutReason);
  var cardClass = 'takeout-vehicle-card' + (available ? '' : ' is-busy');
  var actionHtml = available
    ? '<a class="takeout-vehicle-btn primary" href="' + getTakeoutOrderHref(vehicle.id) + '">立即下单<br>¥' + formatFenToYuan(vehicle.perDeliveryPrice) + '</a>'
    : '<button type="button" class="takeout-vehicle-btn disabled" disabled>暂不可下单</button>';
  return '<article class="' + cardClass + '">' +
    '<div class="takeout-vehicle-thumb"><img src="' + TAKEOUT_VEHICLE_THUMB + '" alt="" /></div>' +
    '<div class="takeout-vehicle-info">' +
    '<div class="takeout-vehicle-name">' + vehicle.name + '</div>' +
    '<div class="takeout-vehicle-meta">' + meta + '</div>' +
    '<span class="takeout-vehicle-status ' + statusClass + '">' + statusText + '</span>' +
    '</div>' +
    '<div class="takeout-vehicle-action">' + actionHtml + '</div>' +
    '</article>';
}

function initTakeoutHomePage() {
  if (!Store.getCommunityId()) Store.setCommunityId('c1');
  var community = Store.getCommunity();
  if (!community) {
    Store.setCommunityId('c1');
    community = Store.getCommunity();
  }
  applyTakeoutHomeCopy();
  Store.seedTakeoutDemoOrders();

  var vehicles = Store.getTakeoutVehicles(community.id).slice();
  updateTakeoutPriceTag(vehicles);

  var tipEl = document.getElementById('takeout-tip');
  if (!vehicles.length) {
    if (tipEl) {
      tipEl.style.display = 'block';
      tipEl.textContent = '当前暂无已完整配置（外卖模式、配送单价、放置点）的可下单车辆，请联系运营在设备列表「模式设置」中配置。';
    }
  } else if (!Store.canCreateTakeoutOrder(community.id)) {
    if (tipEl) {
      tipEl.style.display = 'block';
      tipEl.textContent = '当前车辆均忙碌或暂不可用，请稍后再试。';
    }
  } else if (tipEl) {
    tipEl.style.display = 'none';
  }

  renderTakeoutVehicleList(community.id, vehicles);
}

function renderTakeoutVehicleList(communityId, prefetched) {
  var listEl = document.getElementById('vehicle-list');
  var countEl = document.getElementById('vehicle-count');
  if (!listEl || !countEl) return;
  var vehicles = prefetched ? prefetched.slice() : Store.getTakeoutVehicles(communityId).slice();
  var availableList = [];
  var busyList = [];
  vehicles.forEach(function (v) {
    var canOrder = v.takeoutAvailable && Store.canCreateTakeoutOrder(communityId, v.id);
    if (canOrder) availableList.push(v);
    else busyList.push(v);
  });
  countEl.textContent = availableList.length ? availableList.length + ' 辆可下单' : vehicles.length ? '暂无空闲' : '';
  if (!vehicles.length) {
    listEl.innerHTML = '<div class="takeout-vehicle-empty"><h3>暂无外卖车辆</h3><p>本小区暂未开通外卖配送</p></div>';
    return;
  }
  var html = '';
  availableList.forEach(function (v) {
    html += renderTakeoutVehicleCard(v, true);
  });
  busyList.forEach(function (v) {
    html += renderTakeoutVehicleCard(v, false);
  });
  listEl.innerHTML = html;
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initTakeoutHomePage);
else initTakeoutHomePage();
