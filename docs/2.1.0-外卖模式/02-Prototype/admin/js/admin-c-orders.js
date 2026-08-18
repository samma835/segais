/** 运营后台 · C 端订单（外卖 / 快递 / 用户租赁）Demo 数据 */
var ADMIN_RENTAL_LEGACY_STATUS_ALIASES = {
  PENDING_LOAD: 'in_progress',
  pending_depart: 'in_progress',
  DELIVERING: 'in_progress',
  PENDING_PICKUP: 'in_progress',
};

var ADMIN_RENTAL_STATUS_MAP = {
  pending_pay: { label: '待支付', type: 'info' },
  paying: { label: '支付中', type: 'info' },
  in_progress: { label: '进行中', type: '' },
  COMPLETED: { label: '已完成', type: 'info' },
  CANCELLED: { label: '已取消', type: 'info' },
  TIMEOUT_CLOSED: { label: '超时关闭', type: 'danger' },
};

var ADMIN_TAKEOUT_STATUS_MAP = {
  pending_pay: { label: '待支付', type: 'info' },
  PENDING_LOAD: { label: '待装货', type: 'warning' },
  DELIVERING: { label: '配送中', type: '' },
  PENDING_PICKUP: { label: '待取货', type: 'warning' },
  COMPLETED: { label: '已完成', type: 'info' },
  CANCELLED: { label: '已取消', type: 'info' },
  TIMEOUT_CLOSED: { label: '超时关闭', type: 'danger' },
};

/** 筛选项（租赁主态；外卖细态在列表直接展示） */
var ADMIN_RENTAL_STATUS_FILTER_MAP = {
  pending_pay: ADMIN_RENTAL_STATUS_MAP.pending_pay,
  paying: ADMIN_RENTAL_STATUS_MAP.paying,
  in_progress: ADMIN_RENTAL_STATUS_MAP.in_progress,
  COMPLETED: ADMIN_RENTAL_STATUS_MAP.COMPLETED,
  CANCELLED: ADMIN_RENTAL_STATUS_MAP.CANCELLED,
  TIMEOUT_CLOSED: ADMIN_RENTAL_STATUS_MAP.TIMEOUT_CLOSED,
};

/** 外卖订单状态筛选项 */
var ADMIN_TAKEOUT_STATUS_FILTER_MAP = {
  PENDING_LOAD: ADMIN_TAKEOUT_STATUS_MAP.PENDING_LOAD,
  DELIVERING: ADMIN_TAKEOUT_STATUS_MAP.DELIVERING,
  PENDING_PICKUP: ADMIN_TAKEOUT_STATUS_MAP.PENDING_PICKUP,
  COMPLETED: ADMIN_TAKEOUT_STATUS_MAP.COMPLETED,
  CANCELLED: ADMIN_TAKEOUT_STATUS_MAP.CANCELLED,
  TIMEOUT_CLOSED: ADMIN_TAKEOUT_STATUS_MAP.TIMEOUT_CLOSED,
};

var ADMIN_ORDER_MODE_FILTER_MAP = {
  takeout: { label: '外卖订单', tagType: 'warning' },
  express: { label: '快递订单', tagType: '' },
  rental: { label: '用户租赁', tagType: 'success' },
};

var ADMIN_TAKEOUT_ONGOING_STATUSES = ['PENDING_LOAD', 'DELIVERING', 'PENDING_PICKUP'];

var ADMIN_ONGOING_STATUSES = [
  'pending_pay', 'paying', 'in_progress',
  'PENDING_LOAD', 'DELIVERING', 'PENDING_PICKUP',
];

var ADMIN_STOP_STATUS_MAP = {
  pending: { label: '待前往', type: 'info' },
  in_transit: { label: '前往中', type: '' },
  waiting: { label: '已到达', type: 'warning' },
  COMPLETED: { label: '已完成', type: 'success' },
};

var ADMIN_STOP_ROLE_MAP = {
  start: '起点',
  waypoint: '途径点',
  end: '终点',
};

