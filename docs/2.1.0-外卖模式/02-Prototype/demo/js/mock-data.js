/** C 端共享运力 Demo · Mock 数据 */
const MOCK = {
  /** 服务端配置 communityMatchRadiusKm，默认 5 */
  communityMatchRadiusKm: 5,
  locationAvailable: true,
  userLocation: { lat: 30.2741, lng: 120.1551 },
  doorAutoCloseSeconds: 180,
  customerServicePhone: '400-888-6688',
  operatorPhone: '400-888-6688',
  userPhone: '18321451454',
  communities: [
    { id: 'c1', name: '阳光花园', lat: 30.275, lng: 120.156, address: '杭州市西湖区文一西路', enabled: true, perUsePrice: 100, perStopPrice: 100, waypointStayMinutes: 10, perUseDurationDesc: '30 分钟内须发车', rentalBannerUrl: 'assets/rental-home/images/294c05194d546473d6d298e4d576a8fd.png', takeoutBannerUrl: 'assets/rental-home/images/79793c2c8881edc44f61d25d4a32d907.png' },
    { id: 'c2', name: '翠苑一区', lat: 30.278, lng: 120.148, address: '杭州市西湖区翠苑街道', enabled: true, perUsePrice: 120, perUseDurationDesc: '30 分钟内须发车', rentalBannerUrl: 'assets/rental-home/images/294c05194d546473d6d298e4d576a8fd.png', takeoutBannerUrl: 'assets/rental-home/images/294c05194d546473d6d298e4d576a8fd.png' },
    { id: 'c3', name: '星河湾', lat: 30.29, lng: 120.17, address: '杭州市余杭区', enabled: true, perUsePrice: 150, perUseDurationDesc: '30 分钟内须发车' },
    { id: 'c4', name: '钱江新城府', lat: 30.246, lng: 120.21, address: '杭州市江干区钱江路', enabled: true, perUsePrice: 100, perStopPrice: 100, waypointStayMinutes: 10, perUseDurationDesc: '30 分钟内须发车' },
    { id: 'c5', name: '远郊示范小区', lat: 30.31, lng: 120.2, address: '杭州市临安区（距用户较远，仅搜索可见）', enabled: true, perUsePrice: 100, perUseDurationDesc: '30 分钟内须发车' },
  ],
  addressTree: {
    c1: [
      {
        id: 'b3', name: '3栋',
        units: [
          { id: 'u1', name: '1单元', rooms: [{ id: 'r1202', name: '1202' }, { id: 'r1203', name: '1203' }] },
          { id: 'u2', name: '2单元', rooms: [{ id: 'r602', name: '602' }] },
        ],
      },
      {
        id: 'b5', name: '5栋',
        units: [{ id: 'u1', name: '1单元', rooms: [{ id: 'r502', name: '502' }] }],
      },
    ],
    c2: [
      {
        id: 'b1', name: '1栋',
        units: [{ id: 'u1', name: '2单元', rooms: [{ id: 'r801', name: '801' }] }],
      },
    ],
    c3: [
      {
        id: 'b2', name: '2栋',
        units: [{ id: 'u1', name: '1单元', rooms: [{ id: 'r1101', name: '1101' }] }],
      },
    ],
  },
  /** 工作台站点车辆（可与 C 端小区车辆 id 对应） */
  stationGroups: [
    {
      communityName: '城南雅苑',
      communityId: 'c1',
      vehicles: ['v1', 'v2', 'v3', 'v6'],
    },
    {
      communityName: '翠苑一区',
      communityId: 'c2',
      vehicles: ['v4'],
    },
  ],
  plans: [
    {
      billingType: 'per_use',
      label: '按次',
      price: 1,
      unit: '元/次',
      desc: '支付后 30 分钟内须发车 · 到达后 10 分钟内取货',
    },
    { billingType: 'daily', label: '包天', price: 7, unit: '元/天', desc: '购买当日 24:00 前有效' },
    { billingType: 'weekly', label: '包周', price: 40, unit: '元/周', desc: '购买后 7 日 24:00 前有效' },
  ],
  vehicles: {
    c1: [
      {
        id: 'v1', name: 'T7-id043', sn: 'id043', label: 'T7-id043',
        supportedBusinessModes: ['rental', 'express'],
        stopPointUnitPrice: 1500, perDeliveryPrice: null,
        activeBusinessMode: null,
        deviceStatus: 'standby', online: true,
        batteryPercent: 86, rentable: true, unrentableReason: '',
        rentalOccupied: false,
        slots: [{ id: 's1', status: 'idle' }, { id: 's2', status: 'idle' }],
        pendingOrders: 0, waveStatus: null,
      },
      {
        id: 'v2', name: 'T7-id052', sn: 'id052', label: 'T7-id052',
        supportedBusinessModes: ['rental'],
        stopPointUnitPrice: 1200, perDeliveryPrice: null,
        activeBusinessMode: 'rental',
        deviceStatus: 'delivery_in_progress', online: true,
        batteryPercent: 62, rentable: false, unrentableReason: '使用中',
        rentalOccupied: true,
        slots: [{ id: 's1', status: 'idle' }, { id: 's2', status: 'idle' }],
        pendingOrders: 0, waveStatus: null,
      },
      {
        id: 'v3', name: 'T9-id088', sn: 'id088', label: 'T9-id088',
        supportedBusinessModes: ['express', 'takeout'],
        stopPointUnitPrice: null, perDeliveryPrice: 350,
        activeBusinessMode: 'express',
        deviceStatus: 'loading_in_progress', online: true,
        batteryPercent: 91, rentable: false, unrentableReason: '装货中',
        rentalOccupied: false,
        slots: [{ id: 's1', status: 'loaded' }],
        pendingOrders: 2, waveStatus: 'LOADING',
      },
      {
        id: 'v6', name: '越凡-YF001', sn: 'YF001', label: '越凡-YF001',
        supplier: '越凡',
        supportedBusinessModes: ['takeout'],
        stopPointUnitPrice: null, perDeliveryPrice: 0,
        takeoutPlacementPointId: 'sp1',
        takeoutServiceStart: '09:00',
        takeoutServiceEnd: '20:00',
        activeBusinessMode: null,
        deviceStatus: 'standby', online: true,
        batteryPercent: 78, rentable: true, unrentableReason: '',
        rentalOccupied: false,
        slots: [{ id: 's1', status: 'idle' }],
        pendingOrders: 0, waveStatus: null,
      },
    ],
    c2: [
      {
        id: 'v4', name: '翠苑 R-001', sn: 'R-004', label: '翠苑 R-001',
        supportedBusinessModes: ['rental', 'express', 'takeout'],
        stopPointUnitPrice: 1000, perDeliveryPrice: 500,
        takeoutPlacementPointId: 'sp4',
        takeoutServiceStart: '09:00',
        takeoutServiceEnd: '20:00',
        deviceStatus: 'under_recall', online: true,
        batteryPercent: 45, rentable: false, unrentableReason: '返航中',
        rentalOccupied: false,
        slots: [{ id: 's1', status: 'idle' }],
        pendingOrders: 0, waveStatus: null,
      },
    ],
    c3: [
      {
        id: 'v5', name: 'T7-id099', sn: 'id099', label: 'T7-id099',
        supportedBusinessModes: ['rental'],
        stopPointUnitPrice: 800, perDeliveryPrice: null,
        deviceStatus: 'standby', online: true,
        batteryPercent: 72, rentable: true, unrentableReason: '',
        rentalOccupied: false,
        slots: [{ id: 's1', status: 'idle' }],
        pendingOrders: 0, waveStatus: null,
      },
    ],
  },
  takeoutPlacementPoints: {
    c1: [
      { id: 'sp-gate-1', pointType: 'stop', displayName: '阳光花园 南门外卖放置点', stopPointId: 'sp-gate-1' },
      { id: 'sp-club-1', pointType: 'stop', displayName: '阳光花园 会所旁', stopPointId: 'sp-club-1' },
    ],
    c2: [
      { id: 'sp-c2-1', pointType: 'stop', displayName: '翠苑一区 北门', stopPointId: 'sp-c2-1' },
    ],
  },
  itemTypes: [
    { id: 'express', label: '快递', icon: 'inbox-outlined' },
    { id: 'takeout', label: '外卖', icon: 'coffee-outlined' },
    { id: 'fresh', label: '生鲜', icon: 'apple-outlined' },
    { id: 'medicine', label: '药品', icon: 'medicine-box-outlined' },
    { id: 'other', label: '其他', icon: 'ellipsis-outlined' },
  ],
  bDeliveredOrders: [
    { id: 'b1', address: '3栋1单元602', slot: '1号上', waybill: '11431183', deliveredAt: '2026-06-11 15:15' },
    { id: 'b2', address: '5栋2单元302', slot: '2号下', waybill: 'YT8829103', deliveredAt: '2026-06-10 09:42' },
  ],
  stationUser: {
    isStationMember: true,
    isLeader: true,
    stationName: '城南雅苑兔喜站',
    verified: true,
    tuxiBound: false,
  },
};

