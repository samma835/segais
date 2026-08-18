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

function buildDemoPriceTierSwitcherHtml() {
  var tier = getDemoTakeoutPriceTier();
  return '<div class="demo-price-tier" id="demo-price-tier">' +
    '<div class="demo-price-tier-label">演示配送费</div>' +
    '<div class="demo-price-tier-tabs">' +
    Object.keys(DEMO_TAKEOUT_PRICE_TIERS).map(function (id) {
      var item = DEMO_TAKEOUT_PRICE_TIERS[id];
      return '<button type="button" class="demo-price-tier-tab' + (tier === id ? ' active' : '') +
        '" data-tier="' + id + '">' + item.label + '</button>';
    }).join('') +
    '</div>' +
    '<p class="demo-price-tier-hint">切换后新建订单生效；1 元取货时将模拟微信支付</p>' +
    '</div>';
}

function bindDemoPriceTierSwitcher(onChange) {
  var root = document.getElementById('demo-price-tier');
  if (!root) return;
  root.querySelectorAll('[data-tier]').forEach(function (btn) {
    btn.onclick = function () {
      var tier = setDemoTakeoutPriceTier(btn.dataset.tier);
      root.querySelectorAll('[data-tier]').forEach(function (el) {
        el.classList.toggle('active', el.dataset.tier === tier);
      });
      if (typeof onChange === 'function') onChange(tier);
      else if (typeof showTakeoutToast === 'function') {
        showTakeoutToast('已切换为 ' + DEMO_TAKEOUT_PRICE_TIERS[tier].label + ' 配送');
      }
    };
  });
}

/** 模拟微信支付弹层（仅 Demo · amountFen > 0） */
function showDemoWechatPaySheet(order, callbacks) {
  callbacks = callbacks || {};
  var amountText = typeof formatTakeoutAmountYuan === 'function'
    ? formatTakeoutAmountYuan(order)
    : '1.00';
  var overlay = document.createElement('div');
  overlay.className = 'overlay-sheet wx-pay-overlay';
  overlay.innerHTML =
    '<div class="wx-pay-sheet" role="dialog" aria-modal="true">' +
    '<div class="wx-pay-hd">' +
    '<button type="button" class="wx-pay-close" id="wx-pay-close" aria-label="关闭">×</button>' +
    '<div class="wx-pay-title">微信支付</div>' +
    '</div>' +
    '<div class="wx-pay-body">' +
    '<div class="wx-pay-merchant">智慧社区 · 无人车外卖</div>' +
    '<div class="wx-pay-amount">¥' + amountText + '</div>' +
    '<div class="wx-pay-order">订单 ' + (order.orderNo || '—') + '</div>' +
    '<div class="wx-pay-method">' +
    '<span class="wx-pay-method-icon">💚</span>' +
    '<span>微信支付</span>' +
    '<span class="wx-pay-method-check">✓</span>' +
    '</div>' +
    '</div>' +
    '<div class="wx-pay-ft">' +
    '<button type="button" class="wx-pay-btn" id="wx-pay-submit">确认支付 ¥' + amountText + '</button>' +
    '</div>' +
    '<div class="wx-pay-processing" id="wx-pay-processing" hidden>' +
    '<div class="wx-pay-spinner"></div>' +
    '<p>支付处理中…</p>' +
    '</div></div>';
  if (typeof mountPhoneModalOverlay === 'function') mountPhoneModalOverlay(overlay);
  else document.body.appendChild(overlay);

  function close() {
    overlay.remove();
  }

  function showProcessing() {
    var body = overlay.querySelector('.wx-pay-body');
    var ft = overlay.querySelector('.wx-pay-ft');
    var proc = overlay.querySelector('#wx-pay-processing');
    if (body) body.hidden = true;
    if (ft) ft.hidden = true;
    if (proc) proc.hidden = false;
  }

  overlay.addEventListener('click', function (e) {
    if (e.target === overlay && !overlay.querySelector('#wx-pay-processing:not([hidden])')) {
      close();
      if (callbacks.onCancel) callbacks.onCancel();
    }
  });
  overlay.querySelector('#wx-pay-close').addEventListener('click', function () {
    close();
    if (callbacks.onCancel) callbacks.onCancel();
  });
  overlay.querySelector('#wx-pay-submit').addEventListener('click', function () {
    var btn = overlay.querySelector('#wx-pay-submit');
    btn.disabled = true;
    showProcessing();
    setTimeout(function () {
      close();
      if (typeof showTakeoutToast === 'function') showTakeoutToast('支付成功');
      if (callbacks.onSuccess) callbacks.onSuccess();
    }, 1400);
  });
}

/** 0 元取货确认（与 1 元支付区分） */
function showDemoZeroPayConfirm(order, onConfirm) {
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
    });
    return;
  }

  var startRes = Store.payTakeoutOrderAtPickup(order.orderNo);
  if (!startRes.ok) {
    if (onAbort) onAbort(startRes.message || '无法发起支付');
    return;
  }
  showDemoWechatPaySheet(startRes.order, {
    onSuccess: function () {
      var done = Store.completeTakeoutPickupPay(order.orderNo);
      if (!done.ok) {
        if (onAbort) onAbort(done.message || '支付失败');
        return;
      }
      if (onPaid) onPaid(done.order);
    },
    onCancel: function () {
      if (Store.cancelTakeoutPickupPay) Store.cancelTakeoutPickupPay(order.orderNo);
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
