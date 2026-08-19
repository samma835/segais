/** 外卖场景 · 工具与文案（越凡逻辑） */
var TAKEOUT_RULES = {
  doorAutoCloseSeconds: (typeof MOCK !== 'undefined' && MOCK.doorAutoCloseSeconds) || 60,
};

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

/** 外卖车辆配置完整：模式 + 单价（含 0 元）+ 放置点 + 服务时段 */
function vehicleTakeoutConfigured(communityId, vehicle) {
  if (!vehicle || !vehicleSupportsMode(vehicle, 'takeout')) return false;
  if (vehicle.perDeliveryPrice == null) return false;
  if (!vehicleHasTakeoutPlacement(communityId, vehicle)) return false;
  if (!vehicle.takeoutServiceStart || !vehicle.takeoutServiceEnd) return false;
  return true;
}

function vehicleTakeoutListEligible(communityId, vehicle) {
  return vehicleTakeoutConfigured(communityId, vehicle);
}

function getCommunityTakeoutVehicles(communityId) {
  return (typeof getVehicles === 'function' ? getVehicles(communityId) : [])
    .map(function (base) {
      return typeof Store !== 'undefined' && Store.getVehicleState ? (Store.getVehicleState(base.id) || base) : base;
    })
    .filter(function (v) { return vehicleTakeoutConfigured(communityId, v); });
}

function aggregateTakeoutServiceInfo(communityId) {
  var vehicles = getCommunityTakeoutVehicles(communityId);
  if (!vehicles.length) {
    return { priceText: '—', serviceHoursText: '—', hasService: false };
  }
  var priceText;
  if (typeof getDemoTakeoutPriceFen === 'function') {
    var demoFen = getDemoTakeoutPriceFen();
    priceText = '¥' + (demoFen === 0 ? '0' : formatFenToYuan(demoFen)) + '/次';
  } else {
    var prices = vehicles.map(function (v) { return v.perDeliveryPrice; });
    var minP = Math.min.apply(null, prices);
    var maxP = Math.max.apply(null, prices);
    if (minP === maxP) {
      priceText = '¥' + (minP === 0 ? '0' : formatFenToYuan(minP)) + '/次';
    } else {
      priceText = '¥' + formatFenToYuan(minP) + '起';
    }
  }
  var starts = vehicles.map(function (v) { return v.takeoutServiceStart; }).filter(Boolean);
  var ends = vehicles.map(function (v) { return v.takeoutServiceEnd; }).filter(Boolean);
  var serviceStart = starts.length ? starts.sort()[0] : '09:00';
  var serviceEnd = ends.length ? ends.sort().reverse()[0] : '20:00';
  return {
    priceText: priceText,
    serviceHoursText: serviceStart + '-' + serviceEnd,
    hasService: true,
  };
}