var PAY_STATUS_LABEL = {
  unpaid: '未支付',
  paying: '支付中',
  success: '支付成功',
  failed: '支付失败',
};

var REFUND_STATUS_LABEL = {
  refunding: '退款中',
  refunded: '已退款',
  failed: '退款失败',
};

function getOrderPayNo(order) {
  if (!order) return '';
  return order.payNo || order.payTransactionId || '';
}

function getOrderRefundNo(order) {
  if (!order) return '';
  return order.refundNo || order.refundTransactionId || '';
}

function resolveOrderPayStatus(order) {
  if (!order) return '';
  if (order.payStatus) return order.payStatus;
  if (order.status === 'pending_pay') return 'unpaid';
  if (order.status === 'paying') return 'paying';
  if (order.paidAt || getOrderPayNo(order)) return 'success';
  return '';
}

function hasRefundInfo(order) {
  if (!order) return false;
  var rs = order.refundStatus;
  if (rs && rs !== 'none') return true;
  return !!(getOrderRefundNo(order) || order.refundedAt);
}

function shouldShowPaymentInfo(order) {
  if (!order || order.status === 'pending_pay') return false;
  if (order.status === 'paying' || resolveOrderPayStatus(order) === 'paying') return true;
  return !!(order.paidAt || getOrderPayNo(order) || resolveOrderPayStatus(order) === 'success');
}

