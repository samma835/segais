# C 端订单退款取消 PRD

| 项目 | 内容 |
|------|------|
| **文档版本** | v1.4 |
| **最后更新** | 2026-08-20 |
| **作者** | 产品团队 |
| **状态** | 待审核 |
| **关联文档** | [C端外卖场景-20260806](../C端外卖场景-20260806/01-PRD/PRD-C端外卖场景.md)（基线：后台租赁/外卖分菜单、订单模型）；[C端二期-途径点-20260630](../C端二期-途径点-20260630/01-PRD/PRD-C端二期-平面点与途径点租赁.md)（租赁子波次模型）；[C端小程序改造-20260612](../C端小程序改造-20260612/01-PRD/PRD-C端共享运力小程序改造.md)（退款字段 §7.3）；[接口契约-C端订单退款取消.md](接口契约-C端订单退款取消.md)；[研发移交映射.md](研发移交映射.md)；[开放物流平台对接指南 §8](reference/开放物流平台%20-%20机器人配送接口对接指南.md) |
| **交互原型** | [../02-Prototype/index.html](../02-Prototype/index.html) |

> **版本说明**：本文件夹为**增量交付**。v1.0 含退款/取消；v1.1 增量含后台小区列表与豪鲸同步房间；v1.2 增量含**强制取消订单**（四步同步事务）与**同步房间（越凡）**；v1.3 增量含同步弹窗**全部同步 / 同步选中**及越凡楼栋字段展示；v1.4 查询后直接展示**全部 / 新增 / 缺失**三 Tab，移除「查询差异」按钮。完整外卖履约、租赁途径点等见基线 PRD。

---

## 1. 背景与目标

### 1.1 背景

[C端外卖场景](../C端外卖场景-20260806/01-PRD/PRD-C端外卖场景.md) 已落地后台 **C 端租赁订单**、**C 端外卖订单** 两个独立菜单及详情页，以及 C 端用户侧取消订单（支付后 10 分钟内）与退款字段展示。运营侧仍缺少：**不取消订单的退款**、**不受 C 端时间窗与履约节点限制的后台强制取消**，以及 C 端外卖详情退款信息区与租赁详情对齐。

v1.1 补充：小区地址维护依赖人工录入，需从豪鲸按无人车 SN 拉取房间并批量写入本系统地址树。

v1.2 补充：配送中/已离站订单需支持运营强制关单并释放调度资源；越凡开放物流平台场地数据需按 **principalId** 同步房间至地址树。

### 1.2 目标

| 序号 | 目标 |
|------|------|
| G1 | 后台 C 端租赁订单 / C 端外卖订单 列表/详情支持对已支付**租赁、外卖**订单**发起退款**（订单状态不变；不含快递） |
| G2 | 后台支持对**用户租赁**、**外卖**订单**强制取消**（非终态均可）；**不自动退款**，已支付订单需运营另行发起退款 |
| G3 | 后台与小程序订单详情补齐退款信息展示（退款单号、状态、成功时间），字段与用户取消退款一致 |
| G4 | 操作写入订单操作日志，区分运营发起与用户发起 |
| G5 | 后台小区列表「设置」中支持**同步房间（豪鲸）**：按 SN 查询、勾选后仅新增写入当前行小区地址树 |
| G6 | 后台小区列表「设置」中支持**同步房间（越凡）**：按 principalId 查询、勾选后仅新增写入当前行小区地址树 |

---

## 2. 范围说明

| 纳入（本期） |
|--------------|
| 后台·C 端租赁订单 / C 端外卖订单 列表/详情：发起退款、强制取消订单 |
| 退款适用：用户租赁、外卖（已支付；不含快递） |
| 强制取消适用：用户租赁、外卖（非终态） |
| 强制取消四步同步事务（子波次 → 波次 → 订单 → 车辆） |
| 小程序·外卖/租赁详情：退款信息区 |
| 后台·小区列表·同步房间（豪鲸） |
| 后台·小区列表·同步房间（越凡）；同步写入 `mapId`、`mapName`、`type` 等越凡扩展字段 |
| 接口契约增量 API |
| 增量原型（见 [02-Prototype/index.html](../02-Prototype/index.html)） |

