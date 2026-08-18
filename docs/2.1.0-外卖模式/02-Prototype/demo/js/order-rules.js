/** C 端租赁订单 · 计时与展示规则（Demo 与 PRD 对齐） */

/** 外卖订单状态枚举（与研发约定一致） */
var TAKEOUT_ORDER_STATUS = {
  PENDING_LOAD: 'PENDING_LOAD',
  DELIVERING: 'DELIVERING',
  PENDING_PICKUP: 'PENDING_PICKUP',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  TIMEOUT_CLOSED: 'TIMEOUT_CLOSED',
};

var TAKEOUT_ORDER_STATUS_LABEL = {
  PENDING_LOAD: '待装货',
  DELIVERING: '配送中',
  PENDING_PICKUP: '待取货',
  COMPLETED: '已完成',
  CANCELLED: '已取消',
  TIMEOUT_CLOSED: '超时关闭',
};

/** 兼容旧版小写 status（Demo URL / 历史数据） */
function normalizeTakeoutOrderStatus(status) {
  if (!status) return status;
  var legacy = {
    pending_load: TAKEOUT_ORDER_STATUS.PENDING_LOAD,
    delivering: TAKEOUT_ORDER_STATUS.DELIVERING,
    pending_pickup: TAKEOUT_ORDER_STATUS.PENDING_PICKUP,
    completed: TAKEOUT_ORDER_STATUS.COMPLETED,
    cancelled: TAKEOUT_ORDER_STATUS.CANCELLED,
    timeout_closed: TAKEOUT_ORDER_STATUS.TIMEOUT_CLOSED,
  };
  return legacy[status] || status;
}

/** 外卖订单状态中文（不暴露英文枚举） */
function takeoutStatusDisplayLabel(status) {
  status = normalizeTakeoutOrderStatus(status);
  if (TAKEOUT_ORDER_STATUS_LABEL[status]) return TAKEOUT_ORDER_STATUS_LABEL[status];
  if (typeof statusLabel === 'function') return statusLabel(status);
  return '—';
}

var ORDER_RULES = {
  cancelRefundMinutes: 10,
  departTimeoutMinutes: 30,
  payTimeoutMinutes: 15,
  pickupWaitMinutes: 10,
};

