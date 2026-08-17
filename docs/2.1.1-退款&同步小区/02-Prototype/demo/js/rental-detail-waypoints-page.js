/** 二期 · 停靠点订单详情 v1.4 */
var detailV2Timer = null;

function clearDetailV2Timer() {
  if (detailV2Timer) {
    clearInterval(detailV2Timer);
    detailV2Timer = null;
  }
}

function resolveDemoSeedKey(status) {
  var map = {
    pending_depart: 'in_progress_departing',
    delivering_start: 'in_progress_departing',
    first_station_waiting: 'first_stop_waiting',
    waiting_at_station: 'second_stop_waiting',
    delivering: 'in_transit_second',
    at_waypoint: 'second_stop_waiting',
    rental_warn: 'second_stop_waiting',
    signal_gap: 'signal_gap_fallback',
    signal_gap_live: 'signal_gap_live',
  };
  return map[status] || status;
}

function getDemoV2Order() {
  var params = new URLSearchParams(location.search);
  var orderNo = params.get('orderNo');
  if (orderNo) {
    var stored = StoreV2.getOrder(orderNo);
    if (stored) return stored;
    if (orderNo === 'RO20260812001') {
      var seed = buildRentalRefundDemoOrder();
      StoreV2.upsertOrder(seed);
      return StoreV2.getOrder(orderNo);
    }
    return null;
  }
  var status = params.get('status');
  var seeds = seedV2DemoOrders();
  var key = resolveDemoSeedKey(status);
  var seed = (key && seeds[key]) ? seeds[key] : seeds.in_progress_departing;
  var stored = StoreV2.getOrder(seed.orderNo);
  if (stored) return stored;
  var fresh = JSON.parse(JSON.stringify(seed));
  StoreV2.upsertOrder(fresh);
  return StoreV2.getOrder(seed.orderNo);
}

function getOrderStops(order) {
  return order.stops || order.waypoints || [];
}

function getItemTypeLabelV2(itemType) {
  var t = (MOCK_V2.itemTypes || []).find(function (x) { return x.id === itemType; });
  return t ? t.label : itemType || '—';
}

function formatDateTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('zh-CN', { hour12: false });
}

function ensurePayNoV2(order) {
  if (order.payNo) return order.payNo;
  if (!order.paidAt) return '';
  var suffix = String(order.orderNo || '0').replace(/\D/g, '').slice(-10);
  while (suffix.length < 10) suffix = '0' + suffix;
  return '4200001906202412' + suffix;
}

function copyTextV2(text) {
  if (!text) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () { showCopyToastV2(); });
    return;
  }
  var ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); showCopyToastV2(); } catch (e) { /* ignore */ }
  document.body.removeChild(ta);
}

function showCopyToastV2() {
  var toast = document.createElement('div');
  toast.className = 'detail-toast';
  toast.textContent = '已复制';
  document.body.appendChild(toast);
  setTimeout(function () { toast.remove(); }, 1500);
}

function canCancelOrder(order) {
  if (!order.cancelRefundDeadlineAt) return false;
  if (getCancelRefundRemainingMs(order) <= 0) return false;
  if (hasContinuedFromFirstStop(order)) return false;
  if (!isActiveFulfillment(order)) return false;
  return true;
}

function buildStopMetaText(order, stop) {
  var parts = [];
  if (stop.arrivedAt) parts.push('到达 ' + formatDateTime(stop.arrivedAt));
  if (stop.continuedAt) parts.push('离开 ' + formatDateTime(stop.continuedAt));
  if (parts.length) return parts.join('<br/>');
  if (stop.status === 'in_transit') return '车辆正在前往该站';
  if (stop.status === 'pending') return '等待车辆前往';
  return '';
}

