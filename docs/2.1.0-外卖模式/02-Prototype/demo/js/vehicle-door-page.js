function initVehicleDoorPage(scene) {
  if (!Store.requirePhone()) return;
  if (scene === 'load' && typeof Store.ensureTakeoutDemoAddress === 'function') {
    Store.ensureTakeoutDemoAddress();
  }
  var params = new URLSearchParams(location.search);
  var sn = params.get('sn') || 'YF001';
  var demoStatus = params.get('demoStatus');
  var forcePickup = params.get('pickup') === '1';
  if (demoStatus === 'delivering') {
    Store.ensureScanDemoOrder(sn, 'delivering');
  } else if (scene === 'pickup' && !forcePickup) {
    Store.ensureScanDemoOrder(sn, 'pending_pickup');
  }
  var resolved = Store.resolveVehicleScan(sn, params.get('as') === 'owner' ? 'owner' : 'guest', scene);
  if (resolved.type === 'detail') {
    location.href = 'takeout-detail.html?orderNo=' + encodeURIComponent(resolved.order.orderNo);
    return;
  }
  if (resolved.type === 'delivering' && forcePickup) {
    renderPickupUI(resolved.order, sn);
    return;
  }
  if (resolved.type === 'delivering') {
    renderDeliveringUI(resolved.order, sn);
    return;
  }
  if (resolved.type === 'pickup') {
    renderPickupUI(resolved.order, sn);
    return;
  }
  if (resolved.type === 'yuefan_load' && scene === 'load') {
    renderYuefanLoadUI(sn);
    return;
  }
  if (scene === 'load') {
    renderYuefanLoadUI(sn);
    return;
  }
  document.getElementById('door-root').innerHTML = '<div class="door-page-hero"><h2>暂无操作</h2></div>';
}

function renderDeliveringUI(order, sn) {
  var pickupUrl = typeof buildTakeoutPickupLandingUrl === 'function'
    ? buildTakeoutPickupLandingUrl(sn || order.vehicleSn)
    : ('vehicle-pickup.html?sn=' + encodeURIComponent(sn || order.vehicleSn || 'YF001') + '&pickup=1');
  document.getElementById('door-root').innerHTML =
    '<div class="nav-bar fresh door-delivering-nav"><a class="nav-back" href="home.html?seed=1">' + antIcon('left-outlined', 20) + '</a><span class="nav-title">配送中</span></div>' +
    '<div class="door-page-hero">' +
    '<h2>无人车配送中</h2>' +
    '<p>订单 ' + order.orderNo + ' 正在配送</p>' +
    '</div>' +
    '<div style="padding:0 16px 24px">' +
    '<a href="' + pickupUrl + '" class="btn btn-ghost btn-block">提前取出</a>' +
    '</div>';
}

function renderYuefanLoadUI(sn) {
  var communityId = getCommunityIdForVehicleSn(sn);

  var root = document.getElementById('door-root');
  root.innerHTML =
    '<div class="nav-bar fresh"><span class="nav-title">外卖上楼</span></div>' +
    '<div class="section door-load-top">' +
    '<div id="door-otp-entry">' +
    buildRiderOtpHeaderHtml() +
    buildDoorOtpInputHtml('') +
    '<button class="btn btn-mint btn-block" id="btn-open-door" style="margin-top:16px">开门</button>' +
    '</div>' +
    '<div id="door-countdown-bar" class="door-countdown-bar" style="display:none"></div>' +
    '<div id="door-actions" style="margin-top:12px"></div>' +
    '<div id="door-load-intro" class="door-load-intro-wrap" style="display:none"></div>' +
    buildYuefanLoadCarouselHtml() +
    '</div>';

  var otpRow = document.getElementById('door-otp-row');
  var otpCtrl = otpRow ? bindDoorOtpInput(otpRow) : null;
  var selectedAddress = null;
  var carousel = document.getElementById('yuefan-carousel');
  if (carousel) bindYuefanCarousel(carousel);

  var residentBtn = document.getElementById('btn-resident-pickup');
  if (residentBtn) residentBtn.href = 'vehicle-pickup.html?sn=' + encodeURIComponent(sn);

  document.getElementById('btn-open-door').onclick = function () {
    var code = otpCtrl ? otpCtrl.getValue() : '';
    if (code.length !== 4) {
      alert('请输入 4 位手机后四位');
      return;
    }
    var matches = TakeoutAddressStore.lookupByCabinetCode(communityId, code);
    if (!matches.length) {
      alert('未找到匹配的收货地址，请查看下方指引或联系顾客');
      return;
    }
    if (matches.length === 1) {
      selectedAddress = matches[0];
      promptRiderAddressConfirm(selectedAddress, function () { proceedRiderOpen(sn, selectedAddress, code); });
      return;
    }
    promptRiderAddressPickSheet(matches, function (addr) {
      selectedAddress = addr;
      proceedRiderOpen(sn, addr, code);
    });
  };

  var existingSession = typeof getRiderLoadSession === 'function' ? getRiderLoadSession() : null;
  if (existingSession && existingSession.sn === sn) {
    showRiderDoorOpenedUI(sn);
  }
}

