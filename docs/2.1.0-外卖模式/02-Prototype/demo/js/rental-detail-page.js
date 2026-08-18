/** 租赁订单详情 · 独立脚本 */
var detailTimer = null;
var vehicleReturnTimer = null;
var SUBSCRIBE_KEY = 'rental_notify_subscribed';
var SUBSCRIBE_DISMISS_KEY = 'rental_notify_dismissed';
var subscribeModalOpen = false;

function clearDetailTimer() {
  if (detailTimer) {
    clearInterval(detailTimer);
    detailTimer = null;
  }
  if (vehicleReturnTimer) {
    clearTimeout(vehicleReturnTimer);
    vehicleReturnTimer = null;
  }
}

function isOrderSubscribed(orderNo) {
  try {
    var list = JSON.parse(localStorage.getItem(SUBSCRIBE_KEY) || '[]');
    return list.indexOf(orderNo) >= 0;
  } catch (e) {
    return false;
  }
}

function markOrderSubscribed(orderNo) {
  try {
    var list = JSON.parse(localStorage.getItem(SUBSCRIBE_KEY) || '[]');
    if (list.indexOf(orderNo) < 0) list.push(orderNo);
    localStorage.setItem(SUBSCRIBE_KEY, JSON.stringify(list));
  } catch (e) {
    /* ignore */
  }
}

function isSubscribeDismissed(orderNo) {
  try {
    var list = JSON.parse(localStorage.getItem(SUBSCRIBE_DISMISS_KEY) || '[]');
    return list.indexOf(orderNo) >= 0;
  } catch (e) {
    return false;
  }
}

function markSubscribeDismissed(orderNo) {
  try {
    var list = JSON.parse(localStorage.getItem(SUBSCRIBE_DISMISS_KEY) || '[]');
    if (list.indexOf(orderNo) < 0) list.push(orderNo);
    localStorage.setItem(SUBSCRIBE_DISMISS_KEY, JSON.stringify(list));
  } catch (e) {
    /* ignore */
  }
}

function shouldPromptSubscribe(order) {
  if (isOrderSubscribed(order.orderNo) || isSubscribeDismissed(order.orderNo)) return false;
  return ['PENDING_LOAD', 'DELIVERING', 'PENDING_PICKUP'].indexOf(order.status) >= 0;
}

function tryShowSubscribeModal(order, force) {
  if (subscribeModalOpen) return;
  if (!force && !shouldPromptSubscribe(order)) return;
  if (force && ['PENDING_LOAD', 'DELIVERING', 'PENDING_PICKUP'].indexOf(order.status) < 0) return;

  subscribeModalOpen = true;
  setTimeout(function () {
    if (!force && !shouldPromptSubscribe(order)) {
      subscribeModalOpen = false;
      return;
    }
    showWxSubscribeModal({
      carNumber: order.vehicleName || order.vehicleId,
      pickupPoint: order.addressText,
      orderNo: order.orderNo,
      onAllow: function () {
        subscribeModalOpen = false;
        markOrderSubscribed(order.orderNo);
        showDetailToast('订阅成功，送达时将通知您');
      },
      onCancel: function () {
        subscribeModalOpen = false;
        markSubscribeDismissed(order.orderNo);
      },
    });
  }, force ? 350 : 500);
}

function buildCountdownNoticeHtml(order) {
  if (order.status === 'pending_pay') {
    var payRemain = getRemainingMs(getPayDeadline(order));
    return (
      '<div class="detail-notice-bar">' +
      '<div class="detail-notice-icon">' + antIcon('clock-circle-outlined', 18) + '</div>' +
      '<div class="detail-notice-body">' +
      '<div class="detail-notice-row">' +
      '<span class="detail-notice-label">支付剩余</span>' +
      '<span class="detail-notice-time" id="pay-countdown">' + formatCountdown(payRemain) + '</span>' +
      '</div>' +
      '<div class="detail-notice-tip">超时未支付，订单将自动关闭</div>' +
      '</div></div>'
    );
  }
  if (order.status === 'PENDING_LOAD') {
    var departRemain = getRemainingMs(getDepartDeadline(order));
    return (
      '<div class="detail-notice-bar">' +
      '<div class="detail-notice-icon">' + antIcon('clock-circle-outlined', 18) + '</div>' +
      '<div class="detail-notice-body">' +
      '<div class="detail-notice-row">' +
      '<span class="detail-notice-label">发车剩余</span>' +
      '<span class="detail-notice-time" id="depart-countdown">' + formatCountdown(departRemain) + '</span>' +
      '</div>' +
      '<div class="detail-notice-tip">30 分钟内未发车，订单将自动关闭</div>' +
      '</div></div>'
    );
  }
  return '';
}

