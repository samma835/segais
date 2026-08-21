/** 运营后台 · C 端订单退款 / 强制取消规则与 Demo 写库 */

var ADMIN_REFUND_BLOCK_STATUSES = ['refunding', 'refunded'];
var ADMIN_TERMINAL_STATUSES = [
  'cancelled', 'completed', 'timeout_closed',
  'CANCELLED', 'COMPLETED', 'TIMEOUT_CLOSED',
];

function isOrderPaidForAdmin(order) {
  if (!order) return false;
  return !!(order.paidAt || order.payStatus === 'success' || order.paymentStatus === 'paid');
}

function isWaveDeparted(order) {
  if (!order) return false;
  if (order.departedAt || order.leftDepotAt) return true;
  if (order.wave && order.wave.waveStatus && order.wave.waveStatus !== 'pending') return true;
  return false;
}

function resolveAdminOrderMode(order) {
  if (typeof resolveAdminOrderModeKey === 'function') return resolveAdminOrderModeKey(order);
  if (order.businessType === 'takeout') return 'takeout';
  if (order.orderVersion === 2 || (order.stops && order.stops.length)) return 'rental';
  return 'rental';
}

function canAdminRefund(order) {
  if (!isOrderPaidForAdmin(order)) return false;
  var mode = resolveAdminOrderMode(order);
  if (mode !== 'takeout' && mode !== 'rental') return false;
  var rs = order.refundStatus;
  if (rs && ADMIN_REFUND_BLOCK_STATUSES.indexOf(rs) >= 0) return false;
  return true;
}

function adminRefundBlockReason(order) {
  if (!order) return '订单不存在';
  var mode = resolveAdminOrderMode(order);
  if (mode !== 'takeout' && mode !== 'rental') return '仅支持用户租赁与外卖订单';
  if (!isOrderPaidForAdmin(order)) return '未支付订单不可退款';
  var rs = order.refundStatus;
  if (rs === 'refunding') return '退款处理中';
  if (rs === 'refunded') return '已退款，不可重复发起';
  return '';
}

function canAdminForceCancel(order) {
  if (!order) return false;
  var mode = resolveAdminOrderMode(order);
  if (mode !== 'takeout' && mode !== 'rental') return false;
  if (ADMIN_TERMINAL_STATUSES.indexOf(order.status) >= 0) return false;
  return true;
}

function adminForceCancelBlockReason(order) {
  if (!order) return '订单不存在';
  var mode = resolveAdminOrderMode(order);
  if (mode !== 'takeout' && mode !== 'rental') return '仅支持用户租赁与外卖订单';
  if (ADMIN_TERMINAL_STATUSES.indexOf(order.status) >= 0) return '订单已结束，不可强制取消';
  return '';
}

/** @deprecated 兼容旧引用 */
function canAdminCancel(order) {
  return canAdminForceCancel(order);
}

/** @deprecated 兼容旧引用 */
function adminCancelBlockReason(order) {
  return adminForceCancelBlockReason(order);
}

function generateAdminRefundNo() {
  return '5030001906202412' + String(Date.now()).slice(-10);
}

function appendAdminOperationLog(order, log) {
  if (!order.operationLogs) order.operationLogs = [];
  order.operationLogs.push(Object.assign({
    at: new Date().toISOString(),
    operatorRole: 'admin',
    remark: '',
  }, log));
}

function persistAdminOrder(order) {
  if (!order || !order.orderNo) return order;
  order.updatedAt = new Date().toISOString();
  if (order.orderVersion === 2 && typeof StoreV2 !== 'undefined') {
    StoreV2.upsertOrder(Object.assign({}, order));
  } else if (typeof Store !== 'undefined') {
    if (order.businessType === 'takeout' && typeof Store.upsertOrder === 'function') {
      Store.upsertOrder(Object.assign({}, order));
    } else if (typeof Store.saveOrder === 'function') {
      Store.saveOrder(Object.assign({}, order));
    } else if (typeof Store.upsertOrder === 'function') {
      Store.upsertOrder(Object.assign({}, order));
    }
  }
  return order;
}

function loadAdminOrderRaw(orderNo) {
  var list = typeof getAdminCOrders === 'function' ? getAdminCOrders() : [];
  for (var i = 0; i < list.length; i++) {
    if (list[i].orderNo === orderNo) return JSON.parse(JSON.stringify(list[i]));
  }
  return null;
}

function cancelAllStops(order) {
  var stops = order.stops || order.waypoints || [];
  var count = 0;
  stops.forEach(function (stop) {
    if (stop.status !== 'cancelled') count += 1;
    stop.status = 'cancelled';
  });
  return count;
}

function applyForceCancelWave(order) {
  var departed = isWaveDeparted(order);
  var now = new Date().toISOString();
  var waveStatus;

  if (!order.wave) {
    order.wave = { waveId: 'W_' + order.orderNo, waveStatus: departed ? 'releasing' : 'cancelled' };
  }

  if (departed) {
    order.wave.waveStatus = 'releasing';
    order.wave.cancelRequestedAt = now;
    waveStatus = 'releasing';
  } else {
    order.wave.waveStatus = 'cancelled';
    order.wave.cancelledAt = now;
    waveStatus = 'cancelled';
  }

  appendAdminOperationLog(order, {
    event: '波次释放',
    operator: '系统',
    remark: 'waveStatus=' + waveStatus + (departed ? '；返基站后置 cancelled' : ''),
  });

  return { waveStatus: waveStatus, departed: departed };
}

