# C 端二期 · 原型截图

PRD 引用路径相对于 [PRD-C端二期-平面点与途径点租赁.md](../PRD-C端二期-平面点与途径点租赁.md)。

| 文件名 | 对应页面 | AC |
|--------|----------|-----|
| PRD-配图-平面点-列表.png | admin/平面点列表.html | AC-1 |
| PRD-配图-下单-途径点.png | demo/rental-create-waypoints.html | AC-3 |
| PRD-配图-详情-准备发车.png | demo/rental-detail-waypoints.html?status=pending_depart | AC-4, AC-9 |
| PRD-配图-详情-配送中.png | demo/rental-detail-waypoints.html?status=delivering_start | AC-4, AC-7 |
| PRD-配图-详情-到站等待.png | demo/rental-detail-waypoints.html?status=waiting_at_station | AC-4, AC-5, AC-11 |
| PRD-配图-详情-租期即将到期.png | demo/rental-detail-waypoints.html?status=rental_warn | AC-8 |

## 导出方式

在浏览器中打开 [demo/index.html](../demo/index.html) 或上述 HTML，使用开发者工具设备模式（390px 宽）截图；PC 列表页建议视口 1440px。

也可在 `C端二期-途径点/scripts/` 下执行 `node take-screenshots.mjs`（需本机已安装 Playwright，可参考仓库 `设备管理/playwright-sn`）。
