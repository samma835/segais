/** B 端工作台 · 格口首页（多车切换 + 模式/状态可操作性） */
var WB_HOME_VEHICLE_KEY = 'wb_home_vehicle_id';

function getWorkbenchStationVehicles() {
  var group = MOCK.stationGroups[0];
  if (!group) return [];
  return group.vehicles
    .map(function (id) {
      return Store.getVehicleState(id);
    })
    .filter(function (v) {
      return v && (vehicleSupportsMode(v, 'express') || vehicleSupportsMode(v, 'takeout'));
    });
}

function getSelectedWorkbenchVehicleId() {
  var list = getWorkbenchStationVehicles();
  if (!list.length) return null;
  var saved = sessionStorage.getItem(WB_HOME_VEHICLE_KEY);
  if (saved && list.some(function (v) { return v.id === saved; })) return saved;
  return list[0].id;
}

function setSelectedWorkbenchVehicleId(id) {
  sessionStorage.setItem(WB_HOME_VEHICLE_KEY, id);
}

function getWorkbenchHomeOperability(v) {
  var ds = normalizeDeviceStatus(v);
  var slots = v.slots || [{ id: 's0', status: 'idle' }];
  var loadedSlots = slots.filter(function (s) { return s.status !== 'idle'; });
  var supportsB =
    typeof vehicleSupportsMode === 'function' &&
    (vehicleSupportsMode(v, 'express') || vehicleSupportsMode(v, 'takeout'));

  if (v.rentalOccupied || ds === 'loading_in_progress') {
    var rentalMsg =
      ds === 'delivery_in_progress'
        ? '车辆配送中，B 端不可操作格口与发车'
        : ds === 'loading_in_progress'
          ? '用户待装货，请等待 C 端用户自行装货发车'
          : '车辆正被 C 端租赁占用，B 端仅可查看';
    return {
      canLoadSlot: false,
      canDepart: false,
      compartmentDisabled: true,
      sliderDisabled: true,
      sliderText: 'C 端租赁占用 · 不可发车',
      slotLabel: '● 不可用',
      slotBody: rentalMsg,
      slotAction: '',
      notice: rentalMsg,
    };
  }

  if (!supportsB) {
    return {
      canLoadSlot: false,
      canDepart: false,
      compartmentDisabled: true,
      sliderDisabled: true,
      sliderText: '未开通快递/外卖',
      slotLabel: '● 不可用',
      slotBody: '该车未开通 B 端快递或外卖模式',
      slotAction: '',
      notice: '未开通 B 端作业模式',
    };
  }

  if (ds === 'delivery_in_progress' || ds === 'departing') {
    return {
      canLoadSlot: false,
      canDepart: false,
      compartmentDisabled: true,
      sliderDisabled: true,
      sliderText: '配送中 · 不可发车',
      slotLabel: loadedSlots.length ? '● 配送中' : '● 空闲中',
      slotBody: loadedSlots.length ? '格口货物配送中，不可修改' : '空格格口已锁定',
      slotAction: '',
      notice: '车辆配送中，格口不可装货',
    };
  }

  if (ds === 'under_recall') {
    return {
      canLoadSlot: false,
      canDepart: false,
      compartmentDisabled: true,
      sliderDisabled: true,
      sliderText: '召回返航中 · 不可发车',
      slotLabel: '● 等待中',
      slotBody: '召回或返航中，暂不可装货',
      slotAction: '',
      notice: '车辆召回返航中',
    };
  }

  if (ds === 'standby' && !loadedSlots.length) {
    return {
      canLoadSlot: true,
      canDepart: false,
      compartmentDisabled: false,
      sliderDisabled: true,
      sliderText: '请先装货后再滑动发车',
      slotLabel: '● 空闲中',
      slotBody: '点击格口进行包裹投递',
      slotAction: 'tap',
      notice: '待命 · 空闲可装货（与 C 端租赁先到先得）',
    };
  }

  return {
    canLoadSlot: true,
    canDepart: loadedSlots.length > 0,
    compartmentDisabled: false,
    sliderDisabled: !loadedSlots.length,
    sliderText: loadedSlots.length ? '右滑结束充电，开始配送' : '请先装货后再滑动发车',
    slotLabel: '● 已装货',
    slotBody: '1-5栋, 1-302 · 2 件',
    slotAction: 'edit',
    notice: '装货中 · 可修改/追加或滑动发车',
  };
}