function ensurePayTransactionId(order) {
  if (getOrderPayNo(order)) return getOrderPayNo(order);
  if (!order.paidAt) return '';
  var suffix = String(order.orderNo || '0000000000').replace(/\D/g, '').slice(-12);
  while (suffix.length < 12) suffix = '0' + suffix;
  return '4200001906202412' + suffix.slice(-10);
}

function buildPaymentInfoHtml(order) {
  if (!shouldShowPaymentInfo(order)) return '';

  var payNo = getOrderPayNo(order) || ensurePayTransactionId(order);
  var payStatus = resolveOrderPayStatus(order);
  var rows =
    '<div class="fee-row fee-row-copy">' +
    '<span>支付单号</span>' +
    '<span class="order-no-copy">' +
    '<span class="order-no-text mono">' +
    (payNo || '—') +
    '</span>' +
    (payNo
      ? '<button type="button" class="copy-btn" id="btn-copy-pay" title="复制">' +
        antIcon('copy-outlined', 14) +
        '</button>'
      : '') +
    '</span></div>' +
    '<div class="fee-row"><span>支付成功时间</span><span>' +
    (order.paidAt ? new Date(order.paidAt).toLocaleString('zh-CN', { hour12: false }) : '—') +
    '</span></div>' +
    '<div class="fee-row"><span>支付状态</span><span>' +
    payStatusLabel(payStatus) +
    '</span></div>';

  if (hasRefundInfo(order)) {
    var refundNo = getOrderRefundNo(order);
    rows +=
      '<div class="payment-info-divider"></div>' +
      '<div class="fee-row' +
      (refundNo ? ' fee-row-copy' : '') +
      '"><span>退款单号</span>' +
      (refundNo
        ? '<span class="order-no-copy"><span class="order-no-text mono">' +
          refundNo +
          '</span><button type="button" class="copy-btn" id="btn-copy-refund" title="复制">' +
          antIcon('copy-outlined', 14) +
          '</button></span>'
        : '<span>—</span>') +
      '</div>' +
      '<div class="fee-row"><span>退款状态</span><span>' +
      refundStatusLabel(order.refundStatus) +
      '</span></div>';
    if (order.refundedAt) {
      rows +=
        '<div class="fee-row"><span>退款成功时间</span><span>' +
        new Date(order.refundedAt).toLocaleString('zh-CN', { hour12: false }) +
        '</span></div>';
    }
  }

  return (
    '<div class="card">' +
    '<div style="font-size:12px;color:var(--sub);margin-bottom:8px">支付信息</div>' +
    rows +
    '</div>'
  );
}

function buildCancelButtonInner(refundRemain) {
  if (refundRemain <= 0) {
    return '<span class="btn-cancel-label">不可取消</span>';
  }
  return (
    '<span class="btn-cancel-label">取消订单</span>' +
    '<span class="btn-cancel-timer" id="cancel-btn-countdown">' +
    formatCountdown(refundRemain) +
    '</span>'
  );
}

function updateCancelButtonUI(refundRemain) {
  var cancelBtn = document.getElementById('btn-cancel');
  if (!cancelBtn) return;
  if (refundRemain <= 0) {
    cancelBtn.disabled = true;
    cancelBtn.classList.add('is-expired');
    cancelBtn.innerHTML = '<span class="btn-cancel-label">不可取消</span>';
    return;
  }
  cancelBtn.disabled = false;
  cancelBtn.classList.remove('is-expired');
  var timerEl = document.getElementById('cancel-btn-countdown');
  if (timerEl) {
    timerEl.textContent = formatCountdown(refundRemain);
  } else {
    cancelBtn.innerHTML = buildCancelButtonInner(refundRemain);
  }
}