---

## 3. 整体方案流程图

### 3.1 后台发起退款（订单不取消）

```mermaid
flowchart TB
  admin[后台 · C端订单] --> mode{租赁或外卖?}
  mode -->|否| block0[拦截：不支持快递等]
  mode -->|是| checkPaid{已支付?}
  checkPaid -->|否| block1[拦截：未支付不可退]
  checkPaid -->|是| checkRs{refundStatus 为 none 或 failed?}
  checkRs -->|否| block2[拦截：退款中/已退款]
  checkRs -->|是| confirm[二次确认]
  confirm --> api[POST /admin/c-orders/orderNo/refund]
  api --> rs1[refundStatus=refunding]
  rs1 --> callback[微信退款回调]
  callback --> rs2[refundStatus=refunded + refundedAt]
  rs2 --> keepStatus[订单 status 不变]
```

### 3.2 后台强制取消订单（四步同步事务）

```mermaid
flowchart TB
  admin[运营点击强制取消] --> mode{租赁或外卖?}
  mode -->|否| block1[拦截：不支持快递等]
  mode -->|是| terminal{非终态?}
  terminal -->|否| block2[拦截：已结束]
  terminal -->|是| confirm[二次确认]
  confirm --> txStart[开启事务]
  txStart --> s1["1. 子波次 stops 全部 cancelled"]
  s1 --> s2["2. 波次释放"]
  s2 --> s3["3. 订单 status=cancelled"]
  s3 --> s4["4. 车辆释放"]
  s4 --> commit[提交事务]
  commit --> departed{已离站?}
  departed -->|否| done1[波次 cancelled · 车辆 standby]
  departed -->|是| async[返基站事件]
  async --> done2[波次 cancelled · 车辆 standby]
```

### 3.3 后台同步房间（豪鲸）

```mermaid
flowchart TB
  row[小区列表 · 当前行] --> setting[设置 · 同步房间豪鲸]
  setting --> sn[输入无人车SN]
  sn --> query[GET 豪鲸房间]
  query --> table[结果表 · 默认全选]
  table --> pick[用户取消勾选]
  pick --> sync[POST 同步 · 仅新增]
  sync --> b[新增楼栋]
  b --> u[新增单元]
  u --> r[新增房间含floor]
  r --> map[写入 haojingCommunityId 映射]
```

### 3.4 后台同步房间（越凡）

```mermaid
flowchart TB
  row[小区列表 · 当前行] --> setting[设置 · 同步房间越凡]
  setting --> pid[输入 principalId]
  pid --> q1[GET buildingList]
  q1 --> q2[GET unitInfo + deliverPoint]
  q2 --> table[结果表 · 默认全选]
  table --> pick[用户取消勾选]
  pick --> sync[POST sync-yuefan · 仅新增]
  sync --> tree[写入地址树 + yuefanPrincipalId]
```

---

## 4. 页面与交互说明（功能点一览）

