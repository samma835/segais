function findById(list, id) {
  for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return null;
}

function parseBuildingUnitValue(value) {
  if (!value || value.indexOf(':') < 0) return null;
  var parts = value.split(':');
  return { buildingId: parts[0], unitId: parts[1] };
}

function bindTakeoutAddressSelectors(state) {
  var buSel = document.getElementById('building-unit');
  var roomSel = document.getElementById('room');
  var buOptions = typeof buildBuildingUnitOptions === 'function'
    ? buildBuildingUnitOptions(state.tree)
    : [];

  function getSelectedBuildingUnit() {
    var parsed = parseBuildingUnitValue(buSel.value);
    if (!parsed) return null;
    return buOptions.find(function (o) {
      return o.buildingId === parsed.buildingId && o.unitId === parsed.unitId;
    }) || null;
  }

  function updatePreview() {
    var bu = getSelectedBuildingUnit();
    var r = bu && bu.rooms ? findById(bu.rooms, roomSel.value) : null;
    var preview = document.getElementById('address-preview');
    if (!bu || !r || !preview) {
      if (preview) preview.textContent = '请选择送达房间';
      return;
    }
    var b = findById(state.tree, bu.buildingId);
    var u = b && b.units ? findById(b.units, bu.unitId) : null;
    if (b && u) {
      preview.textContent = '送达房间：' + state.community.name + ' ' + b.name + ' ' + u.name + ' ' + r.name;
    }
  }

  function fillRooms() {
    var bu = getSelectedBuildingUnit();
    var rooms = bu && bu.rooms ? bu.rooms : [];
    roomSel.innerHTML = rooms.map(function (r) {
      return '<option value="' + r.id + '">' + r.name + '</option>';
    }).join('');
    updatePreview();
  }

  function fillBuildingUnits() {
    if (!buOptions.length) {
      buSel.innerHTML = '<option value="">暂无楼栋/单元</option>';
      roomSel.innerHTML = '<option value="">—</option>';
      updatePreview();
      return;
    }
    buSel.innerHTML = buOptions.map(function (o) {
      return '<option value="' + o.buildingId + ':' + o.unitId + '">' + o.label + '</option>';
    }).join('');
    fillRooms();
  }

  buSel.addEventListener('change', fillRooms);
  roomSel.addEventListener('change', updatePreview);
  fillBuildingUnits();
}

function initTakeoutCreatePage() {
  initDemoPage('takeout-create', { requireCommunity: true, seedCommunity: true });
  if (window.__DEMO_INIT_OK__ === false) return;
  if (!Store.requirePhone()) return;

  var navBack = document.getElementById('nav-back');
  if (navBack) navBack.innerHTML = antIcon('left-outlined', 20);

  var params = new URLSearchParams(location.search);
  var vehicleId = params.get('vehicleId');
  var community = Store.getCommunity();
  var vehicle = Store.getVehicleState(vehicleId);
  if (!community || !vehicle) {
    document.getElementById('page-content').innerHTML = '<div class="empty-state"><p>参数错误</p><a href="takeout-home.html" class="btn btn-mint">返回</a></div>';
    return;
  }
  if (!Store.canCreateTakeoutOrder(community.id, vehicleId)) {
    document.getElementById('page-content').innerHTML = '<div class="empty-state"><p>该车辆未配置外卖放置点</p></div>';
    return;
  }

  document.getElementById('vehicle-info').textContent = vehicle.name;
  document.getElementById('vehicle-sub').textContent = 'SN ' + vehicle.sn + ' · 电量 ' + vehicle.batteryPercent + '%';
  document.getElementById('price-label').textContent = '¥' + formatFenToYuan(vehicle.perDeliveryPrice);

  var state = {
    community: community,
    vehicle: vehicle,
    tree: MOCK.addressTree[community.id] || MOCK.addressTree.c1 || [],
  };
  bindTakeoutAddressSelectors(state);

  document.getElementById('btn-pay').onclick = function () {
    var parsed = parseBuildingUnitValue(document.getElementById('building-unit').value);
    var b = parsed ? findById(state.tree, parsed.buildingId) : null;
    var u = b && b.units ? findById(b.units, parsed.unitId) : null;
    var r = u && u.rooms ? findById(u.rooms, document.getElementById('room').value) : null;
    if (!b || !u || !r) { alert('请选择完整的配送房间'); return; }
    try {
      var order = Store.createTakeoutOrder({
        vehicleId: vehicleId,
        destinationRoom: { buildingName: b.name, unitName: u.name, roomName: r.name, buildingId: b.id, unitId: u.id, roomId: r.id },
      });
      Store.payTakeoutOrder(order.orderNo);
      location.href = 'takeout-detail.html?orderNo=' + encodeURIComponent(order.orderNo);
    } catch (e) {
      alert(e.message || '下单失败');
    }
  };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initTakeoutCreatePage);
else initTakeoutCreatePage();
