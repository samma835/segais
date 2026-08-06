/**
 * 本版本原型侧栏导航配置 · 设备运营模式-20260805
 * 新版本交付时请复制本文件到新版本 prototype/js/，仅保留该版本页面，勿跨版本混链。
 */
var VERSION_NAV_META = {
  versionDir: '设备运营模式-20260805',
  title: '运营模式多选',
  badge: '20260805',
};

/** href 均相对 prototype/ 根目录 */
var VERSION_NAV_GROUPS = [
  {
    title: '本版本',
    items: [
      { id: 'version-index', label: '版本首页', href: 'index.html', icon: 'home-outlined' },
      { id: 'demo-hub', label: 'Demo 入口', href: 'demo/index.html', icon: 'appstore-outlined' },
    ],
  },
  {
    title: '管理后台',
    items: [
      { id: 'admin-devices', label: '设备列表', href: 'admin/设备列表.html', icon: 'database-outlined' },
      {
        id: 'admin-detail-idle',
        label: '设备详情·无履约',
        href: 'admin/设备详情.html?sn=SN-T9-001',
        icon: 'file-text-outlined',
      },
      {
        id: 'admin-detail-busy',
        label: '设备详情·履约中',
        href: 'admin/设备详情.html?sn=SN-T9-002',
        icon: 'file-sync-outlined',
      },
    ],
  },
  {
    title: '小程序 Demo',
    items: [
      { id: 'wb-vehicles', label: '运营模式设置', href: 'demo/workbench/vehicles.html', icon: 'setting-outlined' },
      { id: 'wb-home', label: 'B 端格口', href: 'demo/workbench/home-compartment.html', icon: 'dashboard-outlined' },
      { id: 'qr-rental-only', label: '扫码·仅租赁', href: 'demo/vehicle-qr-entry.html?sn=id043', icon: 'scan-outlined' },
      { id: 'qr-rental-takeout', label: '扫码·租赁+外卖', href: 'demo/vehicle-qr-entry.html?sn=id199', icon: 'scan-outlined' },
    ],
  },
];