| 功能点 | 描述 | 截图 |
|--------|------|------|
| 后台·C 端租赁订单列表·发起退款 | <ol><li>菜单「C 端租赁订单」独立页；仅展示租赁订单。</li><li>列表「操作」列增加「退款」；<strong>仅租赁订单</strong>、已支付且非退款中/已退款时可点。</li><li>不可点时 Tooltip 展示原因（非支持模式、未支付、退款中、已退款）。</li><li>点击后二次确认：「确认对该订单发起全额原路退款？订单状态不会改变。」</li><li>成功后刷新列表；<code>refundStatus</code> 先为 <code>refunding</code>，回调后为 <code>refunded</code>。</li><li>订单 <code>status</code> 保持不变（含进行中、已完成）。</li></ol> | [admin/C端订单.html](../02-Prototype/admin/C端订单.html) |
| 后台·C 端外卖订单列表·发起退款 | <ol><li>菜单「C 端外卖订单」独立页；仅展示外卖订单。</li><li>列表「操作」列增加「退款」；<strong>仅外卖订单</strong>；规则同租赁页。</li></ol> | [admin/C端外卖订单.html](../02-Prototype/admin/C端外卖订单.html) |
| 后台·C 端租赁订单列表·强制取消订单 | <ol><li>列表「操作」列增加「强制取消」；非终态租赁订单可点。</li><li>二次确认：提示取消后<strong>不会自动退款</strong>，已支付需另行发起退款；若在途提示车辆返基站后释放波次与车辆。</li><li>成功后 <code>status=cancelled</code>，执行 §5.3 四步事务；<strong>不写入</strong>退款字段。</li></ol> | [admin/C端订单.html](../02-Prototype/admin/C端订单.html) |
| 后台·C 端外卖订单列表·强制取消订单 | <ol><li>列表「操作」列增加「强制取消」；非终态外卖订单可点。</li><li>二次确认与事务规则同租赁页。</li></ol> | [admin/C端外卖订单.html](../02-Prototype/admin/C端外卖订单.html) |
| 后台·租赁订单详情·退款与取消 | <ol><li>「支付与退款」区块展示：支付流水号、支付时间、<strong>退款单号</strong>、退款状态、退款成功时间。</li><li>顶栏增加「发起退款」「强制取消订单」，规则同列表。</li><li>租赁详情展示停靠点进度。</li><li>操作日志增加「运营发起退款」「运营强制取消订单」「波次/车辆释放」「退款成功」等事件。</li></ol> | [admin/C端订单.html](../02-Prototype/admin/C端订单.html) |
| 后台·外卖订单详情·退款与取消 | <ol><li>「支付与退款」区块规则同租赁页。</li><li>顶栏增加「发起退款」「强制取消订单」，规则同列表。</li><li>外卖详情展示收货信息、外卖员信息、履约照片等区块。</li><li>操作日志规则同租赁页。</li></ol> | [admin/C端外卖订单.html](../02-Prototype/admin/C端外卖订单.html) |
| 小程序·外卖订单详情·退款信息 | <ol><li>支付信息区在 <code>hasRefundInfo</code> 为 true 时展示退款子段。</li><li>字段：退款单号（可复制）、退款状态、退款成功时间。</li><li>独立退款时状态区仍为原订单状态（如「订单已完成」），不改为已取消。</li></ol> | [demo/takeout-detail.html](../02-Prototype/demo/takeout-detail.html) |
| 小程序·租赁订单详情·退款信息 | <ol><li>途径点详情支付信息区对齐：退款单号、退款状态、退款成功时间。</li><li>独立退款后订单仍为 <code>in_progress</code> 等原状态，履约流程继续。</li></ol> | [demo/rental-detail-waypoints.html](../02-Prototype/demo/rental-detail-waypoints.html) |
| 后台·小区列表·同步房间（豪鲸） | <ol><li>列表「操作」列「设置」下拉增加「同步房间（豪鲸）」。</li><li>弹窗输入无人车 SN，点击「查询」调用 BFF 预览接口，同时拉取三方数据并对比本系统地址树。</li><li>查询成功后展示三个 Tab：<strong>全部</strong>（三方返回全部房间）、<strong>新增</strong>（本系统无、三方有，可勾选同步）、<strong>缺失</strong>（本系统有、三方无，只读）。</li><li>「全部」「新增」Tab 表格默认全选；列含小区ID、housetype_id、楼栋号、单元号、楼层、房间号。</li><li>底部按钮：<strong>全部同步</strong>（当前 Tab 全部可同步行）、<strong>同步选中</strong>（仅勾选行）；「缺失」Tab 下同步按钮 disabled。</li><li>已存在条目跳过；Toast 汇总「新增 X 条，跳过 Y 条」。</li></ol> | [admin/小区列表.html](../02-Prototype/admin/小区列表.html) |
| 后台·小区列表·同步房间（越凡） | <ol><li>「设置」下拉增加「同步房间（越凡）」，独立弹窗。</li><li>弹窗输入 <code>principalId</code>，点击「查询」；三 Tab 规则同豪鲸弹窗。</li><li>结果表展示：<code>buildingId</code>、<code>buildingName</code>、<code>landmarkId</code>、<code>landmarkName</code>、<code>pose</code>、<code>type</code>、<code>mapId</code>、<code>mapName</code>、<code>floor</code>、<code>unitId</code>、<code>unitName</code>。</li><li>同步写入 <code>mapId</code>、<code>mapName</code>、<code>type</code> 等扩展字段；写入 <code>yuefanPrincipalId</code>。</li></ol> | 同上 |

