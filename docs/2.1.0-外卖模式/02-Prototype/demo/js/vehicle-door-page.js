function initVehicleDoorPage(scene) {
  if (!Store.requirePhone()) return;
  if (scene === 'load' && typeof Store.ensureTakeoutDemoAddress === 'function') {
    Store.ensureTakeoutDemoAddress();
  }
  var params = new URLSearchParams(location.search);
  var sn = params.get('sn') || 'YF001';
  var demoStatus = params.get('demoStatus');
  var orderNoParam = params.get('orderNo');
  if (orderNoParam && scene === 'pickup') {
    var orderByNo = Store.getOrder(orderNoParam);
    if (orderByNo && orderByNo.status === 'PENDING_PICKUP') {
      renderPickupUI(orderByNo, orderByNo.vehicleSn || sn);
      return;
    }
  }
  if (demoStatus === 'DELIVERING' || demoStatus === 'delivering') {
    Store.ensureScanDemoOrder(sn, 'DELIVERING', { force: true });
  } else if (demoStatus === 'PENDING_LOAD' && params.get('demoLoadOpen') === '1') {
    var demoOrder = Store.ensureScanDemoOrder(sn, 'PENDING_LOAD', { loadDoorOpen: true, force: true });
    if (params.get('demoRole') === 'guest') {
      renderLoadingBusyUI(demoOrder, sn);
      return;
    }
    if (typeof Store.restoreRiderLoadSession === 'function') {
      Store.restoreRiderLoadSession(sn, demoOrder);
    }
    renderYuefanLoadUI(sn, demoOrder, { resumeLoad: true });
    return;
  } else if (scene === 'pickup') {
    Store.ensureScanDemoOrder(sn, 'PENDING_PICKUP');
  }
  var resolved = Store.resolveVehicleScan(sn, params.get('as') === 'owner' ? 'owner' : 'guest', scene);
  if (params.get('demoRole') === 'guest' && resolved.type === 'yuefan_load' && resolved.resumeLoad) {
    resolved = { type: 'loading_busy', sn: sn, order: resolved.order };
  }
  if (resolved.type === 'detail') {
    location.href = 'takeout-detail.html?orderNo=' + encodeURIComponent(resolved.order.orderNo);
    return;
  }
  if (resolved.type === 'delivering') {
    renderDeliveringUI(resolved.order, sn);
    return;
  }
  if (resolved.type === 'loading_busy') {
    renderLoadingBusyUI(resolved.order, sn);
    return;
  }
  if (resolved.type === 'pickup') {
    renderPickupUI(resolved.order, sn);
    return;
  }
  if (resolved.type === 'yuefan_load' && scene === 'load') {
    renderYuefanLoadUI(sn, resolved.order, { resumeLoad: resolved.resumeLoad });
    return;
  }
  if (scene === 'load') {
    renderYuefanLoadUI(sn);
    return;
  }
  document.getElementById('door-root').innerHTML = '<div class="door-page-hero"><h2>暂无操作</h2></div>';
}

function renderDeliveringUI(order, sn) {
  document.getElementById('door-root').innerHTML =
    '<div class="nav-bar fresh door-delivering-nav"><a class="nav-back" href="home.html?seed=1">' + antIcon('left-outlined', 20) + '</a><span class="nav-title">配送中</span></div>' +
    '<div class="door-page-hero door-delivering-hero">' +
    '<h2>无人车配送中</h2>' +
    '<p>订单 ' + order.orderNo + ' 正在配送</p>' +
    '</div>' +
    '<div class="door-delivering-intro-wrap">' +
    (typeof buildDeliveringIntroHtml === 'function' ? buildDeliveringIntroHtml() : '') +
    '<div class="door-delivering-actions">' +
    '<a href="takeout-home.html" class="btn btn-mint btn-block">用机器人取外卖</a>' +
    '</div></div>';
}

function renderLoadingBusyUI(order, sn) {
  document.getElementById('door-root').innerHTML =
    '<div class="nav-bar fresh door-delivering-nav"><span class="nav-title">装货中</span></div>' +
    '<div class="door-page-hero door-delivering-hero">' +
    '<h2>无人车装货中</h2>' +
    '<p>当前车辆正在为订单 ' + (order && order.orderNo ? order.orderNo : '—') + ' 装货</p>' +
    '</div>' +
    '<div class="door-delivering-intro-wrap">' +
    (typeof buildDeliveringIntroHtml === 'function' ? buildDeliveringIntroHtml() : '') +
    '<div class="door-delivering-actions">' +
    '<a href="takeout-home.html" class="btn btn-mint btn-block">用机器人取外卖</a>' +
    '</div></div>';
}

