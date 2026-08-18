/** 运营后台 · C 端用户管理 Demo 数据 */

var ADMIN_C_USER_SEEDS = [
  {
    userId: 'u-18321451454',
    nickname: '闪电的领航员',
    phone: '18321451454',
    registeredAt: '2026-05-20T08:30:00.000Z',
  },
  {
    userId: 'u-13800138000',
    nickname: '极速配送官',
    phone: '13800138000',
    registeredAt: '2026-06-08T14:20:00.000Z',
  },
  {
    userId: 'u-15912345678',
    nickname: '可爱的小车长',
    phone: '15912345678',
    registeredAt: '2026-07-01T09:15:00.000Z',
  },
];

function adminUserIsCancelledOrder(order) {
  return order && order.status === 'CANCELLED';
}

function readAdminTakeoutAddresses() {
  var list = [];
  try {
    var raw = localStorage.getItem('takeout_demo_addresses_v1');
    if (raw) list = JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return list;
}

function getAdminUserAddressSeeds() {
  return [
    {
      id: 'seed-addr-138',
      accountPhone: '13800138000',
      recipientName: '张先生',
      recipientPhone: '13800138000',
      communityId: 'c2',
      addressText: '翠苑一区 1栋2单元801',
      isDefault: true,
      createdAt: '2026-06-10T10:00:00.000Z',
    },
    {
      id: 'seed-addr-159-1',
      accountPhone: '15912345678',
      recipientName: '李女士',
      recipientPhone: '15912345678',
      communityId: 'c1',
      addressText: '阳光花园 3栋1单元1202',
      isDefault: true,
      createdAt: '2026-07-05T11:20:00.000Z',
    },
    {
      id: 'seed-addr-159-2',
      accountPhone: '15912345678',
      recipientName: '李女士',
      recipientPhone: '15912345678',
      communityId: 'c4',
      addressText: '钱江新城府 2栋1单元501',
      isDefault: false,
      createdAt: '2026-07-12T09:40:00.000Z',
    },
  ];
}

function listAdminUserRawAddresses(phone) {
  if (!phone) return [];
  var normalized = String(phone).replace(/\D/g, '');
  var fromStore = readAdminTakeoutAddresses().filter(function (a) {
    var ap = String(a.accountPhone || '').replace(/\D/g, '');
    var rp = String(a.recipientPhone || '').replace(/\D/g, '');
    return ap === normalized || rp === normalized;
  });
  var seedIds = {};
  fromStore.forEach(function (a) { if (a.id) seedIds[a.id] = true; });
  getAdminUserAddressSeeds().forEach(function (a) {
    var ap = String(a.accountPhone || '').replace(/\D/g, '');
    if (ap === normalized && !seedIds[a.id]) fromStore.push(a);
  });
  return fromStore;
}

function enrichAdminUserAddress(addr) {
  var community = typeof getCommunity === 'function' ? getCommunity(addr.communityId) : null;
  return {
    id: addr.id,
    recipientName: addr.recipientName || '—',
    recipientPhone: addr.recipientPhone || '—',
    communityId: addr.communityId,
    communityName: community ? community.name : addr.communityId || '—',
    addressText: addr.addressText || '—',
    isDefault: !!addr.isDefault,
    createdAt: addr.createdAt || addr.updatedAt || null,
  };
}

function getAdminUserAddresses(phone) {
  return listAdminUserRawAddresses(phone)
    .map(enrichAdminUserAddress)
    .sort(function (a, b) {
      if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
      var ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      var tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
}

function countAdminUserAddresses(phone) {
  return listAdminUserRawAddresses(phone).length;
}

function enrichAdminCUser(base) {
  var user = Object.assign({
    rentalOrderCount: 0,
    takeoutOrderCount: 0,
    addressCount: 0,
    lastOrderAt: null,
  }, base);
  user.addressCount = countAdminUserAddresses(user.phone);
  return user;
}

function getAdminCUsers() {
  var map = {};
  ADMIN_C_USER_SEEDS.forEach(function (u) {
    map[u.phone] = enrichAdminCUser(Object.assign({}, u));
  });

  if (typeof getAdminCOrders === 'function') {
    getAdminCOrders().forEach(function (o) {
      var phone = String(o.userPhone || '').replace(/\D/g, '');
      if (!phone) return;
      if (!map[phone]) {
        map[phone] = enrichAdminCUser({
          userId: 'u-' + phone,
          nickname: o.userNickname || '微信用户',
          phone: phone,
          registeredAt: o.createdAt,
        });
      }
      if (!adminUserIsCancelledOrder(o)) {
        var mode = typeof resolveAdminOrderModeKey === 'function'
          ? resolveAdminOrderModeKey(o)
          : (o.businessType === 'takeout' ? 'takeout' : 'rental');
        if (mode === 'takeout') map[phone].takeoutOrderCount += 1;
        else if (mode === 'rental') map[phone].rentalOrderCount += 1;
      }
      var created = o.createdAt ? new Date(o.createdAt).getTime() : 0;
      if (created) {
        if (!map[phone].lastOrderAt || created > new Date(map[phone].lastOrderAt).getTime()) {
          map[phone].lastOrderAt = o.createdAt;
        }
        if (!map[phone].registeredAt || created < new Date(map[phone].registeredAt).getTime()) {
          map[phone].registeredAt = o.createdAt;
        }
      }
      if (o.userNickname && map[phone].nickname === '微信用户') {
        map[phone].nickname = o.userNickname;
      }
    });
  }

  return Object.values(map)
    .map(function (u) {
      u.addressCount = countAdminUserAddresses(u.phone);
      return u;
    })
    .sort(function (a, b) {
      var ta = a.lastOrderAt ? new Date(a.lastOrderAt).getTime() : 0;
      var tb = b.lastOrderAt ? new Date(b.lastOrderAt).getTime() : 0;
      return tb - ta;
    });
}

function getAdminCUserOrders(phone) {
  if (!phone || typeof getAdminCOrders !== 'function') return [];
  return getAdminCOrders().filter(function (o) {
    return String(o.userPhone || '').replace(/\D/g, '') === String(phone).replace(/\D/g, '');
  });
}

function getAdminCUserById(userId) {
  return getAdminCUsers().find(function (u) { return u.userId === userId; }) || null;
}
