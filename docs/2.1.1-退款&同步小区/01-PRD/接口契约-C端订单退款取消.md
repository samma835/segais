# 接口契约 · C 端订单退款取消

| 项目 | 内容 |
|------|------|
| **文档版本** | v1.2 |
| **最后更新** | 2026-08-19 |
| **基线契约** | [C端外卖场景-20260806/接口契约](../C端外卖场景-20260806/01-PRD/接口契约-C端外卖场景.md)、[C端二期-途径点](../C端二期-途径点-20260630/01-PRD/接口契约-C端二期-途径点.md) |
| **关联 PRD** | [PRD-C端订单退款取消.md](PRD-C端订单退款取消.md) |

---

## 1. 概述

本期在既有 C 端订单读接口基础上，新增**运营后台**写接口：独立退款、**强制取消**订单；v1.1 新增豪鲸房间查询与小区地址同步；v1.2 取消语义升级与越凡房间查询/同步。

---

## 2. 豪鲸 · 按 SN 查询房间

### `GET /integrations/haojing/rooms?vehicleSn={sn}`

**说明**：按无人车 SN 查询豪鲸侧房间列表，供后台同步弹窗展示。

**Query 参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| vehicleSn | string | 是 | 无人车 SN，trim 后非空 |

**成功响应 `items[]`**

| 字段 | 类型 | 说明 |
|------|------|------|
| communityId | string | 豪鲸小区 ID |
| housetypeId | string | 豪鲸 `housetype_id` |
| buildingNo | string | 楼栋号 |
| unitNo | string | 单元号 |
| floor | string | 楼层 |
| roomNo | string | 房间号 |

**错误**

| 条件 | 错误码 |
|------|--------|
| SN 为空 | 400 `INVALID_SN` |
| 无匹配房间 | 200 + `items: []` |

---

## 3. 运营后台 · 同步豪鲸房间

### `POST /admin/communities/{communityId}/rooms/sync-haojing`

**说明**：将勾选豪鲸房间**仅新增**写入本系统小区地址树（楼栋 → 单元 → 房间）；楼层写入房间 `floor` 字段。

**路径参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| communityId | string | 是 | 本系统小区 ID（列表当前行） |

**请求体**

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| vehicleSn | string | 是 | 查询时使用的 SN |
| items | array | 是 | 勾选条目，结构与 GET 响应一致 |

**成功响应**

| 字段 | 说明 |
|------|------|
| addedCount | 新增条数 |
| skippedCount | 跳过条数（已存在） |
| haojingCommunityId | 本次写入的豪鲸小区 ID 映射 |

**副作用**

| 项 | 说明 |
|----|------|
| 地址树 | 按楼栋/单元/房间逐级新增；已存在跳过 |
| 小区映射 | 更新 `haojingCommunityId` |
| 操作日志 | 「确认同步房间」 |

---

## 4. 越凡 · 按 principalId 查询房间

### `GET /integrations/yuefan/rooms?principalId={id}`

**说明**：按配送主体 ID 串联越凡开放物流平台 §8 接口（`buildingList` → `unitInfo` → `deliverPoint` 点位列表），归一化为房间行供后台同步弹窗展示。

**Query 参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| principalId | string | 是 | 配送主体 ID，trim 后非空 |

**成功响应 `items[]`**

| 字段 | 类型 | 说明 |
|------|------|------|
| principalId | string | 配送主体 ID |
| landmarkId | string | 点位 ID，对应本系统房间 ID |
| landmarkName | string | 点位名称，对应本系统房间名称 |
| pose | number[] / object | 点位坐标（x, y, 弧度） |
| poseText | string | 展示用坐标文本，BFF 可选返回 |
| type | string | 点位类型（充电点、待机点、配送点、运维点…） |
| mapId | string | 归属地图 ID |
| mapName | string | 归属地图名称 |
| floor | string | 归属地图楼层 |
| unitId | string | 归属楼栋单元 ID，对应本系统单元 ID |
| unitName | string | 楼栋单元名称（例：1栋1单元） |
| buildingNo | string | BFF 从 `unitName` 解析的楼栋号（写入地址树） |
| unitNo | string | BFF 从 `unitName` 解析的单元号（写入地址树） |

**错误**

| 条件 | 错误码 |
|------|--------|
| principalId 为空 | 400 `INVALID_PRINCIPAL_ID` |
| 无匹配数据 | 200 + `items: []` |

---

## 5. 运营后台 · 同步越凡房间

### `POST /admin/communities/{communityId}/rooms/sync-yuefan`

**说明**：将勾选越凡房间**仅新增**写入本系统小区地址树；楼层写入房间 `floor` 字段；越凡 ID 写入房间扩展字段。

**路径参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| communityId | string | 是 | 本系统小区 ID（列表当前行） |

**请求体**

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| principalId | string | 是 | 查询时使用的 principalId |
| items | array | 是 | 勾选条目，结构与 GET 响应一致 |

**成功响应**

| 字段 | 说明 |
|------|------|
| addedCount | 新增条数 |
| skippedCount | 跳过条数（已存在，按 `yuefanLandmarkId` 判重） |
| yuefanPrincipalId | 本次写入的越凡主体 ID 映射 |

**副作用**