function buildStayCountdownHeroHtml(stop) {
  if (!stop || stop.status !== 'waiting' || !stop.stayDeadlineAt) return '';
  var remain = getStayRemainingMs(stop);
  var urgent = remain > 0 && remain <= 60 * 1000;
  return (
    '<div class="stay-countdown-hero' + (urgent ? ' is-urgent' : '') + '" id="stay-countdown-hero">' +
    '<div class="stay-cd-row">' +
    '<span class="stay-cd-label">本站停留剩余</span>' +
    '<span class="stay-cd-time" id="stay-hero-countdown">' + formatCountdownV2(remain) + '</span>' +
    '</div>' +
    '<div class="stay-cd-tip">超时将自动前往下一站 · 也可提前点击继续</div></div>'
  );
}

function buildStayNoticeHtml() {
  return '';
}

function buildStopBadgeHtml(status) {
  var label = STOP_STATUS_LABELS[status] || status;
  return '<span class="wtl-badge wtl-badge-' + (status || 'pending') + '">' + label + '</span>';
}

function buildStopTimelineHtml(order) {
  var stops = getOrderStops(order);
  if (!stops.length) return '';
  var curIdx = order.currentStopIndex;
  var html = '<div class="card" style="margin-bottom:10px"><div class="section-title">停靠点进度</div><ul class="waypoint-timeline">';
  stops.forEach(function (stop) {
    var st = stop.status || 'pending';
    var liCls = st;
    var roleLabel = STOP_ROLE_LABELS[stop.role] || ('第' + stop.sequence + '站');
    if (order.status === 'in_progress' && stop.sequence === curIdx && (st === 'waiting' || st === 'in_transit')) {
      liCls += ' wtl-current';
    }
    var thumb = stop.imageUrl
      ? '<img class="wtl-thumb img-previewable" src="' + stop.imageUrl + '" data-preview-src="' + stop.imageUrl + '" alt="停靠点图片" />'
      : '';
    var meta = buildStopMetaText(order, stop);
    var isCurrentWaiting = order.status === 'in_progress' && stop.sequence === curIdx && st === 'waiting';
    html +=
      '<li class="' + liCls + (isCurrentWaiting ? ' wtl-has-countdown' : '') + '">' +
      '<div class="wtl-row">' +
      '<span class="wtl-dot"></span>' +
      '<div class="wtl-main">' +
      '<div class="wtl-title">' + thumb +
      '<span class="wtl-name">' + roleLabel + ' · ' + stop.displayName + '</span>' +
      buildStopBadgeHtml(st) + '</div>' +
      (meta ? '<div class="wtl-meta">' + meta + '</div>' : '') +
      '</div></div>' +
      (isCurrentWaiting ? buildStayCountdownHeroHtml(stop) : '') +
      '</li>';
  });
  html += '</ul></div>';
  return html;
}

function getOrderStepIndex(order) {
  if (order.status === 'completed') return 2;
  if (order.status === 'in_progress') return 1;
  if (order.paidAt || order.paymentStatus === 'paid') return 1;
  return 0;
}

function buildStepBarHtml(order) {
  if (order.status === 'cancelled' || order.status === 'timeout_closed') return '';
  var stepLabels = ['支付', '进行中', '完成'];
  var allDone = order.status === 'completed';
  var curIdx = getOrderStepIndex(order);
  var html = '<div class="steps steps-3">';
  for (var i = 0; i < stepLabels.length; i++) {
    var cls = allDone ? 'done' : i < curIdx ? 'done' : i === curIdx ? 'active' : '';
    html += '<div class="step ' + cls + '"><div class="step-dot">' + (i + 1) + '</div>' + stepLabels[i] + '</div>';
  }
  html += '</div>';
  return html;
}

function getStatusIcon(order) {
  var map = {
    pending_pay: 'wallet-outlined',
    in_progress: 'car-outlined',
    completed: 'check-circle-outlined',
    cancelled: 'close-circle-outlined',
    timeout_closed: 'clock-circle-outlined',
  };
  return map[order.status] || 'car-outlined';
}

