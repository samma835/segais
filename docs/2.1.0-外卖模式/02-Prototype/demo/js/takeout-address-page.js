function getTakeoutCommunityOptions() {
  return (typeof MOCK !== 'undefined' && MOCK.communities ? MOCK.communities : [])
    .filter(function (c) { return c.enabled !== false; });
}

function resolveTakeoutCommunityName(communityId) {
  var c = typeof getCommunity === 'function' ? getCommunity(communityId) : null;
  return c ? c.name : communityId || '—';
}

function initAddressListPage() {
  if (!Store.requirePhone()) return;
  var navBack = document.getElementById('nav-back');
  if (navBack) navBack.innerHTML = antIcon('left-outlined', 20);
  var community = Store.getCommunity();
  if (!community) return;
  var root = document.getElementById('addr-list-root');
  var list = TakeoutAddressStore.listAll().slice().sort(function (a, b) {
    if (a.communityId === community.id && b.communityId !== community.id) return -1;
    if (b.communityId === community.id && a.communityId !== community.id) return 1;
    return 0;
  });
  if (!list.length) {
    root.innerHTML =
      '<div class="addr-empty-state">' +
      '<div class="addr-empty-icon" aria-hidden="true">📍</div>' +
      '<p class="addr-empty-title">暂无收货地址</p>' +
      '<p class="addr-empty-sub">点击下方按钮添加收货地址</p>' +
      '</div>';
    return;
  }
  root.innerHTML = list.map(function (a) {
    var inRange = a.communityId === community.id;
    var rangeTag = inRange
      ? ''
      : ' <span class="addr-out-of-range-tag">超出配送范围</span>';
    return '<div class="addr-item-card' + (a.isDefault && inRange ? ' is-default' : '') + (inRange ? '' : ' is-out-of-range') + '">' +
      '<div class="addr-item-top"><span class="addr-item-name">' + a.recipientName +
      (a.isDefault && inRange ? ' <span style="color:#1677ff;font-size:12px">默认</span>' : '') +
      rangeTag + '</span>' +
      '<span class="addr-item-phone">' + a.recipientPhone + '</span></div>' +
      '<div class="addr-item-community">' + resolveTakeoutCommunityName(a.communityId) + '</div>' +
      '<div class="addr-item-room">' + a.addressText + '</div>' +
      '<div class="addr-item-actions">' +
      '<button type="button" data-edit="' + a.id + '">编辑</button>' +
      (inRange && !a.isDefault ? '<button type="button" data-default="' + a.id + '">设为默认</button>' : '') +
      '<button type="button" data-del="' + a.id + '">删除</button>' +
      '</div></div>';
  }).join('');
  root.querySelectorAll('[data-edit]').forEach(function (btn) {
    btn.onclick = function () {
      location.href = 'takeout-address-edit.html?id=' + encodeURIComponent(btn.getAttribute('data-edit'));
    };
  });
  root.querySelectorAll('[data-default]').forEach(function (btn) {
    btn.onclick = function () {
      TakeoutAddressStore.setDefault(btn.getAttribute('data-default'), community.id);
      initAddressListPage();
    };
  });
  root.querySelectorAll('[data-del]').forEach(function (btn) {
    btn.onclick = function () {
      if (window.confirm('确定删除该地址？')) {
        TakeoutAddressStore.remove(btn.getAttribute('data-del'));
        initAddressListPage();
      }
    };
  });
}

function bindAddrEditSelectors(community, existing) {
  var tree = MOCK.addressTree[community.id] || [];
  var buOptions = typeof buildBuildingUnitOptions === 'function' ? buildBuildingUnitOptions(tree) : [];

  var buSel = document.getElementById('addr-building-unit');
  var roomSel = document.getElementById('addr-room');
  if (!buSel || !roomSel) return;

  function getSelectedBU() {
    var v = buSel.value;
    if (!v || v.indexOf(':') < 0) return null;
    var p = v.split(':');
    return buOptions.find(function (o) { return o.buildingId === p[0] && o.unitId === p[1]; }) || null;
  }

  function fillRooms() {
    var bu = getSelectedBU();
    var rooms = bu && bu.rooms ? bu.rooms : [];
    roomSel.innerHTML = rooms.length
      ? rooms.map(function (r) {
        return '<option value="' + r.id + '">' + r.name + '</option>';
      }).join('')
      : '<option value="">暂无房间</option>';
    if (existing && existing.roomId && rooms.some(function (r) { return r.id === existing.roomId; })) {
      roomSel.value = existing.roomId;
    }
  }

  buSel.innerHTML = buOptions.length
    ? buOptions.map(function (o) {
      return '<option value="' + o.buildingId + ':' + o.unitId + '">' + o.label + '</option>';
    }).join('')
    : '<option value="">暂无楼栋/单元</option>';
  if (existing && existing.buildingId && existing.unitId) {
    var target = existing.buildingId + ':' + existing.unitId;
    if (buOptions.some(function (o) { return o.buildingId + ':' + o.unitId === target; })) {
      buSel.value = target;
    }
  }
  fillRooms();
  buSel.onchange = fillRooms;
}

