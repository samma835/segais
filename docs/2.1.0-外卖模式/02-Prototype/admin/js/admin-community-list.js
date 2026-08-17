/** 后台 · 小区列表 Mock 数据（与 C 端 MOCK.communities 同源） */
(function (global) {
  var STORAGE_KEY = 'demo_admin_communities_v2';
  var SEED_VERSION = 'mock_unified_v1';

  var ADMIN_META = {
    c1: { code: 'C004', contactName: '李四', contactPhone: '13900139000', yearBuilt: '2019', buildingCount: 2, unitCount: 3, householdCount: 4, createdAt: '2026-08-11 09:30:00' },
    c2: { code: 'C003', contactName: '张三', contactPhone: '13800138000', yearBuilt: '2023', buildingCount: 1, unitCount: 1, householdCount: 1, createdAt: '2026-08-12 10:00:00' },
    c3: { code: 'C005', contactName: '王五', contactPhone: '13700137000', yearBuilt: '2021', buildingCount: 1, unitCount: 1, householdCount: 1, createdAt: '2026-08-10 14:20:00' },
    c4: { code: 'C006', contactName: '赵六', contactPhone: '13600136000', yearBuilt: '2022', buildingCount: 3, unitCount: 6, householdCount: 12, createdAt: '2026-08-09 16:45:00' },
    c5: { code: 'C007', contactName: '周七', contactPhone: '13500135000', yearBuilt: '2020', buildingCount: 1, unitCount: 2, householdCount: 2, createdAt: '2026-08-08 11:00:00' },
  };

  function buildAdminCommunitySeed() {
    var communities = (typeof MOCK !== 'undefined' && MOCK.communities) ? MOCK.communities : [];
    return communities.map(function (c) {
      var meta = ADMIN_META[c.id] || {};
      return {
        id: c.id,
        code: meta.code || String(c.id).toUpperCase(),
        name: c.name,
        location: c.address || '',
        yearBuilt: meta.yearBuilt || '—',
        buildingCount: meta.buildingCount || 0,
        unitCount: meta.unitCount || 0,
        householdCount: meta.householdCount || 0,
        photoUrl: '',
        contactName: meta.contactName || '—',
        contactPhone: meta.contactPhone || '—',
        createdAt: meta.createdAt || '2026-08-11 09:30:00',
        haojingCommunityId: '',
        enabled: c.enabled !== false,
      };
    });
  }

  function loadRaw() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return null;
  }

  function saveRaw(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  function ensureSeed() {
    var ver = localStorage.getItem(STORAGE_KEY + '_ver');
    if (ver !== SEED_VERSION) {
      var seed = buildAdminCommunitySeed();
      saveRaw(seed);
      localStorage.setItem(STORAGE_KEY + '_ver', SEED_VERSION);
      return seed;
    }
    var existing = loadRaw();
    if (existing && existing.length) return existing;
    var fresh = buildAdminCommunitySeed();
    saveRaw(fresh);
    localStorage.setItem(STORAGE_KEY + '_ver', SEED_VERSION);
    return fresh;
  }

  function getAdminCommunities() {
    return ensureSeed().slice();
  }

  function updateCommunityRecord(communityId, patch) {
    var list = ensureSeed();
    var idx = list.findIndex(function (c) { return c.id === communityId; });
    if (idx < 0) return null;
    list[idx] = Object.assign({}, list[idx], patch);
    saveRaw(list);
    return list[idx];
  }

  function filterCommunities(list, filters) {
    var code = (filters.code || '').trim();
    var name = (filters.name || '').trim();
    var contact = (filters.contact || '').trim();
    var phone = (filters.phone || '').trim();
    return list.filter(function (row) {
      if (code && String(row.code).indexOf(code) < 0) return false;
      if (name && row.name.indexOf(name) < 0) return false;
      if (contact && row.contactName.indexOf(contact) < 0) return false;
      if (phone && row.contactPhone.indexOf(phone) < 0) return false;
      return true;
    });
  }

  global.getAdminCommunities = getAdminCommunities;
  global.updateCommunityRecord = updateCommunityRecord;
  global.filterCommunities = filterCommunities;
  global.ADMIN_COMMUNITY_STORAGE_KEY = STORAGE_KEY;
})(typeof window !== 'undefined' ? window : global);