function buildRiderCopyText(cabinetCode) {
  return '对骑手：机器人送，手机尾号：' + cabinetCode;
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

function businessTypeLabel(bt) {
  if (bt === 'takeout') return '外卖';
  if (bt === 'rental') return '租赁';
  return bt || '租赁';
}

function takeoutListStatusLabel(status) {
  if (typeof normalizeTakeoutOrderStatus === 'function') status = normalizeTakeoutOrderStatus(status);
  if (['PENDING_LOAD', 'DELIVERING', 'PENDING_PICKUP'].indexOf(status) >= 0) return '进行中';
  if (status === 'COMPLETED') return '已完成';
  if (status === 'CANCELLED') return '已取消';
  if (status === 'TIMEOUT_CLOSED') return '已关闭';
  if (typeof TAKEOUT_ORDER_STATUS_LABEL !== 'undefined' && TAKEOUT_ORDER_STATUS_LABEL[status]) {
    return TAKEOUT_ORDER_STATUS_LABEL[status];
  }
  return typeof statusLabel === 'function' ? statusLabel(status) : '—';
}

function takeoutSubStatusLabel(status) {
  if (typeof normalizeTakeoutOrderStatus === 'function') status = normalizeTakeoutOrderStatus(status);
  var map = { PENDING_LOAD: '待装货', DELIVERING: '配送中', PENDING_PICKUP: '待取货' };
  return map[status] || '';
}

function verifyCabinetCode(code, expected) {
  return String(code || '').trim() === String(expected || '').trim();
}

function verifyTakeoutOpenCode(order, code) {
  return verifyCabinetCode(code, order.openCode || order.cabinetCode);
}

function buildTakeoutPickupUrl(order) {
  var sn = order && order.vehicleSn ? order.vehicleSn : 'YF001';
  var orderNo = order && order.orderNo ? order.orderNo : '';
  return 'vehicle-pickup.html?sn=' + encodeURIComponent(sn) +
    (orderNo ? '&orderNo=' + encodeURIComponent(orderNo) : '');
}

function buildPickupOpenedPanelHtml(order) {
  var csPhone = getCustomerServicePhone();
  var orderNo = order && order.orderNo ? order.orderNo : '—';
  var amountText = typeof formatTakeoutAmountYuan === 'function' ? formatTakeoutAmountYuan(order) : '0.00';
  return '<div class="door-pickup-opened-panel">' +
    '<div class="door-pickup-pay-row">' +
    '<span class="door-pickup-pay-label">支付状态</span>' +
    '<span class="door-pickup-pay-value">已支付 ¥' + amountText + '</span></div>' +
    '<div class="door-depart-order-row">' +
    '<span class="door-depart-order-label">订单号</span>' +
    '<span class="order-no-copy">' +
    '<span class="order-no-text mono">' + orderNo + '</span>' +
    '<button type="button" class="copy-btn" id="btn-copy-pickup-order" title="复制">' +
    (typeof antIcon === 'function' ? antIcon('copy-outlined', 14) : '复制') +
    '</button></span></div>' +
    '<div class="door-depart-hint">' +
    '<p class="rider-helper-line">机器人门未打开？<a href="#" class="door-text-link" id="link-reopen-pickup">重新开门</a></p>' +
    '<p class="rider-helper-line">取货有问题？请联系客服 <a href="tel:' + csPhone + '" class="door-text-link">' + csPhone + '</a> 处理。</p>' +
    '</div></div>';
}

function bindPickupOpenedPanel(order, onReopen) {
  var copyBtn = document.getElementById('btn-copy-pickup-order');
  if (copyBtn && order && order.orderNo) {
    copyBtn.onclick = function () {
      if (typeof copyTakeoutText === 'function') copyTakeoutText(order.orderNo, '订单号已复制');
    };
  }
  var reopenLink = document.getElementById('link-reopen-pickup');
  if (reopenLink) {
    reopenLink.onclick = function (e) {
      e.preventDefault();
      promptRiderReopenConfirm(onReopen);
    };
  }
}

function buildTakeoutPickupLandingUrl(sn) {
  return 'vehicle-pickup.html?sn=' + encodeURIComponent(sn || 'YF001') + '&pickup=1';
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
  if (order && order.recipientPhone) return order.recipientPhone;
  if (typeof MOCK !== 'undefined' && MOCK.userPhone) return MOCK.userPhone;
  return '';
}

function buildRiderOtpHeaderHtml() {
  return '<div class="yuefan-otp-header" id="door-otp-header">' +
    '<div class="yuefan-otp-title">输入客户<strong class="yuefan-highlight">真实</strong>手机后四位</div>' +
    '<div class="yuefan-otp-sub">虚拟号无效</div>' +
    '<button type="button" class="yuefan-otp-hint-btn" id="btn-otp-hint">查看小票备注或致电顾客获取</button>' +
    '</div>';
}

function buildRiderLoadIntroHtml() {
  return '<div class="door-load-intro-card">' +
    '<div class="door-load-intro-head">' +
    '<div class="door-load-intro-badge">舱门已开</div>' +
    '<p class="door-load-intro-title">请装货后关门发车</p>' +
    '<p class="door-load-intro-sub">机器人将自动配送至顾客房间门口</p>' +
    '</div>' +
    '<div class="door-load-intro-section">' +
    '<div class="door-load-intro-label">装货操作步骤</div>' +
    '<ol class="door-load-intro-steps">' +
    '<li>将外卖放入机器人舱内，摆放稳固</li>' +
    '<li>确认舱内无遗留物品挡门</li>' +
    '<li>点击「关门发车」，开始配送</li>' +
    '</ol></div></div>';
}

function buildDoorOtpInputHtml(label) {
  return '<div class="door-otp-section" id="door-code-section">' +
    (label ? '<label class="door-otp-label">' + label + '</label>' : '') +
    '<div class="door-otp-row" id="door-otp-row">' +
    '<input class="door-otp-box" type="tel" maxlength="1" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" aria-label="第1位" />' +
    '<input class="door-otp-box" type="tel" maxlength="1" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" aria-label="第2位" />' +
    '<input class="door-otp-box" type="tel" maxlength="1" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" aria-label="第3位" />' +
    '<input class="door-otp-box" type="tel" maxlength="1" inputmode="numeric" pattern="[0-9]*" autocomplete="one-time-code" aria-label="第4位" />' +
    '</div></div>';
}

function buildYuefanLoadCarouselHtml() {
  var slides = [
    {
      title: '怎么获取手机号后四位',
      body: '<p><strong>1.</strong> 查看顾客<strong class="yuefan-highlight">小票备注</strong>信息</p>' +
        '<div class="yuefan-receipt-mock">小票<br><span>手机尾号：XXXX</span></div>' +
        '<p style="margin-top:10px"><strong>2.</strong> 美团、饿了么顾客电话均为<strong class="yuefan-link">虚拟号码</strong>，致电顾客获取<strong class="yuefan-link">真实手机尾号</strong></p>',
    },
    {
      title: '我是住户如何取货？',
      body: '<p><strong>1.</strong> 点击「我要取货」开舱取货</p>' +
        '<a href="vehicle-pickup.html" class="yuefan-resident-btn" id="btn-resident-pickup">我要取货 ›</a>',
    },
  ];
  var dots = slides.map(function (_, i) {
    return '<span class="yuefan-carousel-dot' + (i === 0 ? ' active' : '') + '" data-index="' + i + '"></span>';
  }).join('');
  var slideHtml = slides.map(function (s, i) {
    return '<div class="yuefan-carousel-slide' + (i === 0 ? ' active' : '') + '" data-index="' + i + '">' +
      '<div class="yuefan-carousel-title">' + s.title + '</div>' + s.body + '</div>';
  }).join('');
  return '<div class="yuefan-carousel" id="yuefan-carousel">' + slideHtml +
    '<div class="yuefan-carousel-dots">' + dots + '</div></div>';
}

function bindYuefanCarousel(root) {
  if (!root) return;
  var slides = root.querySelectorAll('.yuefan-carousel-slide');
  var dots = root.querySelectorAll('.yuefan-carousel-dot');
  function show(i) {
    slides.forEach(function (el, n) { el.classList.toggle('active', n === i); });
    dots.forEach(function (el, n) { el.classList.toggle('active', n === i); });
  }
  dots.forEach(function (dot) {
    dot.addEventListener('click', function () {
      show(Number(dot.getAttribute('data-index')) || 0);
    });
  });
}

function buildTakeoutGuidePhoneBindMock() {
  return '<div class="tg-phone">' +
    '<div class="tg-phone-notch"></div>' +
    '<div class="tg-phone-screen">' +
    '<div class="tg-mock-title">新增收货地址</div>' +
    '<div class="tg-mock-field"><strong>手机号</strong><br/>183****1454</div>' +
    '<div class="tg-mock-field"><strong>楼栋/单元/房间</strong><br/>3栋1单元1202</div>' +
    '<span class="tg-mock-btn orange">保存</span></div></div>';
}

function buildTakeoutGuidePhoneConfirmMock() {
  return '<div class="tg-phone">' +
    '<div class="tg-phone-notch"></div>' +
    '<div class="tg-phone-screen">' +
    '<div class="tg-mock-dialog">' +
    '<div class="tg-mock-title" style="margin-bottom:4px">① 收货信息确认</div>' +
    '<div class="tg-mock-warn">若地址填写错误，外卖会送错房间哦~</div>' +
    '<div class="tg-mock-row"><span>手机号</span><span class="val">183****1454</span></div>' +
    '<div class="tg-mock-row"><span>收货点</span><span class="val">1202</span></div>' +
    '<div class="tg-mock-actions">' +
    '<span class="tg-mock-btn outline">去修改</span>' +
    '<span class="tg-mock-btn primary">确认</span>' +
    '</div></div></div></div>';
}

function buildTakeoutGuidePhoneCopyMock(codeText) {
  return '<div class="tg-phone">' +
    '<div class="tg-phone-notch"></div>' +
    '<div class="tg-phone-screen">' +
    '<div class="tg-mock-title">我要取外卖</div>' +
    '<div class="tg-mock-code-box tg-highlight-box">' + codeText +
    '<span class="tg-mock-copy">复制</span></div></div></div>';
}

function buildTakeoutGuidePhoneRemarkMock(codeText) {
  return '<div class="tg-phone">' +
    '<div class="tg-phone-notch"></div>' +
    '<div class="tg-phone-screen">' +
    '<div class="tg-mock-title">添加备注</div>' +
    '<div class="tg-mock-remark tg-highlight-box">' + codeText + '</div>' +
    '<div class="tg-arrow">↓</div>' +
    '<div class="tg-mock-submit tg-highlight-box">提交订单</div>' +
    '</div></div>';
}

function buildTakeoutGuidePhoneCheckoutMock() {
  return '<div class="tg-phone">' +
    '<div class="tg-phone-notch"></div>' +
    '<div class="tg-phone-screen">' +
    '<div class="tg-mock-title">确认订单</div>' +
    '<div class="tg-mock-checkout-row tg-highlight-box"><span>备注</span><span style="color:#999">点击填写 ›</span></div>' +
    '<div class="tg-arrow">↘</div>' +
    '</div></div>';
}

function buildTakeoutGuidePhoneHomeMock() {
  return '<div class="tg-phone">' +
    '<div class="tg-phone-notch"></div>' +
    '<div class="tg-phone-screen">' +
    '<div class="tg-mock-title">我要取外卖</div>' +
    '<div class="tg-mock-field" style="text-align:center;padding:12px 6px">绑定地址<br/><span style="color:#1677ff">机器人 3分钟 送外卖上楼</span></div>' +
  '</div></div>';
}

function buildTakeoutUsageGuideVisualHtml() {
  var code = (typeof getUserCabinetCode === 'function' ? getUserCabinetCode() : '') || '1454';
  var codeText = buildRiderCopyText(code);
  return '<div class="takeout-usage-guide-panel" role="dialog" aria-modal="true">' +
    '<div class="takeout-usage-guide-hd">' +
    '<h3>使用指南</h3>' +
    '<button type="button" class="takeout-usage-guide-close" aria-label="关闭">×</button>' +
    '</div>' +
    '<div class="takeout-usage-guide-scroll">' +

    '<section class="takeout-usage-guide-step">' +
    '<div class="takeout-usage-guide-badge">01</div>' +
    '<div class="takeout-usage-guide-card">' +
    '<p class="takeout-usage-guide-title">打开<span class="tg-hl">「我要取外卖」</span>，查看本小区<span class="tg-hl">收费标准</span>与<span class="tg-hl">服务时段</span></p>' +
    '<div class="takeout-usage-guide-phones" style="justify-content:center">' +
    buildTakeoutGuidePhoneHomeMock() +
    '</div>' +
    '<p class="takeout-usage-guide-foot">首次使用请先<span class="tg-hl-red">绑定收货地址</span></p>' +
    '</div></section>' +

    '<section class="takeout-usage-guide-step">' +
    '<div class="takeout-usage-guide-badge">02</div>' +
    '<div class="takeout-usage-guide-card">' +
    '<p class="takeout-usage-guide-title">绑定您的<span class="tg-hl">手机号</span>及<span class="tg-hl">房间号</span>，再确认收货信息</p>' +
    '<div class="takeout-usage-guide-phones">' +
    buildTakeoutGuidePhoneBindMock() +
    buildTakeoutGuidePhoneConfirmMock() +
    '</div>' +
    '<p class="takeout-usage-guide-foot">保存前会弹出<span class="tg-hl-red">收货信息确认</span>，请仔细核对房间号</p>' +
    '</div></section>' +

    '<section class="takeout-usage-guide-step">' +
    '<div class="takeout-usage-guide-badge">03</div>' +
    '<div class="takeout-usage-guide-card">' +
    '<p class="takeout-usage-guide-title">外卖平台<span class="tg-hl">备注配送码</span>：把系统文案复制到外卖平台备注栏，确认并提交订单</p>' +
    '<div class="takeout-usage-guide-phones grid4">' +
    buildTakeoutGuidePhoneCopyMock(codeText) +
    buildTakeoutGuidePhoneCheckoutMock() +
    buildTakeoutGuidePhoneRemarkMock(codeText) +
    '<div class="tg-phone"><div class="tg-phone-notch"></div><div class="tg-phone-screen">' +
    '<div class="tg-mock-title">确认订单</div>' +
    '<div class="tg-mock-checkout-row"><span>备注</span><span style="font-size:7px;color:#1677ff">已填写</span></div>' +
    '<div class="tg-mock-submit tg-highlight-box">提交订单</div></div></div>' +
    '</div>' +
    '<p class="takeout-usage-guide-foot">文案示例：<span class="tg-hl-red">' + codeText + '</span></p>' +
    '</div></section>' +

    '<section class="takeout-usage-guide-step">' +
    '<div class="takeout-usage-guide-badge">04</div>' +
    '<div class="takeout-usage-guide-card">' +
    '<p class="takeout-usage-guide-title">骑手装货发车后，机器人送达<span class="tg-hl">房间门口</span>，到站<span class="tg-hl-orange">扫码支付</span>取货</p>' +
    '<p class="takeout-usage-guide-foot">车辆到站后将收到通知，按提示输入手机号后 4 位完成取货</p>' +
    '</div></section>' +

    '</div>' +
    '<div class="takeout-usage-guide-ft">' +
    '<button type="button" class="takeout-usage-guide-done">我知道了</button>' +
    '</div></div>';
}

function closeTakeoutUsageGuideOverlay() {
  var overlay = document.getElementById('takeout-usage-guide-overlay');
  if (overlay) overlay.remove();
}

function openTakeoutUsageGuideSheet() {
  closeTakeoutUsageGuideOverlay();
  var overlay = document.createElement('div');
  overlay.id = 'takeout-usage-guide-overlay';
  overlay.className = 'takeout-usage-guide-overlay';
  overlay.innerHTML = buildTakeoutUsageGuideVisualHtml();
  if (typeof mountPhoneModalOverlay === 'function') {
    mountPhoneModalOverlay(overlay);
  } else {
    var shell = document.querySelector('.phone-shell');
    (shell || document.body).appendChild(overlay);
  }
  overlay.querySelector('.takeout-usage-guide-close').addEventListener('click', closeTakeoutUsageGuideOverlay);
  overlay.querySelector('.takeout-usage-guide-done').addEventListener('click', closeTakeoutUsageGuideOverlay);
  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) closeTakeoutUsageGuideOverlay();
  });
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
  var overlay = document.createElement('div');
  overlay.className = 'phone-center-overlay';
  var cancelHtml = '';
  if (options.cancelText !== '') {
    cancelHtml =
      '<button type="button" class="btn btn-ghost phone-center-dialog-cancel">' +
      (options.cancelText != null ? options.cancelText : '去修改') +
      '</button>';
  }
  overlay.innerHTML =
    '<div class="phone-center-dialog" role="dialog" aria-modal="true">' +
    '<h3 class="phone-center-dialog-title">' + (options.title || '提示') + '</h3>' +
    '<div class="phone-center-dialog-body">' + (options.contentHtml || '') + '</div>' +
    '<div class="phone-center-dialog-actions">' +
    cancelHtml +
    '<button type="button" class="btn btn-mint phone-center-dialog-confirm">' + (options.confirmText || '确认') + '</button>' +
    '</div></div>';
  if (typeof mountPhoneModalOverlay === 'function') {
    mountPhoneModalOverlay(overlay);
  } else {
    var shell = document.querySelector('.phone-shell');
    (shell || document.body).appendChild(overlay);
  }

  function close() {
    overlay.remove();
  }

  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) close();
  });
  var cancelBtn = overlay.querySelector('.phone-center-dialog-cancel');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', function () {
      if (options.onCancel) options.onCancel();
      close();
    });
  }
  overlay.querySelector('.phone-center-dialog-confirm').addEventListener('click', function () {
    if (options.onConfirm) options.onConfirm();
    close();
  });
}

