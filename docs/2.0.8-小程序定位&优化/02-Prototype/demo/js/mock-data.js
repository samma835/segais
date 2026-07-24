/** 选择小区 · 定位/搜索 Demo Mock（精简） */
const MOCK = {
  operatorPhone: '400-800-1234',
  /** 服务端配置 communityMatchRadiusKm，默认 5 */
  communityMatchRadiusKm: 5,
  userLocation: { lat: 30.2741, lng: 120.1551 },
  locationAvailable: true,
  communities: [
    {
      id: 'c1',
      name: '阳光花园',
      lat: 30.275,
      lng: 120.156,
      address: '杭州市西湖区文一西路',
      enabled: true,
      perUsePrice: 100,
      rentableVehicleCount: 2,
    },
    {
      id: 'c2',
      name: '翠苑一区',
      lat: 30.278,
      lng: 120.148,
      address: '杭州市西湖区翠苑街道',
      enabled: true,
      perUsePrice: 120,
      rentableVehicleCount: 1,
    },
    {
      id: 'c3',
      name: '星河湾',
      lat: 30.29,
      lng: 120.17,
      address: '杭州市余杭区',
      enabled: true,
      perUsePrice: 150,
      rentableVehicleCount: 0,
    },
    {
      id: 'c4',
      name: '钱江新城府',
      lat: 30.246,
      lng: 120.21,
      address: '杭州市江干区钱江路',
      enabled: true,
      perUsePrice: 180,
      rentableVehicleCount: 3,
    },
    {
      id: 'c5',
      name: '未开通示范小区',
      lat: 30.31,
      lng: 120.2,
      address: '仅后台可见',
      enabled: false,
      perUsePrice: 100,
      rentableVehicleCount: 0,
    },
  ],
};

function haversineM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

function getUserLocation() {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('noLoc') === '1') {
    return null;
  }
  if (MOCK.locationAvailable === false) return null;
  return MOCK.userLocation;
}

function getMatchRadiusMeters() {
  const km = Number(MOCK.communityMatchRadiusKm);
  const safeKm = Number.isFinite(km) && km > 0 ? km : 5;
  return Math.round(safeKm * 1000);
}

function getMatchRadiusKm() {
  return getMatchRadiusMeters() / 1000;
}

function formatDistance(m) {
  if (m == null || !Number.isFinite(m)) return '';
  if (m < 1000) return Math.round(m) + ' m';
  return (m / 1000).toFixed(1) + ' km';
}

function countRentableVehicles(communityId) {
  const c = getCommunity(communityId);
  return c && typeof c.rentableVehicleCount === 'number' ? c.rentableVehicleCount : 0;
}

function getCommunity(id) {
  return MOCK.communities.find((c) => c.id === id) || null;
}

function getEnabledCommunities() {
  return MOCK.communities
    .filter((c) => c.enabled)
    .map((c) =>
      Object.assign({}, c, {
        rentableVehicleCount: countRentableVehicles(c.id),
      })
    );
}

/** 附近小区：直线距离 ≤ radius，升序 */
function getNearbyCommunities(lat, lng, radiusM) {
  const radius = radiusM != null ? radiusM : getMatchRadiusMeters();
  return MOCK.communities
    .filter((c) => c.enabled)
    .map((c) => ({
      ...c,
      distanceM: haversineM(lat, lng, c.lat, c.lng),
      rentableVehicleCount: countRentableVehicles(c.id),
    }))
    .filter((c) => c.distanceM <= radius)
    .sort((a, b) => a.distanceM - b.distanceM);
}

/** 名称搜索：全部已启用小区，不限半径 */
function searchCommunities(keyword, loc) {
  const k = (keyword || '').trim();
  if (!k) return [];
  const baseLoc = loc || getUserLocation();
  return MOCK.communities
    .filter((c) => c.enabled && c.name.includes(k))
    .map((c) => ({
      ...c,
      distanceM: baseLoc ? haversineM(baseLoc.lat, baseLoc.lng, c.lat, c.lng) : null,
      rentableVehicleCount: countRentableVehicles(c.id),
    }))
    .sort((a, b) => {
      if (a.distanceM == null && b.distanceM == null) return 0;
      if (a.distanceM == null) return 1;
      if (b.distanceM == null) return -1;
      return a.distanceM - b.distanceM;
    });
}