---

## 5. 模块详细说明

### 5.1 退款字段（与取消退款一致）

| 字段 | 类型 | 说明 |
|------|------|------|
| `refundNo` | string | 微信退款单号 |
| `refundStatus` | enum | `none` / `refunding` / `refunded` / `failed` |
| `refundedAt` | datetime | 退款成功时间 |
| `refundSource` | string | 可选；`admin` 表示运营独立退款 |

### 5.2 后台「发起退款」规则

| 项 | 规则 |
|----|------|
| 适用 | 用户租赁、外卖（**不含**快递）；**已支付** |
| 不可发起 | 快递等非支持模式；未支付；`refundStatus` ∈ `refunding` / `refunded` |
| 金额 | 全额原路退回 |
| 订单状态 | **不改变** |
| 按钮文案 | 列表/详情：「退款」/「发起退款」 |

### 5.3 后台「强制取消订单」规则

| 项 | 规则 |
|----|------|
| 适用模式 | 用户租赁、外卖（**不含**快递） |
| 可强制取消 | `status` 非 `cancelled` / `completed` / `timeout_closed` |
| 不可强制取消 | 上述终态；快递订单 |
| 退款 | **不自动退款**；已支付订单取消后，运营需另行点击「发起退款」 |
| 事务 | 子波次 + 波次 + 订单 + 车辆 **四步同库事务**；顺序固定；任一步失败整事务回滚 |
| 按钮文案 | 列表/详情：「强制取消」/「强制取消订单」 |

**四步副作用（同一事务内顺序执行）**

| 步骤 | 对象 | 事务内立即写入 | 返基站后（已离站时，由调度/MQTT 事件驱动） |
|------|------|----------------|--------------------------------------------|
| 1 | 子波次 | 租赁：`stops[].status=cancelled`；外卖无 stops 则跳过 | — |
| 2 | 波次 | 未离站：`waveStatus=cancelled`；已离站：`waveStatus=releasing`、`cancelRequestedAt` | `waveStatus=cancelled`、`returnedAt` |
| 3 | 订单 | `status=cancelled`、`cancelledAt`、`cancelSource=admin` | — |
| 4 | 车辆 | 解除占用 `activeOrderNo=null`；未离站：`vehicleStatus=standby`；已离站：`vehicleStatus=returning` | `vehicleStatus=standby` |

### 5.4 操作日志事件（增量）

| 事件 | 触发时机 | 操作人 | 说明 |
|------|----------|--------|------|
| 运营发起退款 | 后台确认退款 | 运营账号 | 全额原路退款；订单状态不变 |
| 运营强制取消订单 | 后台确认强制取消 | 运营账号 | 不自动退款；已支付需另行发起 |
| 子波次取消 | 强制取消事务 · 步骤 1 | 系统 | 租赁 stops 全部 cancelled |
| 波次释放 | 强制取消事务 · 步骤 2 | 系统 | waveStatus=releasing 或 cancelled |
| 车辆释放 | 强制取消事务 · 步骤 4 | 系统 | vehicleStatus=returning 或 standby |
| 退款成功 | 微信退款回调 | 系统 | 退款单号 |
| 退款失败 | 退款异常 | 系统 | 需客服跟进 |
| 查询豪鲸房间 | 同步弹窗点击查询 | 运营账号 | SN={sn}；返回 N 条 |
| 确认同步房间 | 豪鲸同步成功 | 运营账号 | 新增 X 条，跳过 Y 条；haojingCommunityId={id} |
| 查询越凡房间 | 越凡同步弹窗点击查询 | 运营账号 | principalId={id}；返回 N 条 |
| 确认同步越凡房间 | 越凡同步成功 | 运营账号 | 新增 X 条，跳过 Y 条；yuefanPrincipalId={id} |

