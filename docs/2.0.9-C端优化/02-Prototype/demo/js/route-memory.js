/** 下单路线记忆 · 按小区本地缓存 */
var ROUTE_MEMORY_PREFIX = 'rental_last_route_v1_';

function routeMemoryStorageKey(communityId) {
  return ROUTE_MEMORY_PREFIX + communityId;
}

function getLastRoute(communityId) {
  try {
    var raw = localStorage.getItem(routeMemoryStorageKey(communityId));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function setLastRoute(communityId, route) {
  if (!communityId || !route || !route.start || !route.end) return;
  localStorage.setItem(
    routeMemoryStorageKey(communityId),
    JSON.stringify({
      start: route.start,
      waypoints: route.waypoints || [],
      end: route.end,
      savedAt: Date.now(),
    })
  );
}

function clearLastRoute(communityId) {
  localStorage.removeItem(routeMemoryStorageKey(communityId));
}

function validateStopSnapshot(snap, communityId, tree) {
  if (!snap || !snap.pointType) return false;
  if (snap.pointType === 'stop') {
    if (snap.stopPointId) {
      var sp = findStopPointById(communityId, snap.stopPointId);
      return !!(sp && sp.enabled !== false);
    }
    if (snap.pointCode) {
      return getEnabledStopPoints(communityId).some(function (p) {
        return p.code === snap.pointCode;
      });
    }
    return false;
  }
  if (snap.pointType === 'floor') {
    var building = (tree || []).find(function (b) { return b.id === snap.buildingId; });
    if (!building) return false;
    var unit = (building.units || []).find(function (u) { return u.id === snap.unitId; });
    if (!unit) return false;
    return (unit.rooms || []).some(function (r) { return r.id === snap.roomId; });
  }
  return false;
}

function validateLastRoute(route, communityId, tree) {
  if (!route || !route.start || !route.end) return false;
  var stops = [route.start].concat(route.waypoints || []).concat([route.end]);
  for (var i = 0; i < stops.length; i++) {
    if (!validateStopSnapshot(stops[i], communityId, tree)) return false;
  }
  return true;
}

function loadLastRouteOrNull(communityId, tree) {
  var cached = getLastRoute(communityId);
  if (!cached) return null;
  var route = {
    start: cached.start,
    waypoints: cached.waypoints || [],
    end: cached.end,
  };
  if (!validateLastRoute(route, communityId, tree)) {
    clearLastRoute(communityId);
    return null;
  }
  return route;
}
