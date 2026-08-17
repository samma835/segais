/** 我要租车 · Banner + 车辆列表 */
var RENTAL_VEHICLE_THUMB = 'assets/rental-home/images/79793c2c8881edc44f61d25d4a32d907.png';

function initRentalHomePage() {
  var community = Store.getCommunity();
  if (!community) return;
  var bannerRoot = document.getElementById('community-banner-root');
  if (bannerRoot) bannerRoot.innerHTML = renderCommunityBannerHtml(community.id, 'rental');
  try {
    Store.ensureHomeVehicleListDemo(community.id);
    Store.ensureRentableDemoVehicle(community.id);
  } catch (e) { console.warn(e); }
  renderHomeVehicleList(community.id);
}

function showRentalScopeTip() {
  alert('本期原型演示至车辆列表，完整途径点下单请查看「C端二期-途径点」版本。');
}

function rentalBusyStatusLabel(reason) {
  if (!reason) return '使用中';
  if (reason.indexOf('离线') >= 0) return '离线';
  if (reason.indexOf('装货') >= 0) return '装货中';
  if (reason.indexOf('返航') >= 0) return '返航中';
  return reason;
}

function renderRentalVehicleCard(vehicle, available) {
  var battery = vehicle.batteryPercent != null ? vehicle.batteryPercent + '%' : '—';
  var meta = 'SN ' + vehicle.sn + '｜电量' + battery;
  var statusClass = available ? 'available' : 'busy';
  var statusText = available ? '可租用' : rentalBusyStatusLabel(vehicle.unrentableReason);
  var cardClass = 'rental-vehicle-card' + (available ? '' : ' is-busy');
  var btn = available
    ? '<button type="button" class="rental-vehicle-btn primary" data-rental-price="' + vehicle.id + '">立即租赁</button>'
    : '<button type="button" class="rental-vehicle-btn disabled" disabled>暂不可租</button>';
  return '<article class="' + cardClass + '">' +
    '<div class="rental-vehicle-thumb"><img src="' + RENTAL_VEHICLE_THUMB + '" alt="" /></div>' +
    '<div class="rental-vehicle-info">' +
    '<div class="rental-vehicle-name">' + vehicle.name + '</div>' +
    '<div class="rental-vehicle-meta">' + meta + '</div>' +
    '<span class="rental-vehicle-status ' + statusClass + '">' + statusText + '</span>' +
    '</div>' +
    '<div class="rental-vehicle-action">' + btn + '</div>' +
    '</article>';
}

function renderHomeVehicleList(communityId) {
  var listEl = document.getElementById('vehicle-list');
  var countEl = document.getElementById('vehicle-count');
  if (!listEl || !countEl) return;
  var homeList = Store.getHomeVehicleList(communityId);
  var rentalVehicles = homeList.rentalVehicles;
  var rentable = homeList.rentable;
  var busy = homeList.busy;
  countEl.textContent = rentable.length ? rentable.length + ' 辆可租' : '暂无空闲';
  if (!rentalVehicles.length) {
    listEl.innerHTML = '<div class="rental-vehicle-empty"><h3>暂无租赁车辆</h3><p>本小区暂未开通用户租赁</p></div>';
    return;
  }
  var html = '';
  rentable.forEach(function (v) { html += renderRentalVehicleCard(v, true); });
  busy.forEach(function (v) { html += renderRentalVehicleCard(v, false); });
  listEl.innerHTML = html;
  listEl.querySelectorAll('[data-rental-price]').forEach(function (btn) {
    btn.addEventListener('click', showRentalScopeTip);
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initRentalHomePage);
else initRentalHomePage();
