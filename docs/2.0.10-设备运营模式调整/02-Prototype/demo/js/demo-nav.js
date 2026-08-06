/** 兼容旧引用：由本版本 version-nav.js 统一渲染侧栏 */
function demoAutoBoot() {
  var body = document.body;
  if (!body) return;
  var navId = body.getAttribute('data-version-nav') || body.getAttribute('data-demo-nav');
  if (!navId) return;
  if (!body.getAttribute('data-version-nav')) {
    body.setAttribute('data-version-nav', navId);
  }
  if (typeof bootVersionNav === 'function') bootVersionNav();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', demoAutoBoot);
} else {
  demoAutoBoot();
}
