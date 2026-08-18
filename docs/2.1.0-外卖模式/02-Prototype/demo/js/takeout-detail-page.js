var takeoutDetailTimer = null;

function clearTakeoutTimers() {
  if (takeoutDetailTimer) { clearInterval(takeoutDetailTimer); takeoutDetailTimer = null; }
}

function getTakeoutDemoOrder(status) {
  status = typeof normalizeTakeoutOrderStatus === 'function' ? normalizeTakeoutOrderStatus(status) : status;
  var now = Date.now();
  var cabinetCode = getUserCabinetCode() || '1454';
  var demoFen = typeof getDemoTakeoutPriceFen === 'function' ? getDemoTakeoutPriceFen() : 0;
  var demoAmount = demoFen / 100;
  var map = {
    PENDING_LOAD: {
      orderNo: 'TO20260806001', status: 'PENDING_LOAD', openCode: cabinetCode, cabinetCode: cabinetCode,
      amount: demoAmount, amountFen: demoFen, billingType: 'per_delivery', payStatus: 'unpaid',
      recipientName: '演示用户', recipientPhone: typeof MOCK !== 'undefined' ? MOCK.userPhone : '',
    },
    DELIVERING: {
      orderNo: 'TO20260806002', status: 'DELIVERING', openCode: cabinetCode, cabinetCode: cabinetCode,
      amount: demoAmount, amountFen: demoFen, billingType: 'per_delivery',
      departedAt: new Date(now - 300000).toISOString(),
      payStatus: 'unpaid',
      recipientName: '演示用户', recipientPhone: typeof MOCK !== 'undefined' ? MOCK.userPhone : '',
    },
    PENDING_PICKUP: {
      orderNo: 'TO20260806003', status: 'PENDING_PICKUP', openCode: cabinetCode, cabinetCode: cabinetCode,
      amount: demoAmount, amountFen: demoFen, billingType: 'per_delivery',
      arrivedAt: new Date(now - 60000).toISOString(), payStatus: 'unpaid',
      recipientName: '演示用户', recipientPhone: typeof MOCK !== 'undefined' ? MOCK.userPhone : '',
    },
    COMPLETED: {
      orderNo: 'TO20260806004', status: 'COMPLETED', openCode: cabinetCode, cabinetCode: cabinetCode,
      amount: demoAmount, amountFen: demoFen, billingType: 'per_delivery',
      completedAt: new Date(now - 3600000).toISOString(), payStatus: 'success',
      paidAt: new Date(now - 3700000).toISOString(),
      recipientName: '演示用户', recipientPhone: typeof MOCK !== 'undefined' ? MOCK.userPhone : '',
    },
  };
  var base = map[status] || map.DELIVERING;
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

function formatTakeoutDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('zh-CN', { hour12: false });
  } catch (e) {
    return iso;
  }
}

function takeoutStatusTitle(status) {
  if (typeof takeoutStatusDisplayLabel === 'function') {
    var label = takeoutStatusDisplayLabel(status);
    return normalizeTakeoutOrderStatus(status) === 'COMPLETED' ? '订单已完成' : label;
  }
  return '—';
}