function resolveAdminOrderModeKey(order) {
  if (!order) return 'rental';
  if (order.businessType === 'takeout') return 'takeout';
  if (
    order.businessType === 'express' ||
    order.orderSource === 'b_express' ||
    order.bizMode === 'express'
  ) {
    return 'express';
  }
  return 'rental';
}

function resolveAdminOrderMode(order) {
  var key = resolveAdminOrderModeKey(order);
  return Object.assign({ key: key }, ADMIN_ORDER_MODE_FILTER_MAP[key]);
}

function adminItemTypeLabel(itemType) {
  if (typeof getItemTypeLabel === 'function') return getItemTypeLabel(itemType);
  return itemType || '-';
}

function adminBillingLabel(type) {
  if (typeof billingLabel === 'function') return billingLabel(type);
  return type || '-';
}

function adminCommunityName(communityId) {
  var c = typeof getCommunity === 'function' ? getCommunity(communityId) : null;
  return c ? c.name : communityId || '-';
}

function adminFormatTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('zh-CN', { hour12: false });
  } catch (e) {
    return iso;
  }
}

function adminMaskPhone(phone) {
  if (typeof maskPhone === 'function') return maskPhone(phone);
  return phone || '—';
}

function resolveAdminOrderStatus(status) {
  return ADMIN_RENTAL_LEGACY_STATUS_ALIASES[status] || status || 'pending_pay';
}

function resolveAdminOrderStatusMeta(order) {
  var isTakeout = order.businessType === 'takeout' || order.orderMode === 'takeout';
  if (isTakeout) {
    var st = typeof normalizeTakeoutOrderStatus === 'function'
      ? normalizeTakeoutOrderStatus(order.status)
      : order.status;
    if (ADMIN_TAKEOUT_STATUS_MAP[st]) return ADMIN_TAKEOUT_STATUS_MAP[st];
    if (typeof takeoutStatusDisplayLabel === 'function') {
      return { label: takeoutStatusDisplayLabel(st), type: 'info' };
    }
    return { label: '—', type: 'info' };
  }
  return ADMIN_RENTAL_STATUS_MAP[resolveAdminOrderStatus(order.status)] || {
    label: typeof statusLabel === 'function' ? statusLabel(order.status) : '—',
    type: 'info',
  };
}

function enrichAdminOrder(o) {
  var order = Object.assign({}, o);
  if (order.businessType === 'takeout' || order.orderMode === 'takeout') {
    order.businessType = order.businessType || 'takeout';
    if (order.status && typeof normalizeTakeoutOrderStatus === 'function') {
      order.status = normalizeTakeoutOrderStatus(order.status);
    }
  }
  var modeMeta = resolveAdminOrderMode(order);
  if (!order.payNo && order.payTransactionId) order.payNo = order.payTransactionId;
  if (!order.refundNo && order.refundTransactionId) order.refundNo = order.refundTransactionId;
  if (!order.payStatus && order.paidAt) order.payStatus = 'success';
  if (order.businessType === 'takeout') {
    order.billingType = order.billingType || 'per_delivery';
    if (!order.itemType) order.itemType = 'takeout';
  }
  if (order.orderVersion === 2 && order.stops && order.stops.length) {
    order.addressText = order.stops.map(function (s, i) {
      return (ADMIN_STOP_ROLE_MAP[s.role] || (i + 1)) + ' ' + s.displayName;
    }).join(' → ');
    if (typeof order.amount === 'number' && order.amount > 10) {
      order.amountYuan = order.amount / 100;
    }
  }
  return Object.assign(order, {
    orderMode: modeMeta.key,
    orderModeLabel: modeMeta.label,
    orderModeTagType: modeMeta.tagType,
    communityName: adminCommunityName(o.communityId),
    itemTypeLabel: order.businessType === 'takeout'
      ? '外卖'
      : (order.businessType === 'express' ? '快递包裹' : adminItemTypeLabel(o.itemType)),
    billingLabel: order.businessType === 'takeout'
      ? '单次配送'
      : (o.billingType === 'per_stop' ? '按停靠点' : adminBillingLabel(o.billingType)),
    statusMeta: resolveAdminOrderStatusMeta(order),
    normalizedStatus: order.businessType === 'takeout'
      ? order.status
      : resolveAdminOrderStatus(order.status),
    userNickname: o.userNickname || '微信用户',
    userPhone: o.userPhone || (typeof MOCK !== 'undefined' ? MOCK.userPhone : ''),
    userId: o.userId || o.userUuid || 'ff38a0d0-fb44-4fbb-b0a4-8e3b77eeeabc',
    waveNo: o.wave && o.wave.waveId ? o.wave.waveId : (o.waveNo || ''),
    thirdPartyWaveNo: o.thirdPartyWaveNo || (o.wave && o.wave.thirdPartyWaveId) || '',
    displayAmount: order.amountYuan != null ? order.amountYuan : Number(o.amount),
  });
}