function buildStatusHintSub(order) {
  if (order.status === 'pending_pay') {
    return order.paymentStatus === 'paying' ? '支付处理中，请稍候…' : '请在 15 分钟内完成支付';
  }
  if (order.status === 'in_progress') {
    var cur = getCurrentStop(order);
    if (cur && cur.status === 'waiting') return '车辆已到达「' + cur.displayName + '」，请处理完成后继续';
    if (cur && cur.status === 'in_transit') return '车辆正在前往' + (STOP_ROLE_LABELS[cur.role] || '停靠点') + '「' + cur.displayName + '」';
    if (order.wave && order.wave.waveStatus === 'pending') return '支付成功，车辆正在准备发车';
    return '配送进行中';
  }
  if (order.status === 'completed') {
    return '配送费 ¥' + (Number(order.amount) / 100).toFixed(2) + ' · 感谢使用';
  }
  if (order.status === 'cancelled') {
    return order.refundStatus === 'refunding' ? '已取消，退款处理中' : '订单已取消';
  }
  if (order.status === 'timeout_closed') {
    return order.closeReason || '订单已超时关闭';
  }
  return '';
}

function buildStatusModuleHtml(order) {
  var isMuted = order.status === 'cancelled' || order.status === 'timeout_closed';
  var cardCls = 'card detail-status-card' + (isMuted ? ' status-muted' : '');
  var heroCls = 'status-hero mint status-hero-row';
  if (isMuted) heroCls = 'status-hero status-hero-row status-hero-muted';
  var title = getV2StatusLabel(order.status);
  if (order.status === 'pending_pay' && order.paymentStatus === 'paying') title = '待支付';
  var sub = buildStatusHintSub(order);
  return (
    '<div class="' + cardCls + '">' +
    buildStepBarHtml(order) +
    '<div class="' + heroCls + '">' +
    '<div class="status-hero-icon">' + antIcon(getStatusIcon(order), 32) + '</div>' +
    '<div class="status-hero-body"><h2>' + title + '</h2>' +
    (sub ? '<p>' + sub + '</p>' : '') +
    '</div></div>' +
    buildStayNoticeHtml(order) +
    '</div>'
  );
}

function buildTripInfoHtml(order) {
  var stops = getOrderStops(order);
  var stationLines = stops.map(function (wp, i) {
    var role = STOP_ROLE_LABELS[wp.role] || (i + 1);
    return role + '. ' + wp.displayName;
  }).join('；') || '—';
  return (
    '<div class="card">' +
    '<div style="font-size:12px;color:var(--sub);margin-bottom:8px">行程信息</div>' +
    '<div class="fee-row"><span>所属小区</span><span>' + (order.communityName || '—') + '</span></div>' +
    '<div class="fee-row"><span>停靠点数</span><span>' + (order.totalStops || stops.length || 0) + ' 个</span></div>' +
    '<div class="fee-row" style="align-items:flex-start"><span style="flex-shrink:0">路线</span>' +
    '<span style="text-align:right;max-width:68%;line-height:1.5">' + stationLines + '</span></div>' +
    '<div class="fee-row"><span>车辆</span><span>' + (order.vehicleName || '—') + '</span></div>' +
    '<div class="fee-row"><span>物品</span><span>' + getItemTypeLabelV2(order.itemType) + '</span></div>' +
    '</div>'
  );
}

function buildOrderInfoHtml(order) {
  var billing = order.billingType === 'per_stop'
    ? '按停靠点（¥' + ((order.perStopPrice || 0) / 100).toFixed(2) + '/点 × ' + (order.totalStops || getOrderStops(order).length) + '）'
    : (typeof billingLabel === 'function' ? billingLabel(order.billingType) : '按停靠点');
  return (
    '<div class="card">' +
    '<div style="font-size:12px;color:var(--sub);margin-bottom:8px">订单信息</div>' +
    '<div class="fee-row fee-row-copy">' +
    '<span>订单号</span>' +
    '<span class="order-no-copy">' +
    '<span class="order-no-text mono">' + order.orderNo + '</span>' +
    '<button type="button" class="copy-btn" id="btn-copy-order" title="复制">' + antIcon('copy-outlined', 14) + '</button>' +
    '</span></div>' +
    '<div class="fee-row"><span>下单时间</span><span>' + formatDateTime(order.createdAt || order.paidAt) + '</span></div>' +
    '<div class="fee-row"><span>计费</span><span>' + billing + '</span></div>' +
    '<div class="fee-row"><span>实付</span><span>¥' + (Number(order.amount) / 100).toFixed(2) + '</span></div>' +
    '<div class="fee-row"><span>订单状态</span><span>' + getV2StatusLabel(order.status) + '</span></div>' +
    '</div>'
  );
}