function showWbHomeToast(msg) {
  var t = document.createElement('div');
  t.className = 'wb-toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(function () { t.remove(); }, 2200);
}

function renderWorkbenchHomePage() {
  var vehicles = getWorkbenchStationVehicles();
  var selectedId = getSelectedWorkbenchVehicleId();
  var v = vehicles.find(function (x) { return x.id === selectedId; }) || vehicles[0];

  if (!v) {
    document.getElementById('page-root').innerHTML =
      '<div class="empty-state" style="padding:40px 20px"><p>暂无绑定车辆</p></div>';
    return;
  }

  document.getElementById('vehicle-count').textContent = '共 ' + vehicles.length + ' 辆';

  var switcherEl = document.getElementById('vehicle-switcher');
  switcherEl.innerHTML = vehicles
    .map(function (item) {
      var active = item.id === v.id ? ' active' : '';
      var dot = vehicleStatusDot(item);
      return (
        '<button type="button" class="wb-vehicle-chip' + active + '" data-id="' + item.id + '">' +
        '<span class="wb-chip-dot" style="background:' + dot + '"></span>' +
        '<span class="wb-chip-name">' + (item.label || item.name) + '</span>' +
        '</button>'
      );
    })
    .join('');

  switcherEl.querySelectorAll('.wb-vehicle-chip').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setSelectedWorkbenchVehicleId(btn.dataset.id);
      renderWorkbenchHomePage();
    });
  });

  var op = getWorkbenchHomeOperability(v);
  var modes = normalizeSupportedModes(v);
  var modeBadgeClass = modes.indexOf('rental') >= 0 ? 'wb-mode-badge rental' : 'wb-mode-badge express';

  document.getElementById('v-name').textContent = v.label || v.name;
  document.getElementById('v-status').textContent = getVehicleDisplayStatus(v);
  document.getElementById('v-battery').textContent = v.batteryPercent + '%';
  document.getElementById('mode-badge').className = modeBadgeClass;
  document.getElementById('mode-badge').textContent = businessModesLabel(modes);

  var wrap = document.getElementById('compartment-wrap');
  wrap.className = 'wb-compartment-wrap' + (op.compartmentDisabled ? ' is-disabled' : '');

  document.getElementById('slot-label').textContent = op.slotLabel;
  document.getElementById('slot-body').textContent = op.slotBody;
  document.getElementById('op-notice').textContent = op.notice;

  var slotCard = document.getElementById('slot-card');
  slotCard.className = 'wb-slot-card' + (op.canLoadSlot ? ' is-clickable' : ' is-readonly');
  slotCard.onclick = null;
  if (op.canLoadSlot) {
    slotCard.onclick = function () {
      var expressCheck = typeof checkBExpressOrderAllowed === 'function'
        ? checkBExpressOrderAllowed(v)
        : { allowed: true };
      if (!expressCheck.allowed) {
        showWbHomeToast(expressCheck.reason);
        return;
      }
      showWbHomeToast(
        op.slotAction === 'edit'
          ? '演示：进入包裹投递（修改/追加）'
          : '演示：进入包裹投递（新建装货）'
      );
    };
  }

  var slider = document.getElementById('depart-slider');
  slider.className = 'wb-slider' + (op.sliderDisabled ? ' is-disabled' : ' is-ready');
  slider.textContent = op.sliderText;
  slider.onclick = null;
  if (!op.sliderDisabled && op.canDepart) {
    slider.onclick = function () {
      var expressCheck = typeof checkBExpressOrderAllowed === 'function'
        ? checkBExpressOrderAllowed(v)
        : { allowed: true };
      if (!expressCheck.allowed) {
        showWbHomeToast(expressCheck.reason);
        return;
      }
      showWbHomeToast('演示：滑动发车成功');
    };
  } else if (!op.sliderDisabled) {
    slider.onclick = function () {
      showWbHomeToast('请先完成格口装货');
    };
  } else {
    slider.onclick = function () {
      showWbHomeToast(op.notice);
    };
  }
}

function initWorkbenchHomePage() {
  renderWorkbenchTab('wb-home');
  document.getElementById('wb-back').innerHTML = antIcon('left-outlined', 16) + ' 居民端';
  document.getElementById('robot').innerHTML = antIcon('robot-outlined', 48);
  renderWorkbenchHomePage();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initWorkbenchHomePage);
} else {
  initWorkbenchHomePage();
}
