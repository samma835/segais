/** 二期 · 高德式选点下单页 v1.4.1 */
function initRentalCreateWaypointsPage() {
  if (typeof MOCK === 'undefined') {
    document.getElementById('page-content').innerHTML = '<div class="empty-state"><p>Mock 未加载</p></div>';
    return;
  }

  var community = null;
  try {
    community = JSON.parse(localStorage.getItem('demo_community') || 'null');
  } catch (e) { /* ignore */ }
  if (!community) {
    community = MOCK.communities.find(function (c) { return c.enabled && c.id === 'c1'; }) || MOCK.communities[0];
  }

  var params = new URLSearchParams(location.search);
  var vehicleId = params.get('vehicleId');
  var displayList = typeof Store !== 'undefined' && Store.getDisplayVehicles
    ? Store.getDisplayVehicles(community.id)
    : (MOCK.vehicles[community.id] || []);
  var vehicle = displayList.find(function (v) { return v.id === vehicleId; }) || displayList.find(function (v) { return v.rentable; });
  if (!vehicle) {
    document.getElementById('page-content').innerHTML =
      '<div class="empty-state"><p>暂无租赁车辆</p><a href="home.html?seed=1" class="btn btn-mint">返回首页</a></div>';
    return;
  }

  document.getElementById('nav-back').innerHTML = typeof antIcon === 'function' ? antIcon('left-outlined', 20) : '←';
  document.getElementById('vehicle-info').textContent = vehicle.name;
  document.getElementById('vehicle-sub').textContent = 'SN ' + vehicle.sn + ' · 电量 ' + vehicle.batteryPercent + '%';

  var state = {
    community: community,
    vehicle: vehicle,
    tree: MOCK.addressTree[community.id] || [],
    stopPoints: getEnabledStopPoints(community.id),
    route: { start: null, waypoints: [], end: null },
    selectedItem: 'express',
    perStopPrice: getCommunityPerStopPrice(community, vehicle),
    maxIntermediate: MOCK_V2.maxIntermediateWaypoints,
    routePrefilled: false,
  };

  var lastRoute = typeof loadLastRouteOrNull === 'function'
    ? loadLastRouteOrNull(community.id, state.tree)
    : null;
  if (lastRoute) {
    state.route = lastRoute;
    state.routePrefilled = true;
  }

  renderItemTypesV2(state);
  renderRoutePrefillHint(state);
  renderRoutePlanner(state);
  renderBillingV2(state);
  bindPayButton(state);
}

function renderRoutePrefillHint(state) {
  var el = document.getElementById('route-prefill-hint');
  if (!el) return;
  if (!state.routePrefilled) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }
  el.style.display = 'block';
  el.innerHTML =
    '<div class="route-prefill-banner">' +
    '<span>已为您填入上次路线，可直接修改</span>' +
    '<button type="button" class="route-prefill-dismiss" id="route-prefill-dismiss" aria-label="关闭提示">×</button>' +
    '</div>';
  var dismiss = document.getElementById('route-prefill-dismiss');
  if (dismiss) {
    dismiss.addEventListener('click', function () {
      el.style.display = 'none';
    });
  }
}

function renderItemTypesV2(state) {
  var types = MOCK.itemTypes || MOCK_V2.itemTypes;
  var html = types.map(function (t) {
    var active = t.id === state.selectedItem ? ' active' : '';
    return '<div class="item-type' + active + '" data-id="' + t.id + '">' +
      '<span class="it-icon">' + antIcon(t.icon, 20) + '</span>' + t.label + '</div>';
  }).join('');
  document.getElementById('item-types').innerHTML = html;
  document.querySelectorAll('.item-type').forEach(function (el) {
    el.addEventListener('click', function () {
      state.selectedItem = el.getAttribute('data-id');
      renderItemTypesV2(state);
    });
  });
}

function countTotalStops(route) {
  var n = 0;
  if (route.start) n++;
  if (route.end) n++;
  n += (route.waypoints || []).length;
  return n;
}