function mapLegacyStopStatus(orderStatus) {
  if (orderStatus === 'COMPLETED') return 'COMPLETED';
  if (orderStatus === 'PENDING_PICKUP') return 'waiting';
  if (orderStatus === 'DELIVERING') return 'in_transit';
  return 'pending';
}

function normalizeAdminStopRow(s, idx) {
  var copy = Object.assign({}, s);
  var st = copy.status || 'pending';
  copy.status = st;
  copy.statusMeta = ADMIN_STOP_STATUS_MAP[st] || {
    label: typeof statusLabel === 'function' ? statusLabel(st) : '—',
    type: 'info',
  };
  copy.roleLabel = ADMIN_STOP_ROLE_MAP[copy.role] || ('第' + (copy.sequence || (idx + 1)) + '站');
  if (!copy.sequence) copy.sequence = idx + 1;
  return copy;
}

function getAdminOrderStops(order) {
  if (order.orderMode !== 'rental' && order.businessType !== 'rental' && !isAdminV2Order(order)) {
    return [];
  }
  var o = normalizeAdminV2Order(Object.assign({}, order));
  if (o.stops && o.stops.length) {
    return o.stops.map(function (s, i) { return normalizeAdminStopRow(s, i); });
  }
  if (o.addressText && order.orderMode === 'rental') {
    return [normalizeAdminStopRow({
      sequence: 1,
      role: 'end',
      displayName: o.addressText,
      status: mapLegacyStopStatus(o.status),
      arrivedAt: o.arrivedAt || null,
      continuedAt: o.completedAt || null,
    }, 0)];
  }
  return [];
}

function normalizeAdminV2Order(o) {
  var order = Object.assign({}, o);
  if (order.createdAt && typeof order.createdAt === 'number') {
    order.createdAt = new Date(order.createdAt).toISOString();
  }
  if (order.paidAt && typeof order.paidAt === 'number') {
    order.paidAt = new Date(order.paidAt).toISOString();
  }
  if (!order.stops && order.waypoints) {
    order.stops = order.waypoints;
    order.totalStops = order.totalWaypoints;
  }
  if (order.stops) {
    order.stops = order.stops.map(function (s, i) { return normalizeAdminStopRow(s, i); });
  }
  return order;
}

function isAdminV2Order(o) {
  return o && (o.orderVersion === 2 || (o.stops && o.stops.length));
}

