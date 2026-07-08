# 接口契约 · C 端二期 · 停靠点

| 项目 | 内容 |
|------|------|
| **文档版本** | v1.4.1 |
| **最后更新** | 2026-07-08 |
| **关联 PRD** | [PRD-C端二期-平面点与途径点租赁.md](PRD-C端二期-平面点与途径点租赁.md) v1.4.1 |
| **关联（一期）** | [接口契约-C端租赁.md](../C端小程序改造/接口契约-C端租赁.md) |

---

## 1. 通用约定

与一期一致：`/api/v1`、`Authorization: Bearer {token}`。

**二期标识**：`orderVersion=2` 且含 `stops[]` 时走本文状态机；否则走一期。

**术语**：后台与 API 统一使用 **停靠点**（`stop-points`）；废弃 `flat-points` / 平面点（旧路径可 301 别名）。

---

## 2. 停靠点（PC 后台）

Base：`/admin/stop-points`（别名 `/admin/flat-points` 只读兼容一期 Demo）

### 2.1 列表 `GET /admin/stop-points`

| 查询参数 | 类型 | 说明 |
|----------|------|------|
| communityId | string | 小区 |
| name | string | 名称模糊 |
| code | string | 编号 |
| enabled | boolean | 启用 |
| page / pageSize | number | 分页 |

**响应 data.items[]**

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 主键 |
| code | string | 三方编号 |
| name | string | 名称 |
| communityId | string | |
| communityName | string | |
| coordinates | string | JSON |
| description | string | |
| imageUrl | string | 图片 URL，可空 |
| imageUpdatedAt | datetime | 可空 |
| source | string | manual / synced |
| enabled | boolean | |
| updatedAt | datetime | |

### 2.2 手动新增 `POST /admin/stop-points`

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| code | string | 是 | 同小区唯一 |
| name | string | 是 | ≤50 |
| communityId | string | 是 | |
| coordinates | string | 否 | |
| description | string | 否 | |
| imageUrl | string | 否 | |
| enabled | boolean | 否 | 默认 true |

### 2.3 编辑 `PUT /admin/stop-points/{id}`

| 字段 | 可改 | 说明 |
|------|------|------|
| code | **否** | |
| name / coordinates / description / imageUrl / enabled | 是 | |

### 2.4 启用/禁用 `PATCH /admin/stop-points/{id}/enabled`

### 2.5 拉取同步 `POST /admin/stop-points/sync`

规则：以 `code` 匹配；**仅新增**；新增 `enabled=true`，**无 imageUrl**。

---

## 3. 停靠点（C 端候选）

`GET /communities/{communityId}/stop-points?enabled=true`

| 字段 | 说明 |
|------|------|
| id / code / name / description | |
| imageUrl | 有则 C 端展示 |

---

## 4. 租赁订单（二期 v1.4）

### 4.1 创建订单 `POST /rental-orders`

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| communityId | string | 是 | |
| vehicleId | string | 是 | |
| stops | array | 是 | 2～10 项，有序 |
| stops[].sequence | number | 是 | 1-based |
| stops[].role | string | 是 | start / waypoint / end |
| stops[].pointType | string | 是 | floor / stop |
| stops[].buildingId 等 | string | floor 时 | |
| stops[].stopPointId | string | stop 时 | |
| itemType | string | 是 | |
| billingType | string | 是 | per_stop |
| orderVersion | number | 否 | 2 |

**校验**

| 规则 | 错误码 |
|------|--------|
| stops.length < 2 | 40013 |
| role=waypoint 数量 > 8 | 40011 |
| stop 点已禁用 | 40012 |

**计费**：`amount = community.perStopPrice × stops.length`

**响应增量**：`totalStops`、`perStopPrice`、`waveId`（预创建或支付后创建）

### 4.2 支付回调

| 写入 | 值 |
|------|-----|
| status | **in_progress** |
| paymentStatus | paid |
| cancelRefundDeadlineAt | paidAt + 10min |
| wave.waveStatus | pending → running（离基站后 running） |
| wave.stops[].status | pending |

### 4.3 发车 MQTT `confirmDeparted`

| 写入 | 值 |
|------|-----|
| wave.waveStatus | running |
| wave.stops[0].status | in_transit |
| currentStopIndex | 1 |

### 4.4 到站 MQTT `confirmArrivedWaypoint`

参数：`orderNo`、`stopIndex`（1-based）、`reportedAt`

**正常**：该站 `waiting`，`arrivedAt`，`stayDeadlineAt = arrivedAt + waypointStayMinutes`

**断网兜底**（stopIndex = N 且存在未完成的前序站）：

1. 序号 `1..N-1` 非 completed → completed；`arrivedAt = continuedAt = reportedAt`
2. 序号 N → waiting，`arrivedAt = reportedAt`，`stayDeadlineAt` 同上

订单 `status` 保持 **in_progress**。

### 4.5 继续 / 结束 `POST /rental-orders/{orderNo}/proceed`

前置：当前站 `waiting`。

| 场景 | 行为 |
|------|------|
| 非末站 | 当前 completed；下一站 in_transit |
| 末站 | 当前 completed；`returnToBase` |

### 4.6 停留超时 Job

扫描 `stayDeadlineAt <= now` 且 `status=waiting` → 等同 `proceed`（幂等）。

### 4.6.1 即将离开停靠点提醒 Job

扫描 `status=waiting` 且 `stayWarnSentAt` 为空 且 `now >= stayWarnAt` → 发送 §7.2 订阅消息，写入 `stayWarnSentAt`（幂等）。

