var VERSION_NAV_META = {
  versionDir: 'C端外卖场景-越凡逻辑-20260814',
  title: 'C端外卖·越凡逻辑',
  badge: '20260814',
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
    ],
  },
  {
    title: 'C 端 · 外卖（越凡）',
    items: [
      { id: 'takeout-home', label: '我要取外卖', href: 'demo/takeout-home.html', icon: 'shopping-outlined' },
      { id: 'takeout-home-no-service', label: '外卖首页·无外卖服务', href: 'demo/takeout-home.html?community=c5', icon: 'stop-outlined' },
      { id: 'takeout-address', label: '地址管理', href: 'demo/takeout-address-list.html', icon: 'environment-outlined' },
      { id: 'takeout-detail-delivering', label: '外卖详情·配送中', href: 'demo/takeout-detail.html?status=DELIVERING', icon: 'car-outlined' },
      { id: 'takeout-detail-pickup', label: '外卖详情·待取货', href: 'demo/takeout-detail.html?status=PENDING_PICKUP', icon: 'bell-outlined' },
      { id: 'vehicle-load', label: '扫码·装货', href: 'demo/vehicle-load.html?sn=YF001', icon: 'scan-outlined' },
      { id: 'vehicle-load-loading-rider', label: '扫码·装货中（骑手）', href: 'demo/vehicle-load.html?sn=YF001&demoStatus=PENDING_LOAD&demoLoadOpen=1', icon: 'loading-outlined' },
      { id: 'vehicle-load-loading-guest', label: '扫码·装货中（访客）', href: 'demo/vehicle-load.html?sn=YF001&demoStatus=PENDING_LOAD&demoLoadOpen=1&demoRole=guest', icon: 'user-outlined' },
      { id: 'vehicle-load-delivering', label: '扫码·配送中', href: 'demo/vehicle-load.html?sn=YF001&demoStatus=DELIVERING', icon: 'car-outlined' },
      { id: 'vehicle-pickup', label: '扫码·取货', href: 'demo/vehicle-pickup.html?sn=YF001', icon: 'scan-outlined' },
    ],
  },
  {
    title: 'Demo 操作',
    items: [
      { id: 'demo-sim-arrive', label: '模拟到站', href: 'demo/takeout-detail.html?status=DELIVERING&demoAction=arrive', icon: 'flag-outlined' },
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
      { id: 'admin-c-users', label: 'C端用户管理', href: 'admin/C端用户.html', icon: 'team-outlined' },
      { id: 'admin-c-takeout-orders', label: 'C端外卖订单', href: 'admin/C端外卖订单.html', icon: 'shopping-outlined' },
      { id: 'admin-c-orders', label: 'C端租赁订单', href: 'admin/C端订单.html', icon: 'file-text-outlined' },
      { id: 'admin-communities', label: '小区列表·Banner', href: 'admin/小区列表.html', icon: 'home-outlined' },
      { id: 'admin-devices', label: '设备列表·模式设置', href: 'admin/设备列表.html', icon: 'database-outlined' },
    ],
  },
];
