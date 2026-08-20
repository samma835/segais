/** 后台 · 越凡同步房间 Mock + 地址树写入 */
(function (global) {
  var STORAGE_ADDRESS = 'demo_address_tree_v1';

  var YUEFAN_LANDMARK_ROWS = [
    { landmarkId: 'lm_yf_001', landmarkName: '5公共卸货点(1号梯旁)', pose: [12.35, 8.72, 1.57], type: '配送点', mapId: 'map_5f_a', mapName: '5层A区地图', floor: '5', unitId: '1d-1u', unitName: '1栋1单元' },
    { landmarkId: 'lm_yf_002', landmarkName: '501', pose: [15.10, 9.20, 0.00], type: '配送点', mapId: 'map_5f_a', mapName: '5层A区地图', floor: '5', unitId: '1d-1u', unitName: '1栋1单元' },
    { landmarkId: 'lm_yf_003', landmarkName: '502', pose: [18.42, 9.18, 0.00], type: '配送点', mapId: 'map_5f_a', mapName: '5层A区地图', floor: '5', unitId: '1d-1u', unitName: '1栋1单元' },
    { landmarkId: 'lm_yf_004', landmarkName: '503', pose: [21.05, 9.15, 0.00], type: '配送点', mapId: 'map_5f_a', mapName: '5层A区地图', floor: '5', unitId: '1d-1u', unitName: '1栋1单元' },
    { landmarkId: 'lm_yf_005', landmarkName: '504', pose: [23.88, 9.12, 0.00], type: '配送点', mapId: 'map_5f_a', mapName: '5层A区地图', floor: '5', unitId: '1d-1u', unitName: '1栋1单元' },
    { landmarkId: 'lm_yf_006', landmarkName: '505', pose: [26.50, 9.10, 0.00], type: '配送点', mapId: 'map_5f_a', mapName: '5层A区地图', floor: '5', unitId: '1d-1u', unitName: '1栋1单元' },
    { landmarkId: 'lm_yf_007', landmarkName: '506', pose: [29.20, 9.08, 0.00], type: '配送点', mapId: 'map_5f_a', mapName: '5层A区地图', floor: '5', unitId: '1d-1u', unitName: '1栋1单元' },
    { landmarkId: 'lm_yf_008', landmarkName: '507', pose: [31.90, 9.05, 0.00], type: '配送点', mapId: 'map_5f_a', mapName: '5层A区地图', floor: '5', unitId: '1d-1u', unitName: '1栋1单元' },
    { landmarkId: 'lm_yf_009', landmarkName: '508', pose: [34.60, 9.02, 0.00], type: '配送点', mapId: 'map_5f_a', mapName: '5层A区地图', floor: '5', unitId: '1d-1u', unitName: '1栋1单元' },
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

  function getCommunityAddressTreeForYuefan(communityId) {
    if (typeof getCommunityAddressTree === 'function') return getCommunityAddressTree(communityId);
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

  function parseUnitParts(unitName) {
    var name = normStr(unitName);
    var buildingNo = '';
    var unitNo = '';
    var m1 = name.match(/(\d+)\s*栋/);
    var m2 = name.match(/(\d+)\s*单元/);
    if (m1) buildingNo = m1[1];
    if (m2) unitNo = m2[1];
    return {
      buildingNo: buildingNo || '1',
      unitNo: unitNo || '1',
    };
  }

  function formatYuefanPose(pose) {
    if (pose == null || pose === '') return '—';
    if (typeof pose === 'string') return pose;
    if (Array.isArray(pose)) {
      return pose.map(function (v) { return Number(v).toFixed(2); }).join(', ');
    }
    if (typeof pose === 'object') {
      var x = pose.x != null ? pose.x : pose[0];
      var y = pose.y != null ? pose.y : pose[1];
      var rad = pose.rad != null ? pose.rad : (pose.yaw != null ? pose.yaw : pose[2]);
      if (x == null && y == null && rad == null) return '—';
      return [Number(x || 0).toFixed(2), Number(y || 0).toFixed(2), Number(rad || 0).toFixed(2)].join(', ');
    }
    return String(pose);
  }

  function normalizeYuefanRoomRow(row, principalId, index) {
    var parts = parseUnitParts(row.unitName);
    return Object.assign({ _rowKey: 'yf_' + index }, row, {
      principalId: principalId,
      buildingId: row.buildingId || 'b_wgds',
      buildingName: row.buildingName || '文广大厦',
      buildingNo: parts.buildingNo,
      unitNo: parts.unitNo,
      poseText: formatYuefanPose(row.pose),
    });
  }

  function findBuilding(tree, buildingNo) {
    var key = normStr(buildingNo);
    return tree.find(function (b) { return normStr(b.name) === key; }) || null;
  }

  function findUnit(building, unitNo, unitId) {
    var key = normStr(unitNo);
    var uid = normStr(unitId);
    return (building.units || []).find(function (u) {
      return normStr(u.name) === key || (uid && normStr(u.yuefanUnitId) === uid);
    }) || null;
  }

  function findRoomByLandmark(unit, landmarkId) {
    var key = normStr(landmarkId);
    if (!key) return null;
    return (unit.rooms || []).find(function (r) { return normStr(r.yuefanLandmarkId) === key; }) || null;
  }

  function findRoomByKeys(unit, landmarkName, floor) {
    var nameKey = normStr(landmarkName);
    var floorKey = normStr(floor);
    return (unit.rooms || []).find(function (r) {
      return normStr(r.name) === nameKey && normStr(r.floor) === floorKey;
    }) || null;
  }

  function nextId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  /** GET /integrations/yuefan/rooms Mock */
  function queryYuefanRooms(principalId) {
    var pid = normStr(principalId);
    if (!pid) return { ok: false, message: '请输入配送主体 ID', items: [] };
    var hit = pid === '101';
    if (!hit) return { ok: true, message: '未查询到房间', items: [] };
    return {
      ok: true,
      message: '查询成功',
      items: YUEFAN_LANDMARK_ROWS.map(function (row, i) {
        return normalizeYuefanRoomRow(row, pid, i);
      }),
    };
  }

  /** POST /admin/communities/{id}/rooms/sync-yuefan Mock */
  function syncYuefanRooms(communityId, principalId, items) {
    var cid = normStr(communityId);
    if (!cid) return { ok: false, message: '小区不存在' };
    if (!items || !items.length) return { ok: false, message: '请至少勾选 1 条房间' };

    var tree = getCommunityAddressTreeForYuefan(cid);
    var added = 0;
    var skipped = 0;
    var yuefanPrincipalId = normStr(principalId);

    items.forEach(function (item) {
      yuefanPrincipalId = normStr(item.principalId) || yuefanPrincipalId;
      var parts = parseUnitParts(item.unitName);
      var buildingNo = normStr(item.buildingNo) || parts.buildingNo;
      var unitNo = normStr(item.unitNo) || parts.unitNo;
      var landmarkName = normStr(item.landmarkName) || normStr(item.roomNo);

      var building = findBuilding(tree, buildingNo);
      if (!building) {
        building = {
          id: nextId('b'),
          name: buildingNo,
          units: [],
        };
        tree.push(building);
      }
      if (!building.units) building.units = [];
      if (!building.yuefanBuildingId && item.buildingId) building.yuefanBuildingId = normStr(item.buildingId);
      if (!building.yuefanBuildingName && item.buildingName) building.yuefanBuildingName = normStr(item.buildingName);

      var unit = findUnit(building, unitNo, item.unitId);
      if (!unit) {
        unit = {
          id: normStr(item.unitId) || nextId('u'),
          name: unitNo,
          yuefanUnitId: normStr(item.unitId),
          yuefanUnitName: normStr(item.unitName),
          rooms: [],
        };
        building.units.push(unit);
      } else {
        if (!unit.yuefanUnitId && item.unitId) unit.yuefanUnitId = normStr(item.unitId);
        if (!unit.yuefanUnitName && item.unitName) unit.yuefanUnitName = normStr(item.unitName);
      }
      if (!unit.rooms) unit.rooms = [];

      if (findRoomByLandmark(unit, item.landmarkId) || findRoomByKeys(unit, landmarkName, item.floor)) {
        skipped += 1;
        return;
      }

      unit.rooms.push({
        id: normStr(item.landmarkId) || nextId('r'),
        name: landmarkName,
        floor: normStr(item.floor),
        yuefanLandmarkId: normStr(item.landmarkId),
        yuefanLandmarkName: landmarkName,
        yuefanPose: item.pose,
        yuefanLandmarkType: normStr(item.type),
        yuefanMapId: normStr(item.mapId),
        yuefanMapName: normStr(item.mapName),
        yuefanBuildingId: normStr(item.buildingId),
        yuefanUnitId: normStr(item.unitId),
        yuefanUnitName: normStr(item.unitName),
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

    if (yuefanPrincipalId && typeof updateCommunityRecord === 'function') {
      updateCommunityRecord(cid, { yuefanPrincipalId: yuefanPrincipalId });
    }

    return {
      ok: true,
      message: '新增 ' + added + ' 条，跳过 ' + skipped + ' 条',
      addedCount: added,
      skippedCount: skipped,
      yuefanPrincipalId: yuefanPrincipalId,
      principalId: yuefanPrincipalId,
    };
  }

  global.queryYuefanRooms = queryYuefanRooms;
  global.syncYuefanRooms = syncYuefanRooms;
  global.formatYuefanPose = formatYuefanPose;
})(typeof window !== 'undefined' ? window : global);