function promptAddressSaveConfirm(payload, onConfirm) {
  var room = payload.destinationRoom
    ? payload.destinationRoom.buildingName + payload.destinationRoom.unitName + payload.destinationRoom.roomName
    : payload.addressText || '—';
  showPhoneCenterDialog({
    title: '① 收货信息确认',
    contentHtml:
      '<div class="addr-confirm-warn">若地址填写错误，外卖会送错房间哦~</div>' +
      '<div class="addr-confirm-row"><span>手机号</span><strong class="addr-confirm-val">' + payload.recipientPhone + '</strong></div>' +
      '<div class="addr-confirm-row"><span>收货点</span><div><strong class="addr-confirm-val">' + room + '</strong><div class="addr-confirm-sub">（房间号）</div></div></div>',
    confirmText: '确认',
    cancelText: '去修改',
    onConfirm: onConfirm,
  });
}

function getCustomerServicePhone() {
  return (typeof MOCK !== 'undefined' && MOCK.customerServicePhone) || '400-888-6688';
}

function promptRiderAddressConfirm(match, onConfirm) {
  var phone = maskPhone(match.recipientPhone || match.accountPhone);
  var name = match.recipientName || '—';
  showPhoneCenterDialog({
    title: '确认收货信息',
    contentHtml:
      '<p class="door-confirm-tip">请核对送达房间，确认无误后再开门装货。</p>' +
      '<div class="yuefan-addr-pick-confirm">' +
      '<div class="yuefan-addr-pick-name">收货人：' + name + '</div>' +
      '<div class="yuefan-addr-pick-addr">' + (match.addressText || '—') + '</div>' +
      '<div class="yuefan-addr-pick-phone">' + phone + '</div>' +
      '</div>',
    confirmText: '确认开门',
    cancelText: '返回修改',
    onConfirm: onConfirm,
  });
}