**`stayWarnAt` 计算**（到站写入，与 `stayDeadlineAt` 同事务）：

| 条件 | 公式 |
|------|------|
| `waypointStayMinutes > stayDepartWarnMinutes` | `stayDeadlineAt - stayDepartWarnMinutes` |
| 否则 | `arrivedAt`（停留不足预警窗口，到站即提醒） |

### 4.7 返基站 MQTT `confirmReturned`

| 写入 | 值 |
|------|-----|
| wave.waveStatus | completed |
| status | **completed** |

### 4.8 取消 `POST /rental-orders/{orderNo}/cancel`

| 条件 | 行为 |
|------|------|
| in_progress 且 now ≤ cancelRefundDeadlineAt 且 stops[0].continuedAt 为空 | cancelled + 退款 |
| 否则 | 409 |

### 4.9 详情 `GET /rental-orders/{orderNo}`

**增量字段**

| 字段 | 说明 |
|------|------|
| orderVersion | 2 |
| status | pending_pay / **in_progress** / completed / … |
| paymentStatus | |
| cancelRefundDeadlineAt | |
| currentStopIndex / totalStops | |
| wave | `{ waveId, waveStatus, departedAt, returnedAt }` |
| stops[] | 见下表 |

**stops[] 元素**

| 字段 | 说明 |
|------|------|
| sequence / role | start / waypoint / end |
| pointType | floor / stop |
| displayName / pointCode / imageUrl | 快照 |
| status | pending / in_transit / waiting / completed |
| arrivedAt / continuedAt | |
| stayDeadlineAt | waiting 时有值 |
| stayWarnAt | 即将离开提醒时刻；见 §4.6.1 |
| stayWarnSentAt | 离开提醒已发送时间；可空 |
| stayRemainingSeconds | 服务端计算 |

**移除（v1.4 新单不返回）**：`rentalDeadlineAt`、`rentalWarnAt`、`rentalRemainingSeconds`、`pending_depart`、`delivering`

### 4.10 列表 Tab

`ongoing` 含 **in_progress**（替代 pending_depart、delivering）。

### 4.11 运营后台 · 租赁订单详情 `GET /admin/rental-orders/{orderNo}`

二期订单（`orderVersion=2`）响应在 §4.9 字段基础上，**必须**返回完整 `stops[]`（含子状态、到达/离开时间），供 PC 详情页「停靠点进度」只读展示。

| 展示列 | 字段 |
|--------|------|
| 序号 | `sequence` |
| 类型 | `role` → start / waypoint / end |
| 名称 | `displayName` |
| 状态 | `status` |
| 到达时间 | `arrivedAt` |
| 离开时间 | `continuedAt` |

一期订单不返回 `stops[]`，仍用原送达地址字段。

---

## 5. MQTT 指令摘要

| 指令 | 说明 |
|------|------|
| navigateToWaypoint | orderNo, stopIndex, … |
| proceedToNextWaypoint | |
| returnToBase | |
| waitAtWaypoint | |

---

## 6. 小区配置

| 字段 | 默认 | 说明 |
|------|------|------|
| perStopPrice | 1000 | 分/停靠点 |
| maxIntermediateWaypoints | 8 | 途径点上限 |
| waypointStayMinutes | 10 | 每站最长停留 |
| stayDepartWarnMinutes | 5 | 离开停靠点前预警分钟数 |

---

## 7. 订阅消息

支付成功进入详情时，一次弹窗请求授权 **两个** 模板；各模板每站最多发送 1 次。

### 7.1 车辆到达站点提醒

| 项 | 值 |
|----|-----|
| 模板 ID | `METb-pJE2KR6EYD-0wekujjei5_7V3SC2Pz_MNyA5_A` |
| 触发 | `confirmArrivedWaypoint` 成功 |

| 字段 | 取值 |
|------|------|
| 停靠点 | 当前站 `displayName` |
| 备注 | 车辆已到达指定站点，请及时装货/卸货，并在完成后点击继续 |

### 7.2 车辆即将离开停靠点提醒

| 项 | 值 |
|----|-----|
| 模板 ID | `uvEZjnLTBSc1JRD_YUiNZhMvEeeXfzt0W6dYozOB-iI` |
| 触发 | §4.6.1 Job |

| 字段 | 取值 |
|------|------|
| 区域名称 | 即将离开的停靠点 `displayName` |
| 离开时间 | `stayDeadlineAt` |
| 关注对象 | 您租赁的车辆即将离开{displayName}，请及时操作！ |

**不再发送**：车辆租赁即将结束提醒（二期无整单租期）。

---

## 8. 错误码

| code | 说明 |
|------|------|
| 40011 | 途径点超过 8 个 |
| 40012 | 停靠点已禁用或不存在 |
| 40013 | 停靠点少于 2 个（缺起终点） |
| 40902 | 当前状态不可 proceed |

**废弃**：40010（途径点重复）

---

## 修订记录

| 版本 | 日期 | 变更 |
|------|------|------|
| v1.4.1 | 2026-07-08 | stayWarnAt/stayWarnSentAt；离开停靠点订阅 Job；stayDepartWarnMinutes；后台订单 stops 详情 |
| v1.4 | 2026-07-07 | 停靠点+图片；stops[]；in_progress；波次；每站停留；断网兜底；perStopPrice |
| v1.3 | 2026-06-30 | 平面点初版 |