### 5.5 同步房间（豪鲸）· 弹窗字段

| 字段 | 类型 | 必填 | 说明 | 校验 / 交互 |
|------|------|------|------|-------------|
| 无人车 SN | 文本 | 查询时必填 | 车辆序列号 | trim；空时「查询」disabled |
| 查询按钮 | 按钮 | — | 调用 BFF 预览（三方查询 + 地址树对比） | 无结果 Toast 提示；成功展示三 Tab |
| 结果 Tab | Tab ×3 | — | **全部** / **新增** / **缺失** | 默认停留「全部」；Tab 标题展示条数 |
| 全部 Tab | 表格多选 | — | 三方返回全部房间 | 默认全选；可全部同步/同步选中 |
| 新增 Tab | 表格多选 | — | 本系统无、三方有 | 默认全选；可全部同步/同步选中 |
| 缺失 Tab | 表格只读 | — | 本系统有、三方无 | 无勾选列；同步按钮 disabled；列按本系统地址树字段展示（见下表） |
| 全部同步 | 按钮 | — | 同步当前 Tab 全部可同步行 | 「全部」Tab=全部查询结果；「新增」Tab=全部新增项 |
| 同步选中 | 按钮 | — | 仅同步当前 Tab 勾选行 | 至少勾选 1 条；「缺失」Tab disabled |

**结果表列**

| 列名 | 豪鲸字段 | 说明 |
|------|----------|------|
| 小区ID | `communityId` | 豪鲸侧小区 ID，同步后写入本小区 `haojingCommunityId` |
| housetype_id | `housetypeId` | 豪鲸房间类型 ID，写入房间 `housetypeId` |
| 楼栋号 | `buildingNo` | 本系统楼栋名称/编号 |
| 单元号 | `unitNo` | 本系统单元名称/编号 |
| 楼层 | `floor` | 写入房间字段 `floor`，**不单独建楼层节点** |
| 房间号 | `roomNo` | 本系统房间名称 |

**缺失 Tab 列（本系统字段 · 豪鲸 / 越凡共用）**

| 列名 | 本系统字段 | 说明 |
|------|------------|------|
| 楼栋ID | `building.id` | 本系统楼栋 ID |
| 楼栋名称 | `building.name` | 本系统楼栋名称 |
| 单元ID | `unit.id` | 本系统单元 ID |
| 单元名称 | `unit.name` | 本系统单元名称 |
| 楼层ID | `room.floorId` 或 `room.floor` | 楼层无独立节点时取房间 `floor` |
| 楼层名称 | `room.floorName` 或 `room.floor` | 同上 |
| 房间ID | `room.id` | 本系统房间 ID |
| 房间名称 | `room.name` | 本系统房间名称 |

### 5.6 同步规则（仅新增 · 豪鲸 / 越凡共用）

| 项 | 规则 |
|----|------|
| 目标小区 | 始终为**当前列表行**本系统 `communityId` |
| 豪鲸映射 | 同步成功后写入 `haojingCommunityId` |
| 越凡映射 | 同步成功后写入 `yuefanPrincipalId` |
| 判重（豪鲸） | 同小区下：楼栋号 + 单元号 + 楼层 + 房间号 |
| 判重（越凡） | 同小区下：`yuefanLandmarkId`（`landmarkId`）为主键；辅以单元/楼层/房间名称 |
| 已存在 | 跳过，不更新字段 |
| Tab 对比 | 查询时 BFF 一次返回三份列表；「新增」可同步，「缺失」只读 |
| 映射更新 | 同步成功后更新对应映射字段；若与旧值不同，以本次为准并记日志 |

