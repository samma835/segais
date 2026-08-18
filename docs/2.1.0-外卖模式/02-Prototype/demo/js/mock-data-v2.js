/** C 端二期 Demo · Mock 数据与工具（停靠点 v1.4） */
var MOCK_V2 = {
  maxIntermediateWaypoints: 8,
  maxTotalStops: 10,
  waypointStayMinutes: 10,
  stayDepartWarnMinutes: 5,
  itemTypes: [
    { id: 'express', label: '快递', icon: 'inbox-outlined' },
    { id: 'takeout', label: '外卖', icon: 'shopping-outlined' },
    { id: 'fresh', label: '生鲜', icon: 'apple-outlined' },
    { id: 'medicine', label: '药品', icon: 'medicine-box-outlined' },
    { id: 'other', label: '其他', icon: 'ellipsis-outlined' },
  ],
};

var STOP_STATUS_LABELS = {
  pending: '待前往',
  in_transit: '前往中',
  waiting: '已到达',
  completed: '已完成',
};

var STOP_ROLE_LABELS = {
  start: '起点',
  waypoint: '途径点',
  end: '终点',
};

function getCommunityPerStopPrice(community, vehicle) {
  if (vehicle && typeof getVehicleStopPointUnitPrice === 'function') {
    return getVehicleStopPointUnitPrice(vehicle);
  }
  if (!community) return 100;
  if (community.perStopPrice != null) return community.perStopPrice;
  return community.perUsePrice || 100;
}

function buildFloorDisplayName(community, tree, buildingId, unitId, roomId) {
  var b = (tree || []).find(function (x) { return x.id === buildingId; });
  if (!b) return community.name;
  var u = (b.units || []).find(function (x) { return x.id === unitId; });
  var r = u && (u.rooms || []).find(function (x) { return x.id === roomId; });
  return community.name + ' ' + b.name + ' ' + (u ? u.name : '') + ' ' + (r ? r.name : '');
}

/** 楼栋/单元组合展示标签，如 3栋 + 1单元 → 3-1 */
function formatBuildingUnitLabel(buildingName, unitName) {
  var bNum = (buildingName || '').match(/\d+/);
  var uNum = (unitName || '').match(/\d+/);
  return (bNum ? bNum[0] : buildingName) + '-' + (uNum ? uNum[0] : unitName);
}

/** 将地址树平铺为楼栋/单元选项列表 */
function buildBuildingUnitOptions(tree) {
  var options = [];
  (tree || []).forEach(function (b) {
    (b.units || []).forEach(function (u) {
      options.push({
        buildingId: b.id,
        unitId: u.id,
        label: formatBuildingUnitLabel(b.name, u.name),
        rooms: u.rooms || [],
      });
    });
  });
  return options;
}

function buildStopSnapshot(community, tree, pick) {
  if (pick.pointType === 'floor') {
    return {
      pointType: 'floor',
      buildingId: pick.buildingId,
      unitId: pick.unitId,
      roomId: pick.roomId,
      displayName: buildFloorDisplayName(community, tree, pick.buildingId, pick.unitId, pick.roomId),
      pointCode: '',
      imageUrl: '',
      coordinates: '{}',
    };
  }
  var sp = findStopPointById(community.id, pick.stopPointId);
  return {
    pointType: 'stop',
    stopPointId: pick.stopPointId,
    displayName: sp ? sp.name : '停靠点',
    pointCode: sp ? sp.code : '',
    imageUrl: sp && sp.imageUrl ? sp.imageUrl : '',
    coordinates: sp && sp.coordinates ? sp.coordinates : '{}',
  };
}

function flattenRouteToStops(route) {
  var stops = [];
  if (route.start) stops.push(Object.assign({}, route.start, { role: 'start' }));
  (route.waypoints || []).forEach(function (wp) {
    stops.push(Object.assign({}, wp, { role: 'waypoint' }));
  });
  if (route.end) stops.push(Object.assign({}, route.end, { role: 'end' }));
  return stops;
}

function getCurrentStop(order) {
  if (!order.stops || !order.currentStopIndex) return null;
  return order.stops.find(function (s) { return s.sequence === order.currentStopIndex; }) || null;
}

function isStopWaiting(order) {
  return order.status === 'in_progress' && getCurrentStop(order) && getCurrentStop(order).status === 'waiting';
}

function isStopInTransit(order) {
  return order.status === 'in_progress' && getCurrentStop(order) && getCurrentStop(order).status === 'in_transit';
}