function renderYuefanLoadUI(sn, existingOrder, options) {
  options = options || {};
  var communityId = getCommunityIdForVehicleSn(sn);
  var csPhone = typeof getCustomerServicePhone === 'function' ? getCustomerServicePhone() : '400-888-6688';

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
    '<div id="door-load-address" style="display:none"></div>' +
    '<div id="door-actions" style="margin-top:12px"></div>' +
    '<div id="door-load-cancel" style="display:none"></div>' +
    '<div id="door-load-intro" class="door-load-intro-wrap" style="display:none"></div>' +
    buildYuefanLoadCarouselHtml() +
    '<p class="door-user-link-wrap door-user-link-bottom" id="door-user-link-bottom"><a href="takeout-home.html" class="door-user-link">我是用户</a></p>' +
    '</div>';

  var otpRow = document.getElementById('door-otp-row');
  var otpCtrl = otpRow ? bindDoorOtpInput(otpRow) : null;
  var pendingOrder = existingOrder || null;
  var carousel = document.getElementById('yuefan-carousel');
  if (carousel) bindYuefanCarousel(carousel);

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
    function afterMatch(addr) {
      try {
        pendingOrder = Store.createTakeoutOrderOnCodeMatch(sn, addr, code);
      } catch (e) {
        alert((e && e.message) ? e.message : '创建订单失败');
        return;
      }
      proceedRiderOpen(sn, addr, code, pendingOrder.orderNo);
    }
    if (matches.length === 1) {
      promptRiderAddressConfirm(matches[0], function () { afterMatch(matches[0]); });
      return;
    }
    promptRiderAddressPickSheet(matches, function (addr) { afterMatch(addr); });
  };

  var existingSession = typeof getRiderLoadSession === 'function' ? getRiderLoadSession() : null;
  if (options.resumeLoad && existingOrder) {
    if (typeof Store.restoreRiderLoadSession === 'function') {
      Store.restoreRiderLoadSession(sn, existingOrder);
    }
    showRiderDoorOpenedUI(sn, existingOrder);
    return;
  }
  if (existingSession && existingSession.sn === sn) {
    pendingOrder = existingSession.orderNo ? Store.getOrder(existingSession.orderNo) : pendingOrder;
    showRiderDoorOpenedUI(sn, pendingOrder);
  }
}

function proceedRiderOpen(sn, address, code, orderNo) {
  var res = Store.openRiderLoadDoor(sn, address, code, orderNo);
  if (!res.ok) {
    alert(res.message || '开门失败');
    return;
  }
  showRiderDoorOpenedUI(sn, res.order || (orderNo ? Store.getOrder(orderNo) : null));
}