function payStatusLabel(status) {
  return PAY_STATUS_LABEL[status] || status || '—';
}

function refundStatusLabel(status) {
  if (!status || status === 'none') return '—';
  return REFUND_STATUS_LABEL[status] || status;
}

function haversineM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

function getUserLocation() {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('noLoc') === '1') {
    return null;
  }
  if (MOCK.locationAvailable === false) return null;
  return MOCK.userLocation;
}

function getMatchRadiusMeters() {
  const km = Number(MOCK.communityMatchRadiusKm);
  const safeKm = Number.isFinite(km) && km > 0 ? km : 5;
  return Math.round(safeKm * 1000);
}

function getMatchRadiusKm() {
  return getMatchRadiusMeters() / 1000;
}

function vehicleHasRentalMode(v) {
  if (typeof vehicleSupportsMode === 'function') return vehicleSupportsMode(v, 'rental');
  if (v.supportedBusinessModes && v.supportedBusinessModes.length) {
    return v.supportedBusinessModes.indexOf('rental') >= 0;
  }
  return v.operationMode === 'rental';
}

function countRentableVehicles(communityId) {
  if (typeof Store !== 'undefined' && typeof Store.getHomeVehicleList === 'function') {
    return Store.getHomeVehicleList(communityId).rentable.length;
  }
  return (MOCK.vehicles[communityId] || []).filter(function (v) {
    return vehicleHasRentalMode(v) && v.rentable;
  }).length;
}

function getNearestCommunityId(loc) {
  if (!loc) return null;
  const sorted = MOCK.communities
    .filter((c) => c.enabled)
    .map((c) => ({
      ...c,
      distanceM: haversineM(loc.lat, loc.lng, c.lat, c.lng),
    }))
    .sort((a, b) => a.distanceM - b.distanceM);
  return sorted[0]?.id || null;
}