function buildRiderAddressPickItemHtml(addr) {
  return '<div class="yuefan-addr-pick-item" data-id="' + addr.id + '">' +
    '<div class="yuefan-addr-pick-name">' + (addr.recipientName || '—') + '</div>' +
    '<div class="yuefan-addr-pick-addr">' + (addr.addressText || '—') + '</div>' +
    '<div class="yuefan-addr-pick-phone">' + maskPhone(addr.recipientPhone) + '</div>' +
    '</div>';
}

function promptRiderAddressPickSheet(matches, onPick) {
  var selectedId = matches.length === 1 ? matches[0].id : '';
  showMobileSheet({
    title: '请选择收货地址',
    contentHtml:
      '<p class="door-confirm-tip door-confirm-tip-center">匹配到多个地址，请选择本次装货对应的收货地址。</p>' +
      '<div class="yuefan-addr-pick-list" id="sheet-addr-pick-list">' +
      matches.map(buildRiderAddressPickItemHtml).join('') +
      '</div>',
    confirmText: '确认开门',
    cancelText: '取消',
    onOpen: function (bodyEl) {
      var items = bodyEl.querySelectorAll('.yuefan-addr-pick-item');
      function selectItem(el) {
        items.forEach(function (x) { x.classList.remove('selected'); });
        el.classList.add('selected');
        selectedId = el.getAttribute('data-id');
      }
      items.forEach(function (el) {
        el.onclick = function () { selectItem(el); };
      });
      if (selectedId) {
        var preset = bodyEl.querySelector('.yuefan-addr-pick-item[data-id="' + selectedId + '"]');
        if (preset) selectItem(preset);
      }
    },
    onConfirm: function () {
      if (!selectedId) {
        if (typeof showTakeoutToast === 'function') showTakeoutToast('请先选择收货地址');
        else alert('请先选择收货地址');
        return false;
      }
      var addr = matches.find(function (a) { return a.id === selectedId; });
      if (addr && typeof onPick === 'function') onPick(addr);
    },
  });
}