function showRiderDoorOpenedUI(sn, order) {
  var otpEntry = document.getElementById('door-otp-entry');
  if (otpEntry) otpEntry.style.display = 'none';
  var carousel = document.getElementById('yuefan-carousel');
  if (carousel) carousel.style.display = 'none';
  var userLink = document.getElementById('door-user-link-bottom');
  if (userLink) userLink.style.display = 'none';
  var introWrap = document.getElementById('door-load-intro');
  if (introWrap) {
    introWrap.style.display = 'block';
    introWrap.innerHTML = typeof buildRiderLoadIntroHtml === 'function' ? buildRiderLoadIntroHtml() : '';
  }
  var addressWrap = document.getElementById('door-load-address');
  if (addressWrap && order) {
    addressWrap.style.display = 'block';
    addressWrap.innerHTML = typeof buildRiderDeliveryAddressCardHtml === 'function'
      ? buildRiderDeliveryAddressCardHtml(order, {
        tip: '请核对送达地址是否与外卖小票一致',
      })
      : '';
  }
  var cancelWrap = document.getElementById('door-load-cancel');
  if (cancelWrap && order && order.orderNo) {
    cancelWrap.style.display = 'block';
    cancelWrap.innerHTML = typeof buildRiderLoadHelperLinksHtml === 'function'
      ? buildRiderLoadHelperLinksHtml() : '';
    var reopenLink = document.getElementById('link-reopen-door');
    if (reopenLink) {
      reopenLink.onclick = function (e) {
        e.preventDefault();
        promptRiderReopenConfirm(function () {
          var res = Store.reopenRiderLoadDoor(sn);
          if (!res.ok) {
            alert(res.message || '重新开门失败');
            return;
          }
          if (typeof showTakeoutToast === 'function') showTakeoutToast('已重新发送开门指令');
          else alert('已重新发送开门指令');
        });
      };
    }
    var cancelLink = document.getElementById('link-cancel-load');
    if (cancelLink) {
      cancelLink.onclick = function (e) {
        e.preventDefault();
        promptRiderCancelConfirm(function () {
          var res = Store.cancelTakeoutOrder(order.orderNo, 'rider');
          if (!res.ok) { alert(res.message || '取消失败'); return; }
          if (typeof setRiderLoadSession === 'function') setRiderLoadSession(null);
          document.getElementById('door-root').innerHTML =
            '<div class="door-page-hero"><h2>订单已取消</h2><p>车辆已释放，可继续接单</p>' +
            '<a href="vehicle-load.html?sn=' + encodeURIComponent(sn) + '" class="btn btn-mint" style="margin-top:16px;display:inline-block">重新装货</a></div>';
        });
      };
    }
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
    finishRiderClose(sn, auto, order, function () {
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

function finishRiderClose(sn, auto, order, onDone) {
  var res = Store.closeRiderLoadDoor(sn, auto);
  if (!res.ok) {
    if (typeof showTakeoutToast === 'function') showTakeoutToast(res.message || '操作失败');
    else alert(res.message || '操作失败');
    if (typeof onDone === 'function') onDone();
    return;
  }
  document.getElementById('door-root').innerHTML =
    typeof buildRiderDepartSuccessHtml === 'function'
      ? buildRiderDepartSuccessHtml(res.order)
      : '<div class="door-page-hero"><h2>发车成功</h2></div>';
  if (typeof bindRiderDepartSuccessPage === 'function') {
    bindRiderDepartSuccessPage(res.order);
  }
}

function renderPickupUI(order, sn) {
  if (order.doorOpenAt && order.status === 'PENDING_PICKUP') {
    renderPickupOpenedShell(order, sn);
    return;
  }
  var root = document.getElementById('door-root');
  var amountText = formatTakeoutAmountYuan(order);
  var unpaid = isTakeoutUnpaid(order);
  var actionLabel = unpaid
    ? (order.amountFen === 0 ? '验证并确认' : '验证并支付 ¥' + amountText)
    : '验证并开门';
  if (unpaid && order.payStatus === 'paying') {
    actionLabel = '支付处理中…';
  } else if (unpaid && order.payStatus === 'failed' && order.amountFen > 0) {
    actionLabel = '重新支付 ¥' + amountText;
  }
  root.innerHTML =
    '<div class="nav-bar fresh"><a class="nav-back" href="takeout-detail.html?orderNo=' + encodeURIComponent(order.orderNo) + '">' + antIcon('left-outlined', 20) + '</a><span class="nav-title">开门取货</span></div>' +
    '<div class="section door-load-top">' +
    '<div id="door-pickup-entry">' +
    buildDoorOtpInputHtml('请输入手机号后 4 位') +
    '<div class="door-pickup-fee">配送费：<strong>¥' + amountText + '</strong></div>' +
    '<button class="btn btn-mint btn-block" id="btn-pickup-verify" style="margin-top:16px">' + actionLabel + '</button>' +
    '</div>' +
    '<div id="door-countdown-bar" class="door-countdown-bar" style="display:none"></div>' +
    '<div id="door-pickup-opened-panel" style="display:none"></div>' +
    '<div id="door-actions" style="margin-top:12px"></div>' +
    buildPickupGuideHtml() +
    '</div>';

  var otpRow = document.getElementById('door-otp-row');
  var otpCtrl = otpRow ? bindDoorOtpInput(otpRow) : null;

  function showDoorPageTip(msg) {
    if (typeof showTakeoutToast === 'function') showTakeoutToast(msg);
    else if (typeof showPhoneCenterDialog === 'function') {
      showPhoneCenterDialog({
        title: '提示',
        contentHtml: '<p class="door-confirm-tip">' + msg + '</p>',
        confirmText: '知道了',
        cancelText: '',
      });
    }
  }

  document.getElementById('btn-pickup-verify').onclick = function () {
    var btn = document.getElementById('btn-pickup-verify');
    if (btn && btn.disabled) return;
    var code = otpCtrl ? otpCtrl.getValue() : '';
    if (code.length !== 4) {
      showDoorPageTip('请输入 4 位手机后四位');
      return;
    }
    if (!verifyTakeoutOpenCode(order, code)) {
      showDoorPageTip('手机号后四位不正确');
      return;
    }
    if (order.payStatus === 'paying') {
      showDoorPageTip('支付处理中，请稍候');
      return;
    }
    function proceedOpen(targetOrder) {
      var openRes = Store.openTakeoutDoor(targetOrder.orderNo, 'pickup', { verifyCode: true, code: code });
      if (!openRes.ok) {
        showDoorPageTip(openRes.message || '开门失败');
        return;
      }
      renderPickupOpenedShell(Store.getOrder(targetOrder.orderNo), sn);
    }
    function proceedPayThenOpen() {
      if (typeof runTakeoutPickupPayFlow === 'function') {
        runTakeoutPickupPayFlow(order, function (paidOrder) {
          order = paidOrder;
          proceedOpen(paidOrder);
        }, function (msg) {
          if (msg && msg !== '已取消支付') showDoorPageTip(msg);
          if (order.payStatus === 'failed' || order.payStatus === 'unpaid') {
            renderPickupUI(Store.getOrder(order.orderNo) || order, sn);
          }
        });
        return;
      }
      var payRes = Store.payTakeoutOrderAtPickup(order.orderNo);
      if (!payRes.ok) {
        showDoorPageTip(payRes.message || '支付失败');
        return;
      }
      order = payRes.order;
      proceedOpen(order);
    }
    var unpaid = isTakeoutUnpaid(order);
    promptPickupDoorRoomConfirm(order, function () {
      if (!unpaid) {
        proceedOpen(order);
        return;
      }
      proceedPayThenOpen();
    }, { needPay: unpaid });
  };
}

function renderPickupOpenedShell(order, sn) {
  var root = document.getElementById('door-root');
  root.innerHTML =
    '<div class="nav-bar fresh"><span class="nav-title">开门取货</span></div>' +
    '<div class="section door-load-top">' +
    '<div id="door-countdown-bar" class="door-countdown-bar"></div>' +
    (typeof buildPickupOpenedPanelHtml === 'function' ? buildPickupOpenedPanelHtml(order) : '') +
    '<div id="door-actions" style="margin-top:12px"></div>' +
    '</div>';
  showPickupOpenedUI(order, sn);
}

function showPickupOpenedUI(order, sn) {
  var actionsEl = document.getElementById('door-actions');
  if (actionsEl) {
    actionsEl.innerHTML = '<button class="btn btn-mint btn-block" id="btn-close-door">关门完成取货</button>';
  }
  if (typeof bindPickupOpenedPanel === 'function') {
    bindPickupOpenedPanel(order, function () {
      var res = Store.reopenPickupDoor(order.orderNo);
      if (!res.ok) {
        alert(res.message || '重新开门失败');
        return;
      }
      if (typeof showTakeoutToast === 'function') showTakeoutToast('已重新发送开门指令');
      else alert('已重新发送开门指令');
    });
  }
  var sec = TAKEOUT_RULES.doorAutoCloseSeconds;
  var remain = sec;
  var bar = document.getElementById('door-countdown-bar');
  if (bar) {
    bar.style.display = 'block';
    bar.textContent = remain + ' 秒后自动关门完成取货';
  }
  var t = setInterval(function () {
    remain -= 1;
    if (bar) bar.textContent = remain + ' 秒后自动关门完成取货';
    if (remain <= 0) {
      clearInterval(t);
      finishClose(order.orderNo, 'pickup', true);
    }
  }, 1000);
  var closeBtn = document.getElementById('btn-close-door');
  if (closeBtn) {
    closeBtn.onclick = function () {
      clearInterval(t);
      finishClose(order.orderNo, 'pickup', false);
    };
  }
}

function finishClose(orderNo, scene, auto) {
  Store.closeTakeoutDoor(orderNo, scene, auto);
  document.getElementById('door-root').innerHTML =
    '<div class="door-page-hero"><h2>取货完成</h2><p>感谢使用机器人外卖</p>' +
    '<a href="home.html" class="btn btn-mint" style="margin-top:16px;display:inline-block">返回首页</a></div>';
}
