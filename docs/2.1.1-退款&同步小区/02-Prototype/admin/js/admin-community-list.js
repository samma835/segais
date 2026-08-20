/** 后台 · 小区列表 Mock 数据（本版增量） */
(function (global) {
  var STORAGE_KEY = 'demo_admin_communities_v1';

  var SEED = [
    { id: '246', code: '246', name: '文广大厦', location: '四川省-成都市-新都区-文广大厦', yearBuilt: '--', buildingCount: 0, unitCount: 0, householdCount: 0, photoUrl: '', contactName: '林艺', contactPhone: '18321451454', createdAt: '2026-08-13 11:13:00', haojingCommunityId: '', yuefanPrincipalId: '' },
    { id: '53', code: '53', name: '中通快递小区', location: '四川省-成都市-新都区-中通快递小区', yearBuilt: '2020', buildingCount: 1, unitCount: 1, householdCount: 1, photoUrl: 'https://picsum.photos/seed/community53/48/48', contactName: '杨慧娟', contactPhone: '18321451454', createdAt: '2026-08-13 11:13:00', haojingCommunityId: '', yuefanPrincipalId: '' },
    { id: 'C003', code: 'C003', name: '翠苑一区', location: '浙江省-杭州市-西湖区-翠苑街道', yearBuilt: '2023', buildingCount: 1, unitCount: 1, householdCount: 1, photoUrl: '', contactName: '张三', contactPhone: '13800138000', createdAt: '2026-08-12 10:00:00', haojingCommunityId: '', yuefanPrincipalId: '' },
    { id: 'C004', code: 'C004', name: '阳光花园', location: '浙江省-杭州市-西湖区-文一西路', yearBuilt: '2019', buildingCount: 2, unitCount: 3, householdCount: 4, photoUrl: '', contactName: '李四', contactPhone: '13900139000', createdAt: '2026-08-11 09:30:00', haojingCommunityId: '', yuefanPrincipalId: '' },
    { id: 'C005', code: 'C005', name: '星河湾', location: '浙江省-杭州市-余杭区', yearBuilt: '2021', buildingCount: 1, unitCount: 1, householdCount: 1, photoUrl: '', contactName: '王五', contactPhone: '13700137000', createdAt: '2026-08-10 14:20:00', haojingCommunityId: '', yuefanPrincipalId: '' },
    { id: 'C006', code: 'C006', name: '钱江新城府', location: '浙江省-杭州市-江干区-钱江路', yearBuilt: '2022', buildingCount: 3, unitCount: 6, householdCount: 12, photoUrl: '', contactName: '赵六', contactPhone: '13600136000', createdAt: '2026-08-09 16:45:00', haojingCommunityId: '', yuefanPrincipalId: '' },
    { id: 'C007', code: 'C007', name: '远郊示范小区', location: '浙江省-杭州市-临安区', yearBuilt: '--', buildingCount: 0, unitCount: 0, householdCount: 0, photoUrl: '', contactName: '钱七', contactPhone: '13500135000', createdAt: '2026-08-08 11:00:00', haojingCommunityId: '', yuefanPrincipalId: '' },
    { id: 'C008', code: 'C008', name: '城南雅苑', location: '浙江省-杭州市-滨江区', yearBuilt: '2018', buildingCount: 5, unitCount: 10, householdCount: 80, photoUrl: '', contactName: '孙八', contactPhone: '13400134000', createdAt: '2026-08-07 08:15:00', haojingCommunityId: '', yuefanPrincipalId: '' },
  ];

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
    var existing = loadRaw();
    if (existing && existing.length) return existing;
    saveRaw(SEED);
    return SEED.slice();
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
