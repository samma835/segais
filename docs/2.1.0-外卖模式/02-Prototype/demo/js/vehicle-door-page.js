function initVehicleDoorPage(scene) {
  if (!Store.requirePhone()) return;
  var params = new URLSearchParams(location.search);
  var sn = params.get('sn') || 'YF001';
  var demoStatus = params.get('demoStatus');
  if (demoStatus === 'delivering') {
    Store.upsertOrder(getDeliveringDemoOrder(sn));
  } else {
    Store.ensureScanDemoOrder(sn, scene === 'pickup' ? 'pending_pickup' : 'pending_load');
  }
  var resolved = Store.resolveVehicleScan(sn, params.get('as') === 'owner' ? 'owner' : 'guest');
  if (resolved.type === 'detail') {
    location.href = 'takeout-detail.html?orderNo=' + encodeURIComponent(resolved.order.orderNo);
    return;
  }
  if (resolved.type === 'delivering') {
    renderDeliveringUI(resolved.order);
    return;
  }
  if (resolved.type === 'none') {
    document.getElementById('door-root').innerHTML = '<div class="door-page-hero"><h2>暂无操作</h2><p>' + resolved.message + '</p></div>';
    return;
  }
  if ((scene === 'load' && resolved.type !== 'load') || (scene === 'pickup' && resolved.type !== 'pickup')) {
    document.getElementById('door-root').innerHTML = '<div class="door-page-hero"><h2>状态不匹配</h2><p>当前订单状态不支持此操作</p></div>';
    return;
  }
  renderDoorUI(resolved.order, scene);
}

function getDeliveringDemoOrder(sn) {
  return {
    businessType: 'takeout',
    orderNo: sn === 'YF001' ? 'TO20260806002' : ('TO-DEMO-' + sn + '-DLV'),
    communityId: 'c1',
    vehicleId: 'v6',
    vehicleSn: sn,
    vehicleName: '越凡-YF001',
    placementPoint: { displayName: '阳光花园 南门外卖放置点' },
    destinationRoom: { buildingName: '3栋', unitName: '1单元', roomName: '1202' },
    addressText: '阳光花园 3栋1单元1202',
    userPhone: typeof MOCK !== 'undefined' ? MOCK.userPhone : '',
    amount: 5,
    amountFen: 500,
    status: 'delivering',
    openCode: '8821',
    createdAt: new Date(Date.now() - 900000).toISOString(),
    paidAt: new Date(Date.now() - 800000).toISOString(),
    departedAt: new Date(Date.now() - 300000).toISOString(),
    payNo: '42000019062024129999000001',
    payStatus: 'success',
    updatedAt: new Date().toISOString(),
  };
}

function renderDeliveringUI(order) {
  document.getElementById('door-root').innerHTML =
    '<div class="nav-bar fresh door-delivering-nav"><a class="nav-back" href="home.html?seed=1">' + antIcon('left-outlined', 20) + '</a><span class="nav-title">配送中</span></div>' +
    '<div class="door-page-hero">' +
    '<div class="status-hero-icon" style="margin:0 auto 12px;width:56px;height:56px;border-radius:50%;background:var(--mint-light);display:flex;align-items:center;justify-content:center;color:#1a8f72">' +
    antIcon('car-outlined', 32) + '</div>' +
    '<h2>无人车配送中</h2>' +
    '<p>如需下单请返回首页</p>' +
    '<a href="home.html?seed=1" class="btn btn-mint" style="margin-top:16px;display:inline-block">返回首页</a></div>' +
    '<div class="section">' +
    '<div class="card takeout-biz-intro">' +
    '<div style="font-size:12px;color:var(--sub);margin-bottom:8px">无人车送外卖</div>' +
    '<p style="font-size:13px;line-height:1.7;color:#333;margin:0 0 10px">在小程序下单并支付后，外卖员将餐食装入无人车；车辆自动配送至指定房间门口，扫码或订单内开门取货。</p>' +
    '<div class="flow-steps" style="padding:0">' +
    '<div class="flow-step"><span class="flow-num">1</span><div class="flow-body"><div class="flow-title">下单支付</div><div class="flow-desc">选择房间并支付配送费</div></div></div>' +
    '<div class="flow-step"><span class="flow-num">2</span><div class="flow-body"><div class="flow-title">骑手装货</div><div class="flow-desc">输入开门码装货并关门发车</div></div></div>' +
    '<div class="flow-step"><span class="flow-num">3</span><div class="flow-body"><div class="flow-title">无人车配送</div><div class="flow-desc">车辆沿规划路线送至房间</div></div></div>' +
    '<div class="flow-step"><span class="flow-num">4</span><div class="flow-body"><div class="flow-title">开门取货</div><div class="flow-desc">到站后开门取走外卖</div></div></div>' +
    '</div></div>' +
    '</div>';
}