function getNearbyCommunities(lat, lng, radiusM) {
  const radius = radiusM != null ? radiusM : getMatchRadiusMeters();
  return MOCK.communities
    .map((c) => ({
      ...c,
      distanceM: haversineM(lat, lng, c.lat, c.lng),
      rentableVehicleCount: countRentableVehicles(c.id),
    }))
    .filter((c) => c.distanceM <= radius)
    .sort((a, b) => a.distanceM - b.distanceM);
}

function searchCommunities(keyword, loc) {
  const k = (keyword || '').trim();
  if (!k) return [];
  const baseLoc = loc || getUserLocation();
  return MOCK.communities
    .filter((c) => c.name.includes(k))
    .map((c) => ({
      ...c,
      distanceM: baseLoc
        ? haversineM(baseLoc.lat, baseLoc.lng, c.lat, c.lng)
        : null,
      rentableVehicleCount: countRentableVehicles(c.id),
    }))
    .sort((a, b) => {
      if (a.distanceM == null && b.distanceM == null) return 0;
      if (a.distanceM == null) return 1;
      if (b.distanceM == null) return -1;
      return a.distanceM - b.distanceM;
    });
}

function getEnabledCommunities() {
  return MOCK.communities
    .filter(function (c) { return c.enabled; })
    .map(function (c) {
      return Object.assign({}, c, { rentableVehicleCount: countRentableVehicles(c.id) });
    });
}

function getCommunity(id) {
  return MOCK.communities.find((c) => c.id === id);
}

function getVehicles(communityId) {
  return MOCK.vehicles[communityId] || [];
}

function getVehicle(vehicleId) {
  for (const list of Object.values(MOCK.vehicles)) {
    const v = list.find((x) => x.id === vehicleId);
    if (v) return v;
  }
  return null;
}

function formatDistance(m) {
  if (m == null || !Number.isFinite(m)) return '';
  if (m < 1000) return Math.round(m) + ' m';
  return (m / 1000).toFixed(1) + ' km';
}

function maskPhone(phone) {
  var s = String(phone || '');
  if (s.length === 11) return s.slice(0, 3) + '****' + s.slice(7);
  return s;
}

function statusLabel(status) {
  if (typeof normalizeTakeoutOrderStatus === 'function') {
    status = normalizeTakeoutOrderStatus(status);
  }
  if (typeof TAKEOUT_ORDER_STATUS_LABEL !== 'undefined' && TAKEOUT_ORDER_STATUS_LABEL[status]) {
    return TAKEOUT_ORDER_STATUS_LABEL[status];
  }
  const map = {
    pending_pay: '待支付',
    paying: '支付中',
    pending_depart: '准备发车',
    in_progress: '进行中',
    completed: '已完成',
    cancelled: '已取消',
    timeout_closed: '超时关闭',
    PENDING_LOAD: '待装货',
    DELIVERING: '配送中',
    PENDING_PICKUP: '待取货',
    COMPLETED: '已完成',
    CANCELLED: '已取消',
    TIMEOUT_CLOSED: '超时关闭',
  };
  return map[status] || '—';
}

function billingLabel(type) {
  const p = MOCK.plans.find((x) => x.billingType === type);
  return p ? p.label : type;
}

/** 与 [无人车状态梳理.md](../现状总结/无人车状态梳理.md) DeviceStatusEnum 对齐 */
const DEVICE_STATUS_LABEL = {
  standby: '待命',
  loading_in_progress: '装货中',
  departing: '发车中',
  delivery_in_progress: '配送中',
  under_recall: '召回中',
};

const ACTIVE_RENTAL_STATUSES = ['pending_pay', 'paying', 'PENDING_LOAD', 'pending_depart', 'DELIVERING', 'PENDING_PICKUP'];
const ACTIVE_WAVE_STATUSES = ['LOADING', 'DEPARTING', 'DEPARTED', 'RECALLING', 'RECALLED', 'BACKED'];