function canProceedStop(order) {
  return isStopWaiting(order);
}

function isActiveFulfillment(order) {
  return order.status === 'in_progress';
}

function applyStayDeadline(stop) {
  if (!stop.arrivedAt) return;
  var stayMs = MOCK_V2.waypointStayMinutes * 60 * 1000;
  var warnMs = (MOCK_V2.stayDepartWarnMinutes || 5) * 60 * 1000;
  stop.stayDeadlineAt = stop.arrivedAt + stayMs;
  stop.stayWarnAt = stayMs <= warnMs ? stop.arrivedAt : stop.stayDeadlineAt - warnMs;
  stop.stayWarnSentAt = null;
}

function applySignalGapBackfill(order, stopIndex, reportedAt) {
  if (!order.stops) return;
  var t = reportedAt || Date.now();
  for (var i = 0; i < stopIndex - 1; i++) {
    var s = order.stops[i];
    if (s.status !== 'completed') {
      s.status = 'completed';
      s.arrivedAt = t;
      s.continuedAt = t;
    }
  }
  var cur = order.stops[stopIndex - 1];
  if (cur) {
    cur.status = 'waiting';
    cur.arrivedAt = t;
    applyStayDeadline(cur);
  }
  order.currentStopIndex = stopIndex;
}

function seedV2DemoOrders() {
  var now = Date.now();
  var stayMs = MOCK_V2.waypointStayMinutes * 60 * 1000;
  var baseStops = [
    { sequence: 1, role: 'start', pointType: 'stop', displayName: '中心花园东门', pointCode: 'SP-C1-001', imageUrl: 'https://picsum.photos/seed/sp1/120/80', status: 'pending' },
    { sequence: 2, role: 'end', pointType: 'floor', displayName: '阳光花园 3栋 1单元 1202', pointCode: '', imageUrl: '', status: 'pending' },
  ];
  return {
    in_progress_departing: {
      orderNo: 'ROV2IP001',
      orderVersion: 2,
      status: 'in_progress',
      paymentStatus: 'paid',
      payNo: '4200001906202412000001',
      createdAt: now - 2 * 60 * 1000,
      updatedAt: now - 30 * 1000,
      communityId: 'c1',
      communityName: '阳光花园',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      amount: 200,
      perStopPrice: 100,
      paidAt: now - 45 * 1000,
      cancelRefundDeadlineAt: now - 45 * 1000 + 10 * 60 * 1000,
      currentStopIndex: 1,
      totalStops: 2,
      billingType: 'per_stop',
      wave: { waveId: 'W1', waveStatus: 'running' },
      stops: [
        { sequence: 1, role: 'start', pointType: 'stop', displayName: '中心花园东门', pointCode: 'SP-C1-001', imageUrl: 'https://picsum.photos/seed/sp1/120/80', status: 'in_transit' },
        { sequence: 2, role: 'end', pointType: 'floor', displayName: '阳光花园 3栋 1单元 1202', pointCode: '', imageUrl: '', status: 'pending' },
      ],
      itemType: 'express',
    },
    first_stop_waiting: {
      orderNo: 'ROV2FW001',
      orderVersion: 2,
      status: 'in_progress',
      paymentStatus: 'paid',
      payNo: '4200001906202412000003',
      createdAt: now - 6 * 60 * 1000,
      updatedAt: now - 1 * 60 * 1000,
      communityId: 'c1',
      communityName: '阳光花园',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      amount: 200,
      perStopPrice: 100,
      paidAt: now - 4 * 60 * 1000,
      cancelRefundDeadlineAt: now - 4 * 60 * 1000 + 10 * 60 * 1000,
      currentStopIndex: 1,
      totalStops: 2,
      billingType: 'per_stop',
      wave: { waveId: 'W2', waveStatus: 'running' },
      stops: [
        { sequence: 1, role: 'start', pointType: 'stop', displayName: '中心花园东门', pointCode: 'SP-C1-001', imageUrl: 'https://picsum.photos/seed/sp1/120/80', status: 'waiting', arrivedAt: now - 1 * 60 * 1000, stayDeadlineAt: now - 1 * 60 * 1000 + stayMs },
        { sequence: 2, role: 'end', pointType: 'floor', displayName: '阳光花园 3栋 1单元 1202', pointCode: '', imageUrl: '', status: 'pending' },
      ],
      itemType: 'express',
    },
    second_stop_waiting: {
      orderNo: 'ROV2AT001',
      orderVersion: 2,
      status: 'in_progress',
      paymentStatus: 'paid',
      payNo: '4200001906202412000004',
      createdAt: now - 20 * 60 * 1000,
      communityId: 'c1',
      communityName: '阳光花园',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      amount: 300,
      perStopPrice: 100,
      paidAt: now - 5 * 60 * 1000,
      cancelRefundDeadlineAt: now + 5 * 60 * 1000,
      currentStopIndex: 3,
      totalStops: 3,
      billingType: 'per_stop',
      wave: { waveId: 'W3', waveStatus: 'running' },
      stops: [
        { sequence: 1, role: 'start', pointType: 'stop', displayName: '中心花园东门', pointCode: 'SP-C1-001', imageUrl: 'https://picsum.photos/seed/sp1/120/80', status: 'completed', arrivedAt: now - 16 * 60 * 1000, continuedAt: now - 15 * 60 * 1000 },
        { sequence: 2, role: 'waypoint', pointType: 'stop', displayName: '5栋北侧快递柜', pointCode: 'SP-C1-002', imageUrl: 'https://picsum.photos/seed/sp2/120/80', status: 'completed', arrivedAt: now - 10 * 60 * 1000, continuedAt: now - 9 * 60 * 1000 },
        { sequence: 3, role: 'end', pointType: 'floor', displayName: '阳光花园 3栋 1单元 1202', pointCode: '', imageUrl: '', status: 'waiting', arrivedAt: now - 2 * 60 * 1000, stayDeadlineAt: now - 2 * 60 * 1000 + stayMs },
      ],
      itemType: 'express',
    },
    in_transit_second: {
      orderNo: 'ROV2DEL001',
      orderVersion: 2,
      status: 'in_progress',
      paymentStatus: 'paid',
      payNo: '4200001906202412000006',
      createdAt: now - 18 * 60 * 1000,
      communityId: 'c1',
      communityName: '阳光花园',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      amount: 200,
      perStopPrice: 100,
      paidAt: now - 15 * 60 * 1000,
      currentStopIndex: 2,
      totalStops: 2,
      billingType: 'per_stop',
      wave: { waveId: 'W4', waveStatus: 'running' },
      stops: [
        { sequence: 1, role: 'start', pointType: 'floor', displayName: '阳光花园 3栋 1单元 1202', pointCode: '', imageUrl: '', status: 'completed', arrivedAt: now - 12 * 60 * 1000, continuedAt: now - 11 * 60 * 1000 },
        { sequence: 2, role: 'end', pointType: 'stop', displayName: '中心花园东门', pointCode: 'SP-C1-001', imageUrl: 'https://picsum.photos/seed/sp1/120/80', status: 'in_transit' },
      ],
      itemType: 'express',
    },
    signal_gap_live: {
      orderNo: 'ROV2GAPLIVE',
      orderVersion: 2,
      status: 'in_progress',
      paymentStatus: 'paid',
      payNo: '4200001906202412000008',
      createdAt: now - 10 * 60 * 1000,
      communityId: 'c1',
      communityName: '阳光花园',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      amount: 600,
      perStopPrice: 100,
      paidAt: now - 8 * 60 * 1000,
      cancelRefundDeadlineAt: now - 8 * 60 * 1000 + 10 * 60 * 1000,
      currentStopIndex: 1,
      totalStops: 6,
      billingType: 'per_stop',
      wave: { waveId: 'W6', waveStatus: 'running' },
      stops: [
        { sequence: 1, role: 'start', pointType: 'stop', displayName: 'A · 中心花园东门', pointCode: 'SP-C1-001', imageUrl: 'https://picsum.photos/seed/sp1/120/80', status: 'in_transit' },
        { sequence: 2, role: 'waypoint', pointType: 'stop', displayName: 'B · 5栋北侧快递柜', pointCode: 'SP-C1-002', imageUrl: 'https://picsum.photos/seed/sp2/120/80', status: 'pending' },
        { sequence: 3, role: 'waypoint', pointType: 'stop', displayName: 'C · 中心花园东门', pointCode: 'SP-C1-001', imageUrl: 'https://picsum.photos/seed/sp1/120/80', status: 'pending' },
        { sequence: 4, role: 'waypoint', pointType: 'floor', displayName: 'D · 3栋1202', pointCode: '', imageUrl: '', status: 'pending' },
        { sequence: 5, role: 'waypoint', pointType: 'stop', displayName: 'C · 中心花园东门（第2次）', pointCode: 'SP-C1-001', imageUrl: 'https://picsum.photos/seed/sp1/120/80', status: 'pending' },
        { sequence: 6, role: 'end', pointType: 'stop', displayName: 'E · 5栋北侧快递柜', pointCode: 'SP-C1-002', imageUrl: 'https://picsum.photos/seed/sp2/120/80', status: 'pending' },
      ],
      itemType: 'express',
    },
    signal_gap_fallback: {
      orderNo: 'ROV2GAP001',
      orderVersion: 2,
      status: 'in_progress',
      paymentStatus: 'paid',
      payNo: '4200001906202412000007',
      createdAt: now - 30 * 60 * 1000,
      communityId: 'c1',
      communityName: '阳光花园',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      amount: 600,
      perStopPrice: 100,
      paidAt: now - 25 * 60 * 1000,
      currentStopIndex: 5,
      totalStops: 6,
      billingType: 'per_stop',
      wave: { waveId: 'W5', waveStatus: 'running' },
      _demoGapApplied: true,
      stops: [
        { sequence: 1, role: 'start', pointType: 'stop', displayName: 'A · 中心花园东门', pointCode: 'SP-C1-001', imageUrl: 'https://picsum.photos/seed/sp1/120/80', status: 'completed', arrivedAt: now - 5 * 60 * 1000, continuedAt: now - 5 * 60 * 1000 },
        { sequence: 2, role: 'waypoint', pointType: 'stop', displayName: 'B · 5栋北侧快递柜', pointCode: 'SP-C1-002', imageUrl: 'https://picsum.photos/seed/sp2/120/80', status: 'completed', arrivedAt: now - 5 * 60 * 1000, continuedAt: now - 5 * 60 * 1000 },
        { sequence: 3, role: 'waypoint', pointType: 'stop', displayName: 'C · 中心花园东门', pointCode: 'SP-C1-001', imageUrl: 'https://picsum.photos/seed/sp1/120/80', status: 'completed', arrivedAt: now - 5 * 60 * 1000, continuedAt: now - 5 * 60 * 1000 },
        { sequence: 4, role: 'waypoint', pointType: 'floor', displayName: 'D · 3栋1202', pointCode: '', imageUrl: '', status: 'completed', arrivedAt: now - 5 * 60 * 1000, continuedAt: now - 5 * 60 * 1000 },
        { sequence: 5, role: 'waypoint', pointType: 'stop', displayName: 'C · 中心花园东门（第2次）', pointCode: 'SP-C1-001', imageUrl: 'https://picsum.photos/seed/sp1/120/80', status: 'waiting', arrivedAt: now - 5 * 60 * 1000, stayDeadlineAt: now - 5 * 60 * 1000 + stayMs },
        { sequence: 6, role: 'end', pointType: 'stop', displayName: 'E · 5栋北侧快递柜', pointCode: 'SP-C1-002', imageUrl: 'https://picsum.photos/seed/sp2/120/80', status: 'pending' },
      ],
      itemType: 'express',
    },
  };
}

