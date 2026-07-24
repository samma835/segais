/** 侧栏导航：选择小区定位 Demo 变体 */
(function () {
  var NAV = [
    {
      group: '选择小区',
      items: [
        {
          id: 'community-select',
          label: '定位正常',
          href: 'community-select.html',
          icon: 'environment-outlined',
        },
        {
          id: 'community-select-last-near',
          label: '上次选择在半径内',
          href: 'community-select.html?last=c2',
          icon: 'check-circle-outlined',
        },
        {
          id: 'community-select-last-far',
          label: '上次选择在半径外',
          href: 'community-select.html?last=c4',
          icon: 'history-outlined',
        },
        {
          id: 'community-select-noloc',
          label: '无定位 / 拒绝授权',
          href: 'community-select.html?noLoc=1',
          icon: 'disconnect-outlined',
        },
      ],
    },
  ];

  function currentNavId() {
    var params = new URLSearchParams(location.search);
    if (params.get('noLoc') === '1') return 'community-select-noloc';
    if (params.get('last') === 'c4') return 'community-select-last-far';
    if (params.get('last') === 'c2') return 'community-select-last-near';
    var bodyId = document.body.getAttribute('data-demo-nav');
    return bodyId || 'community-select';
  }

  function seedLastFromQuery() {
    var params = new URLSearchParams(location.search);
    var last = params.get('last');
    if (last && typeof Store !== 'undefined') {
      Store.setCommunityId(last);
    }
  }

  function renderSidebar() {
    seedLastFromQuery();
    var active = currentNavId();
    var html =
      '<aside class="demo-sidebar">' +
      '<div class="demo-sidebar-head">' +
      '<div class="demo-sidebar-logo rental">' +
      antIcon('environment-outlined', 20) +
      '</div>' +
      '<div><div class="demo-sidebar-title">选择小区定位</div>' +
      '<div class="demo-sidebar-sub">Demo 变体</div></div></div>' +
      '<nav class="demo-sidebar-nav">';

    NAV.forEach(function (g) {
      html += '<div class="demo-nav-group"><div class="demo-nav-group-title">' + g.group + '</div>';
      g.items.forEach(function (item) {
        var cls = item.id === active ? 'demo-nav-item active' : 'demo-nav-item';
        html +=
          '<a class="' +
          cls +
          '" href="' +
          item.href +
          '"><span class="demo-nav-icon">' +
          antIcon(item.icon, 16) +
          '</span>' +
          item.label +
          '</a>';
      });
      html += '</div>';
    });

    html +=
      '</nav><div class="demo-sidebar-foot">' +
      '<button type="button" class="demo-reset-btn" id="demo-clear-community">清除已选小区</button>' +
      '<p style="font-size:11px;color:#666;margin-top:10px;line-height:1.4">' +
      '<a href="index.html" style="color:#7eb8ff">Demo 入口</a> · ' +
      '<a href="../index.html" style="color:#7eb8ff">版本导航</a></p>' +
      '</div></aside>';

    var layout = document.querySelector('.app-layout');
    if (!layout) return;
    layout.insertAdjacentHTML('afterbegin', html);

    var btn = document.getElementById('demo-clear-community');
    if (btn) {
      btn.addEventListener('click', function () {
        if (typeof Store !== 'undefined') Store.clearCommunity();
        location.href = 'community-select.html';
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderSidebar);
  } else {
    renderSidebar();
  }
})();
