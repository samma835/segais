/** 我要取外卖 · 租赁 Banner + 地址双态卡片（越凡逻辑） */

function copyTakeoutHomeText(text) {
  if (typeof copyTakeoutText === 'function') {
    copyTakeoutText(text, '已复制');
    return;
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () {
      if (typeof showTakeoutToast === 'function') showTakeoutToast('已复制');
    });
  }
}

function buildTakeoutStandbyHintHtml() {
  return '<div class="yuefan-standby-card" role="status" aria-label="机器人空闲中">' +
    '<div class="yuefan-standby-left">' +
    '<div class="yuefan-standby-title">机器人空闲中</div>' +
    '<div class="yuefan-standby-row">' +
    '<div class="yuefan-standby-robot" aria-hidden="true">' +
    '<svg viewBox="0 0 48 40" fill="none" xmlns="http://www.w3.org/2000/svg">' +
    '<rect x="8" y="10" width="32" height="22" rx="4" stroke="#1a1a1a" stroke-width="2.2" fill="#fff"/>' +
    '<circle cx="16" cy="20" r="2.5" fill="#1a1a1a"/><circle cx="32" cy="20" r="2.5" fill="#1a1a1a"/>' +
    '<path d="M18 28h12" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>' +
    '<circle cx="12" cy="34" r="3" fill="#1a1a1a"/><circle cx="36" cy="34" r="3" fill="#1a1a1a"/>' +
    '<path d="M24 4v6" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/>' +
  '</svg></div>' +
    '<div class="yuefan-standby-bubble">随时为您服务</div>' +
    '</div></div>' +
    '<div class="yuefan-standby-right">' +
    '<span class="yuefan-standby-rocket" aria-hidden="true">🚀</span>' +
    '<div class="yuefan-standby-go">即刻出发</div>' +
    '</div></div>';
}

function renderTakeoutNoServiceEmpty() {
  return '<div class="yuefan-home-empty">' +
    '<div class="yuefan-home-empty-icon" aria-hidden="true">🤖</div>' +
    '<p class="yuefan-home-empty-title">当前小区暂未开通外卖配送</p>' +
    '<p class="sub">如有需求，请联系400-123-4567开通服务</p>' +
    '</div>';
}

function buildTakeoutServiceInfoHtml(communityId) {
  var info = aggregateTakeoutServiceInfo(communityId);
  var priceText = info.hasService ? info.priceText : '—';
  var hoursText = info.hasService ? info.serviceHoursText : '—';
  return '<div class="yuefan-home-service-box">' +
    '<div class="yuefan-home-service-row">' +
    '<span class="yuefan-svc-icon">¥</span>' +
    '<span>收费标准：' + priceText + '</span>' +
    '</div>' +
    '<div class="yuefan-home-service-row">' +
    '<span class="yuefan-svc-icon yuefan-svc-icon-clock">⏱</span>' +
    '<span>服务时段：' + hoursText + '</span>' +
    '</div>' +
    '</div>';
}

function buildTakeoutUsageGuideHtml() {
  return '<a href="javascript:void(0)" class="yuefan-home-guide" id="yuefan-usage-guide">' +
    '使用指南 <span class="yuefan-guide-q" aria-hidden="true">?</span></a>';
}

function bindTakeoutUsageGuide() {
  var guide = document.getElementById('yuefan-usage-guide');
  if (!guide) return;
  guide.onclick = function () {
    if (typeof openTakeoutUsageGuideSheet === 'function') openTakeoutUsageGuideSheet();
  };
}

function renderTakeoutUnboundCard(communityId, hasService) {
  return (hasService ? buildTakeoutStandbyHintHtml() : '') +
    '<div class="yuefan-home-card">' +
    '<div class="yuefan-home-bind-row">' +
    '<div class="yuefan-home-bind-copy">' +
    '<p class="yuefan-home-bind-line1">不想下楼取<span class="yuefan-accent-orange">外卖</span></p>' +
    '<p class="yuefan-home-bind-line2">机器人 <em>3分钟</em> 送外卖上楼</p>' +
    '</div>' +
    '<a href="takeout-address-edit.html" class="yuefan-home-bind-pill-btn">绑定地址 &gt;</a>' +
    '</div>' +
    buildTakeoutServiceInfoHtml(communityId) +
    buildTakeoutUsageGuideHtml() +
    '</div>';
}