function renderBillingV2(state) {
  var total = countTotalStops(state.route);
  var unit = state.perStopPrice / 100;
  var amount = total > 0 ? (state.perStopPrice * total) / 100 : 0;
  var desc = '按停靠点计费 · ¥' + unit.toFixed(2) + '/停靠点 · 每站最长停留 ' + MOCK_V2.waypointStayMinutes + ' 分钟';
  document.getElementById('billing-plans').innerHTML =
    '<div class="plan-card active plan-card-static">' +
    '<div style="display:flex;justify-content:space-between"><strong>按停靠点</strong>' +
    '<span class="plan-price">¥' + unit.toFixed(2) + '<small style="font-size:12px">/停靠点</small></span></div>' +
    '<div style="font-size:12px;color:var(--sub);margin-top:6px">' + desc + '</div></div>';
  document.getElementById('total-price').textContent = total > 0 ? '¥' + amount.toFixed(2) : '—';
  document.getElementById('stop-count-hint').textContent = total + ' 个停靠点';
  document.getElementById('btn-pay').textContent = total >= 2
    ? '确认下单并支付 ¥' + amount.toFixed(2)
    : '请先选择起点和终点';
}

function stopThumbHtml(snap) {
  if (snap && snap.imageUrl) {
    return '<img class="route-stop-thumb img-previewable" src="' + snap.imageUrl + '" data-preview-src="' + snap.imageUrl + '" alt="停靠点图片" />';
  }
  return '';
}

function amapStopRow(opts) {
  var dotCls = opts.dotCls;
  var snap = opts.snap;
  var placeholder = opts.placeholder || '点击选择';
  var name = snap ? snap.displayName : placeholder;
  var nameCls = snap ? '' : ' is-empty';
  var removeBtn = opts.removable
    ? '<button type="button" class="amap-row-remove" data-idx="' + opts.idx + '" aria-label="删除途径点">' + antIcon('close-outlined', 14) + '</button>'
    : '';
  return (
    '<div class="amap-stop-row" data-slot="' + opts.slot + '" data-idx="' + (opts.idx != null ? opts.idx : '') + '">' +
    '<span class="amap-dot ' + dotCls + '"></span>' +
    '<span class="amap-stop-name' + nameCls + '">' + stopThumbHtml(snap) + '<span class="amap-stop-text">' + name + '</span></span>' +
    removeBtn +
    '</div>'
  );
}

function renderRoutePlanner(state) {
  var root = document.getElementById('route-planner');
  var canAdd = state.route.waypoints.length < state.maxIntermediate;
  var swapIcon = antIcon('swap-outlined', 22);
  var plusIcon = antIcon('plus-outlined', 24);
  var html =
    '<div class="amap-route-card">' +
    '<div class="amap-route-list">';

  html += amapStopRow({
    slot: 'start',
    dotCls: 'amap-dot-start',
    snap: state.route.start,
    placeholder: '请输入起点',
  });

  state.route.waypoints.forEach(function (wp, idx) {
    html += amapStopRow({
      slot: 'waypoint',
      idx: idx,
      dotCls: 'amap-dot-waypoint',
      snap: wp,
      placeholder: '请输入途径点',
      removable: true,
    });
  });

  html += amapStopRow({
    slot: 'end',
    dotCls: 'amap-dot-end',
    snap: state.route.end,
    placeholder: '请输入终点',
  });

  html +=
    '</div>' +
    '<div class="amap-route-actions">' +
    '<button type="button" class="amap-action-btn amap-swap-btn" aria-label="交换起终点">' + swapIcon + '</button>' +
    (canAdd
      ? '<button type="button" class="amap-action-btn amap-add-btn" aria-label="添加途径点">' + plusIcon + '</button>'
      : '<span class="amap-action-placeholder"></span>') +
    '</div></div>';

  root.innerHTML = html;

  root.querySelectorAll('.amap-stop-row').forEach(function (row) {
    row.addEventListener('click', function (e) {
      if (e.target.closest('.amap-row-remove')) return;
      var slot = row.getAttribute('data-slot');
      var idx = row.getAttribute('data-idx');
      openPickStopSheet(state, slot, idx === '' ? null : parseInt(idx, 10), null);
    });
  });

  root.querySelectorAll('.amap-row-remove').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var i = parseInt(btn.getAttribute('data-idx'), 10);
      state.route.waypoints.splice(i, 1);
      renderRoutePlanner(state);
      renderBillingV2(state);
    });
  });

  var swapBtn = root.querySelector('.amap-swap-btn');
  if (swapBtn) {
    swapBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var tmp = state.route.start;
      state.route.start = state.route.end;
      state.route.end = tmp;
      renderRoutePlanner(state);
      renderBillingV2(state);
    });
  }

  var addBtn = root.querySelector('.amap-add-btn');
  if (addBtn) {
    addBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (state.route.waypoints.length >= state.maxIntermediate) return;
      openPickStopSheet(state, 'waypoint', null, state.route.waypoints.length);
    });
  }

  renderBillingV2(state);
  if (typeof bindImagePreview === 'function') bindImagePreview(root);
}