### 5.7 同步房间（越凡）· 字段映射与弹窗

**越凡 → 本系统映射**

| 越凡字段 | 本系统含义 | 同步写入 |
|----------|------------|----------|
| `landmarkId` | 点位 ID，即房间 ID | 房间 `id` / `yuefanLandmarkId` |
| `landmarkName` | 点位名称，即房间名称 | 房间 `name` / `yuefanLandmarkName` |
| `pose` | 点位坐标（x, y, 弧度） | `yuefanPose` |
| `type` | 点位类型（充电点、待机点、配送点、运维点…） | `yuefanLandmarkType` |
| `mapId` | 点位归属地图 ID | `yuefanMapId` |
| `mapName` | 点位归属地图名称 | `yuefanMapName` |
| `floor` | 点位归属地图所属楼层 | 房间 `floor` |
| `unitId` | 点位归属楼栋单元 ID，即单元 ID | 单元 `yuefanUnitId` / 单元 `id` |
| `unitName` | 楼栋单元名称（例：1栋1单元） | 单元 `yuefanUnitName`；解析楼栋号/单元号写入地址树 |
| `buildingId` | 场地/楼栋 ID | 楼栋 `yuefanBuildingId` |
| `buildingName` | 场地/楼栋名称 | 楼栋 `yuefanBuildingName` |

**弹窗输入**

| 字段 | 类型 | 必填 | 说明 | 校验 / 交互 |
|------|------|------|------|-------------|
| 配送主体 ID | 文本 | 查询时必填 | 越凡 `principalId` | trim；空时「查询」disabled |
| 查询按钮 | 按钮 | — | 调用 BFF 预览（§8 聚合 + 地址树对比） | 无结果 Toast 提示；成功展示三 Tab |
| 结果 Tab | Tab ×3 | — | **全部** / **新增** / **缺失** | 规则同 §5.5 |
| 全部同步 | 按钮 | — | 同步当前 Tab 全部可同步行 | 规则同 §5.5 |
| 同步选中 | 按钮 | — | 仅同步当前 Tab 勾选行 | 规则同 §5.5 |

**结果表列（供勾选时查看）**

| 列名 | 越凡字段 | 说明 |
|------|----------|------|
| 楼栋ID | `buildingId` | 场地/楼栋 ID |
| 楼栋名称 | `buildingName` | 场地/楼栋名称 |
| 点位ID（房间ID） | `landmarkId` | 配送点唯一 ID |
| 点位名称（房间名称） | `landmarkName` | 写入房间名称 |
| 点位坐标（x,y,弧度） | `pose` | 展示为 `x, y, 弧度` |
| 点位类型 | `type` | 充电点 / 待机点 / 配送点 / 运维点等 |
| 地图ID | `mapId` | 归属地图 ID |
| 地图名称 | `mapName` | 归属地图名称 |
| 楼层 | `floor` | 归属地图楼层 |
| 单元ID | `unitId` | 归属楼栋单元 ID |
| 单元名称 | `unitName` | 例：1栋1单元 |

**房间扩展字段（写入地址树）**

| 字段 | 说明 |
|------|------|
| `yuefanLandmarkId` | 点位 ID |
| `yuefanLandmarkName` | 点位名称 |
| `yuefanPose` | 点位坐标 |
| `yuefanLandmarkType` | 点位类型 |
| `yuefanMapId` | 地图 ID |
| `yuefanMapName` | 地图名称 |
| `yuefanUnitId` | 单元 ID |
| `yuefanUnitName` | 单元名称 |
| `yuefanBuildingId` | 楼栋 ID |
| `yuefanBuildingName` | 楼栋名称 |

---

## 6. 验收标准

