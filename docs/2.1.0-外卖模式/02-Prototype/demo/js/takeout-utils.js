/** 外卖场景 · 工具与文案 */
var TAKEOUT_RULES = {
  doorAutoCloseSeconds: (typeof MOCK !== 'undefined' && MOCK.doorAutoCloseSeconds) || 60,
};

function generateOpenCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function getTakeoutPlacementPoint(communityId, vehicle) {
  if (!vehicle) return null;
  var pointId = vehicle.takeoutPlacementPointId;
  if (!pointId) return null;
  if (typeof findStopPointById === 'function') {
    var sp = findStopPointById(communityId, pointId);
    if (sp && sp.enabled !== false) {
      return { id: sp.id, pointType: 'stop', displayName: sp.name, stopPointId: sp.id };
    }
  }
  return null;
}

function vehicleHasTakeoutPlacement(communityId, vehicle) {
  return !!getTakeoutPlacementPoint(communityId, vehicle);
}

/** 外卖车辆列表准入：模式 + 单价 + 放置点均已配置 */
function vehicleTakeoutListEligible(communityId, vehicle) {
  if (!vehicle || !vehicleSupportsMode(vehicle, 'takeout')) return false;
  if (!vehicle.perDeliveryPrice || vehicle.perDeliveryPrice <= 0) return false;
  return vehicleHasTakeoutPlacement(communityId, vehicle);
}

function buildRiderCopyText(openCode) {
  return '机器人送，装货码' + openCode + '。扫描机器人上的二维码，无需人工配送！';
}

function businessTypeLabel(bt) {
  if (bt === 'takeout') return '外卖';
  if (bt === 'rental') return '租赁';
  return bt || '租赁';
}

function takeoutListStatusLabel(status) {
  if (status === 'pending_pay') return '待支付';
  if (['pending_load', 'delivering', 'pending_pickup'].indexOf(status) >= 0) return '进行中';
  if (status === 'completed') return '已完成';
  if (status === 'cancelled') return '已取消';
  if (status === 'timeout_closed') return '已关闭';
  return statusLabel(status);
}

function takeoutSubStatusLabel(status) {
  var map = { pending_load: '待装货', delivering: '配送中', pending_pickup: '待取货' };
  return map[status] || '';
}

function buildEarlyPickupLinkHtml() {
  return '<div class="takeout-early-pickup-wrap">' +
    '<button type="button" class="takeout-early-pickup-link" id="btn-early-pickup">车辆尚未到站，提前取出</button>' +
    '</div>';
}

function promptEarlyPickup(orderNo, onSuccess, options) {
  options = options || {};
  var requireCode = !!options.requireCode;
  function afterConfirm() {
    if (requireCode) {
      var markRes = Store.markEarlyPickup(orderNo);
      if (!markRes.ok) {
        alert(markRes.message || '操作失败');
        return false;
      }
      if (typeof onSuccess === 'function') onSuccess(markRes.order);
      return true;
    }
    var res = Store.earlyPickupTakeoutOrder(orderNo);
    if (!res.ok) {
      alert(res.message || '操作失败');
      return false;
    }
    if (typeof onSuccess === 'function') onSuccess(res.order);
    return true;
  }
  var message = requireCode
    ? '车辆尚在配送途中，提前取出须输入开门码。请确认您已到达车辆旁，可安全取走外卖。'
    : '车辆尚在配送途中，提前取出将立即开门。请确认您已到达车辆旁，可安全取走外卖。';
  if (typeof showMobileConfirm === 'function') {
    showMobileConfirm({
      title: '提前取出',
      message: message,
      confirmText: '继续取出',
      cancelText: '取消',
      onConfirm: function () {
        return afterConfirm();
      },
    });
    return;
  }
  if (!window.confirm(message)) return;
  afterConfirm();
}

function verifyTakeoutOpenCode(order, code) {
  return String(code || '').trim() === String(order.openCode || '');
}

function formatTakeoutDeliveryRoom(order) {
  if (!order) return '—';
  if (order.addressText) return order.addressText;
  var room = order.destinationRoom;
  if (!room) return '—';
  return (room.buildingName || '') + (room.unitName || '') + (room.roomName || '');
}

function getTakeoutOrderContactPhone(order) {
  if (order && order.userPhone) return order.userPhone;
  if (typeof MOCK !== 'undefined' && MOCK.userPhone) return MOCK.userPhone;
  return '';
}

function buildLoadCodeGuideHtml(order) {
  return '<div class="door-code-guide">' +
    '<div class="door-code-guide-title">如何获取开门码</div>' +
    '<div class="door-code-guide-item">' +
    '<div class="door-code-guide-visual" aria-hidden="true">' +
    '<div class="door-code-mock-receipt">' +
    '<div class="door-code-mock-receipt-hd">外卖小票</div>' +
    '<div class="door-code-mock-receipt-line"></div>' +
    '<div class="door-code-mock-receipt-line short"></div>' +
    '<div class="door-code-mock-receipt-row door-code-mock-receipt-remark"><span>备注</span><span>开门码 4 位数字</span></div>' +
    '</div></div>' +
    '<div class="door-code-guide-text">' +
    '<strong>方式一：查看小票备注</strong>' +
    '<p>顾客下单时会在小票备注中填写 4 位开门码，请仔细查看备注栏。</p>' +
    '</div></div>' +
    '<div class="door-code-guide-item">' +
    '<div class="door-code-guide-visual" aria-hidden="true">' +
    '<div class="door-code-mock-phone">' +
    '<div class="door-code-mock-phone-icon">' + (typeof antIcon === 'function' ? antIcon('phone-outlined', 22) : '📞') + '</div>' +
    '<div class="door-code-mock-phone-btn">电话联系顾客</div>' +
    '</div></div>' +
    '<div class="door-code-guide-text">' +
    '<strong>方式二：电话联系顾客</strong>' +
    '<p>若小票无备注，可电话联系下单顾客，询问 4 位开门码后再输入开门。</p>' +
    '</div></div></div>';
}

