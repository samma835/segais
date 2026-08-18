/** 统一订单列表：业务 Tab（全部/外卖/租赁）+ 状态 Tab */
(function () {
  if (window.__DEMO_INIT_OK__ === false) return;
  renderTabBar('orders');

  var params = new URLSearchParams(location.search);
  var activeBiz = params.get('biz') || 'all';
  if (['all', 'takeout', 'rental'].indexOf(activeBiz) < 0) activeBiz = 'all';
  var activeStatus = params.get('status') || 'all';
  if (!ORDER_TAB_FILTER_MAP[activeStatus]) activeStatus = 'all';

  var bizTabs = [
    { id: 'all', label: ORDER_BUSINESS_TAB_MAP.all.label },
    { id: 'takeout', label: ORDER_BUSINESS_TAB_MAP.takeout.label },
    { id: 'rental', label: ORDER_BUSINESS_TAB_MAP.rental.label },
  ];
  var statusTabs = [
    { id: 'all', label: ORDER_TAB_FILTER_MAP.all.label },
    { id: 'ongoing', label: ORDER_TAB_FILTER_MAP.ongoing.label },
    { id: 'completed', label: ORDER_TAB_FILTER_MAP.completed.label },
    { id: 'cancelled', label: ORDER_TAB_FILTER_MAP.cancelled.label },
  ];

  function updateUrl() {
    var q = new URLSearchParams();
    if (activeBiz !== 'all') q.set('biz', activeBiz);
    if (activeStatus !== 'all') q.set('status', activeStatus);
    var qs = q.toString();
    history.replaceState(null, '', 'orders.html' + (qs ? '?' + qs : ''));
  }

  function statusBadgeClass(order) {
    var s = order.status;
    if ((order.businessType === 'takeout' || order.itemType === 'takeout') && typeof normalizeTakeoutOrderStatus === 'function') {
      s = normalizeTakeoutOrderStatus(s);
    }
    var map = {
      pending_pay: 'badge-orange',
      paying: 'badge-orange',
      PENDING_LOAD: 'badge-orange',
      pending_depart: 'badge-orange',
      DELIVERING: 'badge-blue',
      PENDING_PICKUP: 'badge-green',
      in_progress: 'badge-blue',
      COMPLETED: 'badge-gray',
      completed: 'badge-gray',
      CANCELLED: 'badge-gray',
      cancelled: 'badge-gray',
      TIMEOUT_CLOSED: 'badge-gray',
      timeout_closed: 'badge-gray',
    };
    return map[s] || 'badge-gray';
  }

  function getAllOrders() {
    var list = Store.getOrders().slice();
    if (typeof StoreV2 !== 'undefined' && StoreV2.getOrders) {
      StoreV2.getOrders().forEach(function (o) {
        if (list.every(function (x) { return x.orderNo !== o.orderNo; })) list.push(o);
      });
    }
    return list.sort(function (a, b) {
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
  }

  function getOrderDetailHref(o) {
    if (o.businessType === 'takeout' || o.itemType === 'takeout') {
      return typeof orderDetailHref === 'function'
        ? orderDetailHref(o)
        : ('takeout-detail.html?orderNo=' + encodeURIComponent(o.orderNo));
    }
    if (o.stops && o.stops.length) {
      return 'rental-detail-waypoints.html?orderNo=' + encodeURIComponent(o.orderNo);
    }
    return 'rental-detail.html?orderNo=' + encodeURIComponent(o.orderNo);
  }

  function getBizTag(o) {
    return (o.businessType === 'takeout' || o.itemType === 'takeout') ? '外卖' : '租赁';
  }

  function emptyMessage() {
    if (activeBiz === 'takeout') return '暂无外卖订单';
    if (activeBiz === 'rental') return '暂无租赁订单';
    return '暂无订单';
  }

  function render() {
    var bizEl = document.getElementById('biz-tabs');
    if (bizEl) {
      bizEl.innerHTML = bizTabs.map(function (f) {
        return '<span class="order-tab order-biz-tab' + (f.id === activeBiz ? ' active' : '') + '" data-biz="' + f.id + '">' + f.label + '</span>';
      }).join('');
      bizEl.querySelectorAll('[data-biz]').forEach(function (el) {
        el.onclick = function () {
          activeBiz = el.dataset.biz;
          render();
          updateUrl();
        };
      });
    }

    var statusEl = document.getElementById('status-tabs');
    if (statusEl) {
      statusEl.innerHTML = statusTabs.map(function (f) {
        return '<span class="order-tab' + (f.id === activeStatus ? ' active' : '') + '" data-status="' + f.id + '">' + f.label + '</span>';
      }).join('');
      statusEl.querySelectorAll('[data-status]').forEach(function (el) {
        el.onclick = function () {
          activeStatus = el.dataset.status;
          render();
          updateUrl();
        };
      });
    }

    var list = getAllOrders().filter(function (o) {
      return orderMatchesBusinessTab(o, activeBiz) && orderMatchesStatusTab(o, activeStatus);
    });

    var el = document.getElementById('order-list');
    if (!el) return;
    if (!list.length) {
      el.innerHTML = '<div class="empty-state">' + emptyMessage() + '</div>';
      return;
    }

    el.innerHTML = list.map(function (o) {
      var href = getOrderDetailHref(o);
      var statusText = orderDisplayStatusLabel(o);
      var bizTag = getBizTag(o);
      return '<a class="card clickable" href="' + href + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">' +
        '<span><span class="biz-tag">' + bizTag + '</span> ' +
        '<span class="badge ' + statusBadgeClass(o) + '">' + statusText + '</span></span>' +
        '<span style="font-size:12px;color:var(--sub)">' + o.orderNo + '</span></div>' +
        '<div style="font-weight:500;margin-bottom:4px">' + (o.addressText || o.departureText || '—') + '</div>' +
        '<div style="font-size:12px;color:var(--sub)">' + (o.vehicleName || '—') + '</div>' +
        '<div style="display:flex;justify-content:space-between;margin-top:8px;font-size:13px">' +
        '<span style="color:var(--sub)">' + new Date(o.createdAt).toLocaleString('zh-CN') + '</span>' +
        '<span style="font-weight:600;color:var(--mint)">¥' + Number(o.amount != null ? o.amount : 0).toFixed(2) + '</span></div></a>';
    }).join('');
  }

  render();
})();
