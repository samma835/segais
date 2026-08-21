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
      var list = JSON.parse(localStorage.getItem(this.KEY_ORDERS) || '[]');
      var changed = false;
      list = list.map(function (o) {
        if (o.businessType === 'takeout' && o.status && typeof normalizeTakeoutOrderStatus === 'function') {
          var next = normalizeTakeoutOrderStatus(o.status);
          if (next !== o.status) {
            changed = true;
            return Object.assign({}, o, { status: next });
          }
        }
        return o;
      });
      if (changed) this.saveOrders(list);
      return list;
    } catch {
      return [];
    }
  },

  saveOrders(orders) {
    localStorage.setItem(this.KEY_ORDERS, JSON.stringify(orders));
  },

  getOrder(orderNo) {
    var order = this.getOrders().find(function (o) { return o.orderNo === orderNo; });
    if (order && order.businessType === 'takeout' && order.status && typeof normalizeTakeoutOrderStatus === 'function') {
      order.status = normalizeTakeoutOrderStatus(order.status);
    }
    return order;
  },

  upsertOrder(order) {
    if (order && order.businessType === 'takeout' && order.status && typeof normalizeTakeoutOrderStatus === 'function') {
      order = Object.assign({}, order, { status: normalizeTakeoutOrderStatus(order.status) });
    }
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
    const activeStatuses = ['pending_pay', 'paying', 'PENDING_LOAD', 'pending_depart', 'DELIVERING', 'PENDING_PICKUP'];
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
            busyOrder && busyOrder.status === 'PENDING_LOAD'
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
    baseList.forEach(function (base) {
      delete all[base.id];
    });
    localStorage.setItem(this.KEY_VEHICLES, JSON.stringify(all));

    const after = this.getCommunityVehicles(communityId);
    if (after.some(function (v) {
      return vehicleSupportsMode(v, 'rental') && v.rentable;
    })) return;

    const primary = baseList.find(function (v) { return v.rentable; }) || rentalBase[0];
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
    const activeStatuses = ['pending_pay', 'paying', 'PENDING_LOAD', 'pending_depart', 'DELIVERING', 'PENDING_PICKUP'];
    const now = Date.now();
    let orders = this.getOrders();

    orders = orders.map(function (o) {
      if (o.communityId !== 'c1' || o.vehicleId !== 'v1' || !activeStatuses.includes(o.status)) return o;
      return Object.assign({}, o, {
        status: 'COMPLETED',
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
        status: 'DELIVERING',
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
        status: 'DELIVERING',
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
        status: 'COMPLETED',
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

  getTakeoutVehicles(communityId) {
    if (!communityId) return [];
    var activeStatuses = ['PENDING_LOAD', 'DELIVERING', 'PENDING_PICKUP'];
    var activeOrders = this.getOrders().filter(function (o) {
      return o.communityId === communityId && o.businessType === 'takeout' && activeStatuses.indexOf(o.status) >= 0;
    });
    var busyIds = new Set(activeOrders.map(function (o) { return o.vehicleId; }));
    return getVehicles(communityId)
      .map(function (base) { return Store.getVehicleState(base.id) || base; })
      .filter(function (v) { return vehicleTakeoutConfigured(communityId, v); })
      .map(function (base) {
        if (busyIds.has(base.id)) {
          return Object.assign({}, base, {
            takeoutAvailable: false,
            takeoutReason: '使用中',
          });
        }
        if (base.online === false) {
          return Object.assign({}, base, { takeoutAvailable: false, takeoutReason: '设备离线' });
        }
        var ds = normalizeDeviceStatus(base);
        if (ds !== 'standby' || base.rentalOccupied) {
          return Object.assign({}, base, {
            takeoutAvailable: false,
            takeoutReason: base.unrentableReason || '暂不可用',
          });
        }
        return Object.assign({}, base, { takeoutAvailable: true, takeoutReason: '' });
      });
  },

  communityHasTakeoutService(communityId) {
    return getCommunityTakeoutVehicles(communityId).length > 0;
  },

  findVehicleBySn(sn) {
    var found = null;
    ['c1', 'c2', 'c3', 'c4', 'c5'].forEach(function (cid) {
      getVehicles(cid).forEach(function (v) {
        if (v.sn === sn) found = Store.getVehicleState(v.id) || v;
      });
    });
    return found;
  },

  createTakeoutOrderOnCodeMatch(sn, address, code) {
    var vehicle = this.findVehicleBySn(sn);
    if (!vehicle) throw new Error('车辆不存在');
    var communityId = address.communityId;
    var placement = getTakeoutPlacementPoint(communityId, vehicle);
    if (!placement) throw new Error('未配置外卖放置点');
    var amountFen = typeof resolveTakeoutOrderPriceFen === 'function'
      ? resolveTakeoutOrderPriceFen(vehicle)
      : (vehicle.perDeliveryPrice != null ? vehicle.perDeliveryPrice : 0);
    var orderNo = 'TO' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + String(Date.now()).slice(-6);
    var now = new Date().toISOString();
    var profile = this.getUserProfile();
    var order = {
      businessType: 'takeout',
      orderMode: 'takeout',
      orderNo: orderNo,
      communityId: communityId,
      vehicleId: vehicle.id,
      vehicleSn: vehicle.sn,
      vehicleName: vehicle.name,
      placementPoint: JSON.parse(JSON.stringify(placement)),
      destinationRoom: JSON.parse(JSON.stringify(address.destinationRoom || {})),
      addressText: address.addressText,
      recipientName: address.recipientName,
      recipientPhone: address.recipientPhone,
      addressId: address.id,
      userPhone: address.accountPhone || MOCK.userPhone,
      userNickname: profile.nickname || '用户',
      riderPhone: null,
      cabinetCode: code,
      openCode: code,
      amount: amountFen / 100,
      amountFen: amountFen,
      status: 'PENDING_LOAD',
      payStatus: 'unpaid',
      paidAt: null,
      payNo: null,
      createdAt: now,
      updatedAt: now,
      operationLogs: [],
    };
    this.appendTakeoutOpLog(order, {
      event: '创建订单',
      operatorRole: 'rider',
      remark: '骑手输码匹配成功，订单待装货；车辆 ' + vehicle.sn,
    });
    this.upsertOrder(order);
    this.setVehicleState(vehicle.id, {
      deviceStatus: 'loading_in_progress',
      activeBusinessMode: 'takeout',
      rentalOccupied: false,
    });
    return order;
  },

  departTakeoutOrder(session, auto) {
    var order = session.orderNo ? this.getOrder(session.orderNo) : null;
    if (!order || order.status !== 'PENDING_LOAD') throw new Error('订单状态不可发车');
    var vehicle = this.findVehicleBySn(session.sn);
    if (!vehicle) throw new Error('车辆不存在');
    var now = new Date().toISOString();
    order.status = 'DELIVERING';
    order.departedAt = now;
    order.updatedAt = now;
    delete order.loadDoorOpenAt;
    order.loadClosePhotoUrl = 'https://picsum.photos/seed/load-' + order.orderNo + '/400/300';
    order.loadClosePhotoAt = now;
    this.appendTakeoutOpLog(order, {
      event: '装货关门发车',
      operatorRole: 'rider',
      scene: 'load',
      remark: (auto ? '倒计时自动关门' : '手动关门') + '；已拍摄装货照片',
      auto: !!auto,
    });
    this.upsertOrder(order);
    this.setVehicleState(vehicle.id, {
      deviceStatus: 'delivery_in_progress',
      activeBusinessMode: 'takeout',
      rentalOccupied: false,
    });
    return order;
  },

  cancelTakeoutOrder(orderNo, cancelledBy) {
    var order = this.getOrder(orderNo);
    if (!order || order.businessType !== 'takeout') return { ok: false, message: '订单不存在' };
    if (order.status !== 'PENDING_LOAD') return { ok: false, message: '当前状态不可取消' };
    var now = new Date().toISOString();
    order.status = 'CANCELLED';
    order.cancelledAt = now;
    order.cancelledBy = cancelledBy || 'rider';
    order.updatedAt = now;
    delete order.loadDoorOpenAt;
    this.appendTakeoutOpLog(order, {
      event: '取消订单',
      operatorRole: cancelledBy === 'admin' ? 'admin' : 'rider',
      remark: '待装货阶段取消，车辆释放',
    });
    this.upsertOrder(order);
    if (order.vehicleId) {
      this.setVehicleState(order.vehicleId, { deviceStatus: 'standby', activeBusinessMode: null });
    }
    return { ok: true, order: order };
  },

  cancelTakeoutRiderException(orderNo) {
    var order = this.getOrder(orderNo);
    if (!order || order.businessType !== 'takeout') return { ok: false, message: '订单不存在' };
    if (order.status !== 'DELIVERING') return { ok: false, message: '当前状态不可取消任务' };
    var now = new Date().toISOString();
    order.status = 'CANCELLED';
    order.cancelledAt = now;
    order.cancelledBy = 'rider';
    order.updatedAt = now;
    this.appendTakeoutOpLog(order, {
      event: '取消任务',
      operatorRole: 'rider',
      remark: '骑手反馈已发车但未装货等异常，任务取消',
    });
    this.upsertOrder(order);
    if (order.vehicleId) {
      this.setVehicleState(order.vehicleId, { deviceStatus: 'standby', activeBusinessMode: null });
    }
    return { ok: true, order: order };
  },

  timeoutCloseTakeoutOrder(orderNo, reason) {
    var order = this.getOrder(orderNo);
    if (!order || order.businessType !== 'takeout') return { ok: false, message: '订单不存在' };
    if (order.status !== 'PENDING_PICKUP' && order.status !== 'DELIVERING') {
      return { ok: false, message: '当前状态不可超时关闭' };
    }
    var now = new Date().toISOString();
    order.status = 'TIMEOUT_CLOSED';
    order.closedAt = now;
    order.closeReason = reason || '10 分钟未取货，车辆已返回起点';
    order.updatedAt = now;
    this.appendTakeoutOpLog(order, {
      event: '超时关闭',
      operatorRole: 'system',
      remark: order.closeReason,
      auto: true,
    });
    this.upsertOrder(order);
    if (order.vehicleId) {
      this.setVehicleState(order.vehicleId, { deviceStatus: 'standby', activeBusinessMode: null });
    }
    return { ok: true, order: order };
  },

  payTakeoutOrderAtPickup(orderNo) {
    var order = this.getOrder(orderNo);
    if (!order || order.businessType !== 'takeout') return { ok: false, message: '订单不存在' };
    if (order.status !== 'PENDING_PICKUP') return { ok: false, message: '当前状态不可支付' };
    if (order.payStatus === 'success') return { ok: true, order: order };
    if (order.payStatus === 'paying') return { ok: false, message: '支付处理中，请勿重复提交' };
    if (order.amountFen === 0) {
      order.payStatus = 'success';
      order.paidAt = new Date().toISOString();
      order.payNo = '4200001906202412' + String(Date.now()).slice(-10);
      order.updatedAt = order.paidAt;
      this.appendTakeoutOpLog(order, {
        event: '取货支付',
        operatorRole: 'user',
        remark: '0 元确认',
      });
      this.upsertOrder(order);
      return { ok: true, order: order };
    }
    var now = new Date().toISOString();
    order.payStatus = 'paying';
    order.payingAt = now;
    order.updatedAt = now;
    this.appendTakeoutOpLog(order, {
      event: '取货支付',
      operatorRole: 'user',
      remark: '发起支付 ¥' + formatTakeoutAmountYuan(order),
    });
    this.upsertOrder(order);
    return { ok: true, order: order, pendingPayment: true };
  },

  completeTakeoutPickupPay(orderNo) {
    var order = this.getOrder(orderNo);
    if (!order || order.businessType !== 'takeout') return { ok: false, message: '订单不存在' };
    if (order.payStatus === 'success') return { ok: true, order: order };
    if (order.payStatus !== 'paying') return { ok: false, message: '当前不在支付中' };
    order.payStatus = 'success';
    order.paidAt = new Date().toISOString();
    order.payNo = '4200001906202412' + String(Date.now()).slice(-10);
    order.updatedAt = order.paidAt;
    this.appendTakeoutOpLog(order, {
      event: '取货支付',
      operatorRole: 'user',
      remark: '支付成功 ¥' + formatTakeoutAmountYuan(order),
    });
    this.upsertOrder(order);
    return { ok: true, order: order };
  },

  cancelTakeoutPickupPay(orderNo) {
    var order = this.getOrder(orderNo);
    if (!order || order.payStatus !== 'paying') return { ok: false };
    order.payStatus = 'failed';
    order.updatedAt = new Date().toISOString();
    this.appendTakeoutOpLog(order, {
      event: '取货支付',
      operatorRole: 'user',
      remark: '用户取消支付',
    });
    this.upsertOrder(order);
    return { ok: true, order: order };
  },

  getActiveTakeoutOrderBySn(sn) {
    var active = ['PENDING_LOAD', 'DELIVERING', 'PENDING_PICKUP'];
    return this.getOrders().find(function (o) {
      return o.businessType === 'takeout' && o.vehicleSn === sn && active.indexOf(o.status) >= 0;
    }) || null;
  },

  isTakeoutLoadDoorOpen(order) {
    return !!(order && order.status === 'PENDING_LOAD' && order.loadDoorOpenAt);
  },

  isTakeoutLoadRider(order) {
    if (!order || !order.riderPhone) return false;
    var phone = String(this.getBoundPhone() || '').replace(/\D/g, '');
    var rider = String(order.riderPhone || '').replace(/\D/g, '');
    return !!(phone && rider && phone === rider);
  },

  restoreRiderLoadSession(sn, order) {
    if (!order || !this.isTakeoutLoadDoorOpen(order)) return null;
    var session = {
      sn: sn,
      orderNo: order.orderNo,
      code: order.cabinetCode || order.openCode || '',
      doorOpenAt: order.loadDoorOpenAt,
    };
    if (typeof setRiderLoadSession === 'function') setRiderLoadSession(session);
    return session;
  },

  resolveRiderLoadSession(sn) {
    var session = typeof getRiderLoadSession === 'function' ? getRiderLoadSession() : null;
    if (session && session.sn === sn) return session;
    var order = this.getActiveTakeoutOrderBySn(sn);
    if (order && order.status === 'PENDING_LOAD' && this.isTakeoutLoadRider(order)) {
      return this.restoreRiderLoadSession(sn, order);
    }
    return null;
  },

  resolveVehicleScan(sn, userId, scene) {
    var order = this.getActiveTakeoutOrderBySn(sn);
    if (order) {
      if (order.status === 'PENDING_LOAD') {
        if (this.isTakeoutLoadDoorOpen(order)) {
          var session = typeof getRiderLoadSession === 'function' ? getRiderLoadSession() : null;
          var hasSession = session && session.sn === sn && session.orderNo === order.orderNo;
          if (this.isTakeoutLoadRider(order) || hasSession) {
            return { type: 'yuefan_load', sn: sn, order: order, resumeLoad: true };
          }
          return { type: 'loading_busy', sn: sn, order: order };
        }
        return { type: 'yuefan_load', sn: sn, order: order };
      }
      if (order.status === 'DELIVERING') {
        return { type: 'delivering', order: order };
      }
      if (order.status === 'PENDING_PICKUP') {
        if (scene === 'pickup') return { type: 'pickup', order: order };
        var boundPhone = this.getBoundPhone();
        var owner = userId === 'owner' || (boundPhone && (order.userPhone === boundPhone || order.recipientPhone === boundPhone));
        if (owner) return { type: 'detail', order: order };
        return { type: 'pickup', order: order };
      }
    }
    return { type: 'yuefan_load', sn: sn };
  },

  openRiderLoadDoor(sn, address, code, orderNo) {
    if (!this.isPhoneBound()) return { ok: false, message: '请先绑定手机号' };
    if (!verifyCabinetCode(code, address.cabinetCode)) {
      return { ok: false, message: '开门码不正确' };
    }
    var order = orderNo ? this.getOrder(orderNo) : null;
    if (order && order.status === 'PENDING_LOAD') {
      order.riderPhone = this.getBoundPhone();
      order.riderLoadAt = new Date().toISOString();
      order.loadDoorOpenAt = order.riderLoadAt;
      order.updatedAt = order.riderLoadAt;
      this.appendTakeoutOpLog(order, {
        event: '装货开门',
        operatorRole: 'rider',
        scene: 'load',
        remark: '车辆 ' + sn + '；手机号后四位已校验',
      });
      this.upsertOrder(order);
    }
    setRiderLoadSession({
      sn: sn,
      code: code,
      address: address,
      orderNo: orderNo || (order && order.orderNo),
      doorOpenAt: new Date().toISOString(),
    });
    return { ok: true, order: order };
  },

  reopenRiderLoadDoor(sn) {
    if (!this.isPhoneBound()) return { ok: false, message: '请先绑定手机号' };
    var session = this.resolveRiderLoadSession(sn);
    if (!session) return { ok: false, message: '装货会话已失效，请重新扫码' };
    var order = session.orderNo ? this.getOrder(session.orderNo) : null;
    if (!order || order.status !== 'PENDING_LOAD') {
      return { ok: false, message: '当前状态不可重新开门' };
    }
    var now = new Date().toISOString();
    session.doorOpenAt = now;
    order.loadDoorOpenAt = now;
    setRiderLoadSession(session);
    order.updatedAt = now;
    this.appendTakeoutOpLog(order, {
      event: '重新开门',
      operatorRole: 'rider',
      scene: 'load',
      remark: '骑手请求重新打开舱门；车辆 ' + sn,
    });
    this.upsertOrder(order);
    return { ok: true, order: order };
  },

  closeRiderLoadDoor(sn, auto) {
    if (!this.isPhoneBound()) return { ok: false, message: '请先绑定手机号' };
    var session = this.resolveRiderLoadSession(sn);
    if (!session) return { ok: false, message: '装货会话已失效，请重新扫码开门' };
    try {
      var order = this.departTakeoutOrder(session, auto);
      setRiderLoadSession(null);
      return { ok: true, order: order, auto: !!auto };
    } catch (e) {
      return { ok: false, message: (e && e.message) ? e.message : '发车失败，请重试' };
    }
  },

  appendTakeoutOpLog(order, entry) {
    if (!order || order.businessType !== 'takeout') return;
    if (!order.operationLogs) order.operationLogs = [];
    order.operationLogs.push({
      event: entry.event,
      at: entry.at || new Date().toISOString(),
      operatorPhone: this.getBoundPhone() || null,
      operatorRole: entry.operatorRole || 'user',
      scene: entry.scene || null,
      remark: entry.remark || '',
      auto: entry.auto === true,
    });
  },

  openTakeoutDoor(orderNo, scene, options) {
    options = options || {};
    var order = this.getOrder(orderNo);
    if (!order) return { ok: false, message: '订单不存在' };
    if (!this.isPhoneBound()) return { ok: false, message: '请先绑定手机号' };
    if (scene === 'pickup' && order.status === 'PENDING_PICKUP' && order.payStatus !== 'success') {
      return { ok: false, message: '请先完成支付' };
    }
    if (options.verifyCode && !verifyTakeoutOpenCode(order, options.code)) {
      return { ok: false, message: '开门码不正确' };
    }
    order.doorOpenAt = new Date().toISOString();
    order.doorScene = scene;
    order.updatedAt = order.doorOpenAt;
    if (scene === 'pickup') {
      order.pickupOpenPhotoUrl = 'https://picsum.photos/seed/pickup-' + order.orderNo + '/400/300';
      order.pickupOpenPhotoAt = order.doorOpenAt;
    }
    this.appendTakeoutOpLog(order, {
      event: scene === 'load' ? '装货开门' : '取货开门',
      operatorRole: scene === 'load' ? 'rider' : 'user',
      scene: scene,
      remark: '车辆 ' + (order.vehicleSn || '—') + (options.verifyCode ? '；手机号后四位已校验' : ''),
    });
    this.upsertOrder(order);
    return { ok: true, order: order };
  },

  reopenPickupDoor(orderNo) {
    var order = this.getOrder(orderNo);
    if (!order || order.status !== 'PENDING_PICKUP') return { ok: false, message: '当前状态不可重新开门' };
    if (order.payStatus !== 'success') return { ok: false, message: '请先完成支付' };
    var now = new Date().toISOString();
    order.doorOpenAt = now;
    order.updatedAt = now;
    this.appendTakeoutOpLog(order, {
      event: '重新开门',
      operatorRole: 'user',
      scene: 'pickup',
      remark: '取货过程中请求重新打开舱门',
    });
    this.upsertOrder(order);
    return { ok: true, order: order };
  },

  closeTakeoutDoor(orderNo, scene, auto) {
    var order = this.getOrder(orderNo);
    if (!order) return { ok: false };
    if (!this.isPhoneBound()) return { ok: false, message: '请先绑定手机号' };
    order.doorCloseAt = new Date().toISOString();
    order.updatedAt = order.doorCloseAt;
    if (scene === 'pickup' && order.status === 'PENDING_PICKUP') {
      if (order.payStatus !== 'success') return { ok: false, message: '请先完成支付' };
      order.status = 'COMPLETED';
      order.completedAt = order.doorCloseAt;
      order.pickupType = auto ? 'auto_close' : 'manual';
      this.setVehicleState(order.vehicleId, { deviceStatus: 'under_recall', activeBusinessMode: null });
    }
    this.appendTakeoutOpLog(order, {
      event: scene === 'load' ? '装货关门发车' : '取货关门完成',
      operatorRole: scene === 'load' ? 'rider' : 'user',
      scene: scene,
      remark: auto ? '倒计时自动关门' : '手动关门',
      auto: !!auto,
    });
    this.upsertOrder(order);
    return { ok: true, order: order };
  },

  markTakeoutArrived(orderNo) {
    var order = this.getOrder(orderNo);
    if (!order || order.status !== 'DELIVERING') return { ok: false, message: '状态不匹配' };
    order.status = 'PENDING_PICKUP';
    order.arrivedAt = new Date().toISOString();
    order.calledAt = order.arrivedAt;
    order.updatedAt = order.arrivedAt;
    this.appendTakeoutOpLog(order, {
      event: '车辆到站',
      operatorRole: 'system',
      remark: '车辆到达送达点；已外呼收货人',
      auto: true,
    });
    this.upsertOrder(order);
    return { ok: true, order: order };
  },

  seedTakeoutDemoOrders() {
    /* 仅保留兼容入口；不再自动写入演示地址，避免首页无法展示未绑地址态 */
  },

  /** 骑手装货等演示路径：确保存在可匹配的演示地址 */
  ensureTakeoutDemoAddress(communityId) {
    if (typeof TakeoutAddressStore === 'undefined') return;
    communityId = communityId || this.getCommunityId() || 'c1';
    if (TakeoutAddressStore.hasAny(communityId)) return;
    TakeoutAddressStore.save({
      communityId: communityId,
      recipientName: '演示用户',
      recipientPhone: this.getBoundPhone() || MOCK.userPhone,
      userPhone: this.getBoundPhone() || MOCK.userPhone,
      buildingId: 'b3',
      unitId: 'u1',
      roomId: 'r1202',
      destinationRoom: { buildingName: '3栋', unitName: '1单元', roomName: '1202' },
      addressText: '阳光花园 3栋1单元1202',
      isDefault: true,
    });
  },

  ensureScanDemoOrder(sn, status, options) {
    options = options || {};
    status = status || 'DELIVERING';
    var active = this.getActiveTakeoutOrderBySn(sn);
    if (active && !options.force) {
      if (options.loadDoorOpen && active.status === 'PENDING_LOAD') {
        if (!active.loadDoorOpenAt) {
          active.loadDoorOpenAt = new Date().toISOString();
          active.riderLoadAt = active.loadDoorOpenAt;
        }
        if (!active.riderPhone) {
          active.riderPhone = this.getBoundPhone() || (typeof MOCK !== 'undefined' ? MOCK.userPhone : '');
        } else {
          active.riderPhone = this.getBoundPhone() || active.riderPhone;
        }
        this.upsertOrder(active);
      }
      return active;
    }
    if (active && options.force) {
      active.status = 'CANCELLED';
      active.updatedAt = new Date().toISOString();
      this.upsertOrder(active);
      if (typeof setRiderLoadSession === 'function') setRiderLoadSession(null);
    }
    var vehicle = this.findVehicleBySn(sn) || { id: 'v6', sn: sn, name: '越凡-YF001', perDeliveryPrice: 0 };
    var amountFen = typeof resolveTakeoutOrderPriceFen === 'function'
      ? resolveTakeoutOrderPriceFen(vehicle)
      : (vehicle.perDeliveryPrice || 0);
    var cabinetCode = getUserCabinetCode() || '1454';
    var profile = this.getUserProfile();
    var demoPhone = this.getBoundPhone() || (typeof MOCK !== 'undefined' ? MOCK.userPhone : '');
    var now = Date.now();
    var order = {
      businessType: 'takeout',
      orderMode: 'takeout',
      orderNo: sn === 'YF001' ? (status === 'PENDING_LOAD' ? 'TO20260806001' : 'TO20260806002') : ('TO-DEMO-' + sn),
      communityId: 'c1',
      vehicleId: vehicle.id,
      vehicleSn: sn,
      vehicleName: vehicle.name,
      placementPoint: { displayName: '阳光花园 南门外卖放置点' },
      destinationRoom: { buildingName: '3栋', unitName: '1单元', roomName: '1202' },
      addressText: '阳光花园 3栋1单元1202',
      recipientName: '演示用户',
      recipientPhone: demoPhone,
      userPhone: demoPhone,
      userNickname: profile.nickname || '用户',
      riderPhone: demoPhone,
      cabinetCode: cabinetCode,
      openCode: cabinetCode,
      amount: amountFen / 100,
      amountFen: amountFen,
      status: status,
      payStatus: 'unpaid',
      createdAt: new Date(now - 600000).toISOString(),
      updatedAt: new Date(now - 580000).toISOString(),
      operationLogs: [],
    };
    if (status === 'PENDING_LOAD' && options.loadDoorOpen) {
      order.riderLoadAt = new Date(now - 120000).toISOString();
      order.loadDoorOpenAt = order.riderLoadAt;
    }
    if (status === 'DELIVERING' || status === 'PENDING_PICKUP' || status === 'COMPLETED') {
      order.departedAt = new Date(now - 580000).toISOString();
      order.loadClosePhotoUrl = 'https://picsum.photos/seed/demo-load/400/300';
      order.loadClosePhotoAt = order.departedAt;
    }
    if (status === 'PENDING_PICKUP') {
      order.arrivedAt = new Date(now - 60000).toISOString();
      order.calledAt = order.arrivedAt;
    }
    if (status === 'COMPLETED') {
      order.payStatus = 'success';
      order.paidAt = new Date(now - 50000).toISOString();
      order.payNo = '42000019062024129999000001';
      order.completedAt = new Date(now - 30000).toISOString();
      order.pickupOpenPhotoUrl = 'https://picsum.photos/seed/demo-pickup/400/300';
      order.pickupOpenPhotoAt = new Date(now - 40000).toISOString();
    }
    this.upsertOrder(order);
    return order;
  },
};

Store.seedDemoOrders();

if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('seed') === '1') {
  if (!Store.getCommunityId()) Store.setCommunityId('c1');
}
