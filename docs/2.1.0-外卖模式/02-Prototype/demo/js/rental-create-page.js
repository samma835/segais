/** 下单租车页 · 独立脚本（避免 inline script 被 HTML 解析截断） */
function initRentalCreatePage() {
  initDemoPage('rental-create', {
    requireCommunity: true,
    seedCommunity: true,
    ensureVehicles: true,
  });

  if (window.__DEMO_INIT_OK__ === false) return;

  if (!Store.requirePhone()) return;

  var navBack = document.getElementById('nav-back');
  if (navBack) navBack.innerHTML = antIcon('left-outlined', 20);

  var community = Store.getCommunity();
  if (!community) {
    showRentalCreateError('请先选择服务小区', 'community-select.html', '去选择');
    return;
  }

  var params = new URLSearchParams(location.search);
  var vehicleId = params.get('vehicleId');
  var displayList = Store.getDisplayVehicles(community.id);
  var vehicle = null;

  if (vehicleId) {
    for (var i = 0; i < displayList.length; i++) {
      if (displayList[i].id === vehicleId) {
        vehicle = displayList[i];
        break;
      }
    }
  }
  if (!vehicle || !vehicle.rentable) {
    vehicle = Store.getDefaultRentableVehicle(community.id);
    vehicleId = vehicle ? vehicle.id : null;
  }

  if (!vehicle) {
    showRentalCreateError('暂无租赁车辆', 'home.html', '返回首页');
    return;
  }

  document.getElementById('vehicle-info').textContent = vehicle.name;
  document.getElementById('vehicle-sub').textContent =
    'SN ' + vehicle.sn + ' · 电量 ' + vehicle.batteryPercent + '% · 可租用';
  document.getElementById('departure-point').textContent = Store.getDepartureLabel(community.id);

  var state = {
    community: community,
    vehicle: vehicle,
    tree: MOCK.addressTree[community.id] || MOCK.addressTree.c1 || [],
    selectedItem: 'express',
    selectedBilling: 'per_use',
  };

  bindAddressSelectors(state);
  renderItemTypes(state);
  renderBillingPlans(state);
  updateRentalPrice(state);

  document.getElementById('btn-pay').addEventListener('click', function () {
    submitRentalOrder(state);
  });
}

function showRentalCreateError(msg, href, btnLabel) {
  var root = document.getElementById('page-content');
  if (!root) return;
  root.innerHTML =
    '<div class="empty-state"><p>' + msg + '</p>' +
    '<a href="' + href + '" class="btn btn-mint" style="margin-top:12px">' + btnLabel + '</a></div>';
}

function bindAddressSelectors(state) {
  var buildingSel = document.getElementById('building');
  var unitSel = document.getElementById('unit');
  var roomSel = document.getElementById('room');
  var tree = state.tree;

  function updatePreview() {
    var b = findById(tree, buildingSel.value);
    var u = b && b.units ? findById(b.units, unitSel.value) : null;
    var r = u && u.rooms ? findById(u.rooms, roomSel.value) : null;
    var preview = document.getElementById('address-preview');
    if (b && u && r && preview) {
      preview.textContent =
        '送达终点：' + state.community.name + ' ' + b.name + ' ' + u.name + ' ' + r.name;
    }
  }

  function fillBuildings() {
    buildingSel.innerHTML = tree
      .map(function (b) {
        return '<option value="' + b.id + '">' + b.name + '</option>';
      })
      .join('');
    fillUnits();
  }

  function fillUnits() {
    var b = findById(tree, buildingSel.value);
    var units = b && b.units ? b.units : [];
    unitSel.innerHTML = units
      .map(function (u) {
        return '<option value="' + u.id + '">' + u.name + '</option>';
      })
      .join('');
    fillRooms();
  }

  function fillRooms() {
    var b = findById(tree, buildingSel.value);
    var u = b && b.units ? findById(b.units, unitSel.value) : null;
    var rooms = u && u.rooms ? u.rooms : [];
    roomSel.innerHTML = rooms
      .map(function (r) {
        return '<option value="' + r.id + '">' + r.name + '</option>';
      })
      .join('');
    updatePreview();
  }

  buildingSel.onchange = fillUnits;
  unitSel.onchange = fillRooms;
  roomSel.onchange = updatePreview;
  fillBuildings();
}

