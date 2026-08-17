/** 移动端居中确认弹窗（Demo 共用，挂载于 .phone-shell 内居中） */
function mountPhoneModalOverlay(overlay) {
  var shell = document.querySelector('.phone-shell');
  if (shell) {
    shell.appendChild(overlay);
  } else {
    document.body.appendChild(overlay);
  }
  return overlay;
}

function showMobileConfirm(options) {
  var overlay = document.createElement('div');
  overlay.className = 'overlay-sheet';
  overlay.innerHTML =
    '<div class="modal-sheet" role="dialog" aria-modal="true">' +
    '<h3>' + (options.title || '提示') + '</h3>' +
    '<p>' + (options.message || '') + '</p>' +
    '<div class="modal-sheet-actions">' +
    '<button type="button" class="sheet-btn sheet-btn-confirm" id="sheet-confirm">' +
    (options.confirmText || '确定') +
    '</button>' +
    '<button type="button" class="sheet-btn sheet-btn-cancel" id="sheet-cancel">' +
    (options.cancelText || '取消') +
    '</button></div></div>';
  mountPhoneModalOverlay(overlay);

  function close() {
    overlay.remove();
  }

  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) close();
  });
  overlay.querySelector('#sheet-cancel').addEventListener('click', close);
  overlay.querySelector('#sheet-confirm').addEventListener('click', function () {
    if (options.onConfirm) {
      var result = options.onConfirm(overlay.querySelector('.modal-sheet'));
      if (result === false) return;
    }
    close();
  });
}

/** 居中弹窗 · 自定义 HTML 内容 */
function showMobileSheet(options) {
  var overlay = document.createElement('div');
  overlay.className = 'overlay-sheet';
  overlay.innerHTML =
    '<div class="modal-sheet modal-sheet-tall" role="dialog" aria-modal="true">' +
    '<h3>' + (options.title || '提示') + '</h3>' +
    '<div class="modal-sheet-body" id="sheet-body"></div>' +
    '<div class="modal-sheet-actions">' +
    '<button type="button" class="sheet-btn sheet-btn-confirm" id="sheet-confirm">' +
    (options.confirmText || '确定') +
    '</button>' +
    (options.cancelText === '' ? '' : '<button type="button" class="sheet-btn sheet-btn-cancel" id="sheet-cancel">' + (options.cancelText || '取消') + '</button>') +
    '</div></div>';
  mountPhoneModalOverlay(overlay);
  var bodyEl = overlay.querySelector('#sheet-body');
  if (options.contentHtml) bodyEl.innerHTML = options.contentHtml;

  function close() {
    overlay.remove();
  }

  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) close();
  });
  var cancelBtn = overlay.querySelector('#sheet-cancel');
  if (cancelBtn) cancelBtn.addEventListener('click', close);
  if (options.onOpen) options.onOpen(bodyEl);
  overlay.querySelector('#sheet-confirm').addEventListener('click', function () {
    if (options.onConfirm) {
      var result = options.onConfirm(bodyEl);
      if (result === false) return;
    }
    close();
  });
}

/** 仿微信 wx.requestSubscribeMessage 居中弹窗 */
function showWxSubscribeModal(options) {
  var overlay = document.createElement('div');
  overlay.className = 'overlay wx-subscribe-overlay';
  overlay.innerHTML =
    '<div class="wx-subscribe-modal" role="dialog" aria-modal="true">' +
    '<div class="wx-subscribe-modal-hd">订阅一次以下消息通知</div>' +
    '<div class="wx-subscribe-modal-sub">车辆送达时将提醒您及时取货</div>' +
    '<div class="wx-subscribe-modal-bd">' +
    '<label class="wx-subscribe-template">' +
    '<input type="checkbox" class="wx-subscribe-template-input" checked disabled />' +
    '<span class="wx-subscribe-template-check">' + (typeof antIcon === 'function' ? antIcon('check-outlined', 12) : '') + '</span>' +
    '<span class="wx-subscribe-template-body">' +
    '<span class="wx-subscribe-template-name">取货提醒</span>' +
    '<span class="wx-subscribe-template-preview">' +
    '车辆号 ' + (options.carNumber || 'T7-id043') + '<br/>' +
    '货件数 1<br/>' +
    '停靠点 ' + (options.pickupPoint || '送达地址') + '<br/>' +
    '货单ID ' + (options.orderNo || 'RO…') + '<br/>' +
    '备注 请在10分钟内取货，超时车辆将自动返回' +
    '</span>' +
    '</span></label></div>' +
    '<div class="wx-subscribe-modal-ft">' +
    '<button type="button" class="wx-subscribe-modal-btn cancel" id="wx-sub-cancel">取消</button>' +
    '<button type="button" class="wx-subscribe-modal-btn allow" id="wx-sub-allow">允许</button>' +
    '</div></div>';
  mountPhoneModalOverlay(overlay);

  function close() {
    overlay.remove();
  }

  overlay.addEventListener('click', function (e) {
    if (e.target === overlay) close();
  });
  overlay.querySelector('#wx-sub-cancel').addEventListener('click', function () {
    close();
    if (options.onCancel) options.onCancel();
  });
  overlay.querySelector('#wx-sub-allow').addEventListener('click', function () {
    close();
    if (options.onAllow) options.onAllow();
  });
}

if (typeof window !== 'undefined') {
  window.mountPhoneModalOverlay = mountPhoneModalOverlay;
  window.showMobileSheet = showMobileSheet;
  window.showMobileConfirm = showMobileConfirm;
  window.showWxSubscribeModal = showWxSubscribeModal;
}