function getAdminCOrderSeedOrders() {
  var now = Date.now();
  var paidNotDepartedStops = [
    { sequence: 1, role: 'start', pointType: 'stop', displayName: '中心花园东门', pointCode: 'SP-C1-001', status: 'pending' },
    { sequence: 2, role: 'end', pointType: 'floor', displayName: '阳光花园 3栋1单元1202', pointCode: '', status: 'pending' },
  ];
  var deliveringStops = [
    { sequence: 1, role: 'start', pointType: 'stop', displayName: '中心花园东门', pointCode: 'SP-C1-001', status: 'in_transit' },
    { sequence: 2, role: 'end', pointType: 'floor', displayName: '阳光花园 3栋1单元1202', pointCode: '', status: 'pending' },
  ];
  var waitingEndStops = [
    { sequence: 1, role: 'start', pointType: 'stop', displayName: '中心花园东门', pointCode: 'SP-C1-001', status: 'completed', arrivedAt: now - 20 * 60 * 1000, continuedAt: now - 19 * 60 * 1000 },
    { sequence: 2, role: 'end', pointType: 'floor', displayName: '阳光花园 5栋1单元502', pointCode: '', status: 'waiting', arrivedAt: now - 5 * 60 * 1000, stayDeadlineAt: now + 5 * 60 * 1000 },
  ];
  return [
    {
      orderNo: 'TO20260806001',
      businessType: 'takeout',
      communityId: 'c1',
      vehicleId: 'v6',
      vehicleSn: 'YF001',
      vehicleName: '越凡-YF001',
      addressText: '阳光花园 3栋1单元1202',
      recipientName: '演示用户',
      recipientPhone: '18321451454',
      userPhone: '18321451454',
      userNickname: '闪电的领航员',
      riderPhone: '13800138000',
      amount: 3.5,
      amountFen: 350,
      status: 'PENDING_LOAD',
      openCode: '1454',
      createdAt: new Date(now - 900000).toISOString(),
      payStatus: 'unpaid',
    },
    {
      orderNo: 'TO20260806002',
      businessType: 'takeout',
      communityId: 'c1',
      vehicleId: 'v6',
      vehicleSn: 'YF001',
      vehicleName: '越凡-YF001',
      addressText: '阳光花园 5栋1单元502',
      amount: 3.5,
      amountFen: 350,
      status: 'DELIVERING',
      openCode: '7391',
      recipientName: '演示用户',
      recipientPhone: '18321451454',
      userPhone: '18321451454',
      userNickname: '闪电的领航员',
      riderPhone: '13800138000',
      riderLoadAt: new Date(now - 2050000).toISOString(),
      createdAt: new Date(now - 2400000).toISOString(),
      departedAt: new Date(now - 2000000).toISOString(),
      payStatus: 'unpaid',
      loadClosePhotoUrl: 'https://picsum.photos/seed/admin-load/400/300',
      loadClosePhotoAt: new Date(now - 2000000).toISOString(),
      operationLogs: [
        {
          event: '装货开门',
          at: new Date(now - 2050000).toISOString(),
          operatorPhone: '13812345678',
          operatorRole: 'rider',
          scene: 'load',
          remark: '车辆 YF001；开门码已校验',
        },
        {
          event: '装货关门发车',
          at: new Date(now - 2000000).toISOString(),
          operatorPhone: '13812345678',
          operatorRole: 'rider',
          scene: 'load',
          remark: '手动关门',
          auto: false,
        },
      ],
    },
    {
      orderNo: 'EX20260806001',
      businessType: 'express',
      orderSource: 'b_express',
      communityId: 'c1',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      departureText: '阳光花园 基站（充电点）',
      addressText: '格口 A-12 · 阳光花园 3栋1单元',
      parcelNo: 'SF1234567890123',
      amount: 0,
      status: 'in_progress',
      createdAt: new Date(now - 1800000).toISOString(),
    },
    {
      orderNo: 'RO20260612010',
      orderVersion: 2,
      communityId: 'c1',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      departureText: '阳光花园 基站（充电点）',
      itemType: 'express',
      billingType: 'per_stop',
      amount: 200,
      perStopPrice: 100,
      status: 'in_progress',
      paymentStatus: 'paid',
      currentStopIndex: 1,
      totalStops: 2,
      wave: { waveId: 'W_SEED1', waveStatus: 'pending' },
      thirdPartyWaveNo: '1785991091850',
      stops: paidNotDepartedStops,
      createdAt: new Date(now - 600000).toISOString(),
      paidAt: new Date(now - 580000).toISOString(),
      payNo: '42000019062024123456789012',
      payStatus: 'success',
    },
    {
      orderNo: 'RO20260612001',
      orderVersion: 2,
      communityId: 'c1',
      vehicleId: 'v2',
      vehicleName: 'T7-id052',
      departureText: '阳光花园 基站（充电点）',
      itemType: 'express',
      billingType: 'per_stop',
      amount: 200,
      perStopPrice: 100,
      status: 'in_progress',
      paymentStatus: 'paid',
      currentStopIndex: 1,
      totalStops: 2,
      wave: { waveId: 'W_SEED2', waveStatus: 'running' },
      stops: deliveringStops,
      createdAt: new Date(now - 3600000).toISOString(),
      paidAt: new Date(now - 3500000).toISOString(),
      departedAt: new Date(now - 3000000).toISOString(),
    },
    {
      orderNo: 'RO20260612003',
      orderVersion: 2,
      communityId: 'c1',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      departureText: '阳光花园 基站（充电点）',
      itemType: 'fresh',
      billingType: 'per_stop',
      amount: 200,
      perStopPrice: 100,
      status: 'in_progress',
      paymentStatus: 'paid',
      currentStopIndex: 2,
      totalStops: 2,
      wave: { waveId: 'W_SEED3', waveStatus: 'running' },
      stops: waitingEndStops,
      createdAt: new Date(now - 1800000).toISOString(),
      paidAt: new Date(now - 1700000).toISOString(),
      departedAt: new Date(now - 1200000).toISOString(),
    },
    {
      orderNo: 'RO20260611008',
      communityId: 'c1',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      departureText: '阳光花园 小区门口',
      addressText: '阳光花园 5栋1单元502',
      itemType: 'takeout',
      billingType: 'per_use',
      amount: 1,
      status: 'COMPLETED',
      createdAt: new Date(now - 86400000).toISOString(),
      paidAt: new Date(now - 86300000).toISOString(),
      completedAt: new Date(now - 82800000).toISOString(),
    },
    {
      orderNo: 'RO20260611002',
      communityId: 'c1',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      departureText: '阳光花园 小区门口',
      addressText: '阳光花园 3栋2单元602',
      itemType: 'medicine',
      billingType: 'per_use',
      amount: 1,
      status: 'CANCELLED',
      createdAt: new Date(now - 172800000).toISOString(),
      paidAt: new Date(now - 172700000).toISOString(),
      payNo: '42000019062024129876543210',
      payStatus: 'success',
      cancelledAt: new Date(now - 172650000).toISOString(),
      refundNo: '50300019062024128888777766',
      refundStatus: 'refunded',
      refundedAt: new Date(now - 172640000).toISOString(),
    },
    {
      orderNo: 'RO20260610005',
      communityId: 'c2',
      vehicleId: 'v4',
      vehicleName: '翠苑 R-001',
      departureText: '翠苑一区 小区门口',
      addressText: '翠苑一区 1栋2单元801',
      itemType: 'fresh',
      billingType: 'per_use',
      amount: 1,
      status: 'TIMEOUT_CLOSED',
      createdAt: new Date(now - 259200000).toISOString(),
      paidAt: new Date(now - 259100000).toISOString(),
    },
    {
      orderNo: 'RO20260612099',
      communityId: 'c1',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      departureText: '阳光花园 小区门口',
      addressText: '阳光花园 5栋1单元1101',
      itemType: 'other',
      billingType: 'per_use',
      amount: 1,
      status: 'pending_pay',
      createdAt: new Date(now - 120000).toISOString(),
    },
  ];
}

