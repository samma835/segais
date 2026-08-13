/** 我要租车 · 车辆列表 */
var RENTAL_VEHICLE_THUMB = 'assets/rental-home/images/79793c2c8881edc44f61d25d4a32d907.png';

var RENTAL_HOME_COPY_V1 = {
  tag: '社区共享运力',
  heroTitle: '重物不用扛，机器人送到家',
  desc: '快递堆门口、买菜拎不动、下雨不想多走一段？在小区门口装货，选好楼栋房号一键发车，机器人帮您送到单元门口。',
  step1Desc: '选好送达房号并支付，车辆为您预留',
  step2Title: '门口装货发车',
  step2Desc: '到小区门口放入物品，点击发车即可',
  step3Title: '到家取货',
  step3Desc: '送达后手机提醒，下楼取走就完成',
};
var RENTAL_HOME_COPY_V2 = {
  tag: '多站停靠配送',
  heroTitle: '万物皆可送到家',
  desc: '设定好小区内的起点和终点，机器人自动帮您送，送几站算几站，省心省力',
  step1Desc: '选好起点、途经点与终点并支付',
  step2Title: '车辆经停配送',
  step2Desc: '机器人出发前往起点及终点',
  step3Title: '到站自取货',
  step3Desc: '每站到达后手机提醒，处理完成后点击继续；超时自动前往下一站',
};

function isRentalHomeV2Community(community) {
  return community && community.perStopPrice != null;
}

function applyRentalHomeCopy(community) {
  var isV2 = isRentalHomeV2Community(community);
  var copy = isV2 ? RENTAL_HOME_COPY_V2 : RENTAL_HOME_COPY_V1;
  var tagEl = document.getElementById('rental-intro-tag');
  var titleEl = document.getElementById('rental-hero-title');
  var descEl = document.getElementById('rental-intro-desc');
  if (tagEl) tagEl.textContent = copy.tag;
  if (titleEl) titleEl.textContent = copy.heroTitle;
  if (descEl) descEl.textContent = copy.desc;
  var s1d = document.getElementById('rental-step1-desc');
  var s2t = document.getElementById('rental-step2-title');
  var s2d = document.getElementById('rental-step2-desc');
  var s3t = document.getElementById('rental-step3-title');
  var s3d = document.getElementById('rental-step3-desc');
  if (s1d) s1d.textContent = copy.step1Desc;
  if (s2t) s2t.textContent = copy.step2Title;
  if (s2d) s2d.textContent = copy.step2Desc;
  if (s3t) s3t.textContent = copy.step3Title;
  if (s3d) s3d.textContent = copy.step3Desc;

  var priceTag = document.getElementById('rental-tag-price');
  var refundTag = document.getElementById('rental-tag-refund');
  var stayTag = document.getElementById('rental-tag-stay');
  if (priceTag) {
    if (isV2) {
      priceTag.textContent = '¥' + (community.perStopPrice / 100).toFixed(2) + '/停靠点';
    } else if (community.perUsePrice != null) {
      priceTag.textContent = '按次 ¥' + (community.perUsePrice / 100).toFixed(2);
    }
  }
  if (refundTag) {
    refundTag.textContent = '10分钟内可取消退款';
  }
  if (stayTag) {
    if (isV2) {
      var stayMin = community.waypointStayMinutes != null ? community.waypointStayMinutes : 10;
      stayTag.textContent = '每站最长' + stayMin + '分钟';
    } else {
      stayTag.textContent = community.perUseDurationDesc || '30 分钟内须发车';
    }
  }
}

function initRentalHomePage() {
  var community = Store.getCommunity();
  if (!community) return;
  applyRentalHomeCopy(community);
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
  rentable.forEach(function (v) {
    html += renderRentalVehicleCard(v, true);
  });
  busy.forEach(function (v) {
    html += renderRentalVehicleCard(v, false);
  });
  listEl.innerHTML = html;
  listEl.querySelectorAll('[data-rental-price]').forEach(function (btn) {
    btn.addEventListener('click', showRentalScopeTip);
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initRentalHomePage);
else initRentalHomePage();
