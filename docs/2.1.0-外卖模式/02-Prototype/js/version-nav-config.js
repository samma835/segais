var VERSION_NAV_META = {
  versionDir: 'C端外卖场景-20260806',
  title: 'C端外卖场景',
  badge: '20260806',
};

/** href 均相对 02-Prototype/ 根目录 */
var VERSION_NAV_GROUPS = [
  {
    title: '导航',
    items: [
      { id: 'version-index', label: '版本首页', href: 'index.html', icon: 'home-outlined' },
      { id: 'demo-hub', label: 'Demo 入口', href: 'demo/index.html', icon: 'appstore-outlined' },
    ],
  },
  {
    title: '启动门禁',
    items: [
      { id: 'community-select', label: '选择小区·定位正常', href: 'demo/community-select.html', icon: 'environment-outlined' },
      { id: 'community-select-last-near', label: '上次选择·半径内', href: 'demo/community-select.html?last=c2', icon: 'check-circle-outlined' },
      { id: 'community-select-last-far', label: '上次选择·半径外', href: 'demo/community-select.html?last=c4', icon: 'history-outlined' },
      { id: 'community-select-noloc', label: '无定位', href: 'demo/community-select.html?noLoc=1', icon: 'disconnect-outlined' },
    ],
  },
  {
    title: 'C 端三 Tab',
    items: [
      { id: 'home', label: '首页', href: 'demo/home.html?seed=1', icon: 'home-outlined' },
      { id: 'orders', label: '订单', href: 'demo/orders.html', icon: 'file-text-outlined' },
      { id: 'mine', label: '我的', href: 'demo/mine.html', icon: 'user-outlined' },
      { id: 'mine-unbound', label: '我的·未绑手机', href: 'demo/mine.html?phone=unbound', icon: 'mobile-outlined' },
      { id: 'mine-logged-out', label: '我的·未登录', href: 'demo/mine.html?login=out', icon: 'login-outlined' },
      { id: 'bind-phone', label: '绑定手机号', href: 'demo/bind-phone.html', icon: 'mobile-outlined' },
    ],
  },
  {
    title: 'C 端 · 外卖',
    items: [
      { id: 'takeout-home', label: '我要取外卖', href: 'demo/takeout-home.html', icon: 'shopping-outlined' },
      { id: 'takeout-create', label: '外卖下单', href: 'demo/takeout-create.html?vehicleId=v6', icon: 'form-outlined' },
      { id: 'takeout-detail-load', label: '外卖详情·待装货', href: 'demo/takeout-detail.html?status=pending_load', icon: 'inbox-outlined' },
      { id: 'takeout-detail-delivering', label: '外卖详情·配送中', href: 'demo/takeout-detail.html?status=delivering', icon: 'car-outlined' },
      { id: 'takeout-detail-pickup', label: '外卖详情·待取货', href: 'demo/takeout-detail.html?status=pending_pickup', icon: 'bell-outlined' },
      { id: 'vehicle-load', label: '扫码·装货', href: 'demo/vehicle-load.html?sn=YF001', icon: 'scan-outlined' },
      { id: 'vehicle-load-delivering', label: '扫码·配送中', href: 'demo/vehicle-load.html?sn=YF001&demoStatus=delivering', icon: 'car-outlined' },
      { id: 'vehicle-pickup', label: '扫码·取货', href: 'demo/vehicle-pickup.html?sn=YF001', icon: 'scan-outlined' },
    ],
  },
  {
    title: 'Demo 操作',
    items: [
      { id: 'demo-sim-arrive', label: '模拟到站', href: 'demo/takeout-detail.html?status=delivering&demoAction=arrive', icon: 'flag-outlined' },
    ],
  },
  {
    title: 'C 端 · 租车',
    items: [
      { id: 'rental-home', label: '我要租车', href: 'demo/rental-home.html', icon: 'car-outlined' },
    ],
  },
  {
    title: 'B 端工作台',
    items: [
      { id: 'wb-vehicles', label: '无人车列表', href: 'demo/workbench/vehicles.html', icon: 'car-outlined' },
      { id: 'wb-home', label: 'B 端格口', href: 'demo/workbench/home-compartment.html', icon: 'dashboard-outlined' },
    ],
  },
  {
    title: '管理后台',
    items: [
      { id: 'admin-c-orders', label: 'C端订单列表', href: 'admin/C端订单.html', icon: 'file-text-outlined' },
      { id: 'admin-devices', label: '设备列表·模式设置', href: 'admin/设备列表.html', icon: 'database-outlined' },
    ],
  },
];