function shouldShowPaymentInfoV2(order) {
  return !!(order.paidAt || order.paymentStatus === 'paid' || order.paymentStatus === 'refunding' || order.paymentStatus === 'refunded');
}

function buildRentalRefundDemoOrder() {
  var now = Date.now();
  return {
    orderNo: 'RO20260812001',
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
    currentStopIndex: 1,
    totalStops: 2,
    wave: { waveId: 'W_REF1', waveStatus: 'pending' },
    stops: [
      { sequence: 1, role: 'start', pointType: 'stop', displayName: '中心花园东门', pointCode: 'SP-C1-001', status: 'pending' },
      { sequence: 2, role: 'end', pointType: 'floor', displayName: '阳光花园 3栋1单元1202', pointCode: '', status: 'pending' },
    ],
    createdAt: new Date(now - 480000).toISOString(),
    paidAt: new Date(now - 460000).toISOString(),
    payNo: '42000019062024123456789111',
    payStatus: 'success',
    refundStatus: 'refunded',
    refundNo: '50300019062024128888999999',
    refundedAt: new Date(now - 120000).toISOString(),
    refundSource: 'admin',
    cancelRefundDeadlineAt: now + 8 * 60 * 1000,
  };
}

function refundStatusLabelV2(status) {
  if (!status || status === 'none') return '—';
  var map = { refunding: '退款中', refunded: '已退款', failed: '退款失败' };
  return map[status] || status;
}

function buildPaymentInfoHtml(order) {
  if (!shouldShowPaymentInfoV2(order)) return '';
  var payNo = ensurePayNoV2(order);
  var html =
    '<div class="card">' +
    '<div style="font-size:12px;color:var(--sub);margin-bottom:8px">支付信息</div>' +
    '<div class="fee-row fee-row-copy">' +
    '<span>支付单号</span>' +
    '<span class="order-no-copy">' +
    '<span class="order-no-text mono">' + (payNo || '—') + '</span>' +
    (payNo ? '<button type="button" class="copy-btn" id="btn-copy-pay" title="复制">' + antIcon('copy-outlined', 14) + '</button>' : '') +
    '</span></div>' +
    '<div class="fee-row"><span>支付成功时间</span><span>' + formatDateTime(order.paidAt) + '</span></div>' +
    '<div class="fee-row"><span>支付状态</span><span>' + getPaymentStatusLabel(order.paymentStatus || 'paid') + '</span></div>';
  if (order.refundStatus || order.paymentStatus === 'refunding' || order.paymentStatus === 'refunded') {
    var refundNo = order.refundNo || order.refundTransactionId || '';
    html +=
      '<div class="payment-info-divider"></div>' +
      '<div class="fee-row' + (refundNo ? ' fee-row-copy' : '') + '"><span>退款单号</span>' +
      (refundNo
        ? '<span class="order-no-copy"><span class="order-no-text mono">' + refundNo +
          '</span><button type="button" class="copy-btn" id="btn-copy-refund" title="复制">' + antIcon('copy-outlined', 14) + '</button></span>'
        : '<span>—</span>') +
      '</div>' +
      '<div class="fee-row"><span>退款状态</span><span>' + refundStatusLabelV2(order.refundStatus) + '</span></div>';
    if (order.refundedAt) {
      html += '<div class="fee-row"><span>退款成功时间</span><span>' + formatDateTime(order.refundedAt) + '</span></div>';
    }
  }
  html += '</div>';
  return html;
}

function buildServiceHintHtml() {
  var phone = (typeof MOCK !== 'undefined' && MOCK.operatorPhone) ? MOCK.operatorPhone : '400-000-0000';
  return (
    '<div class="detail-service-hint">' +
    antIcon('phone-outlined', 12) +
    '<span>客服 </span>' +
    '<a href="tel:' + String(phone).replace(/-/g, '') + '">' + phone + '</a>' +
    '</div>'
  );
}