| 项 | 说明 |
|----|------|
| 地址树 | 按楼栋/单元/房间逐级新增；已存在跳过 |
| 房间扩展 | 写入 `yuefanLandmarkId`、`yuefanLandmarkName`、`yuefanPose`、`yuefanLandmarkType`、`yuefanMapId`、`yuefanMapName`、`yuefanUnitId`、`yuefanUnitName` |
| 小区映射 | 更新 `yuefanPrincipalId` |
| 操作日志 | 「确认同步越凡房间」 |

---

## 6. 运营后台 · 发起退款

### `POST /admin/c-orders/{orderNo}/refund`

**说明**：对已支付**租赁、外卖**订单发起全额原路退款；**不改变**订单 `status`；快递等模式不支持。

**路径参数**

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| orderNo | string | 是 | C 端订单号 |

**请求体**

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| reason | string | 否 | 运营备注，写入操作日志 |

**前置条件**

| 条件 | 不满足时 |
|------|----------|
| 订单存在 | 404 `ORDER_NOT_FOUND` |
| 订单模式 ∈ {rental, takeout} | 409 `REFUND_MODE_NOT_SUPPORTED` |
| 已支付（`paidAt` 或 `payStatus=success`） | 400 `ORDER_NOT_PAID` |
| `refundStatus` 非 `refunding` / `refunded` | 409 `REFUND_IN_PROGRESS` |

**成功响应**

| 字段 | 说明 |
|------|------|
| refundNo | 退款单号 |
| refundStatus | `refunding` |
| refundInitiatedAt | 发起时间 |

**异步**：微信退款回调成功后更新 `refundStatus=refunded`、`refundedAt`。

---

## 7. 运营后台 · 强制取消订单

### `POST /admin/c-orders/{orderNo}/cancel`

**说明**：**强制取消**用户租赁或外卖订单（v1.2 语义升级）；**不自动退款**，已支付订单需运营另行调用 §6 退款接口。四步副作用在同一数据库事务内同步完成，任一步失败则整事务回滚。

**请求体**

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| reason | string | 否 | 运营备注 |

**前置条件**

| 条件 | 不满足时 |
|------|----------|
| 订单模式 ∈ {rental, takeout} | 409 `CANCEL_MODE_NOT_SUPPORTED` |
| 非终态（非 cancelled / completed / timeout_closed） | 409 `ORDER_ALREADY_CLOSED` |

**成功响应**

| 字段 | 说明 |
|------|------|
| status | `cancelled` |
| cancelledAt | 取消时间 |
| waveStatus | 波次状态（`cancelled` 或 `releasing`） |
| vehicleStatus | 车辆状态（`standby` 或 `returning`） |
| stopsCancelledCount | 子波次取消数量 |

> 本接口**不返回** `refundStatus` / `refundNo`；退款须单独调用 `POST /admin/c-orders/{orderNo}/refund`。

**副作用（`@Transactional forceCancelOrder`，四步同事务，顺序固定）**

| 步骤 | 说明 |
|------|------|
| 1 | 子波次：租赁 `stops[].status=cancelled`；外卖无 stops 则跳过 |
| 2 | 波次释放：未离站直接 `cancelled`；已离站 `releasing`，返基站后 `cancelled` |
| 3 | 订单 `status=cancelled` |
| 4 | 车辆释放：解除占用；未离站 `standby`；已离站 `returning`，返基站后 `standby` |

> v1.0/v1.1 前置条件 `WAVE_ALREADY_DEPARTED`、`CANCEL_NOT_ALLOWED` 已废弃，不再返回。

---

## 8. 详情读接口增量

`GET /admin/c-orders/{orderNo}`、`GET /rental-orders/{orderNo}`、外卖详情等须在已支付时返回：

| 字段 | 类型 | 说明 |
|------|------|------|
| refundNo | string | 退款单号 |
| refundStatus | string | 退款状态 |
| refundedAt | datetime | 退款成功时间 |
| refundSource | string | 可选；`admin` / `user` |

---

## 9. 错误码

| 错误码 | HTTP | 说明 |
|--------|------|------|
| `ORDER_NOT_FOUND` | 404 | 订单不存在 |
| `ORDER_NOT_PAID` | 400 | 未支付不可退款 |
| `REFUND_IN_PROGRESS` | 409 | 退款中或已退款 |
| `REFUND_MODE_NOT_SUPPORTED` | 409 | 不支持该订单模式退款（如快递） |
| `CANCEL_MODE_NOT_SUPPORTED` | 409 | 不支持该订单模式取消（如快递） |
| `ORDER_ALREADY_CLOSED` | 409 | 订单已结束 |
| `INVALID_SN` | 400 | 无人车 SN 无效 |
| `INVALID_PRINCIPAL_ID` | 400 | 配送主体 ID 无效 |
| `COMMUNITY_NOT_FOUND` | 404 | 小区不存在 |

---

## 修订记录

| 版本 | 日期 | 作者 | 变更内容 |
|------|------|------|----------|
| v1.2 | 2026-08-19 | 产品团队 | cancel 升级为强制取消四步事务；新增 yuefan rooms/sync-yuefan；**强制取消不自动退款** |
| v1.1 | 2026-08-13 | 产品团队 | 豪鲸 rooms 查询、sync-haojing 同步 API |
| v1.0 | 2026-08-12 | 产品团队 | 初稿：admin refund/cancel API |