function buildDeliveringIntroHtml() {
  return '<div class="door-delivering-intro-card">' +
    '<div class="door-delivering-intro-head">' +
    '<div class="door-delivering-intro-tag">机器人送外卖</div>' +
    '<p class="door-delivering-intro-desc">绑定地址后，将配送码备注给外卖平台；骑手装货发车，机器人自动送至房间门口，到站扫码取货。</p>' +
    '</div>' +
    '<div class="door-delivering-intro-section">' +
    '<div class="door-delivering-intro-label">服务优势</div>' +
    '<ul class="door-load-intro-list">' +
    '<li><span class="door-load-intro-dot"></span>不用下楼，机器人送至房间门口</li>' +
    '<li><span class="door-load-intro-dot"></span>平均 3 分钟送达，省时省力</li>' +
    '<li><span class="door-load-intro-dot"></span>全程无接触，卫生更安心</li>' +
    '<li><span class="door-load-intro-dot"></span>支持多平台外卖，备注配送码即可</li>' +
    '</ul></div>' +
    '<div class="door-delivering-intro-section">' +
    '<div class="door-delivering-intro-label">使用流程</div>' +
    '<div class="flow-steps door-delivering-flow">' +
    '<div class="flow-step"><span class="flow-num">1</span><div class="flow-body">' +
    '<div class="flow-title">绑定地址</div><div class="flow-desc">打开「我要取外卖」，绑定收货地址</div></div></div>' +
    '<div class="flow-step"><span class="flow-num">2</span><div class="flow-body">' +
    '<div class="flow-title">备注配送码</div><div class="flow-desc">将配送码备注给外卖平台骑手</div></div></div>' +
    '<div class="flow-step"><span class="flow-num">3</span><div class="flow-body">' +
    '<div class="flow-title">骑手装货</div><div class="flow-desc">骑手扫码输入手机后四位装货发车</div></div></div>' +
    '<div class="flow-step"><span class="flow-num">4</span><div class="flow-body">' +
    '<div class="flow-title">开门取货</div><div class="flow-desc">到站后扫码输入手机后四位取货</div></div></div>' +
    '</div></div></div>';
}