function buildActionsHtml(order) {
  var refundRemain = getCancelRefundRemainingMs(order);
  if (canCancelOrder(order)) {
    var extra = '';
    if (canProceedStop(order)) {
      var isLast = order.currentStopIndex >= (order.totalStops || getOrderStops(order).length);
      var label = isLast ? '结束配送' : '继续前往下一站';
      extra = '<button type="button" class="btn btn-mint" style="flex:1" id="btn-proceed">' + label + '</button>';
    }
    return (
      '<div class="detail-actions-row" style="display:flex;gap:10px;align-items:center;width:100%">' +
      '<button type="button" class="btn btn-ghost" id="btn-cancel" style="flex-shrink:0">' +
      buildCancelBtnInner(refundRemain) + '</button>' + extra + '</div>'
    );
  }
  if (canProceedStop(order)) {
    var total = order.totalStops || getOrderStops(order).length;
    var isLastWp = order.currentStopIndex >= total;
    var proceedLabel = isLastWp ? '结束配送' : '继续前往下一站';
    return '<button type="button" class="btn btn-mint btn-block" id="btn-proceed">' + proceedLabel + '</button>';
  }
  if (order.status === 'completed') {
    return (
      '<div class="btn-row">' +
      '<a href="index.html" class="btn btn-sky" style="flex:1">返回首页</a>' +
      '<a href="rental-create-waypoints.html" class="btn btn-mint" style="flex:1">再来一单</a></div>'
    );
  }
  if (order.status === 'cancelled' || order.status === 'timeout_closed') {
    return '<a href="index.html" class="btn btn-mint btn-block">返回首页</a>';
  }
  return '';
}

function buildCancelBtnInner(refundRemain) {
  if (refundRemain <= 0) return '<span class="btn-cancel-label">不可取消</span>';
  return '<span class="btn-cancel-label">取消订单</span><span class="btn-cancel-timer" id="cancel-btn-countdown">' + formatCountdownV2(refundRemain) + '</span>';
}

function renderDetailV2() {
  clearDetailV2Timer();
  var order = getDemoV2Order();
  if (!order) {
    document.getElementById('detail-root').innerHTML = '<div class="empty-state"><p>订单不存在</p></div>';
    document.getElementById('detail-actions-fixed').innerHTML = '';
    return;
  }
  if (!order.stops && order.waypoints) {
    order.stops = order.waypoints;
    order.totalStops = order.totalWaypoints;
    order.currentStopIndex = order.currentWaypointIndex;
  }
  if (order.stops) {
    order.stops.forEach(function (s) {
      if (s.status === 'waiting' && s.arrivedAt && !s.stayWarnAt) applyStayDeadline(s);
    });
  }

  document.getElementById('detail-root').innerHTML =
    buildStatusModuleHtml(order) +
    buildStopTimelineHtml(order) +
    '<div class="card-list">' +
    buildTripInfoHtml(order) +
    buildOrderInfoHtml(order) +
    buildPaymentInfoHtml(order) +
    buildServiceHintHtml() +
    '</div>';

  document.getElementById('detail-actions-fixed').innerHTML = buildActionsHtml(order) || '';

  bindDetailV2Events(order);
  if (typeof bindImagePreview === 'function') bindImagePreview(document.getElementById('detail-root'));
  startDetailV2Timer(order);
  if (order.status === 'in_progress' && order.paymentStatus === 'paid') {
    tryShowSubscribeV2(order);
  }
}

