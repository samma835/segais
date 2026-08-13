/** 管理后台 · 运营模式字段（按设备 SN 叠加到列表/详情基线数据） */
var ADMIN_MODE_BY_SN = {
  'SN-T9-001': {
    supportedBusinessModes: ['rental', 'express'],
    activeBusinessMode: null,
    stopPointUnitPrice: 1500,
    perDeliveryPrice: null,
  },
  'SN-T9-002': {
    supportedBusinessModes: ['rental'],
    activeBusinessMode: 'rental',
    stopPointUnitPrice: 1200,
    perDeliveryPrice: null,
  },
  'SN-T9-006': {
    supportedBusinessModes: ['express', 'takeout'],
    activeBusinessMode: 'express',
    stopPointUnitPrice: null,
    perDeliveryPrice: 350,
    takeoutPlacementPointId: 'sp1',
  },
  'SN-T9-007': {
    supportedBusinessModes: ['rental', 'express', 'takeout'],
    activeBusinessMode: null,
    stopPointUnitPrice: 1000,
    perDeliveryPrice: 500,
    takeoutPlacementPointId: 'sp2',
  },
  'SN-T7-001': {
    supportedBusinessModes: ['rental', 'express'],
    activeBusinessMode: null,
    stopPointUnitPrice: 1500,
    perDeliveryPrice: null,
  },
};

/** 站点 → 小区（用于拉取停靠点候选项） */
var ADMIN_STATION_COMMUNITY = {
  '阳光小区站点': 'c1',
  '中央公园站点': 'c1',
  '科技园站点': 'c1',
  '大学城站点': 'c2',
  '星河湾站点': 'c3',
};

var ADMIN_STOP_POINTS_FALLBACK = {
  c1: [
    { id: 'sp1', name: '中心花园东门' },
    { id: 'sp2', name: '5栋北侧快递柜' },
  ],
  c2: [{ id: 'sp4', name: '翠苑北门' }],
  c3: [],
};

function adminGetStopPointOptions(station) {
  var communityId = ADMIN_STATION_COMMUNITY[station] || 'c1';
  if (typeof getEnabledStopPoints === 'function') {
    return getEnabledStopPoints(communityId).map(function (sp) {
      return { id: sp.id, label: sp.name + '（停靠点）' };
    });
  }
  return (ADMIN_STOP_POINTS_FALLBACK[communityId] || []).map(function (sp) {
    return { id: sp.id, label: sp.name + '（停靠点）' };
  });
}

/** 兼容旧 Demo 链接 sn=id043 / id052 / id088 / R-004 */
var ADMIN_SN_ALIASES = {
  id043: 'SN-T9-001',
  id052: 'SN-T9-002',
  id088: 'SN-T9-006',
  'R-004': 'SN-T9-007',
};

function adminResolveSn(sn) {
  if (!sn) return 'SN-T9-001';
  return ADMIN_SN_ALIASES[sn] || sn;
}

function adminGetModeOverlay(sn) {
  var key = adminResolveSn(sn);
  var o = ADMIN_MODE_BY_SN[key];
  if (o) {
    return {
      supportedBusinessModes: o.supportedBusinessModes.slice(),
      activeBusinessMode: o.activeBusinessMode || null,
      stopPointUnitPrice: o.stopPointUnitPrice,
      perDeliveryPrice: o.perDeliveryPrice,
      takeoutPlacementPointId: o.takeoutPlacementPointId || null,
    };
  }
  return {
    supportedBusinessModes: ['express'],
    activeBusinessMode: null,
    stopPointUnitPrice: null,
    perDeliveryPrice: null,
    takeoutPlacementPointId: null,
  };
}

function adminApplyModeToRow(row) {
  if (!row || row.devType !== '整车') {
    if (row) {
      row.supportedBusinessModes = [];
      row.activeBusinessMode = null;
      row.stopPointUnitPrice = null;
      row.perDeliveryPrice = null;
      row.takeoutPlacementPointId = null;
    }
    return row;
  }
  var mode = adminGetModeOverlay(row.sn);
  row.supportedBusinessModes = mode.supportedBusinessModes;
  row.activeBusinessMode = mode.activeBusinessMode;
  row.stopPointUnitPrice = mode.stopPointUnitPrice;
  row.perDeliveryPrice = mode.perDeliveryPrice;
  row.takeoutPlacementPointId = mode.takeoutPlacementPointId;
  return row;
}

function adminEnrichDeviceList(raw) {
  return (raw || []).map(function (r) {
    return adminApplyModeToRow(Object.assign({}, r));
  });
}

function adminGetDeviceBySn(sn) {
  var key = adminResolveSn(sn);
  var mode = adminGetModeOverlay(key);
  return Object.assign({ sn: key }, mode);
}

function adminModeTagsHtml(modes) {
  var list = normalizeSupportedModes(modes);
  if (!list.length) return '<span style="color:#bbb">—</span>';
  return list
    .map(function (m) {
      var cls = m === 'rental' ? 'tag-rental' : m === 'takeout' ? 'tag-takeout' : 'tag-express';
      return '<span class="mode-tag ' + cls + '">' + businessModeLabel(m) + '</span>';
    })
    .join('');
}

function adminActiveModeLabel(device) {
  return activeBusinessModeLabel(device);
}

function adminDeviceToVehicle(d) {
  return {
    id: d.sn,
    sn: d.sn,
    label: d.deviceName || d.name || d.sn,
    name: d.deviceName || d.name || d.sn,
    supportedBusinessModes: normalizeSupportedModes(d).slice(),
    activeBusinessMode: d.activeBusinessMode || null,
    stopPointUnitPrice: d.stopPointUnitPrice,
    perDeliveryPrice: d.perDeliveryPrice,
    takeoutPlacementPointId: d.takeoutPlacementPointId || null,
    deviceStatus: d.deviceStatus || d.status || 'standby',
    online: d.network !== '离线',
    slots: [{ id: 's1', status: 'idle' }],
    pendingOrders: 0,
    waveStatus: null,
    rentalOccupied: false,
  };
}

function adminSaveDeviceModes(sn, patch) {
  var key = adminResolveSn(sn);
  var prev = ADMIN_MODE_BY_SN[key] || adminGetModeOverlay(key);
  ADMIN_MODE_BY_SN[key] = Object.assign({}, prev, {
    supportedBusinessModes: (patch.supportedBusinessModes || []).slice(),
    stopPointUnitPrice: patch.stopPointUnitPrice,
    perDeliveryPrice: patch.perDeliveryPrice,
    takeoutPlacementPointId: patch.takeoutPlacementPointId != null ? patch.takeoutPlacementPointId : null,
    activeBusinessMode: prev.activeBusinessMode || null,
  });
  return ADMIN_MODE_BY_SN[key];
}
