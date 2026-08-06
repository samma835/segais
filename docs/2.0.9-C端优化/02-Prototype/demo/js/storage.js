/** 本地存储：当前小区、订单、车辆模式 */
const Store = {
  KEY_COMMUNITY: 'rental_demo_community',
  KEY_ORDERS: 'rental_demo_orders',
  KEY_VEHICLES: 'rental_demo_vehicles_override',
  KEY_PLANS: 'rental_demo_user_plans',
  KEY_PHONE_BOUND: 'rental_demo_phone_bound',
  KEY_USER_PHONE: 'rental_demo_user_phone',
  KEY_USER_PROFILE: 'rental_demo_user_profile',
  KEY_LOGGED_IN: 'rental_demo_logged_in',

  isLoggedIn() {
    var v = localStorage.getItem(this.KEY_LOGGED_IN);
    if (v === null) return true;
    return v === '1';
  },

  setLoggedIn(loggedIn) {
    localStorage.setItem(this.KEY_LOGGED_IN, loggedIn ? '1' : '0');
  },

  logout() {
    this.setLoggedIn(false);
  },

  login() {
    this.setLoggedIn(true);
  },

  getUserProfile() {
    try {
      var raw = localStorage.getItem(this.KEY_USER_PROFILE);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      /* ignore */
    }
    return Object.assign({}, DEFAULT_USER_PROFILE);
  },

  setUserProfile(profile) {
    localStorage.setItem(this.KEY_USER_PROFILE, JSON.stringify(profile));
  },

  randomizeUserProfile() {
    var next = pickRandomUserProfile(this.getUserProfile());
    this.setUserProfile(next);
    return next;
  },

  isPhoneBound() {
    return localStorage.getItem(this.KEY_PHONE_BOUND) === '1';
  },

  getBoundPhone() {
    return localStorage.getItem(this.KEY_USER_PHONE) || '';
  },

  setPhoneBound(phone) {
    localStorage.setItem(this.KEY_PHONE_BOUND, '1');
    if (phone) {
      localStorage.setItem(this.KEY_USER_PHONE, phone);
      MOCK.userPhone = phone;
    }
  },

  requirePhone(redirect) {
    if (this.isPhoneBound()) return true;
    var next = redirect || location.pathname.split('/').pop() + location.search;
    if (redirect !== false) window.location.href = 'bind-phone.html?redirect=' + encodeURIComponent(next);
    return false;
  },

  getCommunityId() {
    return localStorage.getItem(this.KEY_COMMUNITY);
  },

  /** 上次选择：与当前缓存小区相同 */
  getLastCommunityId() {
    return this.getCommunityId();
  },

  setCommunityId(id) {
    if (id) {
      localStorage.setItem(this.KEY_COMMUNITY, id);
      this.resetCommunityVehiclesForDemo(id);
      this.ensureHomeVehicleListDemo(id);
    } else {
      localStorage.removeItem(this.KEY_COMMUNITY);
    }
  },

  getCommunity() {
    const id = this.getCommunityId();
    if (!id) return null;
    const c = getCommunity(id);
    if (c) return c;
    if (getCommunity('c1')) {
      this.setCommunityId('c1');
      return getCommunity('c1');
    }
    return null;
  },

  requireCommunity(redirect) {
    if (this.getCommunityId()) return true;
    if (redirect !== false) window.location.href = 'community-select.html';
    return false;
  },

  getOrders() {
    try {
      return JSON.parse(localStorage.getItem(this.KEY_ORDERS) || '[]');
    } catch {
      return [];
    }
  },

  saveOrders(orders) {
    localStorage.setItem(this.KEY_ORDERS, JSON.stringify(orders));
  },

  getOrder(orderNo) {
    return this.getOrders().find((o) => o.orderNo === orderNo);
  },

  upsertOrder(order) {
    const list = this.getOrders().filter((o) => o.orderNo !== order.orderNo);
    list.unshift(order);
    this.saveOrders(list);
    return order;
  },

  getVehicleOverrides() {
    try {
      return JSON.parse(localStorage.getItem(this.KEY_VEHICLES) || '{}');
    } catch {
      return {};
    }
  },

  getVehicleState(vehicleId) {
    const base = getVehicle(vehicleId);
    if (!base) return null;
    const ov = this.getVehicleOverrides()[vehicleId] || {};
    return { ...base, ...ov, slots: ov.slots || base.slots };
  },

  setVehicleState(vehicleId, patch) {
    const all = this.getVehicleOverrides();
    all[vehicleId] = { ...(all[vehicleId] || {}), ...patch };
    localStorage.setItem(this.KEY_VEHICLES, JSON.stringify(all));
  },

  getCommunityVehicles(communityId) {
    return getVehicles(communityId).map((v) => this.getVehicleState(v.id) || v);
  },

  /** C 端展示：支持租赁的车辆；可租性由设备态与占用决定，不再因开通快递而隐藏 */
  getDisplayVehicles(communityId) {
    if (!communityId) return [];
    const activeStatuses = ['pending_pay', 'paying', 'pending_load', 'pending_depart', 'delivering', 'pending_pickup'];
    const activeOrders = this.getOrders().filter(
      (o) => o.communityId === communityId && activeStatuses.includes(o.status)
    );
    const busyIds = new Set(activeOrders.map((o) => o.vehicleId));
    return getVehicles(communityId)
      .map((base) => this.getVehicleState(base.id) || base)
      .filter((base) => typeof vehicleSupportsMode === 'function' && vehicleSupportsMode(base, 'rental'))
      .map((base) => {
        const ds = normalizeDeviceStatus(base);
        if (busyIds.has(base.id)) {
          const busyOrder = activeOrders.find((o) => o.vehicleId === base.id);
          const deviceStatus =
            busyOrder && busyOrder.status === 'pending_load'
              ? 'loading_in_progress'
              : 'delivery_in_progress';
          return {
            ...base,
            rentable: false,
            unrentableReason: '使用中',
            deviceStatus,
            rentalOccupied: true,
            pendingOrders: base.pendingOrders || 0,
          };
        }
        if (base.online === false) {
          return {
            ...base,
            rentable: false,
            unrentableReason: '设备离线',
            deviceStatus: ds,
            rentalOccupied: false,
          };
        }
        if (ds !== 'standby' || base.rentalOccupied) {
          const reasonMap = {
            loading_in_progress: '装货中',
            departing: '发车中',
            delivery_in_progress: '配送中',
            under_recall: '返航中',
          };
          return {
            ...base,
            rentable: false,
            unrentableReason: reasonMap[ds] || base.unrentableReason || '暂不可租',
            deviceStatus: ds,
            rentalOccupied: !!base.rentalOccupied,
          };
        }
        return {
          ...base,
          rentable: true,
          unrentableReason: '',
          deviceStatus: 'standby',
          rentalOccupied: false,
        };
      });
  },

  getDepartureLabel(communityId) {
    const c = getCommunity(communityId);
    return c ? `${c.name} 小区门口` : '小区门口';
  },

  getDefaultRentableVehicle(communityId) {
    const list = this.getDisplayVehicles(communityId).filter((v) => v.rentable);
    return list[0] || this.getDisplayVehicles(communityId)[0] || null;
  },

  getStationVehicleGroups() {
    return MOCK.stationGroups.map((g) => ({
      ...g,
      vehicles: g.vehicles.map((id) => this.getVehicleState(id)).filter(Boolean),
    }));
  },

  /** 选择小区时恢复该小区 mock 车辆，保证 Demo 可继续体验 */
  resetCommunityVehiclesForDemo(communityId) {
    const baseList = getVehicles(communityId);
    if (!baseList.length) return;
    const all = this.getVehicleOverrides();
    baseList.forEach((v) => {
      delete all[v.id];
    });
    localStorage.setItem(this.KEY_VEHICLES, JSON.stringify(all));
    this.ensureRentableDemoVehicle(communityId);
  },

  /** 演示环境：若本小区无可用租赁车，恢复 mock 默认状态（避免 localStorage 脏数据阻断 Demo） */
  ensureRentableDemoVehicle(communityId) {
    const baseList = getVehicles(communityId).filter(function (v) {
      return typeof vehicleSupportsMode === 'function' && vehicleSupportsMode(v, 'rental');
    });
    if (!baseList.length) return;

    const current = this.getCommunityVehicles(communityId);
    if (current.some(function (v) {
      return vehicleSupportsMode(v, 'rental') && v.rentable;
    })) return;

    const overrides = this.getVehicleOverrides();
    const legitBusy = current.some(
      function (v) {
        return (
          overrides[v.id] &&
          vehicleSupportsMode(v, 'rental') &&
          !v.rentable &&
          (v.pendingOrders > 0 ||
            v.deviceStatus === 'loading_in_progress' ||
            v.deviceStatus === 'delivery_in_progress' ||
            v.rentalOccupied)
        );
      }
    );
    if (legitBusy) return;

    const all = this.getVehicleOverrides();
    rentalBase.forEach(function (base) {
      delete all[base.id];
    });
    localStorage.setItem(this.KEY_VEHICLES, JSON.stringify(all));

    const after = this.getCommunityVehicles(communityId);
    if (after.some(function (v) {
      return vehicleSupportsMode(v, 'rental') && v.rentable;
    })) return;

    const primary = rentalBase.find(function (v) { return v.rentable; }) || rentalBase[0];
    this.setVehicleState(primary.id, {
      rentable: true,
      unrentableReason: '',
      deviceStatus: 'standby',
      rentalOccupied: false,
      pendingOrders: 0,
      slots: (primary.slots || []).map(function (s) { return { ...s, status: 'idle' }; }),
    });
  },

  /** 首页 Demo：阳光花园固定 1 辆可租（v1）+ 1 辆使用中（v2） */
  ensureHomeVehicleListDemo(communityId) {
    if (communityId !== 'c1') return;
    const activeStatuses = ['pending_pay', 'paying', 'pending_load', 'pending_depart', 'delivering', 'pending_pickup'];
    const now = Date.now();
    let orders = this.getOrders();

    orders = orders.map(function (o) {
      if (o.communityId !== 'c1' || o.vehicleId !== 'v1' || !activeStatuses.includes(o.status)) return o;
      return Object.assign({}, o, {
        status: 'completed',
        completedAt: o.completedAt || new Date(now - 3600000).toISOString(),
      });
    });

    var hasV2Active = orders.some(function (o) {
      return o.communityId === 'c1' && o.vehicleId === 'v2' && activeStatuses.includes(o.status);
    });
    if (!hasV2Active) {
      orders.unshift({
        orderNo: 'RO20260612001',
        communityId: 'c1',
        vehicleId: 'v2',
        vehicleName: 'T7-id052',
        departureText: '阳光花园 小区门口',
        addressText: '阳光花园 3栋1单元1202',
        itemType: 'express',
        billingType: 'per_use',
        amount: 1,
        status: 'delivering',
        createdAt: new Date(now - 3600000).toISOString(),
        paidAt: new Date(now - 3500000).toISOString(),
        payNo: '42000019062024125678901234',
        payStatus: 'success',
        departedAt: new Date(now - 3000000).toISOString(),
      });
    }

    this.saveOrders(orders);
  },

  /** 首页车辆列表：租赁模式车辆 + 可租/忙碌分组 */
  getHomeVehicleList(communityId) {
    this.ensureHomeVehicleListDemo(communityId);
    const rentalVehicles = this.getDisplayVehicles(communityId).filter(function (v) {
      return typeof vehicleSupportsMode === 'function' && vehicleSupportsMode(v, 'rental');
    });
    return {
      rentalVehicles: rentalVehicles,
      rentable: rentalVehicles.filter(function (v) {
        return v.rentable;
      }),
      busy: rentalVehicles.filter(function (v) {
        return !v.rentable;
      }),
    };
  },

  seedDemoOrders() {
    if (this.getOrders().length) return;
    const now = Date.now();
    this.saveOrders([
      {
        orderNo: 'RO20260612001',
        communityId: 'c1',
        vehicleId: 'v2',
        vehicleName: 'T7-id052',
        departureText: '阳光花园 小区门口',
        addressText: '阳光花园 3栋1单元1202',
        itemType: 'express',
        billingType: 'per_use',
        amount: 1,
        status: 'delivering',
        createdAt: new Date(now - 3600000).toISOString(),
        paidAt: new Date(now - 3500000).toISOString(),
        payNo: '42000019062024125678901234',
        payStatus: 'success',
        departedAt: new Date(now - 3000000).toISOString(),
      },
      {
        orderNo: 'RO20260611008',
        communityId: 'c1',
        vehicleId: 'v1',
        vehicleName: 'T7-id043',
        departureText: '阳光花园 小区门口',
        addressText: '阳光花园 5栋1单元502',
        itemType: 'takeout',
        billingType: 'per_use',
        amount: 1,
        status: 'completed',
        createdAt: new Date(now - 86400000).toISOString(),
        paidAt: new Date(now - 86300000).toISOString(),
        payNo: '42000019062024120000111111',
        payStatus: 'success',
        completedAt: new Date(now - 82800000).toISOString(),
      },
    ]);
  },

  resetDemo() {
    localStorage.removeItem(this.KEY_COMMUNITY);
    localStorage.removeItem(this.KEY_ORDERS);
    localStorage.removeItem(this.KEY_VEHICLES);
    localStorage.removeItem(this.KEY_PLANS);
    const prefix = /\/workbench\//.test(location.pathname) ? '../' : '';
    window.location.href = prefix + 'community-select.html';
  },
};

Store.seedDemoOrders();

if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('seed') === '1') {
  if (!Store.getCommunityId()) Store.setCommunityId('c1');
}