function proceedRiderOpen(sn, address, code) {
  var res = Store.openRiderLoadDoor(sn, address, code);
  if (!res.ok) {
    alert(res.message || '开门失败');
    return;
  }
  showRiderDoorOpenedUI(sn);
}

function showRiderDoorOpenedUI(sn) {
  var otpEntry = document.getElementById('door-otp-entry');
  if (otpEntry) otpEntry.style.display = 'none';
  var carousel = document.getElementById('yuefan-carousel');
  if (carousel) carousel.style.display = 'none';
  var introWrap = document.getElementById('door-load-intro');
  if (introWrap) {
    introWrap.style.display = 'block';
    introWrap.innerHTML = typeof buildRiderLoadIntroHtml === 'function' ? buildRiderLoadIntroHtml() : '';
  }
  var actionsEl = document.getElementById('door-actions');
  if (!actionsEl) return;
  actionsEl.innerHTML = '<button type="button" class="btn btn-mint btn-block" id="btn-close-door">关门发车</button>';
  var sec = TAKEOUT_RULES.doorAutoCloseSeconds;
  var remain = sec;
  var bar = document.getElementById('door-countdown-bar');
  if (!bar) return;
  bar.style.display = 'block';
  bar.textContent = remain + ' 秒后自动关门发车';
  var closeBtn = document.getElementById('btn-close-door');
  if (!closeBtn) return;
  var closing = false;
  function triggerClose(auto) {
    if (closing) return;
    closing = true;
    closeBtn.disabled = true;
    clearInterval(t);
    finishRiderClose(sn, auto, function () {
      closing = false;
      closeBtn.disabled = false;
    });
  }
  var t = setInterval(function () {
    remain -= 1;
    bar.textContent = remain + ' 秒后自动关门发车';
    if (remain <= 0) triggerClose(true);
  }, 1000);
  closeBtn.onclick = function () { triggerClose(false); };
}

function finishRiderClose(sn, auto, onDone) {
  var res = Store.closeRiderLoadDoor(sn, auto);
  if (!res.ok) {
    if (typeof showTakeoutToast === 'function') showTakeoutToast(res.message || '操作失败');
    else alert(res.message || '操作失败');
    if (typeof onDone === 'function') onDone();
    return;
  }
  document.getElementById('door-root').innerHTML =
    '<div class="door-page-hero"><h2>发车成功</h2><p>订单已创建，进入配送中</p>' +
    '<p class="mono" style="font-size:12px;margin-top:8px">' + res.order.orderNo + '</p>' +
    '<a href="home.html" class="btn btn-mint" style="margin-top:16px;display:inline-block">返回首页</a></div>';
}

