/** 小区维度 · 租赁/外卖首页 Banner 配置 */
var COMMUNITY_BANNER_STORAGE_KEY = 'demo_community_banners_v1';
var DEFAULT_COMMUNITY_BANNER_IMAGE = 'assets/rental-home/images/294c05194d546473d6d298e4d576a8fd.png';

function readCommunityBannerOverrides() {
  try {
    var raw = localStorage.getItem(COMMUNITY_BANNER_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return {};
}

function writeCommunityBannerOverrides(map) {
  localStorage.setItem(COMMUNITY_BANNER_STORAGE_KEY, JSON.stringify(map || {}));
}

function bannerStorageKey(communityId, scene) {
  return String(communityId) + ':' + scene;
}

function getCommunityBanner(communityId, scene) {
  var overrides = readCommunityBannerOverrides();
  var saved = overrides[bannerStorageKey(communityId, scene)];
  if (saved && saved.imageUrl) return saved;
  var community = typeof getCommunity === 'function' ? getCommunity(communityId) : null;
  if (community) {
    if (scene === 'rental' && community.rentalBannerUrl) {
      return { imageUrl: community.rentalBannerUrl, linkUrl: community.rentalBannerLink || '' };
    }
    if (scene === 'takeout' && community.takeoutBannerUrl) {
      return { imageUrl: community.takeoutBannerUrl, linkUrl: community.takeoutBannerLink || '' };
    }
  }
  return { imageUrl: DEFAULT_COMMUNITY_BANNER_IMAGE, linkUrl: '' };
}

function setCommunityBanner(communityId, scene, payload) {
  var map = readCommunityBannerOverrides();
  map[bannerStorageKey(communityId, scene)] = {
    imageUrl: String(payload.imageUrl || '').trim() || DEFAULT_COMMUNITY_BANNER_IMAGE,
    linkUrl: String(payload.linkUrl || '').trim(),
  };
  writeCommunityBannerOverrides(map);
  return map[bannerStorageKey(communityId, scene)];
}

function renderCommunityBannerHtml(communityId, scene) {
  var banner = getCommunityBanner(communityId, scene);
  var img = '<img class="community-banner-img" src="' + banner.imageUrl + '" alt="" />';
  if (banner.linkUrl) {
    return '<a class="community-banner" href="' + banner.linkUrl + '" target="_blank" rel="noopener">' + img + '</a>';
  }
  return '<div class="community-banner">' + img + '</div>';
}

function renderTakeoutSceneBannerHtml(communityId) {
  var banner = getCommunityBanner(communityId, 'rental');
  var img = '<img class="community-banner-img" src="' + banner.imageUrl + '" alt="" />';
  var caption = '<div class="takeout-scene-banner-caption">外卖送到家，不用下楼取</div>';
  var inner = img + caption;
  if (banner.linkUrl) {
    return '<a class="community-banner takeout-scene-banner" href="' + banner.linkUrl + '" target="_blank" rel="noopener">' + inner + '</a>';
  }
  return '<div class="community-banner takeout-scene-banner">' + inner + '</div>';
}