function collectAddrForm() {
  var communityId = document.getElementById('addr-community').value;
  var community = typeof getCommunity === 'function' ? getCommunity(communityId) : null;
  if (!community) return null;
  var buVal = document.getElementById('addr-building-unit').value;
  var parts = buVal.split(':');
  var tree = MOCK.addressTree[community.id] || [];
  var buOptions = buildBuildingUnitOptions(tree);
  var bu = buOptions.find(function (o) { return o.buildingId === parts[0] && o.unitId === parts[1]; });
  var roomId = document.getElementById('addr-room').value;
  var room = bu && bu.rooms ? bu.rooms.find(function (r) { return r.id === roomId; }) : null;
  var b = tree.find(function (x) { return x.id === parts[0]; });
  var u = b && b.units ? b.units.find(function (x) { return x.id === parts[1]; }) : null;
  return {
    id: document.getElementById('addr-id').value || undefined,
    communityId: communityId,
    recipientName: document.getElementById('addr-name').value.trim(),
    recipientPhone: document.getElementById('addr-phone').value.trim(),
    buildingId: parts[0],
    unitId: parts[1],
    roomId: roomId,
    destinationRoom: {
      buildingName: b ? b.name : '',
      unitName: u ? u.name : '',
      roomName: room ? room.name : '',
    },
    addressText: buildAddressText(community.name, {
      buildingName: b ? b.name : '',
      unitName: u ? u.name : '',
      roomName: room ? room.name : '',
    }),
    isDefault: document.getElementById('addr-default').checked,
  };
}

function initAddressEditPage() {
  if (!Store.requirePhone()) return;
  var navBack = document.getElementById('nav-back');
  if (navBack) navBack.innerHTML = antIcon('left-outlined', 20);
  var homeCommunity = Store.getCommunity();
  if (!homeCommunity) return;
  var params = new URLSearchParams(location.search);
  var editId = params.get('id');
  var existing = editId ? TakeoutAddressStore.get(editId) : null;
  if (document.getElementById('page-title')) {
    document.getElementById('page-title').textContent = existing ? '编辑地址' : '新增地址';
  }
  var root = document.getElementById('addr-edit-root');
  var defaultPhone = existing ? existing.recipientPhone : (Store.getBoundPhone() || MOCK.userPhone || '');
  var defaultCommunityId = existing ? existing.communityId : homeCommunity.id;
  var communityOptions = getTakeoutCommunityOptions();
  var communitySelectHtml = communityOptions.map(function (c) {
    var sel = c.id === defaultCommunityId ? ' selected' : '';
    return '<option value="' + c.id + '"' + sel + '>' + c.name + '</option>';
  }).join('');

  root.innerHTML =
    '<div class="card">' +
    '<div class="form-group"><label class="form-label">小区</label>' +
    '<select class="form-select" id="addr-community">' + communitySelectHtml + '</select>' +
    '<div class="form-hint">请从小区列表中选择，不支持手动新增小区</div></div>' +
    '<div class="form-group"><label class="form-label">收货人姓名</label><input class="form-input" id="addr-name" maxlength="20" value="' + (existing ? existing.recipientName : '') + '" placeholder="请输入姓名" /></div>' +
    '<div class="form-group"><label class="form-label">手机号</label><input class="form-input" id="addr-phone" type="tel" maxlength="11" value="' + defaultPhone + '" placeholder="11 位手机号" /></div>' +
    '<div class="address-inline-row">' +
    '<div class="address-field"><label class="address-field-label">楼栋/单元</label><select class="form-select" id="addr-building-unit"></select></div>' +
    '<div class="address-field"><label class="address-field-label">房间</label><select class="form-select" id="addr-room"></select></div>' +
    '</div>' +
    '<label class="form-check" style="display:flex;align-items:center;gap:8px;margin-top:12px"><input type="checkbox" id="addr-default"' + (existing && existing.isDefault ? ' checked' : (!existing ? ' checked' : '')) + ' /> 设为默认地址</label>' +
    '<input type="hidden" id="addr-id" value="' + (existing ? existing.id : '') + '" />' +
    '</div>' +
    '<div class="addr-tip-warn">后续机器人上门会给您电话通知，请使用时留意陌生电话！</div>' +
    '<button type="button" class="btn btn-mint btn-block" id="btn-save-addr">保存</button>';

  function refreshSelectors() {
    var cid = document.getElementById('addr-community').value;
    var c = typeof getCommunity === 'function' ? getCommunity(cid) : null;
    if (!c) return;
    var roomSeed = existing && existing.communityId === cid ? existing : null;
    bindAddrEditSelectors(c, roomSeed);
  }

  document.getElementById('addr-community').addEventListener('change', function () {
    existing = null;
    refreshSelectors();
  });
  refreshSelectors();

  document.getElementById('btn-save-addr').onclick = function () {
    var payload = collectAddrForm();
    if (!payload) {
      alert('请选择小区');
      return;
    }
    promptAddressSaveConfirm(payload, function () {
      var res = TakeoutAddressStore.save(payload);
      if (!res.ok) {
        alert(res.message || '保存失败');
        return;
      }
      location.href = 'takeout-address-list.html';
    });
  };
}

if (document.getElementById('addr-list-root')) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAddressListPage);
  else initAddressListPage();
}

if (document.getElementById('addr-edit-root')) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAddressEditPage);
  else initAddressEditPage();
}
