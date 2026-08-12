/** C 端租赁订单 · 计时与展示规则（Demo 与 PRD 对齐） */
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
    statuses: ['pending_pay', 'paying', 'pending_load', 'pending_depart', 'delivering', 'pending_pickup'],
    desc: '待支付、支付中、待装货、准备发车、配送中、待取货',
  },
  completed: {
    label: '已完成',
    statuses: ['completed'],
    desc: '仅 completed',
  },
  cancelled: {
    label: '已取消',
    statuses: ['cancelled', 'timeout_closed'],
    desc: '用户取消 cancelled + 系统自动关闭 timeout_closed',
  },
};

/** 首页浮窗 · 外卖订单纳入状态 */
var HOME_FLOAT_TAKEOUT_STATUSES = ['pending_pay', 'pending_load', 'delivering', 'pending_pickup'];

function orderMatchesTabFilter(order, tabId) {
  var rule = ORDER_TAB_FILTER_MAP[tabId] || ORDER_TAB_FILTER_MAP.all;
  if (!rule.statuses) return true;
  return rule.statuses.indexOf(order.status) >= 0;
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