function bindDetailV2Events(order) {
  var copyOrder = document.getElementById('btn-copy-order');
  if (copyOrder) copyOrder.addEventListener('click', function () { copyTextV2(order.orderNo); });
  var copyPay = document.getElementById('btn-copy-pay');
  if (copyPay) copyPay.addEventListener('click', function () { copyTextV2(ensurePayNoV2(order)); });
  var copyRefund = document.getElementById('btn-copy-refund');
  if (copyRefund) copyRefund.addEventListener('click', function () {
    copyTextV2(order.refundNo || order.refundTransactionId || '');
  });

  var cancelBtn = document.getElementById('btn-cancel');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', function () {
      if (!canCancelOrder(order)) return;
      if (confirm('确认取消订单？支付金额将原路退回。')) {
        order.status = 'cancelled';
        order.paymentStatus = 'refunding';
        order.refundStatus = 'refunding';
        StoreV2.upsertOrder(order);
        renderDetailV2();
      }
    });
  }
  var proceedBtn = document.getElementById('btn-proceed');
  if (proceedBtn) {
    proceedBtn.addEventListener('click', function () {
      handleProceed(order, true);
    });
  }
}

function handleProceed(order, manual) {
  if (!canProceedStop(order)) return;
  var idx = order.currentStopIndex;
  var total = order.totalStops || getOrderStops(order).length;
  proceedStopOnOrder(order, manual);
  order = StoreV2.getOrder(order.orderNo);
  if (order.status === 'completed') {
    renderDetailV2();
    return;
  }
  var next = order.stops[idx];
  if (next && next.status === 'in_transit') {
    setTimeout(function () {
      simulateArriveAtStop(order, idx + 1);
      order = StoreV2.getOrder(order.orderNo);
      showArrivalSubscribeToast(next.displayName);
      renderDetailV2();
    }, manual ? 800 : 400);
  } else {
    renderDetailV2();
  }
}

function startDetailV2Timer(order) {
  detailV2Timer = setInterval(function () {
    order = StoreV2.getOrder(order.orderNo) || order;
    var cur = getCurrentStop(order);

    var heroEl = document.getElementById('stay-hero-countdown');
    if (heroEl && cur && cur.status === 'waiting') {
      var remain = getStayRemainingMs(cur);
      heroEl.textContent = formatCountdownV2(remain);
      var heroWrap = document.getElementById('stay-countdown-hero');
      if (heroWrap) heroWrap.classList.toggle('is-urgent', remain > 0 && remain <= 60 * 1000);
    }

    checkStayDepartWarn(order, cur);

    var cel = document.getElementById('cancel-btn-countdown');
    if (cel) cel.textContent = formatCountdownV2(getCancelRefundRemainingMs(order));

    if (cur && cur.status === 'waiting' && getStayRemainingMs(cur) <= 0) {
      handleProceed(order, false);
      return;
    }

    if (order.status === 'in_progress' && order.wave && order.wave.waveStatus === 'pending' && !order._autoDepart) {
      order._autoDepart = true;
      setTimeout(function () {
        departFromBaseOnOrder(order);
        order = StoreV2.getOrder(order.orderNo);
        renderDetailV2();
      }, 2500);
      return;
    }

    if (order.status === 'in_progress' && cur && cur.status === 'in_transit' && !cur._autoArrive) {
      cur._autoArrive = true;
      setTimeout(function () {
        order = StoreV2.getOrder(order.orderNo);
        if (!order || order.status !== 'in_progress') return;
        var gapFill = order.orderNo === 'ROV2GAPLIVE' && !order._gapSimulated;
        var arriveIndex = gapFill ? 5 : order.currentStopIndex;
        simulateArriveAtStop(order, arriveIndex, { gapFill: gapFill, reportedAt: Date.now() });
        if (gapFill) order._gapSimulated = true;
        order = StoreV2.getOrder(order.orderNo);
        var arrived = getCurrentStop(order);
        showArrivalSubscribeToast(arrived ? arrived.displayName : '');
        renderDetailV2();
      }, gapFillDelay(order));
    }
  }, 1000);
}

function gapFillDelay(order) {
  if (order.orderNo === 'ROV2GAPLIVE' && !order._gapSimulated) return 1500;
  return 4000;
}

function showArrivalSubscribeToast(stationName) {
  if (!stationName) return;
  var toast = document.createElement('div');
  toast.className = 'detail-toast';
  toast.textContent = '【订阅消息】车辆到达站点提醒：已到达「' + stationName + '」';
  document.body.appendChild(toast);
  setTimeout(function () { toast.remove(); }, 3200);
}

