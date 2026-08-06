/** 设备物料二维码 · 扫码落地（对齐选择小区定位 PRD + 运营模式分支） */

function findVehicleBySn(sn) {
  var key = String(sn || '').trim();
  if (!key) return null;
  if (typeof getVehicle === 'function') {
    var byId = getVehicle(key);
    if (byId) return byId;
  }
  for (var cid in MOCK.vehicles) {
    var list = MOCK.vehicles[cid] || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].sn === key || list[i].id === key) return list[i];
    }
  }
  return null;
}

function getStationCommunityIdsForVehicle(vehicle) {
  if (!vehicle || !MOCK.stationGroups) return [];
  var group = MOCK.stationGroups.find(function (g) {
    return (g.vehicles || []).indexOf(vehicle.id) >= 0;
  });
  if (group && group.communityId) return [group.communityId];
  return (MOCK.communities || []).filter(function (c) { return c.enabled !== false; }).map(function (c) { return c.id; });
}

function resolveQrCommunityId(communityIds) {
  if (!communityIds.length) return null;
  var cached = typeof Store !== 'undefined' ? Store.getCommunityId() : null;
  if (cached && communityIds.indexOf(cached) >= 0) return cached;
  if (communityIds.length === 1) return communityIds[0];
  return null;
}

function buildQrRedirectUrl(sn) {
  return 'vehicle-qr-entry.html?sn=' + encodeURIComponent(sn);
}

function runVehicleQrEntry(sn) {
  var base = findVehicleBySn(sn);
  if (!base) {
    window.location.replace('home.html?seed=1');
    return;
  }

  var vehicle = typeof Store !== 'undefined' && Store.getVehicleState
    ? Store.getVehicleState(base.id) || base
    : base;

  var communityIds = getStationCommunityIdsForVehicle(vehicle);
  var communityId = resolveQrCommunityId(communityIds);
  if (!communityId) {
    window.location.replace('home.html?seed=1');
    return;
  }

  if (typeof Store !== 'undefined') {
    Store.setCommunityId(communityId);
    if (!Store.isPhoneBound()) {
      Store.setPhoneBound((MOCK && MOCK.userPhone) || '13800000000');
    }
  }

  var dest = typeof resolveQrScanDestination === 'function'
    ? resolveQrScanDestination(vehicle)
    : { type: 'home' };

  if (dest.type === 'order' && dest.vehicleId) {
    window.location.replace('rental-create-waypoints.html?vehicleId=' + encodeURIComponent(dest.vehicleId));
    return;
  }

  window.location.replace('home.html?seed=1');
}

function initVehicleQrEntryPage() {
  var sn = new URLSearchParams(location.search).get('sn');
  if (!sn) {
    window.location.replace('home.html?seed=1');
    return;
  }
  runVehicleQrEntry(sn);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initVehicleQrEntryPage);
} else {
  initVehicleQrEntryPage();
}