function normalizeDeviceStatus(vehicle) {
  if (vehicle && vehicle.deviceStatus) return vehicle.deviceStatus;
  const legacy = {
    充电中: 'standby',
    待命: 'standby',
    装货中: 'loading_in_progress',
    发车中: 'departing',
    配送中: 'delivery_in_progress',
    召回中: 'under_recall',
  };
  return legacy[vehicle && vehicle.vehicleStatus] || 'standby';
}

function deviceStatusLabel(codeOrVehicle) {
  const code = typeof codeOrVehicle === 'string' ? codeOrVehicle : normalizeDeviceStatus(codeOrVehicle);
  return DEVICE_STATUS_LABEL[code] || code;
}

function getVehicleDisplayStatus(vehicle) {
  return deviceStatusLabel(normalizeDeviceStatus(vehicle));
}

function vehicleStatusDot(statusOrVehicle) {
  const code =
    typeof statusOrVehicle === 'string' && DEVICE_STATUS_LABEL[statusOrVehicle]
      ? statusOrVehicle
      : normalizeDeviceStatus(typeof statusOrVehicle === 'object' ? statusOrVehicle : { vehicleStatus: statusOrVehicle });
  const map = {
    standby: '#20b2aa',
    loading_in_progress: '#faad14',
    departing: '#fa8c16',
    delivery_in_progress: '#1890ff',
    under_recall: '#ff7875',
  };
  return map[code] || '#999';
}

/** C/B 端「我的」默认头像昵称（对齐 B 端站点管理原型） */
const DEFAULT_USER_PROFILE = {
  nickname: '闪电的领航员',
  avatarGradient: 'linear-gradient(145deg,#ffd4c4,#ffb4a0)',
  avatarIcon: 'user-outlined',
};

const USER_PROFILE_AVATARS = [
  { avatarGradient: 'linear-gradient(145deg,#ffd4c4,#ffb4a0)', avatarIcon: 'user-outlined' },
  { avatarGradient: 'linear-gradient(145deg,#c4e7ff,#9fd4ff)', avatarIcon: 'smile-outlined' },
  { avatarGradient: 'linear-gradient(145deg,#d4f5c4,#a8e6a1)', avatarIcon: 'rocket-outlined' },
  { avatarGradient: 'linear-gradient(145deg,#ffe4b8,#ffc56e)', avatarIcon: 'thunderbolt-outlined' },
  { avatarGradient: 'linear-gradient(145deg,#e8d4ff,#c9a8ff)', avatarIcon: 'star-outlined' },
  { avatarGradient: 'linear-gradient(145deg,#ffd6e7,#ff9ec4)', avatarIcon: 'heart-outlined' },
  { avatarGradient: 'linear-gradient(145deg,#c8f0ff,#7ec8e3)', avatarIcon: 'car-outlined' },
  { avatarGradient: 'linear-gradient(145deg,#ffe8cc,#ffb366)', avatarIcon: 'fire-outlined' },
];

const USER_NICKNAME_ADJS = ['闪电', '极速', '稳健', '可爱', '神秘', '超级', '安静', '敏捷', '幸运', '勇敢'];
const USER_NICKNAME_NOUNS = ['领航员', '快递员', '跑腿侠', '小车长', '配送官', '驭车师', '送货员', '运输官'];

function pickRandomUserProfile(exclude) {
  var last = null;
  for (var i = 0; i < 16; i++) {
    var avatar = USER_PROFILE_AVATARS[Math.floor(Math.random() * USER_PROFILE_AVATARS.length)];
    var adj = USER_NICKNAME_ADJS[Math.floor(Math.random() * USER_NICKNAME_ADJS.length)];
    var noun = USER_NICKNAME_NOUNS[Math.floor(Math.random() * USER_NICKNAME_NOUNS.length)];
    last = {
      nickname: adj + '的' + noun,
      avatarGradient: avatar.avatarGradient,
      avatarIcon: avatar.avatarIcon,
    };
    if (
      !exclude ||
      last.nickname !== exclude.nickname ||
      last.avatarGradient !== exclude.avatarGradient ||
      last.avatarIcon !== exclude.avatarIcon
    ) {
      return last;
    }
  }
  return last || Object.assign({}, DEFAULT_USER_PROFILE);
}
