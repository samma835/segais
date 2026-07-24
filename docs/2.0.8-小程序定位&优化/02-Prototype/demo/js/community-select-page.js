/** 选择小区页：定位匹配 + 名称搜索 */
(function () {
  // 与 demo-nav 的 ?last= 预置对齐（若本脚本更早执行亦可兜底）
  (function seedLastFromQuery() {
    var params = new URLSearchParams(location.search);
    var last = params.get('last');
    if (last) Store.setCommunityId(last);
  })();

  var lastCommunityId = Store.getLastCommunityId();
  var loc = getUserLocation();
  var radiusKm = getMatchRadiusKm();
  var radiusM = getMatchRadiusMeters();
  var searchInput = document.getElementById('community-search');
  var nearbyWrap = document.getElementById('nearby-section');
  var searchWrap = document.getElementById('search-section');
  var lastWrap = document.getElementById('last-section');
  var locBanner = document.getElementById('loc-banner');
  var resultTip = document.getElementById('select-result');

  function renderRow(c, opts) {
    opts = opts || {};
    var tags = '';
    if (opts.nearest) {
      tags += '<span class="community-nearest-tag">最近</span>';
    }
    if (c.id === lastCommunityId) {
      tags += '<span class="community-last-tag">上次选择</span>';
    }
    var dist =
      c.distanceM != null
        ? '<div style="color:var(--sky);margin-top:2px">' + formatDistance(c.distanceM) + '</div>'
        : '';
    return (
      '<div class="community-row clickable" data-id="' +
      c.id +
      '" style="cursor:pointer">' +
      '<div class="community-dot">' +
      antIcon('home-outlined', 20) +
      '</div>' +
      '<div style="flex:1;min-width:0">' +
      '<div style="font-weight:600;display:flex;align-items:center;gap:6px;flex-wrap:wrap">' +
      '<span>' +
      c.name +
      '</span>' +
      (tags ? '<span class="community-tags">' + tags + '</span>' : '') +
      '</div>' +
      '<div style="font-size:12px;color:var(--sub);margin-top:2px">' +
      c.address +
      '</div>' +
      '</div>' +
      '<div style="text-align:right;font-size:12px;color:var(--sub);flex-shrink:0;margin-left:8px">' +
      dist +
      '<div style="color:var(--mint);margin-top:2px">' +
      (c.rentableVehicleCount != null ? c.rentableVehicleCount : countRentableVehicles(c.id)) +
      ' 辆可租</div>' +
      '<div style="margin-top:4px">¥' +
      (c.perUsePrice / 100).toFixed(2) +
      '/次</div>' +
      '</div></div>'
    );
  }

  function bindRows(container) {
    if (!container) return;
    container.querySelectorAll('[data-id]').forEach(function (el) {
      el.addEventListener('click', function () {
        Store.setCommunityId(el.dataset.id);
        var c = getCommunity(el.dataset.id);
        lastCommunityId = el.dataset.id;
        if (resultTip) {
          resultTip.style.display = 'block';
          resultTip.textContent =
            '已选择「' + (c ? c.name : el.dataset.id) + '」，正式环境将返回首页。';
        }
        renderAll(searchInput ? searchInput.value : '');
      });
    });
  }

  function renderLastOutsideNearby(nearbyIds) {
    if (!lastWrap) return;
    if (!lastCommunityId) {
      lastWrap.style.display = 'none';
      return;
    }
    if (nearbyIds && nearbyIds[lastCommunityId]) {
      lastWrap.style.display = 'none';
      return;
    }
    var c = getCommunity(lastCommunityId);
    if (!c || !c.enabled) {
      lastWrap.style.display = 'none';
      return;
    }
    var withDist = Object.assign({}, c, {
      rentableVehicleCount: countRentableVehicles(c.id),
      distanceM: loc ? haversineM(loc.lat, loc.lng, c.lat, c.lng) : null,
    });
    lastWrap.style.display = 'block';
    lastWrap.querySelector('.section-title').textContent = '上次选择';
    var card = lastWrap.querySelector('.card');
    card.innerHTML = renderRow(withDist, {});
    bindRows(card);
  }

  function renderNearby() {
    if (!nearbyWrap) return;
    var titleEl = nearbyWrap.querySelector('.section-title');
    var card = nearbyWrap.querySelector('.card');

    if (!loc) {
      if (locBanner) locBanner.style.display = 'block';
      titleEl.textContent = '附近小区';
      card.innerHTML =
        '<div class="empty-state" style="padding:20px">' +
        '<div class="empty-icon">' +
        antIcon('environment-outlined', 40) +
        '</div>' +
        '<p>无法获取定位</p>' +
        '<p style="margin-top:8px;font-size:12px">请开启定位权限后重试，或通过上方搜索选择小区</p>' +
        '<button type="button" class="btn btn-mint" id="btn-retry-loc" style="margin-top:14px">去开启定位</button>' +
        '</div>';
      var retry = document.getElementById('btn-retry-loc');
      if (retry) {
        retry.addEventListener('click', function () {
          alert('正式环境：引导用户至系统设置开启定位，或再次调用 wx.getLocation / 授权。');
        });
      }
      renderLastOutsideNearby(null);
      return;
    }

    if (locBanner) locBanner.style.display = 'none';
    var list = getNearbyCommunities(loc.lat, loc.lng, radiusM);
    titleEl.textContent = '附近小区（' + radiusKm + ' km 内）';

    if (!list.length) {
      card.innerHTML =
        '<div class="empty-state" style="padding:20px">' +
        '<p>附近暂无开通小区</p>' +
        '<p style="margin-top:8px;font-size:12px">可通过上方搜索查找全部已开通小区</p>' +
        '</div>';
      renderLastOutsideNearby({});
      return;
    }

    var nearbyIds = {};
    list.forEach(function (c) {
      nearbyIds[c.id] = true;
    });
    card.innerHTML = list
      .map(function (c, i) {
        return renderRow(c, { nearest: i === 0 });
      })
      .join('');
    bindRows(card);
    renderLastOutsideNearby(nearbyIds);
  }

  function renderSearch(keyword) {
    if (!searchWrap) return;
    var k = (keyword || '').trim();
    var card = searchWrap.querySelector('.card');
    var titleEl = searchWrap.querySelector('.section-title');

    if (!k) {
      searchWrap.style.display = 'none';
      nearbyWrap.style.display = 'block';
      if (lastWrap && lastCommunityId) {
        /* last visibility decided in renderNearby */
      }
      return;
    }

    nearbyWrap.style.display = 'none';
    if (lastWrap) lastWrap.style.display = 'none';
    searchWrap.style.display = 'block';
    titleEl.textContent = '搜索结果';
    var list = searchCommunities(k, loc);
    if (!list.length) {
      card.innerHTML =
        '<div class="empty-state" style="padding:20px">未找到匹配小区，请换个关键词</div>';
      return;
    }
    card.innerHTML = list.map(function (c) {
      return renderRow(c, {});
    }).join('');
    bindRows(card);
  }

  function renderAll(keyword) {
    renderNearby();
    renderSearch(keyword);
  }

  if (searchInput) {
    searchInput.addEventListener('input', function () {
      renderAll(searchInput.value);
    });
  }

  renderAll('');
})();
