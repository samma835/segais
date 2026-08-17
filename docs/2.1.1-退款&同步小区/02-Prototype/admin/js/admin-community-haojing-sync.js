/** 后台 · 豪鲸同步房间 Mock + 地址树写入 */
(function (global) {
  var STORAGE_ADDRESS = 'demo_address_tree_v1';

  var HAOJING_SAMPLE = [
    { communityId: '246', housetypeId: '1789', buildingNo: '1', unitNo: '1', floor: '5', roomNo: '5公共卸货点(1号梯旁)' },
    { communityId: '246', housetypeId: '1766', buildingNo: '1', unitNo: '1', floor: '5', roomNo: '501' },
    { communityId: '246', housetypeId: '1767', buildingNo: '1', unitNo: '1', floor: '5', roomNo: '502' },
    { communityId: '246', housetypeId: '1768', buildingNo: '1', unitNo: '1', floor: '5', roomNo: '503' },
    { communityId: '246', housetypeId: '1769', buildingNo: '1', unitNo: '1', floor: '5', roomNo: '504' },
    { communityId: '246', housetypeId: '1770', buildingNo: '1', unitNo: '1', floor: '5', roomNo: '505' },
    { communityId: '246', housetypeId: '1771', buildingNo: '1', unitNo: '1', floor: '5', roomNo: '506' },
    { communityId: '246', housetypeId: '1772', buildingNo: '1', unitNo: '1', floor: '5', roomNo: '507' },
    { communityId: '246', housetypeId: '1773', buildingNo: '1', unitNo: '1', floor: '5', roomNo: '508' },
  ];

  function loadAddressOverrides() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_ADDRESS) || '{}');
    } catch (e) {
      return {};
    }
  }

  function saveAddressOverrides(map) {
    localStorage.setItem(STORAGE_ADDRESS, JSON.stringify(map));
  }

  function cloneJson(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function getCommunityAddressTree(communityId) {
    var overrides = loadAddressOverrides();
    if (overrides[communityId]) return cloneJson(overrides[communityId]);
    if (typeof MOCK !== 'undefined' && MOCK.addressTree && MOCK.addressTree[communityId]) {
      return cloneJson(MOCK.addressTree[communityId]);
    }
    return [];
  }

  function normStr(v) {
    return v == null ? '' : String(v).trim();
  }

  function findBuilding(tree, buildingNo) {
    var key = normStr(buildingNo);
    return tree.find(function (b) { return normStr(b.name) === key; }) || null;
  }

  function findUnit(building, unitNo) {
    var key = normStr(unitNo);
    return (building.units || []).find(function (u) { return normStr(u.name) === key; }) || null;
  }

  function findRoom(unit, roomNo, floor) {
    var rKey = normStr(roomNo);
    var fKey = normStr(floor);
    return (unit.rooms || []).find(function (r) {
      return normStr(r.name) === rKey && normStr(r.floor) === fKey;
    }) || null;
  }

  function nextId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  /** GET /integrations/haojing/rooms Mock */
  function queryHaojingRooms(vehicleSn) {
    var sn = normStr(vehicleSn);
    if (!sn) return { ok: false, message: '请输入无人车 SN', items: [] };
    var hit = sn.toUpperCase() === 'YF001' || sn.toLowerCase() === 'id043';
    if (!hit) return { ok: true, message: '未查询到房间', items: [] };
    return {
      ok: true,
      message: '查询成功',
      items: HAOJING_SAMPLE.map(function (row, i) {
        return Object.assign({ _rowKey: 'hj_' + i }, row);
      }),
    };
  }

  /** POST /admin/communities/{id}/rooms/sync-haojing Mock */
  function syncHaojingRooms(communityId, vehicleSn, items) {
    var cid = normStr(communityId);
    if (!cid) return { ok: false, message: '小区不存在' };
    if (!items || !items.length) return { ok: false, message: '请至少勾选 1 条房间' };

    var tree = getCommunityAddressTree(cid);
    var added = 0;
    var skipped = 0;
    var haojingCommunityId = '';

    items.forEach(function (item) {
      haojingCommunityId = normStr(item.communityId) || haojingCommunityId;
      var building = findBuilding(tree, item.buildingNo);
      if (!building) {
        building = {
          id: nextId('b'),
          name: normStr(item.buildingNo),
          units: [],
        };
        tree.push(building);
      }
      if (!building.units) building.units = [];

      var unit = findUnit(building, item.unitNo);
      if (!unit) {
        unit = {
          id: nextId('u'),
          name: normStr(item.unitNo),
          rooms: [],
        };
        building.units.push(unit);
      }
      if (!unit.rooms) unit.rooms = [];

      if (findRoom(unit, item.roomNo, item.floor)) {
        skipped += 1;
        return;
      }

      unit.rooms.push({
        id: nextId('r'),
        name: normStr(item.roomNo),
        floor: normStr(item.floor),
        housetypeId: normStr(item.housetypeId),
      });
      added += 1;
    });

    var overrides = loadAddressOverrides();
    overrides[cid] = tree;
    saveAddressOverrides(overrides);

    if (typeof MOCK !== 'undefined') {
      if (!MOCK.addressTree) MOCK.addressTree = {};
      MOCK.addressTree[cid] = cloneJson(tree);
    }

    if (haojingCommunityId && typeof updateCommunityRecord === 'function') {
      updateCommunityRecord(cid, { haojingCommunityId: haojingCommunityId });
    }

    return {
      ok: true,
      message: '新增 ' + added + ' 条，跳过 ' + skipped + ' 条',
      addedCount: added,
      skippedCount: skipped,
      haojingCommunityId: haojingCommunityId,
      vehicleSn: normStr(vehicleSn),
    };
  }

  global.queryHaojingRooms = queryHaojingRooms;
  global.syncHaojingRooms = syncHaojingRooms;
  global.getCommunityAddressTree = getCommunityAddressTree;
  global.HAOJING_ADDRESS_STORAGE_KEY = STORAGE_ADDRESS;
})(typeof window !== 'undefined' ? window : global);
