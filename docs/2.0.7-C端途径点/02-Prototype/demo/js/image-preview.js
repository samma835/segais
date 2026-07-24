/** C 端 Demo · 图片点击查看大图（模拟小程序 wx.previewImage） */
function closeImagePreview() {
  var el = document.getElementById('img-preview-overlay');
  if (el) el.remove();
  document.body.style.overflow = '';
}

function openImagePreview(src, alt) {
  if (!src) return;
  closeImagePreview();
  var overlay = document.createElement('div');
  overlay.id = 'img-preview-overlay';
  overlay.className = 'img-preview-overlay';
  overlay.innerHTML =
    '<div class="img-preview-backdrop"></div>' +
    '<div class="img-preview-body">' +
    '<img class="img-preview-img" src="' + src + '" alt="' + (alt || '停靠点图片') + '" />' +
    '</div>' +
    '<button type="button" class="img-preview-close" aria-label="关闭">×</button>';
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';
  overlay.querySelector('.img-preview-backdrop').addEventListener('click', closeImagePreview);
  overlay.querySelector('.img-preview-close').addEventListener('click', closeImagePreview);
}

function bindImagePreview(root) {
  if (!root) return;
  root.querySelectorAll('.img-previewable').forEach(function (img) {
    if (img._previewBound) return;
    img._previewBound = true;
    img.setAttribute('role', 'button');
    img.setAttribute('tabindex', '0');
    img.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openImagePreview(img.getAttribute('data-preview-src') || img.src, img.alt || '停靠点图片');
    });
  });
}

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') closeImagePreview();
});
