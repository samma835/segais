/** C 端二期 Demo · 本地存储 v1.4 */
var STORE_V2_KEY = 'rental_orders_v2_demo';

var StoreV2 = {
  getOrders: function () {
    try {
      return JSON.parse(localStorage.getItem(STORE_V2_KEY) || '[]');
    } catch (e) {
      return [];
    }
  },
  saveOrders: function (list) {
    localStorage.setItem(STORE_V2_KEY, JSON.stringify(list));
  },
  getOrder: function (orderNo) {
    var list = this.getOrders();
    for (var i = 0; i < list.length; i++) {
      if (list[i].orderNo === orderNo) return list[i];
    }
    var seeds = seedV2DemoOrders();
    for (var k in seeds) {
      if (seeds[k].orderNo === orderNo) return JSON.parse(JSON.stringify(seeds[k]));
    }
    return null;
  },
  upsertOrder: function (order) {
    var list = this.getOrders();
    var idx = list.findIndex(function (o) { return o.orderNo === order.orderNo; });
    if (idx >= 0) list[idx] = order;
    else list.unshift(order);
    this.saveOrders(list);
    return order;
  },
  createOrder: function (payload) {
    var orderNo = 'ROV2' + Date.now().toString().slice(-8);
    var now = Date.now();
    var stops = payload.stops.map(function (s, i) {
      return {
        sequence: i + 1,
        role: s.role,
        pointType: s.pointType,
        displayName: s.displayName,
        pointCode: s.pointCode || '',
        imageUrl: s.imageUrl || '',
        status: 'pending',
      };
    });
    var order = {
      orderNo: orderNo,
      orderVersion: 2,
      status: 'pending_pay',
      paymentStatus: 'unpaid',
      createdAt: now,
      updatedAt: now,
      payDeadlineAt: now + 15 * 60 * 1000,
      communityId: payload.communityId,
      communityName: payload.communityName,
      vehicleId: payload.vehicleId,
      vehicleName: payload.vehicleName,
      amount: payload.amount,
      perStopPrice: payload.perStopPrice,
      itemType: payload.itemType,
      billingType: 'per_stop',
      departureText: payload.departureText,
      totalStops: stops.length,
      currentStopIndex: 0,
      stops: stops,
      wave: { waveId: 'W_' + orderNo, waveStatus: 'pending' },
    };
    this.upsertOrder(order);
    return order;
  },
  markPaid: function (orderNo) {
    var order = this.getOrder(orderNo);
    if (!order) return null;
    var now = Date.now();
    order.status = 'in_progress';
    order.paymentStatus = 'paid';
    order.updatedAt = now;
    order.payNo = '4200001906' + Date.now().toString().slice(-10);
    order.paidAt = now;
    order.cancelRefundDeadlineAt = now + 10 * 60 * 1000;
    order.currentStopIndex = 1;
    if (order.wave) order.wave.waveStatus = 'pending';
    if (order.stops) {
      order.stops.forEach(function (s) { s.status = 'pending'; });
    }
    this.upsertOrder(order);
    return order;
  },
};

function formatCountdownV2(ms) {
  if (ms <= 0) return '00:00';
  var sec = Math.floor(ms / 1000);
  var m = Math.floor(sec / 60);
  var s = sec % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function getStayRemainingMs(stop) {
  if (!stop || !stop.stayDeadlineAt) return 0;
  return Math.max(0, stop.stayDeadlineAt - Date.now());
}

function getCancelRefundRemainingMs(order) {
  if (!order.cancelRefundDeadlineAt) return 0;
  return Math.max(0, order.cancelRefundDeadlineAt - Date.now());
}

function hasContinuedFromFirstStop(order) {
  if (!order.stops || !order.stops.length) return false;
  return !!order.stops[0].continuedAt;
}

function proceedStopOnOrder(order, manual) {
  if (!canProceedStop(order)) return false;
  var idx = order.currentStopIndex;
  var cur = order.stops[idx - 1];
  if (!cur) return false;
  cur.status = 'COMPLETED';
  cur.continuedAt = Date.now();
  if (idx >= order.totalStops) {
    order.status = 'COMPLETED';
    if (order.wave) order.wave.waveStatus = 'COMPLETED';
  } else {
    order.currentStopIndex = idx + 1;
    var next = order.stops[idx];
    if (next) next.status = 'in_transit';
  }
  StoreV2.upsertOrder(order);
  return true;
}

function simulateArriveAtStop(order, stopIndex, options) {
  options = options || {};
  var reportedAt = options.reportedAt || Date.now();
  var gapFill = options.gapFill || false;
  if (gapFill && stopIndex > 1) {
    applySignalGapBackfill(order, stopIndex, reportedAt);
  } else {
    var stop = order.stops[stopIndex - 1];
    if (!stop) return;
    stop.status = 'waiting';
    stop.arrivedAt = reportedAt;
    applyStayDeadline(stop);
    order.currentStopIndex = stopIndex;
  }
  if (order.wave && order.wave.waveStatus === 'pending') order.wave.waveStatus = 'running';
  StoreV2.upsertOrder(order);
}

function departFromBaseOnOrder(order) {
  if (order.status !== 'in_progress') return;
  if (order.wave) order.wave.waveStatus = 'running';
  var first = order.stops && order.stops[0];
  if (first) first.status = 'in_transit';
  order.currentStopIndex = 1;
  StoreV2.upsertOrder(order);
}
