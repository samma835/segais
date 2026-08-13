/** 设备运营模式 · 共享工具（Demo / 后台原型） */
var BUSINESS_MODE_OPTIONS = [
  { id: 'express', label: '快递' },
  { id: 'rental', label: '用户租赁' },
  { id: 'takeout', label: '外卖' },
];

var BUSINESS_MODE_LABEL = {
  express: '快递',
  rental: '用户租赁',
  takeout: '外卖',
};

var PRICE_MIN_FEN = 1;
var PRICE_MAX_FEN = 99999;

function normalizeSupportedModes(vehicleOrModes) {
  var modes = Array.isArray(vehicleOrModes)
    ? vehicleOrModes
    : (vehicleOrModes && vehicleOrModes.supportedBusinessModes) || [];
  return modes.filter(function (m, i, arr) {
    return BUSINESS_MODE_LABEL[m] && arr.indexOf(m) === i;
  });
}

function vehicleSupportsMode(vehicle, mode) {
  return normalizeSupportedModes(vehicle).indexOf(mode) >= 0;
}

function businessModeLabel(mode) {
  return BUSINESS_MODE_LABEL[mode] || mode;
}

function businessModesLabel(modes) {
  return normalizeSupportedModes(modes)
    .map(businessModeLabel)
    .join('、') || '—';
}

function formatFenToYuan(fen) {
  var n = Number(fen);
  if (!Number.isFinite(n)) return '0.00';
  return (n / 100).toFixed(2);
}

function parseYuanToFen(yuan) {
  var s = String(yuan == null ? '' : yuan).trim();
  if (!s) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  var n = Math.round(parseFloat(s) * 100);
  if (n < PRICE_MIN_FEN || n > PRICE_MAX_FEN) return null;
  return n;
}

function validatePriceYuan(yuan) {
  if (parseYuanToFen(yuan) == null) {
    return '单价须在 0.01～999.99 元之间，最多两位小数';
  }
  return '';
}

function getVehicleStopPointUnitPrice(vehicle) {
  if (!vehicle) return 100;
  if (vehicle.stopPointUnitPrice != null) return vehicle.stopPointUnitPrice;
  return 100;
}

function getVehiclePerDeliveryPrice(vehicle) {
  if (!vehicle) return null;
  return vehicle.perDeliveryPrice != null ? vehicle.perDeliveryPrice : null;
}

/** 进行中履约模式：express / rental / takeout；无履约则为 null */
function resolveActiveBusinessMode(vehicle) {
  if (!vehicle) return null;
  if (vehicle.activeBusinessMode) return vehicle.activeBusinessMode;

  if (typeof Store !== 'undefined' && typeof ACTIVE_RENTAL_STATUSES !== 'undefined') {
    var rentalOrder = Store.getOrders().find(function (o) {
      return o.vehicleId === vehicle.id && ACTIVE_RENTAL_STATUSES.includes(o.status);
    });
    if (rentalOrder) return 'rental';
  }
  if (vehicle.rentalOccupied) return 'rental';

  if (vehicle.pendingOrders > 0 || (vehicle.waveStatus && vehicle.waveStatus !== 'ENDED' && vehicle.waveStatus !== 'CANCELLED')) {
    return 'express';
  }

  var ds = typeof normalizeDeviceStatus === 'function' ? normalizeDeviceStatus(vehicle) : vehicle.deviceStatus;
  if (ds === 'loading_in_progress' || ds === 'delivery_in_progress' || ds === 'departing') {
    if (vehicleSupportsMode(vehicle, 'express')) return 'express';
    if (vehicleSupportsMode(vehicle, 'rental')) return 'rental';
  }

  return null;
}

function activeBusinessModeLabel(vehicle) {
  var mode = resolveActiveBusinessMode(vehicle);
  return mode ? businessModeLabel(mode) : '无';
}

function checkBusinessModeConfig(vehicle, nextModes, options) {
  options = options || {};
  var reasons = [];
  var requireLeader = options.requireLeader !== false && options.context === 'miniprogram';

  if (requireLeader && typeof MOCK !== 'undefined' && !MOCK.stationUser.isLeader) {
    reasons.push('仅站点负责人可修改运营模式');
  }

  if (!normalizeSupportedModes(nextModes).length) {
    reasons.push('请至少选择一种运营模式');
  }

  return { allowed: reasons.length === 0, reasons: reasons };
}

function validateBusinessModeForm(modes, stopYuan, takeoutYuan, takeoutPlacementPointId) {
  var errors = [];
  var normalized = normalizeSupportedModes(modes);
  if (!normalized.length) errors.push('请至少选择一种运营模式');
  if (normalized.indexOf('rental') >= 0) {
    var rentalErr = validatePriceYuan(stopYuan);
    if (rentalErr) errors.push('停靠点单价：' + rentalErr);
  }
  if (normalized.indexOf('takeout') >= 0) {
    var takeoutErr = validatePriceYuan(takeoutYuan);
    if (takeoutErr) errors.push('单次配送单价：' + takeoutErr);
    if (!takeoutPlacementPointId) errors.push('请选择外卖放置点');
  }
  return errors;
}

function buildBusinessModePatch(modes, stopYuan, takeoutYuan, takeoutPlacementPointId) {
  var normalized = normalizeSupportedModes(modes);
  return {
    supportedBusinessModes: normalized,
    stopPointUnitPrice: normalized.indexOf('rental') >= 0 ? parseYuanToFen(stopYuan) : null,
    perDeliveryPrice: normalized.indexOf('takeout') >= 0 ? parseYuanToFen(takeoutYuan) : null,
    takeoutPlacementPointId: normalized.indexOf('takeout') >= 0 ? (takeoutPlacementPointId || null) : null,
  };
}

function vehicleVisibleForBusiness(vehicle, businessMode) {
  return vehicleSupportsMode(vehicle, businessMode);
}

function getRentableVehicles(communityId) {
  return (typeof getVehicles === 'function' ? getVehicles(communityId) : []).filter(function (v) {
    return vehicleSupportsMode(v, 'rental');
  });
}