function findById(list, id) {
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === id) return list[i];
  }
  return null;
}

function renderItemTypes(state) {
  var html = '';
  MOCK.itemTypes.forEach(function (t) {
    var active = t.id === state.selectedItem ? ' active' : '';
    html +=
      '<div class="item-type' + active + '" data-id="' + t.id + '">' +
      '<span class="it-icon">' + antIcon(t.icon, 20) + '</span>' + t.label +
      '</div>';
  });
  document.getElementById('item-types').innerHTML = html;
  document.querySelectorAll('.item-type').forEach(function (el) {
    el.addEventListener('click', function () {
      state.selectedItem = el.getAttribute('data-id');
      renderItemTypes(state);
    });
  });
}

function renderBillingPlans(state) {
  var plan = null;
  for (var i = 0; i < MOCK.plans.length; i++) {
    if (MOCK.plans[i].billingType === 'per_use') {
      plan = MOCK.plans[i];
      break;
    }
  }
  state.selectedBilling = 'per_use';
  if (!plan) {
    document.getElementById('billing-plans').innerHTML = '';
    return;
  }
  var unitText = plan.unit.replace('元', '');
  document.getElementById('billing-plans').innerHTML =
    '<div class="plan-card active plan-card-static">' +
    '<div style="display:flex;justify-content:space-between;align-items:center">' +
    '<strong>' + plan.label + '</strong>' +
    '<span class="plan-price">¥' + plan.price + '<small style="font-size:12px;font-weight:400">' + unitText + '</small></span>' +
    '</div>' +
    '<div style="font-size:12px;color:var(--sub);margin-top:6px">' + plan.desc + '</div>' +
    '</div>';
}

function updateRentalPrice(state) {
  var plan = null;
  for (var i = 0; i < MOCK.plans.length; i++) {
    if (MOCK.plans[i].billingType === state.selectedBilling) {
      plan = MOCK.plans[i];
      break;
    }
  }
  var price = plan ? plan.price.toFixed(2) : '0.00';
  document.getElementById('total-price').textContent = '¥' + price;
  document.getElementById('btn-pay').textContent = '确认下单并支付 ¥' + price;
}

function submitRentalOrder(state) {
  var vehicle = state.vehicle;
  if (!vehicle.rentable) {
    alert('该车辆暂不可租：' + (vehicle.unrentableReason || ''));
    return;
  }

  var buildingSel = document.getElementById('building');
  var unitSel = document.getElementById('unit');
  var roomSel = document.getElementById('room');
  var tree = state.tree;
  var b = findById(tree, buildingSel.value);
  var u = b && b.units ? findById(b.units, unitSel.value) : null;
  var r = u && u.rooms ? findById(u.rooms, roomSel.value) : null;

  if (!b || !u || !r) {
    alert('请选择完整的送达终点');
    return;
  }

  var plan = null;
  for (var i = 0; i < MOCK.plans.length; i++) {
    if (MOCK.plans[i].billingType === state.selectedBilling) {
      plan = MOCK.plans[i];
      break;
    }
  }

  var orderNo = 'RO' + Date.now();
  var order = {
    orderNo: orderNo,
    communityId: state.community.id,
    vehicleId: vehicle.id,
    vehicleName: vehicle.name,
    departureText: Store.getDepartureLabel(state.community.id),
    addressText: state.community.name + ' ' + b.name + u.name + r.name,
    buildingId: b.id,
    unitId: u.id,
    roomId: r.id,
    itemType: state.selectedItem,
    billingType: state.selectedBilling,
    rentalMinutes: plan && plan.rentalMinutes ? plan.rentalMinutes : 30,
    amount: plan ? plan.price : 0,
    status: 'pending_load',
    createdAt: new Date().toISOString(),
    paidAt: new Date().toISOString(),
  };

  Store.upsertOrder(order);
  window.location.href = 'rental-detail.html?orderNo=' + orderNo;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initRentalCreatePage);
} else {
  initRentalCreatePage();
}