function applyForceCancelVehicle(order, departed) {
  var vehicleStatus;

  if (departed) {
    vehicleStatus = 'returning';
    order.vehicleStatus = 'returning';
  } else {
    vehicleStatus = 'standby';
    order.vehicleStatus = 'standby';
  }

  order.activeOrderNo = null;

  appendAdminOperationLog(order, {
    event: '车辆释放',
    operator: '系统',
    remark: 'vehicleStatus=' + vehicleStatus + (departed ? '；返基站后置 standby' : ''),
  });

  return { vehicleStatus: vehicleStatus };
}

/** @deprecated 兼容旧引用 */
function applyForceCancelDispatch(order) {
  var waveResult = applyForceCancelWave(order);
  return Object.assign(applyForceCancelVehicle(order, waveResult.departed), waveResult);
}

function simulateReturnToBaseAfterForceCancel(orderNo) {
  var order = loadAdminOrderRaw(orderNo);
  if (!order || order.status !== 'cancelled') return null;
  if (!order.wave || order.wave.waveStatus !== 'releasing') return null;

  var now = new Date().toISOString();
  order.wave.waveStatus = 'cancelled';
  order.wave.returnedAt = now;
  order.vehicleStatus = 'standby';
  appendAdminOperationLog(order, {
    event: '波次取消完成',
    operator: '系统',
    remark: '车辆已返基站，waveStatus=cancelled',
  });
  appendAdminOperationLog(order, {
    event: '车辆待命',
    operator: '系统',
    remark: 'vehicleStatus=standby',
  });
  persistAdminOrder(order);
  return enrichAdminOrder(order);
}

function adminRefundOrder(orderNo, options) {
  options = options || {};
  var order = loadAdminOrderRaw(orderNo);
  if (!order) return { ok: false, message: '订单不存在' };
  if (!canAdminRefund(order)) return { ok: false, message: adminRefundBlockReason(order) };

  var now = new Date().toISOString();
  order.refundStatus = 'refunding';
  order.refundNo = generateAdminRefundNo();
  order.refundInitiatedAt = now;
  order.refundSource = 'admin';
  appendAdminOperationLog(order, {
    event: '运营发起退款',
    operator: options.operator || '运营人员',
    remark: '全额原路退款；订单状态不变',
  });
  persistAdminOrder(order);

  if (options.simulateCallback !== false) {
    setTimeout(function () {
      var fresh = loadAdminOrderRaw(orderNo);
      if (!fresh || fresh.refundStatus !== 'refunding') return;
      fresh.refundStatus = 'refunded';
      fresh.refundedAt = new Date().toISOString();
      appendAdminOperationLog(fresh, {
        event: '退款成功',
        operator: '系统',
        remark: getOrderRefundNo(fresh) || fresh.refundNo,
      });
      persistAdminOrder(fresh);
    }, 1500);
  }

  return { ok: true, order: enrichAdminOrder(order), message: '已发起退款，预计原路退回' };
}

function adminForceCancelOrder(orderNo, options) {
  options = options || {};
  var order = loadAdminOrderRaw(orderNo);
  if (!order) return { ok: false, message: '订单不存在' };
  if (!canAdminForceCancel(order)) return { ok: false, message: adminForceCancelBlockReason(order) };

  var now = new Date().toISOString();

  // 四步同步事务（Mock：顺序 子波次 → 波次 → 订单 → 车辆）
  var stopsCancelledCount = cancelAllStops(order);
  if (stopsCancelledCount > 0) {
    appendAdminOperationLog(order, {
      event: '子波次取消',
      operator: '系统',
      remark: 'stops[] 全部 status=cancelled，共 ' + stopsCancelledCount + ' 个停靠点',
    });
  }

  var waveResult = applyForceCancelWave(order);

  order.status = 'cancelled';
  order.cancelledAt = now;
  order.cancelSource = 'admin';

  var vehicleResult = applyForceCancelVehicle(order, waveResult.departed);

  appendAdminOperationLog(order, {
    event: '运营强制取消订单',
    operator: options.operator || '运营人员',
    remark: isOrderPaidForAdmin(order) ? '订单已取消；退款需另行发起' : '未支付关单',
  });

  persistAdminOrder(order);

  if (waveResult.departed) {
    setTimeout(function () {
      simulateReturnToBaseAfterForceCancel(orderNo);
    }, 2500);
  }

  return {
    ok: true,
    order: enrichAdminOrder(order),
    message: '订单已强制取消'
      + (isOrderPaidForAdmin(order) ? '；如需退款请另行发起' : '')
      + (waveResult.departed ? '；车辆返基站后将释放波次与车辆' : ''),
    waveStatus: waveResult.waveStatus,
    vehicleStatus: vehicleResult.vehicleStatus,
    stopsCancelledCount: stopsCancelledCount,
  };
}

/** @deprecated 兼容旧引用 */
function adminCancelOrder(orderNo, options) {
  return adminForceCancelOrder(orderNo, options);
}

function simulateAdminRefundComplete(orderNo) {
  var order = loadAdminOrderRaw(orderNo);
  if (!order || order.refundStatus !== 'refunding') return null;
  order.refundStatus = 'refunded';
  order.refundedAt = new Date().toISOString();
  appendAdminOperationLog(order, {
    event: '退款成功',
    operator: '系统',
    remark: getOrderRefundNo(order) || order.refundNo,
  });
  persistAdminOrder(order);
  return enrichAdminOrder(order);
}
