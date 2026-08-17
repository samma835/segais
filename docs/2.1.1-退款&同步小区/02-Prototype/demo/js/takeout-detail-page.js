var takeoutDetailTimer = null;
var doorAutoCloseTimer = null;
var takeoutDoorOpened = false;

function clearTakeoutTimers() {
  if (takeoutDetailTimer) { clearInterval(takeoutDetailTimer); takeoutDetailTimer = null; }
  if (doorAutoCloseTimer) { clearInterval(doorAutoCloseTimer); doorAutoCloseTimer = null; }
}

function getTakeoutDemoOrder(status) {
  var now = Date.now();
  var map = {
    pending_pay: { orderNo: 'TO20260806999', status: 'pending_pay', openCode: null, amount: 5, billingType: 'per_delivery' },
    pending_load: { orderNo: 'TO20260806001', status: 'pending_load', openCode: '0120', amount: 5, billingType: 'per_delivery' },
    delivering: { orderNo: 'TO20260806002', status: 'delivering', openCode: '8821', amount: 5, billingType: 'per_delivery', departedAt: new Date(now - 300000).toISOString() },
    pending_pickup: { orderNo: 'TO20260806003', status: 'pending_pickup', openCode: '5520', amount: 5, billingType: 'per_delivery', arrivedAt: new Date(now - 60000).toISOString() },
    completed: { orderNo: 'TO20260806004', status: 'completed', openCode: '0000', amount: 5, billingType: 'per_delivery', completedAt: new Date(now - 3600000).toISOString() },
  };
  var base = map[status] || map.pending_load;
  return Object.assign({
    businessType: 'takeout', communityId: 'c1', vehicleId: 'v6', vehicleSn: 'YF001', vehicleName: '越凡-YF001',
    addressText: '阳光花园 3栋1单元1202',
    placementPoint: { displayName: '阳光花园 南门外卖放置点' },
    destinationRoom: { buildingName: '3栋', unitName: '1单元', roomName: '1202' },
    createdAt: new Date(now - 900000).toISOString(),
    paidAt: new Date(now - 800000).toISOString(),
    payNo: '42000019062024129999000001',
    payStatus: 'success',
  }, base);
}

function buildTakeoutPaymentInfoHtml(order) {
  if (!shouldShowPaymentInfo(order)) return '';
  var payNo = getOrderPayNo(order) || ('4200001906202412' + String(Date.now()).slice(-10));
  var payStatus = resolveOrderPayStatus(order);
  var rows =
    '<div class="card">' +
    '<div style="font-size:12px;color:var(--sub);margin-bottom:8px">支付信息</div>' +
    '<div class="fee-row fee-row-copy"><span>支付单号</span><span class="order-no-copy"><span class="order-no-text mono">' + payNo +
    '</span><button type="button" class="copy-btn" id="btn-copy-pay" title="复制">' + antIcon('copy-outlined', 14) + '</button></span></div>' +
    '<div class="fee-row"><span>支付成功时间</span><span>' + (order.paidAt ? new Date(order.paidAt).toLocaleString('zh-CN', { hour12: false }) : '—') + '</span></div>' +
    '<div class="fee-row"><span>支付状态</span><span>' + payStatusLabel(payStatus) + '</span></div>';

  if (hasRefundInfo(order)) {
    var refundNo = getOrderRefundNo(order);
    rows +=
      '<div class="payment-info-divider"></div>' +
      '<div class="fee-row' + (refundNo ? ' fee-row-copy' : '') + '"><span>退款单号</span>' +
      (refundNo
        ? '<span class="order-no-copy"><span class="order-no-text mono">' + refundNo +
          '</span><button type="button" class="copy-btn" id="btn-copy-refund" title="复制">' + antIcon('copy-outlined', 14) +
          '</button></span>'
        : '<span>—</span>') +
      '</div>' +
      '<div class="fee-row"><span>退款状态</span><span>' + refundStatusLabel(order.refundStatus) + '</span></div>';
    if (order.refundedAt) {
      rows +=
        '<div class="fee-row"><span>退款成功时间</span><span>' +
        new Date(order.refundedAt).toLocaleString('zh-CN', { hour12: false }) +
        '</span></div>';
    }
  }

  rows += '</div>';
  return rows;
}

function buildTakeoutLoadAssistHtml(order) {
  if (order.status !== 'pending_load' || !order.openCode) return '';
  return '<div class="card takeout-load-assist">' +
    '<div class="open-code-box" style="margin:0 0 12px">' +
    '<div class="open-code-label">开门码（装货/取货通用）</div>' +
    '<div class="open-code-value">' + order.openCode + '</div></div>' +
    '<div style="font-size:12px;color:var(--sub);margin-bottom:8px">给外卖员的提示</div>' +
    '<p class="takeout-load-hint">请复制下方文案，填写到外卖订单的备注中。</p>' +
    '<div class="copy-rider-card" style="margin-top:0">' +
    '<div class="copy-rider-text" id="rider-copy-text">' + buildRiderCopyText(order.openCode) + '</div>' +
    '<button type="button" class="btn btn-ghost btn-block" id="btn-copy-rider" style="margin-top:10px">复制给外卖员</button></div></div>';
}