function getDemoRentalOrder(status) {
  var now = Date.now();
  var map = {
    pending_pay: {
      orderNo: 'RO20260612099',
      communityId: 'c1',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      departureText: '阳光花园 小区门口',
      addressText: '阳光花园 5栋1单元1101',
      itemType: 'express',
      billingType: 'per_use',
      amount: 1,
      status: 'pending_pay',
      createdAt: new Date(now - 120000).toISOString(),
    },
    PENDING_LOAD: {
      orderNo: 'RO20260612010',
      communityId: 'c1',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      departureText: '阳光花园 小区门口',
      addressText: '阳光花园 3栋1单元1202',
      itemType: 'express',
      billingType: 'per_use',
      amount: 1,
      status: 'PENDING_LOAD',
      createdAt: new Date(now - 300000).toISOString(),
      paidAt: new Date(now - 240000).toISOString(),
      payNo: '42000019062024123456789012',
      payStatus: 'success',
    },
    DELIVERING: {
      orderNo: 'RO20260612001',
      communityId: 'c1',
      vehicleId: 'v2',
      vehicleName: 'T7-id052',
      departureText: '阳光花园 小区门口',
      addressText: '阳光花园 3栋1单元1202',
      itemType: 'express',
      billingType: 'per_use',
      amount: 1,
      status: 'DELIVERING',
      createdAt: new Date(now - 3600000).toISOString(),
      paidAt: new Date(now - 3500000).toISOString(),
      payNo: '42000019062024125678901234',
      payStatus: 'success',
      departedAt: new Date(now - 300000).toISOString(),
    },
    PENDING_PICKUP: {
      orderNo: 'RO20260612003',
      communityId: 'c1',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      departureText: '阳光花园 小区门口',
      addressText: '阳光花园 5栋1单元502',
      itemType: 'fresh',
      billingType: 'per_use',
      amount: 1,
      status: 'PENDING_PICKUP',
      createdAt: new Date(now - 1800000).toISOString(),
      paidAt: new Date(now - 1700000).toISOString(),
      payNo: '42000019062024124567890123',
      payStatus: 'success',
      departedAt: new Date(now - 600000).toISOString(),
      arrivedAt: new Date(now - 120000).toISOString(),
    },
    COMPLETED: {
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
      payNo: '42000019062024120000111111',
      payStatus: 'success',
      completedAt: new Date(now - 82800000).toISOString(),
    },
    CANCELLED: {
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
      createdAt: new Date(now - 7200000).toISOString(),
      paidAt: new Date(now - 7000000).toISOString(),
      payNo: '42000019062024129876543210',
      payStatus: 'success',
      cancelledAt: new Date(now - 6500000).toISOString(),
      refundNo: '50300019062024128888777766',
      refundStatus: 'refunded',
      refundedAt: new Date(now - 6400000).toISOString(),
    },
    TIMEOUT_CLOSED: {
      orderNo: 'RO20260610005',
      communityId: 'c1',
      vehicleId: 'v1',
      vehicleName: 'T7-id043',
      departureText: '阳光花园 小区门口',
      addressText: '阳光花园 5栋1单元1101',
      itemType: 'express',
      billingType: 'per_use',
      amount: 1,
      status: 'TIMEOUT_CLOSED',
      createdAt: new Date(now - 5400000).toISOString(),
      paidAt: new Date(now - 5200000).toISOString(),
      payNo: '42000019062024121111222233',
      payStatus: 'success',
      closedAt: new Date(now - 3400000).toISOString(),
      closeReason: '30 分钟内未发车，订单已自动关闭',
    },
  };
  return Object.assign({}, map[status] || map.PENDING_LOAD);
}

function getItemTypeLabel(itemType) {
  for (var i = 0; i < MOCK.itemTypes.length; i++) {
    if (MOCK.itemTypes[i].id === itemType) return MOCK.itemTypes[i].label;
  }
  return itemType || '-';
}

function getDetailNavId(status) {
  if (status === 'pending_pay') return 'rental-detail-pay';
  if (status === 'PENDING_LOAD') return 'rental-detail-load';
  if (status === 'DELIVERING') return 'rental-detail-delivering';
  if (status === 'PENDING_PICKUP') return 'rental-detail-pickup';
  if (status === 'COMPLETED') return 'rental-detail-done';
  if (status === 'CANCELLED') return 'rental-detail-cancelled';
  if (status === 'TIMEOUT_CLOSED') return 'rental-detail-timeout';
  return 'rental-detail-load';
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () {
      showDetailToast('订单号已复制');
    });
    return;
  }
  var ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showDetailToast('订单号已复制');
  } catch (e) {
    alert('复制失败，请手动复制：' + text);
  }
  document.body.removeChild(ta);
}