function renderTakeoutBoundCard(communityId, hasService) {
  var cabinetCode = getUserCabinetCode() || '—';
  var copyText = buildRiderCopyText(cabinetCode);
  var copyIcon = typeof antIcon === 'function' ? antIcon('copy-outlined', 14) : '';
  return (hasService ? buildTakeoutStandbyHintHtml() : '') +
    '<div class="yuefan-home-card">' +
    '<div class="yuefan-home-code-head">' +
    '<span class="yuefan-home-code-label">机器人配送码：</span>' +
    '<a href="takeout-address-list.html" class="yuefan-home-addr-link">地址管理 &gt;</a>' +
    '</div>' +
    '<div class="yuefan-home-code-box">' +
    '<div class="yuefan-home-code-text">' + copyText + '</div>' +
    '<button type="button" class="yuefan-home-copy-btn" id="btn-copy-rider-code">' + copyIcon + '复制</button>' +
    '</div>' +
    buildTakeoutServiceInfoHtml(communityId) +
    buildTakeoutUsageGuideHtml() +
    '</div>';
}

function renderTakeoutYuefanCard(communityId) {
  var root = document.getElementById('takeout-yuefan-root');
  if (!root) return;
  var hasService = typeof Store !== 'undefined' && Store.communityHasTakeoutService
    ? Store.communityHasTakeoutService(communityId)
    : false;
  if (!hasService) {
    root.innerHTML = renderTakeoutNoServiceEmpty();
    return;
  }
  var hasAddress = TakeoutAddressStore.hasAny(communityId);
  root.innerHTML = hasAddress
    ? renderTakeoutBoundCard(communityId, true)
    : renderTakeoutUnboundCard(communityId, true);

  var copyBtn = document.getElementById('btn-copy-rider-code');
  if (copyBtn) {
    copyBtn.onclick = function () {
      copyTakeoutHomeText(buildRiderCopyText(getUserCabinetCode()));
    };
  }
  bindTakeoutUsageGuide();
}

function renderTakeoutHomeBanner(communityId) {
  var bannerRoot = document.getElementById('takeout-banner-root');
  if (!bannerRoot || typeof renderTakeoutSceneBannerHtml !== 'function') return;
  bannerRoot.innerHTML = renderTakeoutSceneBannerHtml(communityId);
}

function initTakeoutHomePage() {
  try {
    var params = new URLSearchParams(location.search);
    var communityParam = params.get('community');
    if (communityParam) Store.setCommunityId(communityParam);
  } catch (e) { /* ignore */ }

  if (!Store.getCommunityId()) Store.setCommunityId('c1');
  if (!Store.isPhoneBound() && MOCK.userPhone) {
    Store.setPhoneBound(MOCK.userPhone);
  }
  var community = Store.getCommunity();
  if (!community) {
    Store.setCommunityId('c1');
    community = Store.getCommunity();
  }

  renderTakeoutHomeBanner(community.id);

  var tierRoot = document.getElementById('demo-price-tier-root');
  if (tierRoot && typeof buildDemoPriceTierSwitcherHtml === 'function') {
    tierRoot.innerHTML = buildDemoPriceTierSwitcherHtml();
    bindDemoPriceTierSwitcher(function () {
      renderTakeoutYuefanCard(community.id);
    });
  }

  renderTakeoutYuefanCard(community.id);

  var tipEl = document.getElementById('takeout-tip');
  if (tipEl) tipEl.style.display = 'none';
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initTakeoutHomePage);
else initTakeoutHomePage();

window.addEventListener('pageshow', function (e) {
  if (e.persisted) initTakeoutHomePage();
});
