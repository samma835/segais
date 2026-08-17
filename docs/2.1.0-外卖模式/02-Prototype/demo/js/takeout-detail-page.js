var takeoutDetailTimer = null;
var doorAutoCloseTimer = null;
var takeoutDoorOpened = false;

function clearTakeoutTimers() {
  if (takeoutDetailTimer) { clearInterval(takeoutDetailTimer); takeoutDetailTimer = null; }
  if (doorAutoCloseTimer) { clearInterval(doorAutoCloseTimer); doorAutoCloseTimer = null; }
}

function getTakeoutDemoOrder(status) {
  var now = Date.now();
  var cabinetCode = getUserCabinetCode() || '1454';
  var map = {
    delivering: {
      orderNo: 'TO20260806002', status: 'delivering', openCode: cabinetCode, cabinetCode: cabinetCode,
      amount: 0, amountFen: 0, billingType: 'per_delivery',
      departedAt: new Date(now - 300000).toISOString(),
      payStatus: 'unpaid',
    },
    pending_pickup: {
      orderNo: 'TO20260806003', status: 'pending_pickup', openCode: cabinetCode, cabinetCode: cabinetCode,
      amount: 0, amountFen: 0, billingType: 'per_delivery',
      arrivedAt: new Date(now - 60000).toISOString(), payStatus: 'unpaid',
    },
    completed: {
      orderNo: 'TO20260806004', status: 'completed', openCode: cabinetCode, cabinetCode: cabinetCode,
      amount: 0, amountFen: 0, billingType: 'per_delivery',
      completedAt: new Date(now - 3600000).toISOString(), payStatus: 'success',
      paidAt: new Date(now - 3700000).toISOString(),
    },
  };
  var base = map[status] || map.delivering;
  return Object.assign({
    businessType: 'takeout', orderMode: 'takeout', communityId: 'c1', vehicleId: 'v6', vehicleSn: 'YF001', vehicleName: '越凡-YF001',
    addressText: '阳光花园 3栋1单元1202',
    placementPoint: { displayName: '阳光花园 南门外卖放置点' },
    destinationRoom: { buildingName: '3栋', unitName: '1单元', roomName: '1202' },
    userPhone: typeof MOCK !== 'undefined' ? MOCK.userPhone : '',
    createdAt: new Date(now - 900000).toISOString(),
    departedAt: new Date(now - 800000).toISOString(),
  }, base);
}

function buildTakeoutPaymentInfoHtml(order) {
  if (order.payStatus !== 'success') return '';
  var payNo = getOrderPayNo(order) || ('4200001906202412' + String(Date.now()).slice(-10));
  return '<div class="card">' +
    '<div style="font-size:12px;color:var(--sub);margin-bottom:8px">支付信息</div>' +
    '<div class="fee-row fee-row-copy"><span>支付单号</span><span class="order-no-copy"><span class="order-no-text mono">' + payNo +
    '</span><button type="button" class="copy-btn" id="btn-copy-pay" title="复制">' + antIcon('copy-outlined', 14) + '</button></span></div>' +
    '<div class="fee-row"><span>支付成功时间</span><span>' + (order.paidAt ? new Date(order.paidAt).toLocaleString('zh-CN', { hour12: false }) : '—') + '</span></div>' +
    '<div class="fee-row"><span>支付状态</span><span>' + payStatusLabel(order.payStatus) + '</span></div></div>';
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

function buildDoorPickupNoticeHtml(countdownText) {
  return '<div class="detail-notice-bar" id="door-pickup-notice">' +
    '<div class="detail-notice-icon">' + antIcon('unlock-outlined', 18) + '</div>' +
    '<div class="detail-notice-body">' +
    '<div class="detail-notice-open-text">车门已开，请取走外卖</div>' +
    '<div class="detail-notice-tip" id="door-countdown-text">' + countdownText + '</div>' +
    '</div></div>';
}

function formatTakeoutDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('zh-CN', { hour12: false });
  } catch (e) {
    return iso;
  }
}