function showDetailToast(msg) {
  var t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(function () {
    t.remove();
  }, 1800);
}

function confirmPickup(order) {
  showMobileConfirm({
    title: '确认取货完成',
    message: '请确认您已取走物品。确认后车辆将立即返回出发点。',
    confirmText: '确认完成',
    cancelText: '再想想',
    onConfirm: function () {
      order.status = 'COMPLETED';
      order.completedAt = new Date().toISOString();
      order.pickupType = 'manual';
      Store.upsertOrder(order);
      renderRentalDetail(order);
    },
  });
}

function confirmCancelOrder(order, message, onDone) {
  showMobileConfirm({
    title: '确认取消订单',
    message: message,
    confirmText: '确认取消',
    cancelText: '再想想',
    onConfirm: function () {
      order.status = 'CANCELLED';
      order.cancelledAt = new Date().toISOString();
      if (order.paidAt) {
        order.refundStatus = 'refunding';
        order.refundNo = '5030001906202412' + String(Date.now()).slice(-10);
      }
      Store.upsertOrder(order);
      if (onDone) onDone();
      else location.href = 'orders.html?biz=rental';
    },
  });
}

function autoCloseOrder(order, reason) {
  order.status = 'TIMEOUT_CLOSED';
  order.closedAt = new Date().toISOString();
  order.closeReason = reason;
  Store.upsertOrder(order);
  clearDetailTimer();
  showDetailToast(reason);
  renderRentalDetail(order);
}

/** Demo：模拟车辆返站 MQTT 回调，订单尚未完成时置为已完成 */
function completeOrderOnVehicleReturned(order) {
  if (order.status !== 'PENDING_PICKUP') return;
  order.status = 'COMPLETED';
  order.completedAt = new Date().toISOString();
  order.pickupType = 'auto_return';
  Store.upsertOrder(order);
  clearDetailTimer();
  showDetailToast('车辆已返回出发点，订单已完成');
  renderRentalDetail(order);
}

function scheduleVehicleAutoReturn(order) {
  if (order.status !== 'PENDING_PICKUP' || !order.arrivedAt) return;
  var remain = getRemainingMs(getPickupAutoReturnDeadline(order));
  if (remain <= 0) {
    completeOrderOnVehicleReturned(order);
    return;
  }
  vehicleReturnTimer = setTimeout(function () {
    completeOrderOnVehicleReturned(order);
  }, remain);
}

function getOrderStepIndex(order) {
  var byStatus = {
    pending_pay: 0,
    paying: 0,
    PENDING_LOAD: 1,
    pending_depart: 1,
    DELIVERING: 2,
    PENDING_PICKUP: 3,
    COMPLETED: 4,
  };
  if (byStatus[order.status] != null) return byStatus[order.status];
  if (order.completedAt) return 4;
  if (order.arrivedAt) return 3;
  if (order.leftDepotAt || order.departedAt) return 2;
  if (order.paidAt) return 1;
  return 0;
}

function buildStepsHtml(order) {
  if (order.status === 'CANCELLED' || order.status === 'TIMEOUT_CLOSED') return '';
  var stepLabels = ['支付', '装货', '配送', '取货', '完成'];
  var curIdx = getOrderStepIndex(order);
  var allDone = order.status === 'COMPLETED';
  var stepsHtml = '<div class="steps steps-5">';
  for (var i = 0; i < stepLabels.length; i++) {
    var cls = allDone ? 'done' : i < curIdx ? 'done' : i === curIdx ? 'active' : '';
    stepsHtml +=
      '<div class="step ' + cls + '"><div class="step-dot">' + (i + 1) + '</div>' + stepLabels[i] + '</div>';
  }
  stepsHtml += '</div>';
  return stepsHtml;
}