function formatCountdown(ms) {
  if (ms <= 0) return '00:00';
  var totalSec = Math.ceil(ms / 1000);
  var m = Math.floor(totalSec / 60);
  var s = totalSec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

function getPaidAtMs(order) {
  if (order.paidAt) return new Date(order.paidAt).getTime();
  if (order.createdAt) return new Date(order.createdAt).getTime();
  return Date.now();
}

function getPayDeadline(order) {
  var base = order.createdAt ? new Date(order.createdAt).getTime() : Date.now();
  return base + ORDER_RULES.payTimeoutMinutes * 60 * 1000;
}

function getCancelRefundDeadline(order) {
  return getPaidAtMs(order) + ORDER_RULES.cancelRefundMinutes * 60 * 1000;
}

/** 支付后 30 分钟内未发车 → 自动取消，车辆释放 */
function getDepartDeadline(order) {
  return getPaidAtMs(order) + ORDER_RULES.departTimeoutMinutes * 60 * 1000;
}

/** 车辆在门口等待截止时刻（服务端向车下发等待指令，非 C 端页面倒计时） */
function getPickupAutoReturnDeadline(order) {
  if (!order.arrivedAt) return Date.now();
  return new Date(order.arrivedAt).getTime() + ORDER_RULES.pickupWaitMinutes * 60 * 1000;
}

function getRemainingMs(deadlineMs) {
  return Math.max(0, deadlineMs - Date.now());
}

/** 订单 Tab 筛选 ↔ 状态枚举 */
var ORDER_TAB_FILTER_MAP = {
  all: {
    label: '全部',
    statuses: null,
    desc: '展示所有状态订单',
  },
  ongoing: {
    label: '进行中',
    statuses: ['pending_pay', 'paying', 'PENDING_LOAD', 'pending_depart', 'DELIVERING', 'PENDING_PICKUP'],
    desc: '待支付、支付中、待装货、准备发车、配送中、待取货',
  },
  completed: {
    label: '已完成',
    statuses: ['COMPLETED', 'completed'],
    desc: '已完成订单',
  },
  cancelled: {
    label: '已取消',
    statuses: ['CANCELLED', 'cancelled', 'TIMEOUT_CLOSED', 'timeout_closed'],
    desc: '用户取消与超时关闭',
  },
};

/** 首页浮窗 · 外卖订单纳入状态 */
var HOME_FLOAT_TAKEOUT_STATUSES = ['pending_pay', 'PENDING_LOAD', 'DELIVERING', 'PENDING_PICKUP'];

function orderMatchesTabFilter(order, tabId) {
  var rule = ORDER_TAB_FILTER_MAP[tabId] || ORDER_TAB_FILTER_MAP.all;
  if (!rule.statuses) return true;
  var status = order && order.status;
  if (order && order.businessType === 'takeout' && typeof normalizeTakeoutOrderStatus === 'function') {
    status = normalizeTakeoutOrderStatus(status);
  }
  return rule.statuses.indexOf(status) >= 0;
}

/** 租赁进行中状态（含 v2） */
var RENTAL_ONGOING_STATUSES = ['pending_pay', 'paying', 'PENDING_LOAD', 'pending_depart', 'DELIVERING', 'PENDING_PICKUP', 'in_progress'];

function orderMatchesStatusTab(order, tabId) {
  if (!tabId || tabId === 'all') return true;
  if (order.businessType === 'takeout' || order.itemType === 'takeout') {
    return orderMatchesTabFilter(order, tabId);
  }
  if (tabId === 'ongoing') return RENTAL_ONGOING_STATUSES.indexOf(order.status) >= 0;
  if (tabId === 'completed') return order.status === 'COMPLETED' || order.status === 'completed';
  if (tabId === 'cancelled') {
    return order.status === 'CANCELLED' || order.status === 'cancelled'
      || order.status === 'TIMEOUT_CLOSED' || order.status === 'timeout_closed';
  }
  return orderMatchesTabFilter(order, tabId);
}

/** 订单状态中文展示（不暴露英文枚举） */
function orderDisplayStatusLabel(order) {
  if (!order) return '—';
  var status = order.status;
  if (order.businessType === 'takeout' && typeof normalizeTakeoutOrderStatus === 'function') {
    status = normalizeTakeoutOrderStatus(status);
  }
  if (order.businessType === 'takeout' && typeof takeoutListStatusLabel === 'function') {
    var main = takeoutListStatusLabel(status);
    var sub = typeof takeoutSubStatusLabel === 'function' ? takeoutSubStatusLabel(status) : '';
    if (sub && main === '进行中') return main + ' · ' + sub;
    return main;
  }
  if (order.businessType === 'takeout' && typeof takeoutStatusDisplayLabel === 'function') {
    return takeoutStatusDisplayLabel(status);
  }
  if (order.orderVersion === 2 && typeof getV2StatusLabel === 'function') {
    return getV2StatusLabel(status);
  }
  if (typeof TAKEOUT_ORDER_STATUS_LABEL !== 'undefined' && TAKEOUT_ORDER_STATUS_LABEL[status]) {
    return TAKEOUT_ORDER_STATUS_LABEL[status];
  }
  if (typeof statusLabel === 'function') return statusLabel(status);
  return '—';
}


var ORDER_BUSINESS_TAB_MAP = {
  all: { label: '全部', match: function () { return true; } },
  rental: { label: '租赁', match: function (o) { return o.businessType !== 'takeout'; } },
  takeout: { label: '外卖', match: function (o) { return o.businessType === 'takeout'; } },
};

function orderMatchesBusinessTab(order, tabId) {
  var rule = ORDER_BUSINESS_TAB_MAP[tabId] || ORDER_BUSINESS_TAB_MAP.all;
  return rule.match(order);
}