function buildTakeoutOpenCodeOnlyHtml(order) {
  if (!order.openCode || order.status !== 'pending_pickup') return '';
  return '<div class="card"><div class="open-code-box" style="margin:0">' +
    '<div class="open-code-label">开门码</div><div class="open-code-value">' + order.openCode + '</div></div></div>';
}

function buildDoorPickupNoticeHtml(countdownText) {
  return '<div class="detail-notice-bar" id="door-pickup-notice">' +
    '<div class="detail-notice-icon">' + antIcon('unlock-outlined', 18) + '</div>' +
    '<div class="detail-notice-body">' +
    '<div class="detail-notice-open-text">车门已开，请取走外卖</div>' +
    '<div class="detail-notice-tip" id="door-countdown-text">' + countdownText + '</div>' +
    '</div></div>';
}

function showTakeoutToast(msg) {
  var t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(function () { t.remove(); }, 1800);
}

function copyTakeoutText(text, msg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () { showTakeoutToast(msg || '已复制'); });
    return;
  }
  showTakeoutToast('请手动复制');
}

function startDoorAutoClose(order, scene) {
  var sec = TAKEOUT_RULES.doorAutoCloseSeconds;
  var remain = sec;
  var countdownEl = document.getElementById('door-countdown-text');
  function updateCountdownText() {
    if (countdownEl) countdownEl.textContent = remain + ' 秒后自动关门完成取货';
  }
  updateCountdownText();
  doorAutoCloseTimer = setInterval(function () {
    remain -= 1;
    updateCountdownText();
    if (remain <= 0) {
      clearInterval(doorAutoCloseTimer);
      doorAutoCloseTimer = null;
      takeoutDoorOpened = false;
      Store.closeTakeoutDoor(order.orderNo, scene, true);
      renderTakeoutDetail(Store.getOrder(order.orderNo));
    }
  }, 1000);
}