function buildDoorOtpInputHtml() {
  return '<div class="door-otp-section" id="door-code-section">' +
    '<label class="door-otp-label">请输入 4 位开门码</label>' +
    '<div class="door-otp-row" id="door-otp-row">' +
    '<input class="door-otp-box" type="tel" maxlength="1" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" aria-label="开门码第1位" />' +
    '<input class="door-otp-box" type="tel" maxlength="1" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" aria-label="开门码第2位" />' +
    '<input class="door-otp-box" type="tel" maxlength="1" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" aria-label="开门码第3位" />' +
    '<input class="door-otp-box" type="tel" maxlength="1" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" aria-label="开门码第4位" />' +
    '</div></div>';
}

function bindDoorOtpInput(rowEl) {
  var inputs = rowEl ? rowEl.querySelectorAll('.door-otp-box') : [];
  inputs.forEach(function (input, idx) {
    input.addEventListener('input', function () {
      var v = input.value.replace(/\D/g, '');
      input.value = v ? v.slice(-1) : '';
      if (v && idx < inputs.length - 1) inputs[idx + 1].focus();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Backspace' && !input.value && idx > 0) inputs[idx - 1].focus();
    });
    input.addEventListener('paste', function (e) {
      e.preventDefault();
      var text = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 4);
      for (var i = 0; i < inputs.length; i++) inputs[i].value = text[i] || '';
      var focusIdx = text.length ? Math.min(text.length, inputs.length) - 1 : 0;
      inputs[focusIdx].focus();
    });
  });
  return {
    getValue: function () {
      return Array.prototype.map.call(inputs, function (el) { return el.value; }).join('');
    },
    hide: function () {
      var sec = document.getElementById('door-code-section');
      if (sec) sec.style.display = 'none';
    },
  };
}

function showPhoneCenterDialog(options) {
  var shell = document.querySelector('.phone-shell');
  var host = shell || document.body;
  var overlay = document.createElement('div');
  overlay.className = 'phone-center-overlay';
  overlay.innerHTML =
    '<div class="phone-center-dialog" role="dialog" aria-modal="true">' +
    '<h3 class="phone-center-dialog-title">' + (options.title || '提示') + '</h3>' +
    '<div class="phone-center-dialog-body">' + (options.contentHtml || '') + '</div>' +
    '<div class="phone-center-dialog-actions">' +
    '<button type="button" class="btn btn-mint phone-center-dialog-confirm">' + (options.confirmText || '确定') + '</button>' +
  (options.cancelText === '' ? '' : '<button type="button" class="btn btn-ghost phone-center-dialog-cancel">' + (options.cancelText || '取消') + '</button>') +
    '</div></div>';
  host.appendChild(overlay);

  function close() {
    overlay.remove();
  }

  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) close();
  });
  var cancelBtn = overlay.querySelector('.phone-center-dialog-cancel');
  if (cancelBtn) cancelBtn.addEventListener('click', close);
  overlay.querySelector('.phone-center-dialog-confirm').addEventListener('click', function () {
    if (options.onConfirm) options.onConfirm();
    close();
  });
}

function buildPickupGuideHtml() {
  return '<div class="door-guide-card">' +
    '<strong>取货指引</strong>' +
    '1. 确认无人车已到达指定位置<br/>' +
    '2. 在订单详情查看 4 位开门码<br/>' +
    '3. 输入开门码并点击开门取走外卖<br/>' +
    '4. 点击「关门完成取货」' +
    '</div>';
}

function promptPickupDoorRoomConfirm(order, onConfirm) {
  var room = formatTakeoutDeliveryRoom(order);
  var contentHtml =
    '<p class="door-confirm-tip">请核对收货房间是否与您的订单一致，确认无误后再开门取货。</p>' +
    '<div class="door-confirm-room">' + room + '</div>';
  showPhoneCenterDialog({
    title: '确认收货房间',
    contentHtml: contentHtml,
    confirmText: '确认开门',
    cancelText: '返回修改',
    onConfirm: function () {
      if (typeof onConfirm === 'function') onConfirm();
    },
  });
}

function promptLoadDoorRoomConfirm(order, onConfirm) {
  var room = formatTakeoutDeliveryRoom(order);
  var contentHtml =
    '<p class="door-confirm-tip">请核对送达房间是否与外卖订单一致，确认无误后再开门装货。</p>' +
    '<div class="door-confirm-room">' + room + '</div>';
  showPhoneCenterDialog({
    title: '确认收货房间',
    contentHtml: contentHtml,
    confirmText: '确认开门',
    cancelText: '返回修改',
    onConfirm: function () {
      if (typeof onConfirm === 'function') onConfirm();
    },
  });
}

function bindEarlyPickupButton(orderNo, onSuccess, options) {
  var btn = document.getElementById('btn-early-pickup');
  if (!btn) return;
  btn.onclick = function () {
    promptEarlyPickup(orderNo, onSuccess, options);
  };
}

function orderDetailHref(order) {
  return 'takeout-detail.html?orderNo=' + encodeURIComponent(order.orderNo);
}

function requirePhoneForDoor(redirect) {
  if (typeof Store !== 'undefined' && Store.requirePhone) {
    return Store.requirePhone(redirect || location.pathname.split('/').pop() + location.search);
  }
  return true;
}

function formatDoorCountdown(sec) {
  if (sec <= 0) return '00:00';
  var m = Math.floor(sec / 60);
  var s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