function bindDetailTimers(order) {
  clearDetailTimer();
  var timerStatuses = ['pending_pay', 'PENDING_LOAD'];
  if (timerStatuses.indexOf(order.status) < 0) return;

  detailTimer = setInterval(function () {
    if (order.status === 'pending_pay') {
      var payEl = document.getElementById('pay-countdown');
      var remain = getRemainingMs(getPayDeadline(order));
      if (payEl) payEl.textContent = formatCountdown(remain);
      if (remain <= 0) autoCloseOrder(order, '支付超时，订单已自动关闭');
      return;
    }

    if (order.status === 'PENDING_LOAD') {
      var refundRemain = getRemainingMs(getCancelRefundDeadline(order));
      var departRemain = getRemainingMs(getDepartDeadline(order));
      var departCountEl = document.getElementById('depart-countdown');

      updateCancelButtonUI(refundRemain);
      if (departCountEl) departCountEl.textContent = formatCountdown(departRemain);
      if (departRemain <= 0) {
        autoCloseOrder(order, '30 分钟内未发车，订单已自动关闭');
      }
      return;
    }
  }, 1000);

  if (order.status === 'PENDING_PICKUP') {
    scheduleVehicleAutoReturn(order);
  }
}

function renderRentalDetail(order, renderOpt) {
  renderOpt = renderOpt || {};
  clearDetailTimer();
  setDemoNavActive(getDetailNavId(order.status));

  var stepsHtml = buildStepsHtml(order);
  var countdownNotice = buildCountdownNoticeHtml(order);

  var statusConfig = {
    pending_pay: {
      title: '待支付',
      sub: '请在倒计时内完成支付，超时订单将自动关闭',
      icon: 'wallet-outlined',
      actions:
        '<button class="btn btn-mint btn-block" id="btn-pay" style="margin-bottom:8px">继续支付 ¥' +
        Number(order.amount).toFixed(2) +
        '</button>' +
        '<button class="btn btn-ghost btn-block" id="btn-cancel-pay">取消订单</button>',
    },
    paying: {
      title: '支付处理中',
      sub: '正在等待微信支付结果，请稍候…',
      icon: 'loading-outlined',
      actions: '<button class="btn btn-ghost btn-block" disabled>支付处理中</button>',
    },
    PENDING_LOAD: {
      title: '待装货发车',
      sub:
        '无人车已抵达' +
        (order.departureText || '小区门口') +
        '，请装货后点击「已装货，发车」',
      icon: 'inbox-outlined',
      actions: (function () {
        var refundRemain = getRemainingMs(getCancelRefundDeadline(order));
        return (
          '<div class="btn-row detail-btn-row">' +
          '<button class="btn btn-ghost btn-cancel-subtle" id="btn-cancel"' +
          (refundRemain <= 0 ? ' disabled' : '') +
          '>' +
          buildCancelButtonInner(refundRemain) +
          '</button>' +
          '<button class="btn btn-mint" id="btn-depart">已装货，发车</button>' +
          '</div>'
        );
      })(),
    },
    pending_depart: {
      title: '准备发车',
      sub: '发车指令已提交，车辆正在离开发车点，请稍候…',
      icon: 'export-outlined',
      actions: '<button class="btn btn-ghost btn-block" disabled>等待车辆离站</button>',
    },
    DELIVERING: {
      title: '配送中',
      sub: '机器人正在前往送达终点，到达后将通知您取货（配送时长因路况而异）',
      icon: 'car-outlined',
      actions:
        '<button class="btn btn-mint btn-block" id="btn-pickup" style="margin-bottom:8px">取货完成</button>' +
        '<a href="orders.html?biz=rental" class="btn btn-ghost btn-block">返回订单列表</a>',
    },
    PENDING_PICKUP: {
      title: '物品已送达',
      sub:
        '机器人已在门口等待，请尽快取货。<strong class="status-hero-warn">车辆将在门口等待 10 分钟后自动返回出发点</strong>；点击「取货完成」可立即返航',
      icon: 'bell-outlined',
      actions: '<button class="btn btn-mint btn-block" id="btn-pickup">取货完成</button>',
    },
    COMPLETED: {
      title: '订单已完成',
      sub: '配送费 ¥' + Number(order.amount).toFixed(2) + ' · 感谢使用',
      icon: 'check-circle-outlined',
      actions:
        '<a href="home.html" class="btn btn-sky" style="flex:1">返回首页</a>' +
        '<a href="rental-create.html?vehicleId=v1" class="btn btn-mint" style="flex:1">再来一单</a>',
    },
    CANCELLED: {
      title: '订单已取消',
      sub: order.cancelledAt
        ? '取消时间：' + new Date(order.cancelledAt).toLocaleString('zh-CN', { hour12: false }) + '。' +
          (order.refundStatus === 'refunded'
            ? '全额退款已原路退回。'
            : order.paidAt
              ? '已自动发起全额退款，预计原路退回。'
              : '')
        : '订单已关闭',
      icon: 'close-circle-outlined',
      actions:
        '<a href="orders.html?biz=rental" class="btn btn-ghost btn-block" style="margin-bottom:8px">返回订单列表</a>' +
        '<a href="home.html" class="btn btn-mint btn-block">返回首页</a>',
    },
    TIMEOUT_CLOSED: {
      title: '订单已超时关闭',
      sub: (order.closeReason || '支付超时或长时间未操作') +
        (order.closedAt ? ' · ' + new Date(order.closedAt).toLocaleString('zh-CN', { hour12: false }) : ''),
      icon: 'clock-circle-outlined',
      actions:
        '<a href="orders.html?biz=rental" class="btn btn-ghost btn-block" style="margin-bottom:8px">返回订单列表</a>' +
        '<a href="home.html" class="btn btn-mint btn-block">返回首页重新下单</a>',
    },
  };

  var cfg = statusConfig[order.status] || statusConfig.PENDING_LOAD;
  var departure = order.departureText || Store.getDepartureLabel(order.communityId || 'c1');
  var itemLabel = getItemTypeLabel(order.itemType);
  var heroCls = 'status-hero mint status-hero-row';
  if (order.status === 'CANCELLED' || order.status === 'TIMEOUT_CLOSED') {
    heroCls = 'status-hero status-hero-row status-hero-muted';
  }

  document.getElementById('page-root').innerHTML =
    '<div class="nav-bar fresh">' +
    '<a class="nav-back" href="orders.html?biz=rental">' + antIcon('left-outlined', 20) + '</a>' +
    '<span class="nav-title">订单详情</span></div>' +
    '<div class="section">' +
    stepsHtml +
    '<div class="' + heroCls + '">' +
    '<div class="status-hero-icon">' + antIcon(cfg.icon, 32) + '</div>' +
    '<div class="status-hero-body"><h2>' + cfg.title + '</h2><p>' + cfg.sub + '</p></div></div>' +
    countdownNotice +
    '<div class="card-list">' +
    '<div class="card">' +
    '<div style="font-size:12px;color:var(--sub);margin-bottom:8px">行程信息</div>' +
    '<div class="fee-row"><span>发车点</span><span>' + departure + '</span></div>' +
    '<div class="fee-row"><span>送达终点</span><span><strong>' + order.addressText + '</strong></span></div>' +
    '<div class="fee-row"><span>车辆</span><span>' + (order.vehicleName || '-') + '</span></div>' +
    '<div class="fee-row"><span>物品</span><span>' + itemLabel + '</span></div>' +
    '</div>' +
    '<div class="card">' +
    '<div style="font-size:12px;color:var(--sub);margin-bottom:8px">订单信息</div>' +
    '<div class="fee-row fee-row-copy">' +
    '<span>订单号</span>' +
    '<span class="order-no-copy">' +
    '<span class="order-no-text">' + order.orderNo + '</span>' +
    '<button type="button" class="copy-btn" id="btn-copy-order" title="复制">' + antIcon('copy-outlined', 14) + '</button>' +
    '</span></div>' +
    '<div class="fee-row"><span>计费</span><span>' + billingLabel(order.billingType) + '</span></div>' +
    '<div class="fee-row"><span>实付</span><span>¥' + Number(order.amount).toFixed(2) + '</span></div>' +
    '<div class="fee-row"><span>状态</span><span>' + statusLabel(order.status) + '</span></div>' +
    '</div>' +
    buildPaymentInfoHtml(order) +
    '<div class="detail-service-hint">' +
    antIcon('phone-outlined', 12) +
    '<span>客服 </span>' +
    '<a href="tel:' + String(MOCK.operatorPhone).replace(/-/g, '') + '">' + MOCK.operatorPhone + '</a>' +
    '</div></div></div>' +
    '<div class="fixed-bottom detail-actions-wrap">' + cfg.actions + '</div>';

  document.getElementById('btn-copy-order').addEventListener('click', function () {
    copyText(order.orderNo);
  });

  var copyPayBtn = document.getElementById('btn-copy-pay');
  if (copyPayBtn) {
    copyPayBtn.addEventListener('click', function () {
      copyText(getOrderPayNo(order) || ensurePayTransactionId(order));
    });
  }

  var copyRefundBtn = document.getElementById('btn-copy-refund');
  if (copyRefundBtn) {
    copyRefundBtn.addEventListener('click', function () {
      copyText(getOrderRefundNo(order));
    });
  }

  var payBtn = document.getElementById('btn-pay');
  if (payBtn) {
    payBtn.addEventListener('click', function () {
      order.status = 'paying';
      Store.upsertOrder(order);
      renderRentalDetail(order);
      setTimeout(function () {
        order.status = 'PENDING_LOAD';
        order.paidAt = new Date().toISOString();
        order.payNo = ensurePayTransactionId(order);
        order.payStatus = 'success';
        Store.upsertOrder(order);
        showDetailToast('支付成功');
        renderRentalDetail(order, { promptSubscribe: true });
      }, 1200);
    });
  }

  var cancelPayBtn = document.getElementById('btn-cancel-pay');
  if (cancelPayBtn) {
    cancelPayBtn.addEventListener('click', function () {
      confirmCancelOrder(order, '确定取消该订单？未支付订单可随时取消。');
    });
  }

  var departBtn = document.getElementById('btn-depart');
  if (departBtn) {
    departBtn.addEventListener('click', function () {
      order.status = 'pending_depart';
      order.departedAt = new Date().toISOString();
      Store.upsertOrder(order);
      renderRentalDetail(order);
      setTimeout(function () {
        order.status = 'DELIVERING';
        order.leftDepotAt = new Date().toISOString();
        Store.upsertOrder(order);
        renderRentalDetail(order);
      }, 1500);
    });
  }

  var cancelBtn = document.getElementById('btn-cancel');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', function () {
      if (cancelBtn.disabled) return;
      confirmCancelOrder(
        order,
        '确认取消后系统将自动全额退款至原支付账户，预计原路退回。确定取消？'
      );
    });
  }

  var pickupBtn = document.getElementById('btn-pickup');
  if (pickupBtn) {
    pickupBtn.addEventListener('click', function () {
      if (order.status === 'DELIVERING') {
        showMobileConfirm({
          title: '确认取货完成',
          message: '车辆尚未到达，确定已取货？（适用于信号延迟）',
          confirmText: '确认完成',
          cancelText: '再想想',
          onConfirm: function () {
            order.status = 'COMPLETED';
            order.completedAt = new Date().toISOString();
            order.pickupType = 'manual_early';
            Store.upsertOrder(order);
            renderRentalDetail(order);
          },
        });
      } else {
        confirmPickup(order);
      }
    });
  }

  bindDetailTimers(order);
  tryShowSubscribeModal(order, !!renderOpt.promptSubscribe);
}

function initRentalDetailPage() {
  var params = new URLSearchParams(location.search);
  var orderNo = params.get('orderNo');
  var demoStatus = params.get('status');

  var order = null;
  if (orderNo) order = Store.getOrder(orderNo);
  else if (demoStatus) order = getDemoRentalOrder(demoStatus);

  initDemoPage(order ? getDetailNavId(order.status) : 'rental-detail-load', {
    seedCommunity: true,
    ensureVehicles: true,
  });

  if (window.__DEMO_INIT_OK__ === false) return;

  if (!order) {
    document.getElementById('page-root').innerHTML =
      '<div class="nav-bar fresh">' +
      '<a class="nav-back" href="orders.html?biz=rental">' + antIcon('left-outlined', 20) + '</a>' +
      '<span class="nav-title">订单详情</span></div>' +
      '<div class="empty-state"><p>订单不存在</p><a href="orders.html?biz=rental" class="btn btn-mint" style="margin-top:12px">返回订单列表</a></div>';
    return;
  }

  if (!order.createdAt) order.createdAt = new Date().toISOString();
  renderRentalDetail(order);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initRentalDetailPage);
} else {
  initRentalDetailPage();
}

window.addEventListener('beforeunload', clearDetailTimer);