function renderPickupUI(order, sn) {
  var root = document.getElementById('door-root');
  var unpaid = isTakeoutUnpaid(order);
  var showDeliveringHint = order.status === 'delivering' && !order.earlyPickup && !order.doorOpenAt;
  root.innerHTML =
    '<div class="nav-bar fresh"><span class="nav-title">开门取货</span></div>' +
    '<div class="section door-load-top">' +
    (showDeliveringHint ? '<p class="takeout-load-hint" id="pickup-delivering-hint">车辆配送中，输入手机号后 4 位可提前取货</p>' : '') +
    buildDoorOtpInputHtml('请输入手机号后 4 位') +
    (unpaid ? '<div class="card" style="margin:12px 0"><div class="fee-row"><span>待支付</span><span>¥' + formatTakeoutAmountYuan(order) + '</span></div></div>' : '') +
    '<button class="btn btn-mint btn-block" id="btn-pickup-action">' + (unpaid ? '支付并开门' : '开门取货') + '</button>' +
    '<div id="door-countdown-bar" class="door-countdown-bar" style="display:none"></div>' +
    '<div id="door-actions" style="margin-top:12px"></div>' +
    buildPickupGuideHtml() +
    '</div>';

  var otpRow = document.getElementById('door-otp-row');
  var otpCtrl = otpRow ? bindDoorOtpInput(otpRow) : null;
  var doorOpened = false;

  document.getElementById('btn-pickup-action').onclick = function () {
    var code = otpCtrl ? otpCtrl.getValue() : '';
    if (!verifyTakeoutOpenCode(order, code)) {
      alert('手机号后四位不正确');
      return;
    }
    if (order.status === 'delivering') {
      var earlyRes = Store.requestTakeoutEarlyPickup(order.orderNo, code);
      if (!earlyRes.ok) {
        alert(earlyRes.message || '提前取出失败');
        return;
      }
      order = earlyRes.order;
      unpaid = isTakeoutUnpaid(order);
      var hintEl = document.getElementById('pickup-delivering-hint');
      if (hintEl) hintEl.remove();
    }
    if (unpaid && !doorOpened) {
      var payRes = Store.payTakeoutOrderAtPickup(order.orderNo);
      if (!payRes.ok) {
        alert(payRes.message || '支付失败');
        return;
      }
      order = payRes.order;
    }
    if (doorOpened) return;
    promptPickupDoorRoomConfirm(order, function () {
      var openRes = Store.openTakeoutDoor(order.orderNo, 'pickup', { verifyCode: true, code: code });
      if (!openRes.ok) {
        alert(openRes.message || '开门失败');
        return;
      }
      doorOpened = true;
      showPickupOpenedUI(order);
    });
  };
}

function showPickupOpenedUI(order) {
  var codeSection = document.getElementById('door-code-section');
  if (codeSection) codeSection.style.display = 'none';
  var actionBtn = document.getElementById('btn-pickup-action');
  if (actionBtn) actionBtn.style.display = 'none';
  document.getElementById('door-actions').innerHTML = '<button class="btn btn-mint btn-block" id="btn-close-door">关门完成取货</button>';
  var sec = TAKEOUT_RULES.doorAutoCloseSeconds;
  var remain = sec;
  var bar = document.getElementById('door-countdown-bar');
  bar.style.display = 'block';
  bar.textContent = remain + ' 秒后自动关门完成取货';
  var t = setInterval(function () {
    remain -= 1;
    bar.textContent = remain + ' 秒后自动关门完成取货';
    if (remain <= 0) { clearInterval(t); finishClose(order.orderNo, 'pickup', true); }
  }, 1000);
  document.getElementById('btn-close-door').onclick = function () {
    clearInterval(t);
    finishClose(order.orderNo, 'pickup', false);
  };
}

function finishClose(orderNo, scene, auto) {
  Store.closeTakeoutDoor(orderNo, scene, auto);
  document.getElementById('door-root').innerHTML =
    '<div class="door-page-hero"><h2>取货完成</h2><p>感谢使用机器人外卖</p>' +
    '<a href="home.html" class="btn btn-mint" style="margin-top:16px;display:inline-block">返回首页</a></div>';
}