function renderTakeoutDetail(order) {
  clearTakeoutTimers();
  var root = document.getElementById('page-root');
  if (!root) return;

  var doorOpen = takeoutDoorOpened || !!order.doorOpenAt;
  var unpaid = isTakeoutUnpaid(order);
  var amountText = formatTakeoutAmountYuan(order);
  var pickupUrl = typeof buildTakeoutPickupLandingUrl === 'function'
    ? buildTakeoutPickupLandingUrl(order.vehicleSn)
    : ('vehicle-pickup.html?sn=' + encodeURIComponent(order.vehicleSn || 'YF001') + '&pickup=1');
  var statusConfig = {
    delivering: {
      title: '配送中',
      sub: '骑手已装货发车，无人车正在前往您的房间',
      icon: 'car-outlined',
      actions: '<div class="takeout-early-pickup-wrap takeout-early-pickup-bottom"><a class="takeout-early-pickup-link" href="' + pickupUrl + '">提前取出</a></div>',
    },
    pending_pickup: {
      title: order.earlyPickup ? '待取货（提前取出）' : '待取货',
      sub: doorOpen ? '请尽快取走外卖，取完后点击下方按钮关门' : (unpaid ? '车辆已到达，请先支付 ¥' + amountText + ' 后开门取货' : '车辆已到达，请开门取货'),
      icon: 'bell-outlined',
      actions: doorOpen
        ? '<button class="btn btn-mint btn-block" id="btn-close-pickup">关门完成取货</button>'
        : (unpaid
          ? '<button class="btn btn-mint btn-block" id="btn-pay-pickup">支付并取货 ¥' + amountText + '</button>'
          : '<button class="btn btn-mint btn-block" id="btn-open-pickup">开门取件</button>'),
    },
    completed: {
      title: '订单已完成',
      sub: '配送费 ¥' + amountText + ' · 感谢使用',
      icon: 'check-circle-outlined',
      actions: '<a href="takeout-home.html" class="btn btn-mint btn-block">返回外卖首页</a>',
    },
  };
  var cfg = statusConfig[order.status] || statusConfig.delivering;
  var doorNotice = doorOpen && order.status === 'pending_pickup'
    ? buildDoorPickupNoticeHtml(TAKEOUT_RULES.doorAutoCloseSeconds + ' 秒后自动关门完成取货')
    : '';

  root.innerHTML =
    '<div class="nav-bar fresh"><a class="nav-back" href="orders.html">' + antIcon('left-outlined', 20) + '</a><span class="nav-title">订单详情</span></div>' +
    '<div class="section">' +
    '<div class="status-hero mint status-hero-row"><div class="status-hero-icon">' + antIcon(cfg.icon, 32) + '</div>' +
    '<div class="status-hero-body"><h2>' + cfg.title + '</h2><p>' + cfg.sub + '</p></div></div>' +
    doorNotice +
    '<div class="card-list">' +
    '<div class="card"><div style="font-size:12px;color:var(--sub);margin-bottom:8px">配送信息</div>' +
    '<div class="fee-row"><span>送达房间</span><span><strong>' + order.addressText + '</strong></span></div>' +
    '<div class="fee-row"><span>车辆</span><span>' + (order.vehicleName || '-') + '</span></div>' +
    '</div>' +
    '<div class="card"><div style="font-size:12px;color:var(--sub);margin-bottom:8px">订单信息</div>' +
    '<div class="fee-row fee-row-copy"><span>订单号</span><span class="order-no-copy"><span class="order-no-text">' + order.orderNo +
    '</span><button type="button" class="copy-btn" id="btn-copy-order">' + antIcon('copy-outlined', 14) + '</button></span></div>' +
    '<div class="fee-row"><span>下单人手机号</span><span>' + (typeof maskPhone === 'function' ? maskPhone(order.userPhone) : (order.userPhone || '—')) + '</span></div>' +
    '<div class="fee-row"><span>下单时间</span><span>' + formatTakeoutDateTime(order.createdAt) + '</span></div>' +
    '<div class="fee-row"><span>业务类型</span><span>外卖配送</span></div>' +
    '<div class="fee-row"><span>开门码</span><span class="mono">' + (order.openCode || order.cabinetCode || '—') + '</span></div>' +
    '<div class="fee-row"><span>应付</span><span>¥' + amountText + '</span></div>' +
    '<div class="fee-row"><span>支付状态</span><span>' + (order.payStatus === 'success' ? '已支付' : '待支付') + '</span></div></div>' +
    buildTakeoutPaymentInfoHtml(order) +
    '</div></div>' +
    (cfg.actions ? '<div class="fixed-bottom detail-actions-wrap">' + cfg.actions + '</div>' : '');

  var copyOrder = document.getElementById('btn-copy-order');
  if (copyOrder) copyOrder.onclick = function () { copyTakeoutText(order.orderNo, '订单号已复制'); };
  var copyPay = document.getElementById('btn-copy-pay');
  if (copyPay) copyPay.onclick = function () { copyTakeoutText(getOrderPayNo(order), '支付单号已复制'); };

  var payPickup = document.getElementById('btn-pay-pickup');
  if (payPickup) payPickup.onclick = function () {
    var payRes = Store.payTakeoutOrderAtPickup(order.orderNo);
    if (!payRes.ok) { alert(payRes.message); return; }
    var openRes = Store.openTakeoutDoor(order.orderNo, 'pickup', { verifyCode: false });
    if (!openRes.ok) { alert(openRes.message); return; }
    takeoutDoorOpened = true;
    renderTakeoutDetail(Store.getOrder(order.orderNo));
    startDoorAutoClose(Store.getOrder(order.orderNo), 'pickup');
  };

  var openPickup = document.getElementById('btn-open-pickup');
  if (openPickup) openPickup.onclick = function () {
    var openRes = Store.openTakeoutDoor(order.orderNo, 'pickup', { verifyCode: false });
    if (!openRes.ok) { alert(openRes.message); return; }
    takeoutDoorOpened = true;
    renderTakeoutDetail(Store.getOrder(order.orderNo));
    startDoorAutoClose(Store.getOrder(order.orderNo), 'pickup');
  };

  var closePickup = document.getElementById('btn-close-pickup');
  if (closePickup) closePickup.onclick = function () {
    clearTakeoutTimers();
    takeoutDoorOpened = false;
    Store.closeTakeoutDoor(order.orderNo, 'pickup', false);
    renderTakeoutDetail(Store.getOrder(order.orderNo));
  };

  if (doorOpen && order.status === 'pending_pickup') {
    startDoorAutoClose(order, 'pickup');
  }
}

function initTakeoutDetailPage() {
  var params = new URLSearchParams(location.search);
  var orderNo = params.get('orderNo');
  var status = params.get('status');
  var order = orderNo ? Store.getOrder(orderNo) : null;
  if (!order && status) {
    order = getTakeoutDemoOrder(status);
    Store.upsertOrder(order);
  }
  if (!order) order = getTakeoutDemoOrder('delivering');

  if (params.get('demoAction') === 'arrive' && order.status === 'delivering') {
    Store.markTakeoutArrived(order.orderNo);
    order = Store.getOrder(order.orderNo);
  }

  takeoutDoorOpened = false;
  initDemoPage('takeout-detail-' + order.status, { seedCommunity: true });
  if (window.__DEMO_INIT_OK__ === false) return;
  renderTakeoutDetail(order);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initTakeoutDetailPage);
else initTakeoutDetailPage();
