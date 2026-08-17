/** 外卖收货地址簿 · 越凡逻辑 */
var TAKEOUT_ADDRESS_KEY = 'takeout_demo_addresses_v1';
var TAKEOUT_LOAD_SESSION_KEY = 'takeout_rider_load_session_v1';

function getUserCabinetCode() {
  var profile = typeof Store !== 'undefined' ? Store.getUserProfile() : {};
  if (profile && profile.cabinetCode) return String(profile.cabinetCode);
  var phone = typeof Store !== 'undefined' ? Store.getBoundPhone() : '';
  if (!phone && typeof MOCK !== 'undefined') phone = MOCK.userPhone || '';
  phone = String(phone || '').replace(/\D/g, '');
  if (phone.length >= 4) return phone.slice(-4);
  return '';
}

function getCabinetCodeSource() {
  var profile = typeof Store !== 'undefined' ? Store.getUserProfile() : {};
  return (profile && profile.cabinetCodeSource) || 'phone_tail';
}

function maskPhone(phone) {
  var p = String(phone || '').replace(/\D/g, '');
  if (p.length < 7) return p;
  return p.slice(0, 3) + '****' + p.slice(-4);
}

function readTakeoutAddresses() {
  try {
    var raw = localStorage.getItem(TAKEOUT_ADDRESS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return [];
}

function writeTakeoutAddresses(list) {
  localStorage.setItem(TAKEOUT_ADDRESS_KEY, JSON.stringify(list));
}

function buildAddressText(communityName, destinationRoom) {
  if (!destinationRoom) return communityName || '';
  return (communityName || '') + ' ' +
    (destinationRoom.buildingName || '') +
    (destinationRoom.unitName || '') +
    (destinationRoom.roomName || '');
}

var TakeoutAddressStore = {
  list: function (communityId) {
    return readTakeoutAddresses().filter(function (a) {
      return !communityId || a.communityId === communityId;
    });
  },

  listAll: function () {
    return readTakeoutAddresses();
  },

  get: function (id) {
    return readTakeoutAddresses().find(function (a) { return a.id === id; }) || null;
  },

  hasAny: function (communityId) {
    return this.list(communityId).length > 0;
  },

  getDefault: function (communityId) {
    var list = this.list(communityId);
    return list.find(function (a) { return a.isDefault; }) || list[0] || null;
  },

  save: function (payload) {
    var list = readTakeoutAddresses();
    var cabinetCode = getUserCabinetCode();
    var community = typeof getCommunity === 'function' ? getCommunity(payload.communityId) : null;
    var communityName = community ? community.name : '';
    var item = {
      id: payload.id || ('addr_' + Date.now()),
      communityId: payload.communityId,
      recipientName: String(payload.recipientName || '').trim(),
      recipientPhone: String(payload.recipientPhone || '').trim(),
      buildingId: payload.buildingId,
      unitId: payload.unitId,
      roomId: payload.roomId,
      destinationRoom: payload.destinationRoom,
      addressText: payload.addressText || buildAddressText(communityName, payload.destinationRoom),
      isDefault: !!payload.isDefault,
      cabinetCode: cabinetCode,
      accountPhone: typeof Store !== 'undefined' ? Store.getBoundPhone() : '',
      updatedAt: new Date().toISOString(),
    };
    if (!item.recipientName) return { ok: false, message: '请填写收货人姓名' };
    if (!/^1\d{10}$/.test(item.recipientPhone)) return { ok: false, message: '请填写正确的手机号' };
    if (!item.buildingId || !item.unitId || !item.roomId) return { ok: false, message: '请选择房间' };

    var idx = list.findIndex(function (a) { return a.id === item.id; });
    if (idx >= 0) list[idx] = Object.assign({}, list[idx], item);
    else {
      item.createdAt = new Date().toISOString();
      list.push(item);
    }
    if (item.isDefault) {
      list.forEach(function (a) {
        if (a.communityId === item.communityId && a.id !== item.id) a.isDefault = false;
      });
    } else if (!list.some(function (a) { return a.communityId === item.communityId && a.isDefault; })) {
      item.isDefault = true;
    }
    writeTakeoutAddresses(list);
    return { ok: true, address: this.get(item.id) };
  },

  remove: function (id) {
    var list = readTakeoutAddresses().filter(function (a) { return a.id !== id; });
    writeTakeoutAddresses(list);
    return { ok: true };
  },

  setDefault: function (id, communityId) {
    var list = readTakeoutAddresses();
    list.forEach(function (a) {
      if (a.communityId === communityId) a.isDefault = a.id === id;
    });
    writeTakeoutAddresses(list);
    return { ok: true };
  },

  lookupByCabinetCode: function (communityId, code) {
    var c = String(code || '').trim();
    if (!/^\d{4}$/.test(c)) return [];
    return this.list(communityId).filter(function (a) {
      return String(a.cabinetCode || '') === c;
    });
  },
};

function getRiderLoadSession() {
  try {
    var raw = localStorage.getItem(TAKEOUT_LOAD_SESSION_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return null;
}

function setRiderLoadSession(session) {
  if (!session) {
    localStorage.removeItem(TAKEOUT_LOAD_SESSION_KEY);
    return;
  }
  localStorage.setItem(TAKEOUT_LOAD_SESSION_KEY, JSON.stringify(session));
}