function buildRiderLoadHelperLinksHtml() {
  var csPhone = getCustomerServicePhone();
  return '<div class="rider-load-helper-links">' +
    '<p class="rider-helper-line">机器人门未打开？<a href="#" class="door-text-link" id="link-reopen-door">重新开门</a></p>' +
    '<p class="rider-helper-line">订单有误？<a href="#" class="door-text-link" id="link-cancel-load">取消配送订单</a></p>' +
    '<p class="rider-cs-line">遇到问题？<a href="tel:' + csPhone + '">联系客服 ' + csPhone + '</a></p>' +
    '</div>';
}

function promptRiderReopenConfirm(onConfirm) {
  showPhoneCenterDialog({
    title: '确认重新开门',
    contentHtml: '<p class="door-confirm-tip">确定再次打开机器人舱门？</p>',
    confirmText: '确认开门',
    cancelText: '暂不操作',
    onConfirm: onConfirm,
  });
}

function promptRiderCancelTaskConfirm(onConfirm) {
  showPhoneCenterDialog({
    title: '确认取消任务',
    contentHtml:
      '<p class="door-confirm-tip">确定取消本次配送任务？</p>' +
      '<p class="door-confirm-tip" style="margin-top:8px">取消后订单将关闭，车辆可继续接单。</p>',
    confirmText: '确认取消',
    cancelText: '暂不取消',
    onConfirm: onConfirm,
  });
}

