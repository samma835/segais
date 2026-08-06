/** C 端 · 首页（本期：车辆单价展示） */
var HOME_COPY_V2 = {
  tag: '多站停靠配送',
  desc: '在小区内规划起点、途径点与终点，车辆从基站出发依次经停。按停靠点计费，价格因车辆而异。',
  step1Desc: '选好起点、途径点与终点并支付',
  step2Title: '车辆经停配送',
  step2Desc: '车辆从基站出发，依次前往各停靠点',
  step3Title: '到站装卸继续',
  step3Desc: '每站到达后手机提醒，处理完成后点击继续',
};

function applyHomeCopy(community) {
  var tagEl = document.getElementById('home-intro-tag');
  var descEl = document.getElementById('home-intro-desc');
  if (tagEl) tagEl.textContent = HOME_COPY_V2.tag;
  if (descEl) descEl.textContent = HOME_COPY_V2.desc;
  var s1d = document.getElementById('home-step1-desc');
  var s2t = document.getElementById('home-step2-title');
  var s2d = document.getElementById('home-step2-desc');
  var s3t = document.getElementById('home-step3-title');
  var s3d = document.getElementById('home-step3-desc');
  if (s1d) s1d.textContent = HOME_COPY_V2.step1Desc;
  if (s2t) s2t.textContent = HOME_COPY_V2.step2Title;
  if (s2d) s2d.textContent = HOME_COPY_V2.step2Desc;
  if (s3t) s3t.textContent = HOME_COPY_V2.step3Title;
  if (s3d) s3d.textContent = HOME_COPY_V2.step3Desc;
  var priceTag = document.getElementById('home-tag-price');
  var stayTag = document.getElementById('home-tag-stay');
  if (priceTag) priceTag.textContent = '按停靠点计费（价格因车辆而异）';
  if (stayTag && community) {
    var stayMin = community.waypointStayMinutes != null ? community.waypointStayMinutes : 10;
    stayTag.textContent = '每站最长停留 ' + stayMin + ' 分钟';
  }
}

function renderHomeVehicleList(communityId) {
  var listEl = document.getElementById('vehicle-list');
  var countEl = document.getElementById('vehicle-count');
  if (!listEl || !countEl || typeof Store.getHomeVehicleList !== 'function') return;

  var createPage = 'rental-create-waypoints.html';
  var homeList = Store.getHomeVehicleList(communityId);
  var rentalVehicles = homeList.rentalVehicles;
  var rentable = homeList.rentable;
  var busy = homeList.busy;

  countEl.textContent = rentable.length ? rentable.length + ' 辆可租' : '暂无空闲';

  if (!rentalVehicles.length) {
    listEl.innerHTML =
      '<div class="card vehicle-empty">' +
      '<div class="empty-icon">' + antIcon('car-outlined', 44) + '</div>' +
      '<h3>暂无车辆可用</h3>' +
      '<p>本小区暂未开通用户租赁车辆<br/>如有疑问请联系 ' + MOCK.operatorPhone + '</p>' +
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
      '<div class="vehicle-thumb">' + antIcon('car-outlined', 32) + '</div>' +
      '<div class="vehicle-info">' +
      '<div class="vehicle-name">' + v.name + '</div>' +
      '<div class="vehicle-meta"><span>SN ' + v.sn + '</span><span>电量 ' + v.batteryPercent + '%</span></div>' +
      '<div style="margin-top:6px"><span class="badge badge-green">可租用</span></div>' +
      '<div class="vehicle-actions"><a href="' + createPage + '?vehicleId=' + v.id +
      '" class="btn btn-mint">立即租赁 ¥' + formatFenToYuan(getVehicleStopPointUnitPrice(v)) + '</a></div>' +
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
  Store.ensureRentableDemoVehicle(Store.getCommunityId());

  var navLoc = document.getElementById('nav-loc');
  if (navLoc) {
    navLoc.removeAttribute('href');
    navLoc.style.pointerEvents = 'none';
    navLoc.innerHTML = community.name + ' ' + antIcon('down-outlined', 12);
  }
  applyHomeCopy(community);
  renderHomeVehicleList(community.id);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHomePage);
} else {
  initHomePage();
}