function getAdminCOrders() {
  var map = {};
  getAdminCOrderSeedOrders().forEach(function (o) {
    var raw = o.orderVersion === 2 ? normalizeAdminV2Order(Object.assign({}, o)) : o;
    map[o.orderNo] = enrichAdminOrder(raw);
  });
  if (typeof Store !== 'undefined') {
    Store.getOrders().forEach(function (o) {
      if (o.orderNo) map[o.orderNo] = enrichAdminOrder(Object.assign({}, map[o.orderNo] || {}, o));
    });
  }
  if (typeof StoreV2 !== 'undefined') {
    StoreV2.getOrders().forEach(function (o) {
      if (o.orderNo) {
        map[o.orderNo] = enrichAdminOrder(normalizeAdminV2Order(Object.assign({}, map[o.orderNo] || {}, o)));
      }
    });
  }
  if (typeof seedV2DemoOrders === 'function') {
    var v2Seeds = seedV2DemoOrders();
    Object.keys(v2Seeds).forEach(function (key) {
      var o = JSON.parse(JSON.stringify(v2Seeds[key]));
      if (o.orderNo && !map[o.orderNo]) {
        map[o.orderNo] = enrichAdminOrder(normalizeAdminV2Order(o));
      }
    });
  }
  return Object.values(map).sort(function (a, b) {
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
}

function getAdminTakeoutOrders() {
  return getAdminCOrders().filter(function (o) {
    return o.businessType === 'takeout' || o.orderMode === 'takeout';
  });
}

function getAdminNonTakeoutOrders() {
  return getAdminCOrders().filter(function (o) {
    return o.businessType !== 'takeout' && o.orderMode !== 'takeout';
  });
}

/** 后台 C 端租赁订单页：不含外卖、不含 B 端快递 */
function getAdminRentalOrders() {
  return getAdminCOrders().filter(function (o) {
    var mode = o.orderMode || resolveAdminOrderModeKey(o);
    return mode === 'rental';
  });
}

function adminOrderDetailHref(order) {
  var isTakeout = order && (order.businessType === 'takeout' || order.orderMode === 'takeout');
  var page = isTakeout ? 'C端外卖订单.html' : 'C端订单.html';
  return page + '?orderNo=' + encodeURIComponent(order.orderNo);
}

/** @deprecated 兼容旧引用 */
function getAdminRentalOrders() {
  return getAdminCOrders();
}

function buildAdminOrderTimeline(o) {
  var mode = o.orderMode || resolveAdminOrderMode(o).key;
  if (mode === 'takeout') return buildAdminTakeoutTimeline(o);
  var isV2 = isAdminV2Order(o);
  var createRemark = mode === 'takeout'
    ? '用户提交外卖配送单'
    : (mode === 'express' ? 'B 端格口装货发车' : (isV2 ? '用户提交停靠点租赁单' : '用户提交租赁单'));
  var rows = [{ event: '创建订单', at: o.createdAt, remark: createRemark }];
  if (o.status === 'paying' || o.paidAt) {
    rows.push({ event: '发起支付', at: o.payingAt || o.createdAt, remark: '进入支付中' });
  }
  if (o.paidAt) {
    rows.push({
      event: '支付成功',
      at: o.paidAt,
      remark: '流水 ' + (getOrderPayNo(o) || o.payTransactionId || '—') + (mode === 'takeout' ? '，生成开门码' : '，订单进入进行中'),
    });
  }
  if (mode === 'takeout' && o.departedAt) {
    rows.push({ event: '装货发车', at: o.departedAt, remark: '骑手关门，车辆配送中' });
  }
  if (isV2 && o.departedAt) {
    rows.push({ event: '车辆离站', at: o.departedAt, remark: '波次开始，前往首站' });
  } else if (!isV2 && mode === 'rental' && (o.departedAt || o.leftDepotAt)) {
    rows.push({ event: '车辆离站', at: o.leftDepotAt || o.departedAt, remark: '车辆离开发车点' });
  }
  if (mode === 'takeout' && (o.status === 'PENDING_PICKUP' || o.arrivedAt)) {
    rows.push({ event: '车辆到站', at: o.arrivedAt || o.departedAt, remark: '等待用户取货' });
  }
  if (!isV2 && mode === 'rental' && (o.status === 'PENDING_PICKUP' || o.status === 'COMPLETED')) {
    rows.push({ event: '送达门口', at: o.arrivedAt || o.departedAt, remark: '车辆到达送达点' });
  }
  if (o.completedAt) {
    rows.push({
      event: '订单完成',
      at: o.completedAt,
      remark: mode === 'takeout' ? '用户取货关门完成' : (isV2 ? '波次返基站，订单完成' : '用户取货完成'),
    });
  }
  if (o.cancelledAt) {
    rows.push({ event: '用户取消', at: o.cancelledAt, remark: o.paidAt ? '已触发自动退款' : '未支付取消' });
  }
  if (o.refundStatus === 'refunding' || o.refundStatus === 'refunded') {
    rows.push({ event: '发起退款', at: o.cancelledAt || o.refundedAt, remark: 'refundStatus=' + o.refundStatus });
  }
  if (o.refundedAt) rows.push({ event: '退款成功', at: o.refundedAt, remark: getOrderRefundNo(o) || o.refundTransactionId || '' });
  if (o.status === 'TIMEOUT_CLOSED') {
    rows.push({ event: '超时关闭', at: o.closedAt || o.createdAt, remark: o.closeReason || '系统自动关闭，车辆释放' });
  }
  return rows;
}

function buildAdminTakeoutTimeline(o) {
  var userOperator = o.userPhone ? adminMaskPhone(o.userPhone) : '—';
  var rows = [{
    event: '创建订单',
    at: o.createdAt,
    operator: o.riderPhone ? adminMaskPhone(o.riderPhone) : '—',
    remark: '骑手输码匹配成功，订单待装货',
  }];
  if (o.paidAt && o.payStatus === 'success') {
    rows.push({
      event: '支付成功',
      at: o.paidAt,
      operator: userOperator,
      remark: '流水 ' + (getOrderPayNo(o) || o.payTransactionId || '—') + '；已生成开门码',
    });
  }
  var doorEvents = {};
  if (o.operationLogs && o.operationLogs.length) {
    o.operationLogs.forEach(function (log) {
      rows.push({
        event: log.event,
        at: log.at,
        operator: log.operatorPhone
          ? adminMaskPhone(log.operatorPhone)
          : (log.operatorRole === 'system' ? '系统' : '—'),
        remark: log.remark || '',
      });
      doorEvents[log.event] = true;
    });
  } else {
    if (o.doorOpenAt && o.doorScene === 'load') {
      rows.push({
        event: '装货开门',
        at: o.doorOpenAt,
        operator: '—',
        remark: '车辆 ' + (o.vehicleSn || '—') + '；开门码已校验',
      });
      doorEvents['装货开门'] = true;
    }
    if (o.departedAt) {
      rows.push({
        event: '装货关门发车',
        at: o.departedAt,
        operator: '—',
        remark: '骑手关门，车辆配送中',
      });
      doorEvents['装货关门发车'] = true;
    }
  }
  if ((o.status === 'PENDING_PICKUP' || o.arrivedAt) && !doorEvents['车辆到站']) {
    rows.push({
      event: '车辆到站',
      at: o.arrivedAt || o.departedAt,
      operator: '系统',
      remark: o.calledAt ? '车辆到达送达点；已外呼收货人' : '车辆到达送达点，等待用户取货',
    });
  }
  if (o.completedAt) {
    rows.push({
      event: '订单完成',
      at: o.completedAt,
      operator: '—',
      remark: '用户取货关门完成',
    });
  }
  if (o.cancelledAt) {
    rows.push({
      event: '用户取消',
      at: o.cancelledAt,
      operator: userOperator,
      remark: o.paidAt ? '已触发自动退款' : '未支付取消',
    });
  }
  if (o.status === 'TIMEOUT_CLOSED') {
    rows.push({
      event: '超时关闭',
      at: o.closedAt || o.createdAt,
      operator: '系统',
      remark: o.closeReason || '系统自动关闭，车辆释放',
    });
  }
  rows.sort(function (a, b) {
    return new Date(a.at) - new Date(b.at);
  });
  return rows;
}

function adminOrderShowsStopProgress(order) {
  if (!order) return false;
  var mode = order.orderMode || resolveAdminOrderModeKey(order);
  return mode === 'rental' || isAdminV2Order(order);
}