function buildRiderDeliveryAddressCardHtml(order, options) {
  options = options || {};
  if (!order) return '';
  var name = order.recipientName || '—';
  var addr = formatTakeoutDeliveryRoom(order);
  var phone = typeof maskPhone === 'function'
    ? maskPhone(order.recipientPhone || order.userPhone || '')
    : (order.recipientPhone || order.userPhone || '');
  return '<div class="rider-delivery-address-card">' +
    '<div class="rider-delivery-address-label">' + (options.title || '送达地址') + '</div>' +
    (options.tip
      ? '<p class="rider-delivery-address-tip">' + options.tip + '</p>'
      : '') +
    '<div class="rider-delivery-address-name">收货人：' + name + '</div>' +
    '<div class="rider-delivery-address-room">' + addr + '</div>' +
    (phone ? '<div class="rider-delivery-address-phone">' + phone + '</div>' : '') +
    '</div>';
}

function buildRiderDepartSuccessHtml(order) {
  var csPhone = getCustomerServicePhone();
  var orderNo = order && order.orderNo ? order.orderNo : '—';
  return '<div class="door-page-hero door-depart-success">' +
    '<h2>发车成功</h2>' +
    '<p>订单已进入配送中</p>' +
    buildRiderDeliveryAddressCardHtml(order, {
      tip: '请再次核对送达地址是否正确，如有误请尽快取消任务或联系客服',
    }) +
    '<div class="door-depart-order-row">' +
    '<span class="door-depart-order-label">订单号</span>' +
    '<span class="order-no-copy">' +
    '<span class="order-no-text mono">' + orderNo + '</span>' +
    '<button type="button" class="copy-btn" id="btn-copy-depart-order" title="复制">' +
    (typeof antIcon === 'function' ? antIcon('copy-outlined', 14) : '复制') +
    '</button></span></div>' +
    '<div class="door-depart-hint">' +
    '<p class="rider-helper-line">货物装错了？点击<a href="#" class="door-text-link" id="link-cancel-task">取消任务</a>。</p>' +
    '<p class="rider-helper-line">车辆未启动？请联系客服 <a href="tel:' + csPhone + '" class="door-text-link">' + csPhone + '</a> 处理。</p>' +
    '</div>' +
    '<a href="home.html" class="btn btn-mint" style="margin-top:16px;display:inline-block">返回首页</a></div>';
}