function renderTakeoutDetail(order) {
  clearTakeoutTimers();
  var root = document.getElementById('page-root');
  if (!root) return;

  var doorOpen = takeoutDoorOpened || !!order.doorOpenAt;
  var statusConfig = {
    pending_pay: { title: '待支付', sub: '请在倒计时内完成支付，支付成功后将生成开门码', icon: 'wallet-outlined', actions: '<button class="btn btn-mint btn-block" id="btn-pay">继续支付 ¥' + Number(order.amount).toFixed(2) + '</button>' },
    pending_load: { title: '待装货', sub: '等待外卖员将餐食装入无人车', icon: 'inbox-outlined', actions: '' },
    delivering: { title: '配送中', sub: '无人车正在前往您的房间，请耐心等待', icon: 'car-outlined', actions: '' },
    pending_pickup: {
      title: '待取货',
      sub: doorOpen ? '请尽快取走外卖，取完后点击下方按钮关门' : '车辆已到达，请尽快取走外卖。可点击下方按钮开门，或扫描车身二维码',
      icon: 'bell-outlined',
      actions: doorOpen
        ? '<button class="btn btn-mint btn-block" id="btn-close-pickup">关门完成取货</button>'
        : '<button class="btn btn-mint btn-block" id="btn-open-pickup">开门取件</button>',
    },
    completed: { title: '订单已完成', sub: '配送费 ¥' + Number(order.amount).toFixed(2) + ' · 感谢使用', icon: 'check-circle-outlined', actions: '<a href="takeout-home.html" class="btn btn-mint btn-block">再来一单</a>' },
  };
  var cfg = statusConfig[order.status] || statusConfig.pending_load;
  var heroCls = 'status-hero mint status-hero-row';
  var doorNotice = doorOpen && order.status === 'pending_pickup'
    ? buildDoorPickupNoticeHtml(TAKEOUT_RULES.doorAutoCloseSeconds + ' 秒后自动关门完成取货')
    : '';

  root.innerHTML =
    '<div class="nav-bar fresh"><a class="nav-back" href="../index.html">' + antIcon('left-outlined', 20) + '</a><span class="nav-title">订单详情</span></div>' +
    '<div class="section">' +
    '<div class="' + heroCls + '"><div class="status-hero-icon">' + antIcon(cfg.icon, 32) + '</div>' +
    '<div class="status-hero-body"><h2>' + cfg.title + '</h2><p>' + cfg.sub + '</p></div></div>' +
    doorNotice +
    '<div class="card-list">' +
    buildTakeoutLoadAssistHtml(order) +
    buildTakeoutOpenCodeOnlyHtml(order) +
    '<div class="card"><div style="font-size:12px;color:var(--sub);margin-bottom:8px">配送信息</div>' +
    '<div class="fee-row"><span>送达房间</span><span><strong>' + order.addressText + '</strong></span></div>' +
    '<div class="fee-row"><span>车辆</span><span>' + (order.vehicleName || '-') + '</span></div>' +
    '</div>' +
    '<div class="card"><div style="font-size:12px;color:var(--sub);margin-bottom:8px">订单信息</div>' +
    '<div class="fee-row fee-row-copy"><span>订单号</span><span class="order-no-copy"><span class="order-no-text">' + order.orderNo +
    '</span><button type="button" class="copy-btn" id="btn-copy-order">' + antIcon('copy-outlined', 14) + '</button></span></div>' +
    '<div class="fee-row"><span>业务类型</span><span>外卖配送</span></div>' +
    '<div class="fee-row"><span>计费</span><span>按次（单次配送）</span></div>' +
    '<div class="fee-row"><span>实付</span><span>¥' + Number(order.amount).toFixed(2) + '</span></div></div>' +
    buildTakeoutPaymentInfoHtml(order) +
    '<div class="detail-service-hint">' + antIcon('phone-outlined', 12) + '<span>客服 </span><a href="tel:' + String(MOCK.operatorPhone).replace(/-/g, '') + '">' + MOCK.operatorPhone + '</a></div>' +
    (order.status === 'delivering' ? buildEarlyPickupLinkHtml() : '') +
    '</div></div>' +
    '<div class="fixed-bottom detail-actions-wrap">' + cfg.actions + '</div>';

  var copyOrder = document.getElementById('btn-copy-order');
  if (copyOrder) copyOrder.onclick = function () { copyTakeoutText(order.orderNo, '订单号已复制'); };
  var copyPay = document.getElementById('btn-copy-pay');
  if (copyPay) copyPay.onclick = function () { copyTakeoutText(getOrderPayNo(order), '支付单号已复制'); };
  var copyRefund = document.getElementById('btn-copy-refund');
  if (copyRefund) copyRefund.onclick = function () { copyTakeoutText(getOrderRefundNo(order), '退款单号已复制'); };
  var copyRider = document.getElementById('btn-copy-rider');
  if (copyRider) copyRider.onclick = function () {
    copyTakeoutText(document.getElementById('rider-copy-text').textContent, '已复制，可粘贴到外卖订单备注');
  };
  var payBtn = document.getElementById('btn-pay');
  if (payBtn) payBtn.onclick = function () {
    Store.payTakeoutOrder(order.orderNo);
    renderTakeoutDetail(Store.getOrder(order.orderNo));
  };
  var openPickup = document.getElementById('btn-open-pickup');
  if (openPickup) openPickup.onclick = function () {
    if (!Store.isPhoneBound()) { Store.requirePhone(); return; }
    var res = Store.openTakeoutDoor(order.orderNo, 'pickup', { verifyCode: false });
    if (!res.ok) { alert(res.message || '开门失败'); return; }
    takeoutDoorOpened = true;
    order.doorOpenAt = new Date().toISOString();
    renderTakeoutDetail(order);
    startDoorAutoClose(order, 'pickup');
  };
  var closePickup = document.getElementById('btn-close-pickup');
  if (closePickup) closePickup.onclick = function () {
    clearTakeoutTimers();
    takeoutDoorOpened = false;
    Store.closeTakeoutDoor(order.orderNo, 'pickup', false);
    renderTakeoutDetail(Store.getOrder(order.orderNo));
  };
  if (order.status === 'delivering') {
    bindEarlyPickupButton(order.orderNo, function (nextOrder) {
      takeoutDoorOpened = true;
      renderTakeoutDetail(nextOrder);
      startDoorAutoClose(nextOrder, 'pickup');
    });
  }
  if (doorOpen && order.status === 'pending_pickup') {
    startDoorAutoClose(order, 'pickup');
  }
}

function getTakeoutRefundDemoOrder() {
  var now = Date.now();
  return {
    orderNo: 'TO20260806100',
    businessType: 'takeout',
    communityId: 'c1',
    vehicleId: 'v6',
    vehicleSn: 'YF001',
    vehicleName: '越凡-YF001',
    addressText: '阳光花园 2栋1单元801',
    amount: 3.5,
    status: 'completed',
    billingType: 'per_delivery',
    createdAt: new Date(now - 7200000).toISOString(),
    paidAt: new Date(now - 7100000).toISOString(),
    completedAt: new Date(now - 3600000).toISOString(),
    payNo: '42000019062024123456999001',
    payStatus: 'success',
    refundStatus: 'refunded',
    refundNo: '50300019062024128888123456',
    refundedAt: new Date(now - 1800000).toISOString(),
    refundSource: 'admin',
  };
}

function initTakeoutDetailPage() {
  var params = new URLSearchParams(location.search);
  var orderNo = params.get('orderNo');
  var status = params.get('status');
  var order = orderNo ? Store.getOrder(orderNo) : null;
  if (!order && orderNo === 'TO20260806100') {
    order = getTakeoutRefundDemoOrder();
    Store.upsertOrder(order);
  }
  if (!order && status) {
    order = getTakeoutDemoOrder(status);
    Store.upsertOrder(order);
  }
  if (!order) {
    order = getTakeoutRefundDemoOrder();
    Store.upsertOrder(order);
  }

  takeoutDoorOpened = false;
  renderTakeoutDetail(order);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initTakeoutDetailPage);
else initTakeoutDetailPage();