function getV2StatusLabel(status) {
  var map = {
    pending_pay: '待支付',
    in_progress: '进行中',
    completed: '已完成',
    cancelled: '已取消',
    timeout_closed: '超时关闭',
    COMPLETED: '已完成',
    CANCELLED: '已取消',
    TIMEOUT_CLOSED: '超时关闭',
  };
  return map[status] || (typeof statusLabel === 'function' ? statusLabel(status) : '—');
}

function getPaymentStatusLabel(paymentStatus) {
  var map = {
    unpaid: '未支付',
    paying: '支付中',
    paid: '已支付',
    refunding: '退款中',
    refunded: '已退款',
  };
  return map[paymentStatus] || paymentStatus || '';
}

/** 兼容旧引用 */
var WAYPOINT_STATUS_LABELS = STOP_STATUS_LABELS;

function getEnabledFlatPoints(communityId) {
  return getEnabledStopPoints(communityId);
}

function getCurrentWaypoint(order) {
  return getCurrentStop(order);
}

function waypointKey() {
  return '';
}

function buildWaypointSnapshot(community, tree, wp) {
  var pick = { pointType: wp.type === 'flat' ? 'stop' : wp.type, stopPointId: wp.flatPointId || wp.stopPointId, buildingId: wp.buildingId, unitId: wp.unitId, roomId: wp.roomId };
  return buildStopSnapshot(community, tree, pick);
}

function isWaypointWaiting(order) { return isStopWaiting(order); }
function isWaypointInTransit(order) { return isStopInTransit(order); }
function canProceedWaypoint(order) { return canProceedStop(order); }