function bindRiderDepartSuccessPage(order, onCancelTask) {
  var copyBtn = document.getElementById('btn-copy-depart-order');
  if (copyBtn && order && order.orderNo) {
    copyBtn.onclick = function () {
      if (typeof copyTakeoutText === 'function') copyTakeoutText(order.orderNo, '订单号已复制');
    };
  }
  var cancelLink = document.getElementById('link-cancel-task');
  if (cancelLink) {
    cancelLink.onclick = function (e) {
      e.preventDefault();
      promptRiderCancelTaskConfirm(onCancelTask);
    };
  }
}

function promptRiderCancelConfirm(onConfirm) {
  var csPhone = getCustomerServicePhone();
  showPhoneCenterDialog({
    title: '确认取消配送',
    contentHtml:
      '<p class="door-confirm-tip">确定取消本次配送订单？取消后订单将关闭，车辆可继续接单。</p>' +
      '<p class="door-confirm-tip" style="margin-top:8px">如遇<strong>门关不上</strong>、<strong>无法配送</strong>等异常，也可联系客服处理。</p>' +
      '<p class="door-confirm-tip" style="margin-top:8px">客服电话：<a href="tel:' + csPhone + '">' + csPhone + '</a></p>',
    confirmText: '确认取消',
    cancelText: '继续装货',
    onConfirm: onConfirm,
  });
}

function buildPickupGuideHtml() {
  var payStep = '0 元则直接确认';
  if (typeof getDemoTakeoutPriceFen === 'function' && getDemoTakeoutPriceFen() > 0) {
    payStep = '1 元时将弹出模拟支付确认';
  }
  return '<div class="door-guide-card">' +
    '<strong>取货指引</strong>' +
    '1. 输入手机号后 4 位<br/>' +
    '2. 确认收货房间<br/>' +
    '3. 支付配送费（' + payStep + '）<br/>' +
    '4. 开门取走外卖并关门完成' +
    '</div>';
}

function promptPickupDoorRoomConfirm(order, onConfirm, options) {
  options = options || {};
  var room = formatTakeoutDeliveryRoom(order);
  var needPay = !!options.needPay;
  var tip = needPay
    ? '请核对收货房间是否与您的订单一致，确认无误后将支付配送费并开门取货。'
    : '请核对收货房间是否与您的订单一致，确认无误后再开门取货。';
  showPhoneCenterDialog({
    title: '确认收货房间',
    contentHtml:
      '<p class="door-confirm-tip">' + tip + '</p>' +
      '<div class="door-confirm-room">' + room + '</div>',
    confirmText: options.confirmText || (needPay ? '确认并继续' : '确认开门'),
    cancelText: '返回修改',
    onConfirm: onConfirm,
  });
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

function formatTakeoutAmountYuan(order) {
  if (!order) return '0.00';
  if (order.amountFen != null) return formatFenToYuan(order.amountFen);
  return Number(order.amount || 0).toFixed(2);
}

function isTakeoutUnpaid(order) {
  return order && order.payStatus !== 'success' && order.status === 'PENDING_PICKUP';
}

function getCommunityIdForVehicleSn(sn) {
  var found = null;
  ['c1', 'c2', 'c3', 'c4', 'c5'].forEach(function (cid) {
    (typeof getVehicles === 'function' ? getVehicles(cid) : []).forEach(function (v) {
      if (v.sn === sn) found = cid;
    });
  });
  if (found) return found;
  if (typeof Store !== 'undefined' && Store.getCommunityId) return Store.getCommunityId();
  return 'c1';
}