function renderDoorUI(order, scene) {
  var root = document.getElementById('door-root');
  var isLoad = scene === 'load';
  var title = isLoad ? '装货开门' : '取货开门';
  var guide = isLoad ? buildLoadCodeGuideHtml(order) : buildPickupGuideHtml();

  var vehicleCard =
    '<div class="card door-vehicle-card">' +
    '<div class="fee-row"><span>车辆</span><span>' + order.vehicleName + '</span></div>' +
    '<div class="fee-row"><span>订单号</span><span class="mono" style="font-size:12px">' + order.orderNo + '</span></div>' +
    '</div>';

  var actionBlock =
    '<button class="btn btn-mint btn-block" id="btn-open-door">开门</button>' +
    '<div id="door-countdown-bar" class="door-countdown-bar" style="display:none"></div>' +
    '<div id="door-actions" style="margin-top:12px"></div>';

  root.innerHTML =
    '<div class="nav-bar fresh"><span class="nav-title">' + title + '</span></div>' +
    '<div class="section door-load-top">' +
    buildDoorOtpInputHtml() +
    actionBlock +
    vehicleCard +
    '</div>' +
    guide;

  var otpRow = document.getElementById('door-otp-row');
  var otpCtrl = otpRow ? bindDoorOtpInput(otpRow) : null;

  document.getElementById('btn-open-door').onclick = function () {
    var code = otpCtrl ? otpCtrl.getValue() : '';
    if (!verifyTakeoutOpenCode(order, code)) {
      alert('开门码不正确');
      return;
    }
    function proceedOpenDoor() {
      var res = Store.openTakeoutDoor(order.orderNo, scene, { verifyCode: true, code: code });
      if (!res.ok) {
        alert(res.message || '开门失败');
        return;
      }
      showDoorOpenedUI(order, scene);
    }
    if (isLoad) {
      promptLoadDoorRoomConfirm(order, proceedOpenDoor);
      return;
    }
    promptPickupDoorRoomConfirm(order, proceedOpenDoor);
  };
}

function showDoorOpenedUI(order, scene) {
  var isLoad = scene === 'load';
  var codeSection = document.getElementById('door-code-section');
  if (codeSection) codeSection.style.display = 'none';
  var openBtn = document.getElementById('btn-open-door');
  if (openBtn) openBtn.style.display = 'none';
  var closeLabel = isLoad ? '关门发车' : '关门完成取货';
  document.getElementById('door-actions').innerHTML = '<button class="btn btn-mint btn-block" id="btn-close-door">' + closeLabel + '</button>';
  var sec = TAKEOUT_RULES.doorAutoCloseSeconds;
  var remain = sec;
  var bar = document.getElementById('door-countdown-bar');
  bar.style.display = 'block';
  bar.textContent = remain + ' 秒后自动' + closeLabel;
  var t = setInterval(function () {
    remain -= 1;
    bar.textContent = remain + ' 秒后自动' + closeLabel;
    if (remain <= 0) { clearInterval(t); finishClose(order.orderNo, scene, true); }
  }, 1000);
  document.getElementById('btn-close-door').onclick = function () {
    clearInterval(t);
    finishClose(order.orderNo, scene, false);
  };
}

function finishClose(orderNo, scene, auto) {
  Store.closeTakeoutDoor(orderNo, scene, auto);
  var next = scene === 'load' ? '配送中' : '已完成';
  document.getElementById('door-root').innerHTML =
    '<div class="door-page-hero"><h2>操作完成</h2><p>车门已关闭，订单已进入' + next + '状态</p>' +
    '<a href="home.html" class="btn btn-mint" style="margin-top:16px;display:inline-block">返回首页</a></div>';
}
