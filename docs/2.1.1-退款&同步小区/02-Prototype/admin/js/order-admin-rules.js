/** 运营后台 · C 端订单退款 / 取消规则与 Demo 写库 */

var ADMIN_REFUND_BLOCK_STATUSES = ['refunding', 'refunded'];

function isOrderPaidForAdmin(order) {
  if (!order) return false;
  return !!(order.paidAt || order.payStatus === 'success' || order.paymentStatus === 'paid');
}

function isWaveNotDeparted(order) {
  if (!order) return false;
  if (order.departedAt || order.leftDepotAt) return false;
  if (order.wave && order.wave.waveStatus && order.wave.waveStatus !== 'pending') return false;
  return true;
}

function isRentalBeforeFirstStop(order) {
  var stops = order.stops || order.waypoints || [];
  if (!stops.length) return true;
  return !stops[0].continuedAt;
}

function canAdminRefund(order) {
  if (!isOrderPaidForAdmin(order)) return false;
  var rs = order.refundStatus;
  if (rs && ADMIN_REFUND_BLOCK_STATUSES.indexOf(rs) >= 0) return false;
  return true;
}

function adminRefundBlockReason(order) {
  if (!order) return '订单不存在';
  if (!isOrderPaidForAdmin(order)) return '未支付订单不可退款';
  var rs = order.refundStatus;
  if (rs === 'refunding') return '退款处理中';
  if (rs === 'refunded') return '已退款，不可重复发起';
  return '';
}

function canAdminCancel(order) {
  if (!order) return false;
  var mode = typeof resolveAdminOrderModeKey === 'function'
    ? resolveAdminOrderModeKey(order)
    : (order.businessType === 'takeout' ? 'takeout' : 'rental');
  if (mode !== 'takeout' && mode !== 'rental') return false;
  if (['cancelled', 'completed', 'timeout_closed'].indexOf(order.status) >= 0) return false;
  if (!isWaveNotDeparted(order)) return false;
  if (mode === 'takeout') return order.status === 'pending_load';
  if (mode === 'rental') {
    if (order.status === 'pending_pay' || order.status === 'paying') return true;
    return isRentalBeforeFirstStop(order);
  }
  return false;
}

function adminCancelBlockReason(order) {
  if (!order) return '订单不存在';
  var mode = typeof resolveAdminOrderModeKey === 'function'
    ? resolveAdminOrderModeKey(order)
    : (order.businessType === 'takeout' ? 'takeout' : 'rental');
  if (mode !== 'takeout' && mode !== 'rental') return '仅支持用户租赁与外卖订单';
  if (['cancelled', 'completed', 'timeout_closed'].indexOf(order.status) >= 0) return '订单已结束，不可取消';
  if (!isWaveNotDeparted(order)) return '车辆已离站，不可取消';
  if (mode === 'takeout' && order.status !== 'pending_load') return '外卖订单须在装货前取消';
  if (mode === 'rental' && order.status !== 'pending_pay' && order.status !== 'paying' && !isRentalBeforeFirstStop(order)) {
    return '租赁订单须在首站离开前取消';
  }
  return '';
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

function adminCancelOrder(orderNo, options) {
  options = options || {};
  var order = loadAdminOrderRaw(orderNo);
  if (!order) return { ok: false, message: '订单不存在' };
  if (!canAdminCancel(order)) return { ok: false, message: adminCancelBlockReason(order) };

  var now = new Date().toISOString();
  order.status = 'cancelled';
  order.cancelledAt = now;
  order.cancelSource = 'admin';
  appendAdminOperationLog(order, {
    event: '运营取消订单',
    operator: options.operator || '运营人员',
    remark: isOrderPaidForAdmin(order) ? '已触发自动全额退款' : '未支付关单',
  });

  if (isOrderPaidForAdmin(order) && canAdminRefund(order)) {
    order.refundStatus = 'refunding';
    order.refundNo = generateAdminRefundNo();
    order.refundInitiatedAt = now;
  }

  if (order.wave) {
    order.wave.waveStatus = 'cancelled';
  }

  persistAdminOrder(order);

  if (order.refundStatus === 'refunding') {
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

  return { ok: true, order: enrichAdminOrder(order), message: '订单已取消' + (order.refundStatus ? '，退款处理中' : '') };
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