function openPickStopSheet(state, slot, waypointIdx, insertIdx) {
  var overlay = document.createElement('div');
  overlay.className = 'overlay-sheet';
  var title = slot === 'start' ? '起点' : slot === 'end' ? '终点' : '途径点';
  var hasStopPoints = state.stopPoints.length > 0;
  var tabsHtml = hasStopPoints
    ? '<div class="wp-tabs">' +
      '<button type="button" class="wp-tab active" data-tab="stop">停靠点</button>' +
      '<button type="button" class="wp-tab" data-tab="floor">房间</button>' +
      '</div>'
    : '';
  var stopPanelStyle = hasStopPoints ? '' : ' style="display:none"';
  var floorPanelStyle = hasStopPoints ? ' style="display:none"' : '';
  overlay.innerHTML =
    '<div class="modal-sheet waypoint-sheet" style="max-height:85vh">' +
    '<h3>选择' + title + '</h3>' +
    tabsHtml +
    '<div id="wp-panel-floor" class="wp-panel"' + floorPanelStyle + '>' +
    '<div class="address-inline-row" style="margin-bottom:10px">' +
    '<div class="address-field"><label class="address-field-label">楼栋/单元</label><select class="form-select form-select-compact" id="wp-building-unit"></select></div>' +
    '<div class="address-field"><label class="address-field-label">房间</label><select class="form-select form-select-compact" id="wp-room"></select></div>' +
    '</div></div>' +
    '<div id="wp-panel-stop" class="wp-panel"' + stopPanelStyle + '>' +
    '<div id="wp-stop-list" class="wp-flat-list"></div></div>' +
    '<div class="modal-sheet-actions">' +
    '<button type="button" class="sheet-btn sheet-btn-confirm" id="wp-confirm">确认</button>' +
    '<button type="button" class="sheet-btn sheet-btn-cancel" id="wp-cancel">取消</button></div></div>';
  document.body.appendChild(overlay);

  var tree = state.tree;
  var buSel = overlay.querySelector('#wp-building-unit');
  var rSel = overlay.querySelector('#wp-room');
  var buOptions = buildBuildingUnitOptions(tree);

  function getSelectedBuildingUnit() {
    var val = buSel.value || '';
    var parts = val.split(':');
    return buOptions.find(function (o) {
      return o.buildingId === parts[0] && o.unitId === parts[1];
    }) || buOptions[0] || null;
  }

  function fillBuildingUnits() {
    if (!buOptions.length) {
      buSel.innerHTML = '<option value="">暂无楼栋/单元</option>';
      rSel.innerHTML = '<option value="">暂无房间</option>';
      return;
    }
    buSel.innerHTML = buOptions.map(function (o) {
      return '<option value="' + o.buildingId + ':' + o.unitId + '">' + o.label + '</option>';
    }).join('');
    fillRooms();
  }

  function fillRooms() {
    var bu = getSelectedBuildingUnit();
    rSel.innerHTML = (bu && bu.rooms ? bu.rooms : []).map(function (r) {
      return '<option value="' + r.id + '">' + r.name + '</option>';
    }).join('');
    if (!rSel.innerHTML) {
      rSel.innerHTML = '<option value="">暂无房间</option>';
    }
  }

  buSel.onchange = fillRooms;
  fillBuildingUnits();

  var stopList = overlay.querySelector('#wp-stop-list');
  if (!state.stopPoints.length) {
    stopList.innerHTML = '<p style="font-size:13px;color:var(--sub);padding:12px 0">暂无可用停靠点</p>';
  } else {
    stopList.innerHTML = state.stopPoints.map(function (sp) {
      var img = sp.imageUrl
        ? '<img src="' + sp.imageUrl + '" class="wp-stop-pick-img img-previewable" data-preview-src="' + sp.imageUrl + '" alt="停靠点图片" />'
        : '<span class="wp-stop-pick-ph">无图</span>';
      return '<label class="wp-flat-item wp-stop-pick-item"><input type="radio" name="stoppick" value="' + sp.id + '" />' +
        img + '<span><strong>' + sp.name + '</strong><br/><span style="font-size:11px;color:var(--sub)">' + sp.code + '</span></span></label>';
    }).join('');
  }

  var activeTab = hasStopPoints ? 'stop' : 'floor';
  if (hasStopPoints) {
    overlay.querySelectorAll('.wp-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        activeTab = tab.getAttribute('data-tab');
        overlay.querySelectorAll('.wp-tab').forEach(function (t) { t.classList.toggle('active', t === tab); });
        overlay.querySelector('#wp-panel-floor').style.display = activeTab === 'floor' ? 'block' : 'none';
        overlay.querySelector('#wp-panel-stop').style.display = activeTab === 'stop' ? 'block' : 'none';
      });
    });
  }
  if (typeof bindImagePreview === 'function') bindImagePreview(overlay);

  function close() { overlay.remove(); }
  overlay.querySelector('#wp-cancel').addEventListener('click', close);
  overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
  overlay.querySelector('#wp-confirm').addEventListener('click', function () {
    var snap;
    if (activeTab === 'floor') {
      var bu = getSelectedBuildingUnit();
      if (!bu || !rSel.value) {
        alert('请选择楼栋/单元和房间');
        return;
      }
      snap = buildStopSnapshot(state.community, state.tree, {
        pointType: 'floor',
        buildingId: bu.buildingId,
        unitId: bu.unitId,
        roomId: rSel.value,
      });
    } else {
      var picked = overlay.querySelector('input[name="stoppick"]:checked');
      if (!picked) { alert('请选择停靠点'); return; }
      snap = buildStopSnapshot(state.community, state.tree, { pointType: 'stop', stopPointId: picked.value });
    }
    if (slot === 'start') state.route.start = snap;
    else if (slot === 'end') state.route.end = snap;
    else if (slot === 'waypoint') {
      if (insertIdx != null) {
        state.route.waypoints.splice(insertIdx, 0, snap);
      } else if (waypointIdx != null && waypointIdx < state.route.waypoints.length) {
        state.route.waypoints[waypointIdx] = snap;
      } else {
        state.route.waypoints.push(snap);
      }
    }
    renderRoutePlanner(state);
    close();
  });
}

function bindPayButton(state) {
  document.getElementById('btn-pay').addEventListener('click', function () {
    if (!state.route.start || !state.route.end) {
      alert('请选择起点和终点');
      return;
    }
    var flat = flattenRouteToStops(state.route);
    if (flat.length < 2) {
      alert('至少需要起点和终点');
      return;
    }
    if (state.route.waypoints.length > state.maxIntermediate) {
      alert('途径点最多 ' + state.maxIntermediate + ' 个');
      return;
    }
    var amount = state.perStopPrice * flat.length;
    var order = StoreV2.createOrder({
      communityId: state.community.id,
      communityName: state.community.name,
      vehicleId: state.vehicle.id,
      vehicleName: state.vehicle.name,
      amount: amount,
      perStopPrice: state.perStopPrice,
      itemType: state.selectedItem,
      departureText: state.community.name + ' 基站（充电点）',
      stops: flat,
    });
    order = StoreV2.markPaid(order.orderNo);
    if (typeof setLastRoute === 'function') {
      setLastRoute(state.community.id, state.route);
    }
    window.location.href = 'rental-detail-waypoints.html?orderNo=' + order.orderNo;
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initRentalCreateWaypointsPage);
} else {
  initRentalCreateWaypointsPage();
}