| 编号 | 验收点 |
|------|--------|
| AC-REF-001 | 已支付已完成外卖单后台发起退款后 `status` 仍为 `completed`，详情展示退款单号（§5.1） |
| AC-REF-002 | 进行中租赁单独立退款后仍为 `in_progress`，C 端详情可见退款信息（§4 租赁详情） |
| AC-REF-003 | 退款中/已退款订单「退款」按钮 disabled（§5.2） |
| AC-REF-004 | 未支付订单不可发起退款（§5.2） |
| AC-REF-006 | 快递订单无可用「发起退款」操作（§5.2） |
| AC-REF-005 | 后台详情「支付与退款」含退款单号、状态、成功时间（§4 后台详情） |
| AC-CAN-001 | 外卖 `pending_load` 可强制取消；**不自动退款**（§5.3） |
| AC-CAN-002 | 租赁波次 pending 可强制取消；**不自动退款**（§5.3） |
| AC-CAN-003 | 终态订单不可强制取消（§5.3） |
| AC-CAN-004 | 快递订单无可用「强制取消」操作（§2 范围） |
| AC-CAN-005 | 强制取消后操作日志含「运营强制取消订单」及波次/车辆释放；**不含**自动退款事件（§5.4） |
| AC-FRC-001 | 外卖 `delivering` 可强制取消，订单变 `cancelled`（§5.3） |
| AC-FRC-002 | 租赁已离站 + wave `running` 可强制取消，子波次全部 `cancelled`（§5.3） |
| AC-HJ-001 | 小区列表「设置」含「同步房间（豪鲸）」（§4） |
| AC-HJ-002 | 输入 SN 查询后默认全选全部返回行（§5.5） |
| AC-HJ-003 | 取消部分勾选后同步，仅新增勾选房间（§5.6） |
| AC-HJ-004 | 重复同步相同房间全部跳过（§5.6） |
| AC-HJ-005 | SN 为空或无结果不可同步（§5.5） |
| AC-HJ-006 | 同步成功后当前行小区写入 `haojingCommunityId`（§5.6） |
| AC-YF-001 | 小区列表「设置」含「同步房间（越凡）」（§4） |
| AC-YF-002 | 输入 principalId 查询后默认全选；结果表展示 §5.7 全部 11 列字段 |
| AC-YF-003 | 部分勾选同步，仅新增勾选房间（§5.6） |
| AC-YF-004 | 重复同步相同 landmarkId 全部跳过（§5.6） |
| AC-YF-005 | principalId 为空或无结果不可同步（§5.7） |
| AC-YF-006 | 同步成功后当前行小区写入 `yuefanPrincipalId`；房间含 `yuefanMapId`、`yuefanMapName`、`yuefanLandmarkType`（§5.7） |
| AC-HJ-007 | 查询后展示「全部 / 新增 / 缺失」三 Tab；「缺失」Tab 按本系统楼栋/单元/楼层/房间 ID+名称展示（§5.5） |
| AC-YF-007 | 越凡「全部」「新增」Tab 含楼栋ID/名称；三 Tab 与缺失列规则同豪鲸（§5.5 / §5.7） |

---

## 修订记录

| 版本 | 日期 | 作者 | 变更内容 |
|------|------|------|----------|
| v1.4 | 2026-08-20 | 产品团队 | 移除「查询差异」；查询后直接展示全部/新增/缺失三 Tab；缺失 Tab 按本系统八列展示 |
| v1.3 | 2026-08-20 | 产品团队 | 同步弹窗增加「全部同步」「同步选中」；越凡列表补充楼栋ID/名称 |
| v1.2 | 2026-08-19 | 产品团队 | 强制取消四步顺序调整；退款限租赁/外卖；越凡同步 mapId/mapName/type；修复小程序原型路径 |
| v1.1 | 2026-08-13 | 产品团队 | 新增后台小区列表、豪鲸同步房间（仅新增地址树、楼层为房间字段、haojingCommunityId 映射） |
| v1.0 | 2026-08-12 | 产品团队 | 初稿：后台退款/取消、C 端+后台退款展示、增量版本目录 |
