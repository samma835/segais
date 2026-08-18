/** Demo · 外卖配送费档位（0 元 / 1 元）与模拟支付 */
var DEMO_TAKEOUT_PRICE_KEY = 'demo_takeout_price_tier';

var DEMO_TAKEOUT_PRICE_TIERS = {
  zero: { id: 'zero', label: '0 元', amountFen: 0 },
  paid: { id: 'paid', label: '1 元', amountFen: 100 },
};

function getDemoTakeoutPriceTier() {
  try {
    var saved = localStorage.getItem(DEMO_TAKEOUT_PRICE_KEY);
    if (saved && DEMO_TAKEOUT_PRICE_TIERS[saved]) return saved;
  } catch (e) { /* ignore */ }
  return 'zero';
}

function setDemoTakeoutPriceTier(tierId) {
  if (!DEMO_TAKEOUT_PRICE_TIERS[tierId]) tierId = 'zero';
  try {
    localStorage.setItem(DEMO_TAKEOUT_PRICE_KEY, tierId);
  } catch (e) { /* ignore */ }
  return tierId;
}

function getDemoTakeoutPriceFen() {
  return DEMO_TAKEOUT_PRICE_TIERS[getDemoTakeoutPriceTier()].amountFen;
}

function getDemoTakeoutPriceYuanText() {
  var fen = getDemoTakeoutPriceFen();
  return fen === 0 ? '0' : (typeof formatFenToYuan === 'function' ? formatFenToYuan(fen) : '1.00');
}

/** 建单时使用的配送费（Demo 档位优先于车辆配置） */
function resolveTakeoutOrderPriceFen(vehicle) {
  if (typeof getDemoTakeoutPriceFen === 'function') {
    return getDemoTakeoutPriceFen();
  }
  if (vehicle && vehicle.perDeliveryPrice != null) return vehicle.perDeliveryPrice;
  return 0;
}

function buildDemoPayDialogContentHtml(order) {
  var amountText = typeof formatTakeoutAmountYuan === 'function'
    ? formatTakeoutAmountYuan(order)
    : '1.00';
  return '<div class="demo-wx-pay-body">' +
    '<div class="demo-wx-pay-merchant">智慧社区 · 无人车外卖</div>' +
    '<div class="demo-wx-pay-amount">¥' + amountText + '</div>' +
    '<div class="demo-wx-pay-order">订单 ' + (order.orderNo || '—') + '</div>' +
    '<div class="demo-wx-pay-method">' +
    '<span class="demo-wx-pay-method-icon" aria-hidden="true">💚</span>' +
    '<span>微信支付</span>' +
    '<span class="demo-wx-pay-method-check">✓</span>' +
    '</div>' +
    '<p class="demo-wx-pay-tip">Demo 模拟支付，点击确认即视为支付成功</p>' +
    '</div>';
}

/** 模拟微信支付确认（挂载于 phone-shell 居中，与取货页其他弹窗一致） */
function showDemoWechatPaySheet(order, callbacks) {
  callbacks = callbacks || {};
  var amountText = typeof formatTakeoutAmountYuan === 'function'
    ? formatTakeoutAmountYuan(order)
    : '1.00';
  if (typeof showPhoneCenterDialog === 'function') {
    showPhoneCenterDialog({
      title: '模拟微信支付',
      contentHtml: buildDemoPayDialogContentHtml(order),
      confirmText: '确认支付 ¥' + amountText,
      cancelText: '取消',
      onConfirm: function () {
        if (typeof showTakeoutToast === 'function') showTakeoutToast('支付成功');
        if (callbacks.onSuccess) callbacks.onSuccess();
      },
      onCancel: function () {
        if (callbacks.onCancel) callbacks.onCancel();
      },
    });
    return;
  }
  if (typeof showMobileConfirm === 'function') {
    showMobileConfirm({
      title: '模拟微信支付',
      message: '配送费 ¥' + amountText + '，点击确认即视为支付成功。',
      confirmText: '确认支付',
      cancelText: '取消',
      onConfirm: function () {
        if (typeof showTakeoutToast === 'function') showTakeoutToast('支付成功');
        if (callbacks.onSuccess) callbacks.onSuccess();
      },
    });
    return;
  }
  if (callbacks.onSuccess) callbacks.onSuccess();
}

/** 0 元取货确认（与 1 元支付区分，同样使用页面内居中弹窗） */
function showDemoZeroPayConfirm(order, onConfirm, onCancel) {
  if (typeof showPhoneCenterDialog === 'function') {
    showPhoneCenterDialog({
      title: '0 元确认',
      contentHtml:
        '<p class="door-confirm-tip">本次配送费为 <strong>0 元</strong>，确认后将记为已支付并继续开门取货。</p>',
      confirmText: '确认',
      cancelText: '取消',
      onConfirm: function () {
        if (onConfirm) onConfirm();
      },
      onCancel: function () {
        if (onCancel) onCancel();
      },
    });
    return;
  }
  if (typeof showMobileConfirm === 'function') {
    showMobileConfirm({
      title: '0 元确认',
      message: '本次配送费为 0 元，确认后将直接记为已支付并继续开门取货。',
      confirmText: '确认',
      cancelText: '取消',
      onConfirm: function () {
        if (onConfirm) onConfirm();
      },
    });
    return;
  }
  if (onConfirm) onConfirm();
}

/** 取货支付统一入口：0 元确认 / 1 元模拟微信支付 */
function runTakeoutPickupPayFlow(order, onPaid, onAbort) {
  if (!order || !Store || typeof Store.payTakeoutOrderAtPickup !== 'function') {
    if (onAbort) onAbort('支付不可用');
    return;
  }
  if (order.payStatus === 'success') {
    if (onPaid) onPaid(order);
    return;
  }
  if (order.payStatus === 'paying') {
    if (onAbort) onAbort('支付处理中，请稍候');
    return;
  }

  if (!order.amountFen || order.amountFen === 0) {
    showDemoZeroPayConfirm(order, function () {
      var payRes = Store.payTakeoutOrderAtPickup(order.orderNo);
      if (!payRes.ok) {
        if (onAbort) onAbort(payRes.message || '确认失败');
        return;
      }
      if (onPaid) onPaid(payRes.order);
    }, function () {
      if (onAbort) onAbort('已取消支付');
    });
    return;
  }

  showDemoWechatPaySheet(order, {
    onSuccess: function () {
      var startRes = Store.payTakeoutOrderAtPickup(order.orderNo);
      if (!startRes.ok) {
        if (onAbort) onAbort(startRes.message || '无法发起支付');
        return;
      }
      var done = Store.completeTakeoutPickupPay(order.orderNo);
      if (!done.ok) {
        if (onAbort) onAbort(done.message || '支付失败');
        return;
      }
      if (onPaid) onPaid(done.order);
    },
    onCancel: function () {
      if (onAbort) onAbort('已取消支付');
    },
  });
}

if (typeof window !== 'undefined') {
  window.getDemoTakeoutPriceTier = getDemoTakeoutPriceTier;
  window.setDemoTakeoutPriceTier = setDemoTakeoutPriceTier;
  window.getDemoTakeoutPriceFen = getDemoTakeoutPriceFen;
  window.resolveTakeoutOrderPriceFen = resolveTakeoutOrderPriceFen;
  window.showDemoWechatPaySheet = showDemoWechatPaySheet;
  window.runTakeoutPickupPayFlow = runTakeoutPickupPayFlow;
}
