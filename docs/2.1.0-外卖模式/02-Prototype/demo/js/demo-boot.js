/** Demo 全局引导：确保 MOCK/Store 可用，修复常见 localStorage 脏数据 */
(function () {
  if (typeof MOCK === 'undefined') {
    console.error('[demo-boot] mock-data.js 未加载，页面数据将无法展示');
    if (typeof document !== 'undefined' && document.body) {
      var b = document.createElement('div');
      b.className = 'demo-tip-bar';
      b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;margin:0;border-radius:0;background:#fff2f0;border-color:#ffccc7;color:#a8071a';
      b.textContent = 'Demo 数据加载失败：请检查 mock-data.js 或强制刷新页面（Cmd+Shift+R）';
      document.body.prepend(b);
    }
    return;
  }
  if (typeof Store === 'undefined') {
    console.error('[demo-boot] storage.js 未加载');
    return;
  }

  // 演示环境默认已登录且已绑手机
  Store.setLoggedIn(true);
  if (!Store.isPhoneBound() && MOCK.userPhone) {
    Store.setPhoneBound(MOCK.userPhone);
  }

  // 无小区时默认阳光花园
  if (!Store.getCommunityId()) {
    Store.setCommunityId('c1');
  }

  // 校验小区 id 是否有效
  var community = Store.getCommunity();
  if (!community && MOCK.communities && MOCK.communities.length) {
    Store.setCommunityId(MOCK.communities[0].id);
  }

  // 同步二期途径点页使用的 community 缓存键
  try {
    var c = Store.getCommunity();
    if (c) {
      localStorage.setItem('demo_community', JSON.stringify(c));
    }
  } catch (e) { /* ignore */ }

  (typeof window !== "undefined" ? window : globalThis).__DEMO_BOOT_OK__ = true;
})();