function renderTakeoutDetail(order) {
  clearTakeoutTimers();
  var root = document.getElementById('page-root');
  if (!root) return;
  if (typeof normalizeTakeoutOrderStatus === 'function') {
    order = Object.assign({}, order, { status: normalizeTakeoutOrderStatus(order.status) });
  }

  var amountText = formatTakeoutAmountYuan(order);
  var pickupUrl = typeof buildTakeoutPickupUrl === 'function'
    ? buildTakeoutPickupUrl(order)
    : ('vehicle-pickup.html?orderNo=' + encodeURIComponent(order.orderNo));
  var statusConfig = {
    PENDING_LOAD: {
      title: '待装货',
      sub: '骑手正在装货，请耐心等待',
      icon: 'inbox-outlined',
      actions: '',
    },
    DELIVERING: {
      title: '配送中',
      sub: '骑手已装货发车，无人车正在前往您的房间',
      icon: 'car-outlined',
      actions: '',
    },
    PENDING_PICKUP: {
      title: '待取货',
      sub: '车辆已到达，请点击取外卖并输入开门码',
      icon: 'bell-outlined',
      actions: '<a href="' + pickupUrl + '" class="btn btn-mint btn-block">取外卖</a>',
    },
    COMPLETED: {
      title: '订单已完成',
      sub: '配送费 ¥' + amountText + ' · 感谢使用',
      icon: 'check-circle-outlined',
      actions: '<a href="takeout-home.html" class="btn btn-mint btn-block">返回外卖首页</a>',
    },
    CANCELLED: {
      title: '订单已取消',
      sub: order.cancelledAt ? '取消时间：' + formatTakeoutDateTime(order.cancelledAt) : '',
      icon: 'close-circle-outlined',
      actions: '<a href="orders.html?biz=takeout" class="btn btn-ghost btn-block">返回订单列表</a>',
    },
    TIMEOUT_CLOSED: {
      title: '订单超时关闭',
      sub: order.closeReason || '10 分钟未取货，车辆已返回起点',
      icon: 'clock-circle-outlined',
      actions: '<a href="takeout-home.html" class="btn btn-mint btn-block">返回外卖首页</a>',
    },
  };
  var cfg = statusConfig[order.status] || statusConfig.DELIVERING;

  root.innerHTML =
    '<div class="nav-bar fresh"><a class="nav-back" href="orders.html?biz=takeout">' + antIcon('left-outlined', 20) + '</a><span class="nav-title">订单详情</span></div>' +
    '<div class="section">' +
    '<div class="status-hero mint status-hero-row"><div class="status-hero-icon">' + antIcon(cfg.icon, 32) + '</div>' +
    '<div class="status-hero-body"><h2>' + cfg.title + '</h2><p>' + cfg.sub + '</p></div></div>' +
    '<div class="card-list">' +
    '<div class="card"><div style="font-size:12px;color:var(--sub);margin-bottom:8px">配送信息</div>' +
    '<div class="fee-row"><span>送达房间</span><span><strong>' + order.addressText + '</strong></span></div>' +
    '<div class="fee-row"><span>收货人</span><span>' + (order.recipientName || '—') + '</span></div>' +
    '<div class="fee-row"><span>收货手机</span><span>' + (typeof maskPhone === 'function' ? maskPhone(order.recipientPhone) : (order.recipientPhone || '—')) + '</span></div>' +
    '<div class="fee-row"><span>车辆</span><span>' + (order.vehicleName || '-') + '</span></div>' +
    '</div>' +
    '<div class="card"><div style="font-size:12px;color:var(--sub);margin-bottom:8px">订单信息</div>' +
    '<div class="fee-row fee-row-copy"><span>订单号</span><span class="order-no-copy"><span class="order-no-text">' + order.orderNo +
    '</span><button type="button" class="copy-btn" id="btn-copy-order">' + antIcon('copy-outlined', 14) + '</button></span></div>' +
    '<div class="fee-row"><span>订单状态</span><span>' + takeoutStatusTitle(order.status) + '</span></div>' +
    '<div class="fee-row"><span>下单时间</span><span>' + formatTakeoutDateTime(order.createdAt) + '</span></div>' +
    '<div class="fee-row"><span>业务类型</span><span>外卖配送</span></div>' +
    '<div class="fee-row"><span>开门码</span><span class="mono">' + (order.openCode || order.cabinetCode || '—') + '</span></div>' +
    '<div class="fee-row"><span>订单金额</span><span>¥' + amountText + '</span></div>' +
    '<div class="fee-row"><span>支付状态</span><span>' + (typeof payStatusLabel === 'function' ? payStatusLabel(order.payStatus || 'unpaid') : (order.payStatus === 'success' ? '已支付' : '待支付')) + '</span></div></div>' +
    buildTakeoutPaymentInfoHtml(order) +
    '</div></div>' +
    (cfg.actions ? '<div class="fixed-bottom detail-actions-wrap">' + cfg.actions + '</div>' : '');

  var copyOrder = document.getElementById('btn-copy-order');
  if (copyOrder) copyOrder.onclick = function () { copyTakeoutText(order.orderNo, '订单号已复制'); };
  var copyPay = document.getElementById('btn-copy-pay');
  if (copyPay) copyPay.onclick = function () { copyTakeoutText(getOrderPayNo(order), '支付单号已复制'); };
}

function initTakeoutDetailPage() {
  var params = new URLSearchParams(location.search);
  var orderNo = params.get('orderNo');
  var status = params.get('status');
  var order = orderNo ? Store.getOrder(orderNo) : null;
  if (!order && status) {
    order = getTakeoutDemoOrder(typeof normalizeTakeoutOrderStatus === 'function' ? normalizeTakeoutOrderStatus(status) : status);
    Store.upsertOrder(order);
  }
  if (!order) order = getTakeoutDemoOrder('DELIVERING');

  if (params.get('demoAction') === 'arrive' && order.status === 'DELIVERING') {
    Store.markTakeoutArrived(order.orderNo);
    order = Store.getOrder(order.orderNo);
  }

  initDemoPage('takeout-detail-' + order.status, { seedCommunity: true });
  if (window.__DEMO_INIT_OK__ === false) return;
  renderTakeoutDetail(order);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initTakeoutDetailPage);
else initTakeoutDetailPage();
