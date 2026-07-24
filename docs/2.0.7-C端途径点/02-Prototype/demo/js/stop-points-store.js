/** 停靠点 Demo 数据（Admin 与 C 端共用） */
var STOP_POINTS_STORAGE_KEY = 'demo_stop_points_v2';
var STOP_POINTS_LEGACY_KEY = 'demo_flat_points_v2';

var STOP_POINT_COMMUNITIES = [
  { id: 'c1', name: '阳光花园' },
  { id: 'c2', name: '翠苑一区' },
  { id: 'c3', name: '星河湾' },
];

function seedStopPoints() {
  return [
    { id: 'sp1', code: 'SP-C1-001', name: '中心花园东门', communityId: 'c1', communityName: '阳光花园', coordinates: '{"lat":30.275,"lng":120.156}', description: '小区主入口东侧', imageUrl: 'https://picsum.photos/seed/sp1/120/80', source: 'synced', enabled: true, manuallyEdited: false, syncedAt: '2026-06-28 10:00', updatedAt: '2026-06-28 10:00' },
    { id: 'sp2', code: 'SP-C1-002', name: '5栋北侧快递柜', communityId: 'c1', communityName: '阳光花园', coordinates: '{"lat":30.276,"lng":120.157}', description: '', imageUrl: 'https://picsum.photos/seed/sp2/120/80', source: 'synced', enabled: true, manuallyEdited: false, syncedAt: '2026-06-28 10:00', updatedAt: '2026-06-28 10:00' },
    { id: 'sp3', code: 'SP-C1-003', name: '会所门口', communityId: 'c1', communityName: '阳光花园', coordinates: '{}', description: '已停用示范', imageUrl: '', source: 'manual', enabled: false, manuallyEdited: true, syncedAt: null, updatedAt: '2026-06-25 14:20' },
    { id: 'sp4', code: 'SP-C2-001', name: '翠苑北门', communityId: 'c2', communityName: '翠苑一区', coordinates: '{"lat":30.278,"lng":120.148}', description: '', imageUrl: '', source: 'manual', enabled: true, manuallyEdited: false, syncedAt: null, updatedAt: '2026-06-20 09:00' },
  ];
}

function migrateStopPointsStorage() {
  if (localStorage.getItem(STOP_POINTS_STORAGE_KEY)) return;
  try {
    var legacy = localStorage.getItem(STOP_POINTS_LEGACY_KEY);
    if (legacy) {
      var list = JSON.parse(legacy);
      list.forEach(function (row) {
        if (row.id && row.id.indexOf('fp') === 0) row.id = row.id.replace(/^fp/, 'sp');
        if (row.code && row.code.indexOf('FP-') === 0) row.code = row.code.replace(/^FP-/, 'SP-');
        if (!row.imageUrl) row.imageUrl = '';
      });
      localStorage.setItem(STOP_POINTS_STORAGE_KEY, JSON.stringify(list));
    }
  } catch (e) { /* ignore */ }
}

function loadStopPoints() {
  migrateStopPointsStorage();
  try {
    var raw = localStorage.getItem(STOP_POINTS_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  var seed = seedStopPoints();
  localStorage.setItem(STOP_POINTS_STORAGE_KEY, JSON.stringify(seed));
  return seed;
}

function saveStopPoints(list) {
  localStorage.setItem(STOP_POINTS_STORAGE_KEY, JSON.stringify(list));
}

function getEnabledStopPoints(communityId) {
  return loadStopPoints().filter(function (p) {
    return p.communityId === communityId && p.enabled !== false;
  });
}

function findStopPointById(communityId, id) {
  return loadStopPoints().find(function (p) {
    return p.communityId === communityId && p.id === id;
  }) || null;
}

function fmtStopPointNow() {
  var d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' +
    String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}
