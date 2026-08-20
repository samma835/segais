/** 后台 · 三方房间同步差异对比（豪鲸 / 越凡共用） */
(function (global) {
  function normStr(v) {
    return v == null ? '' : String(v).trim();
  }

  function cloneJson(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /** 本系统地址树行 → 缺失 Tab 展示字段（楼栋/单元/楼层/房间，各含 ID + 名称） */
  function toLocalSystemRoomRow(building, unit, room, localKey) {
    return {
      buildingId: normStr(building.id),
      buildingName: normStr(building.name),
      unitId: normStr(unit.id),
      unitName: normStr(unit.name),
      floorId: normStr(room.floorId != null ? room.floorId : room.floor),
      floorName: normStr(room.floorName != null ? room.floorName : room.floor),
      roomId: normStr(room.id),
      roomName: normStr(room.name),
      _localKey: localKey,
      _source: 'local',
    };
  }

  function flattenLocalHaojingRooms(tree) {
    var rows = [];
    (tree || []).forEach(function (building) {
      (building.units || []).forEach(function (unit) {
        (unit.rooms || []).forEach(function (room) {
          var localKey = [building.name, unit.name, room.floor, room.name].map(normStr).join('|');
          rows.push(toLocalSystemRoomRow(building, unit, room, localKey));
        });
      });
    });
    return rows;
  }

  function flattenLocalYuefanRooms(tree) {
    var rows = [];
    (tree || []).forEach(function (building) {
      (building.units || []).forEach(function (unit) {
        (unit.rooms || []).forEach(function (room) {
          var localKey = normStr(room.yuefanLandmarkId || room.id);
          rows.push(toLocalSystemRoomRow(building, unit, room, localKey));
        });
      });
    });
    return rows;
  }

  function haojingRemoteKey(item) {
    return [item.buildingNo, item.unitNo, item.floor, item.roomNo].map(normStr).join('|');
  }

  function yuefanRemoteKey(item) {
    return normStr(item.landmarkId);
  }

  function diffByKey(remoteItems, localRows, keyFn) {
    var remoteMap = {};
    var localMap = {};
    (remoteItems || []).forEach(function (item) {
      var key = keyFn(item);
      if (key) remoteMap[key] = item;
    });
    (localRows || []).forEach(function (row) {
      var key = row._localKey || keyFn(row);
      if (key) localMap[key] = row;
    });

    var remoteOnly = [];
    var localOnly = [];
    Object.keys(remoteMap).forEach(function (key) {
      if (!localMap[key]) remoteOnly.push(cloneJson(remoteMap[key]));
    });
    Object.keys(localMap).forEach(function (key) {
      if (!remoteMap[key]) localOnly.push(cloneJson(localMap[key]));
    });

    return {
      remoteOnly: remoteOnly,
      localOnly: localOnly,
      matchedCount: Object.keys(remoteMap).filter(function (key) { return !!localMap[key]; }).length,
    };
  }

  function diffHaojingRooms(communityId, remoteItems) {
    if (typeof getCommunityAddressTree !== 'function') {
      return { ok: false, message: '地址树不可用', remoteOnly: [], localOnly: [] };
    }
    var tree = getCommunityAddressTree(communityId);
    var localRows = flattenLocalHaojingRooms(tree);
    var diff = diffByKey(remoteItems, localRows, haojingRemoteKey);
    return Object.assign({ ok: true, message: '差异查询成功' }, diff);
  }

  function diffYuefanRooms(communityId, remoteItems) {
    var treeFn = typeof getCommunityAddressTree === 'function'
      ? getCommunityAddressTree
      : (typeof getCommunityAddressTreeForYuefan === 'function' ? getCommunityAddressTreeForYuefan : null);
    if (!treeFn) {
      return { ok: false, message: '地址树不可用', remoteOnly: [], localOnly: [] };
    }
    var tree = treeFn(communityId);
    var localRows = flattenLocalYuefanRooms(tree);
    var diff = diffByKey(remoteItems, localRows, yuefanRemoteKey);
    return Object.assign({ ok: true, message: '差异查询成功' }, diff);
  }

  global.diffHaojingRooms = diffHaojingRooms;
  global.diffYuefanRooms = diffYuefanRooms;
  global.flattenLocalHaojingRooms = flattenLocalHaojingRooms;
  global.flattenLocalYuefanRooms = flattenLocalYuefanRooms;
  global.toLocalSystemRoomRow = toLocalSystemRoomRow;
})(typeof window !== 'undefined' ? window : global);