function checkStayDepartWarn(order, cur) {
  if (!cur || cur.status !== 'waiting' || !cur.stayWarnAt || cur.stayWarnSentAt) return;
  if (Date.now() < cur.stayWarnAt) return;
  cur.stayWarnSentAt = Date.now();
  StoreV2.upsertOrder(order);
  showDepartWarnSubscribeToast(cur);
}

function showDepartWarnSubscribeToast(stop) {
  if (!stop) return;
  var leaveTime = stop.stayDeadlineAt ? formatDateTime(stop.stayDeadlineAt) : '—';
  var toast = document.createElement('div');
  toast.className = 'detail-toast';
  toast.innerHTML = '【订阅消息】车辆即将离开停靠点提醒<br/>区域：' + stop.displayName + '<br/>离开时间：' + leaveTime;
  document.body.appendChild(toast);
  setTimeout(function () { toast.remove(); }, 4200);
}

function tryShowSubscribeV2(order) {
  if (sessionStorage.getItem('v2_sub_shown_' + order.orderNo)) return;
  setTimeout(function () {
    showWxSubscribeV2Modal({
      orderNo: order.orderNo,
      onAllow: function () {
        sessionStorage.setItem('v2_sub_shown_' + order.orderNo, '1');
      },
    });
  }, 600);
}

function showWxSubscribeV2Modal(options) {
  var overlay = document.createElement('div');
  overlay.className = 'overlay wx-subscribe-overlay';
  overlay.innerHTML =
    '<div class="wx-subscribe-modal" role="dialog">' +
    '<div class="wx-subscribe-modal-hd">订阅一次以下消息通知</div>' +
    '<div class="wx-subscribe-modal-sub">便于及时了解到站与即将离开</div>' +
    '<div class="wx-subscribe-modal-bd">' +
    '<label class="wx-subscribe-template">' +
    '<input type="checkbox" class="wx-subscribe-template-input" checked disabled />' +
    '<span class="wx-subscribe-template-check">' + antIcon('check-outlined', 12) + '</span>' +
    '<span class="wx-subscribe-template-body">' +
    '<span class="wx-subscribe-template-name">车辆到达站点提醒</span>' +
    '<span class="wx-subscribe-template-preview" style="font-size:11px;color:#666">' +
    '车辆已到达指定站点，请及时装货/卸货' +
    '</span></span></label>' +
    '<label class="wx-subscribe-template" style="margin-top:10px">' +
    '<input type="checkbox" class="wx-subscribe-template-input" checked disabled />' +
    '<span class="wx-subscribe-template-check">' + antIcon('check-outlined', 12) + '</span>' +
    '<span class="wx-subscribe-template-body">' +
    '<span class="wx-subscribe-template-name">车辆即将离开停靠点提醒</span>' +
    '<span class="wx-subscribe-template-preview" style="font-size:11px;color:#666">' +
    '停留倒计时结束前 5 分钟提醒（不足 5 分钟则立即提醒）' +
    '</span></span></label></div>' +
    '<div class="wx-subscribe-modal-ft">' +
    '<button type="button" class="wx-subscribe-modal-btn cancel" id="wx2-cancel">取消</button>' +
    '<button type="button" class="wx-subscribe-modal-btn allow" id="wx2-allow">允许</button></div></div>';
  document.body.appendChild(overlay);
  function close() { overlay.remove(); }
  overlay.querySelector('#wx2-cancel').onclick = function () {
    close();
    sessionStorage.setItem('v2_sub_shown_' + options.orderNo, '1');
  };
  overlay.querySelector('#wx2-allow').onclick = function () {
    close();
    if (options.onAllow) options.onAllow();
  };
  overlay.onclick = function (e) { if (e.target === overlay) close(); };
}

function initDetailWaypointsPage() {
  document.getElementById('nav-back').innerHTML = antIcon('left-outlined', 20);
  renderDetailV2();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initDetailWaypointsPage);
} else {
  initDetailWaypointsPage();
}
