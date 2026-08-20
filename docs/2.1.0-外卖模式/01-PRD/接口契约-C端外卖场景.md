# 接口契约 · C 端外卖场景（越凡逻辑）

| 项目 | 内容 |
|------|------|
| **文档版本** | v2.5 |
| **最后更新** | 2026-08-18 |
| **兄弟契约** | [接口契约-设备运营模式.md](../../设备运营模式-20260805/01-PRD/接口契约-设备运营模式.md)；[C端订单退款取消](../C端订单退款取消-20260812/01-PRD/接口契约-C端订单退款取消.md) |

---

## 1. 订单状态

| status | 说明 |
|--------|------|
| `PENDING_LOAD` | 待装货（骑手输码匹配成功后创建） |
| `DELIVERING` | 配送中（装货关门发车） |
| `PENDING_PICKUP` | 待取货（车辆到站） |
| `COMPLETED` | 已完成 |
| `CANCELLED` | 已取消（仅 `PENDING_LOAD` 可取消） |
| `TIMEOUT_CLOSED` | 超时关闭（10 分钟未取货且车辆回起点） |

### 1.1 支付状态 payStatus

| payStatus | 说明 |
|-----------|------|
| `unpaid` | 建单至取货前 |
| `paying` | 取货支付已提交，等待网关/收银台结果；**防重复提交** |
| `failed` | 支付失败或回调超时；可重新发起 |
| `success` | 取货时支付成功或 0 元确认 |

---

## 2. 开门码（手机号后四位）

| 字段 | 说明 |
|------|------|
| `cabinetCode` | 用户固定 4 位码；本期=手机号后四位 |
| `openCode` | 订单快照，同 `cabinetCode` |

用户侧文案统一为「手机号后 4 位」或「开门码」，不使用「开柜码」。

---

## 3. 地址 API

### 3.1 `GET /takeout/addresses`

查询当前用户在某小区的收货地址列表。

### 3.2 `POST /takeout/addresses`

| 字段 | 类型 | 必填 |
|------|------|------|
| recipientName | string | 是 |
| recipientPhone | string | 是 |
| communityId | string | 是 |
| buildingId / unitId / roomId | string | 是 |

`isDefault` 由系统维护：同用户同小区有且仅一个默认；新增时不接收客户端指定，该小区首条自动默认；通过 `PUT /takeout/addresses/{id}/default` 或列表切换默认。

保存前须二次确认（前端交互）。

### 3.3 `PUT /takeout/addresses/{id}` / `DELETE /takeout/addresses/{id}`

更新 / 删除地址。更新接口不接受变更 `isDefault`。

### 3.4 `PUT /takeout/addresses/{id}/default`

将指定地址设为该小区默认；同小区其他地址自动取消默认。

---

## 4. 骑手装货

### 4.1 `GET /takeout/cabinet-code/resolve`

| 参数 | 说明 |
|------|------|
| communityId | 车辆所在小区 |
| cabinetCode | 4 位手机后四位 |

返回匹配的地址列表（含 `recipientName`、脱敏手机号）。

### 4.2 `POST /takeout/orders/on-code-match`

骑手输码匹配成功后**创建订单**。

| 字段 | 类型 | 必填 |
|------|------|------|
| vehicleSn | string | 是 |
| addressId | string | 是 |
| cabinetCode | string | 是 |

响应：`orderNo`、`status=PENDING_LOAD`、`payStatus=unpaid`、`amountFen`（车辆单价快照）。

### 4.3 `POST /takeout/rider/door/open`

骑手开门装货；须关联已有 `PENDING_LOAD` 订单。

| 字段 | 类型 | 必填 |
|------|------|------|
| orderNo | string | 是 |
| vehicleSn | string | 是 |

记录 `riderPhone`（扫码人绑定手机）、`riderLoadAt`。

### 4.4 `POST /takeout/orders/on-depart`

骑手关门发车；`PENDING_LOAD` → `DELIVERING`（**不再首次建单**）。

| 字段 | 类型 | 必填 |
|------|------|------|
| orderNo | string | 是 |
| vehicleSn | string | 是 |
| loadClosePhoto | string | 否 | Base64 或 URL；落库 `loadClosePhotoUrl` |

响应：`status=DELIVERING`，写入 `departedAt`、`loadClosePhotoUrl`、`loadClosePhotoAt`。

### 4.5 `POST /takeout/orders/{orderNo}/cancel`

取消订单；**仅 `status=PENDING_LOAD`**。

| 字段 | 类型 | 说明 |
|------|------|------|
| cancelledBy | string | `rider` / `admin` |

响应：`status=CANCELLED`，`cancelledAt=now`。越凡无预支付，不涉及退款。

---

## 5. 取货支付

### 5.1 `POST /takeout/orders/{orderNo}/pay-at-pickup`

| 字段/场景 | 类型 | 规则 |
|-----------|------|------|
| orderNo | path | 须为外卖订单且 `status=PENDING_PICKUP` |
| cabinetCode | body | 须校验与 `openCode` 一致 |
| payStatus=paying | — | 返回 `PAY_IN_PROGRESS`，不可重复提交 |
| amountFen > 0 | — | 先写 `payStatus=paying`；拉起支付网关；回调成功写 `success`，失败写 `failed` |
| **amountFen = 0** | — | **不拉起收银台**；直接写 `payStatus=success`、`paidAt=now` |

### 5.2 0 元订单退款

| 规则 | 说明 |
|------|------|
| 可退款条件 | 仅 `amountFen > 0` 且 `payStatus=success` |
| 0 元订单 | 返回 `REFUND_NOT_ALLOWED_ZERO_AMOUNT` |
| 后台 UI | 发起退款按钮禁用 |

### 5.3 `POST /takeout/door/open` scene=pickup

须已支付；**须校验 `cabinetCode`**。响应/回调写入 `pickupOpenPhotoUrl`、`pickupOpenPhotoAt`。

### 5.4 `POST /takeout/door/close` scene=pickup

`PENDING_PICKUP` → `COMPLETED`。

---

## 6. 车辆事件回调

### 6.1 到站回调

| 动作 | 说明 |
|------|------|
| 更新订单 | `status=PENDING_PICKUP`，写入 `arrivedAt` |
| 外呼 | 立即外呼 `recipientPhone`；写入 `calledAt` |
| 失败 | 记录日志，不阻断取货 |

### 6.2 回起点回调（超时）

| 动作 | 说明 |
|------|------|
| 触发条件 | 待取货 10 分钟未取货，车辆返回起点 |
| 更新订单 | 关联 `PENDING_PICKUP` 或 `DELIVERING` → `TIMEOUT_CLOSED` |
| 字段 | `closeReason` = 「10 分钟未取货，车辆已返回起点」 |

---

## 7. 扫码解析 `GET /vehicle/scan`

| 车辆订单状态 | 分支 |
|--------------|------|
| 无进行中订单 | 装货页（尾号匹配） |
| `PENDING_LOAD` 且未开门 | 装货页（输码匹配/继续装货） |
| `PENDING_LOAD` 且已开门（`loadDoorOpenAt` 非空） | 装货骑手（`riderPhone` 一致）：恢复已开门装货页；**其他用户**：装货中介绍页 |
| `DELIVERING` | 配送中业务介绍页（**无提前取货**） |
| `PENDING_PICKUP` | 取货页 |

---

## 8. 平台配置

### 8.1 `GET /config/customer-service`

| 字段 | 类型 | 说明 |
|------|------|------|
| customerServicePhone | string | 平台全局客服电话 |

### 8.2 关门倒计时

| 字段 | 类型 | 默认 |
|------|------|------|
| doorAutoCloseSeconds | integer | **180**（3 分钟） |

---

## 9. 设备配置扩展

| 字段 | 类型 | 说明 |
|------|------|------|
| perDeliveryPrice | integer | 分；**0 允许** |
| takeoutServiceStart | string | HH:mm |
| takeoutServiceEnd | string | HH:mm |

---

## 10. 小区首页 Banner

### 10.1 `GET /communities/{communityId}/scene-banners`

按小区返回租赁、外卖首页 Banner 配置。

### 10.2 `PUT /admin/communities/{communityId}/scene-banners`

后台小区列表维护。

---

## 11. 错误码

| code | 说明 |
|------|------|
| CABINET_CODE_NOT_FOUND | 小区内无匹配地址 |
| PAYMENT_REQUIRED | 取货前未支付 |
| OPEN_CODE_INVALID | 开门码不正确 |
| ORDER_NOT_CANCELLABLE | 非 PENDING_LOAD 不可取消 |
| REFUND_NOT_ALLOWED_ZERO_AMOUNT | 0 元订单不可退款 |
| ORDER_TIMEOUT_CLOSED | 订单已超时关闭 |

---

## 修订记录

| 版本 | 日期 | 变更内容 |
|------|------|----------|
| v2.7 | 2026-08-20 | 扫码解析：`PENDING_LOAD`+已开门分流装货骑手/访客；新增 `loadDoorOpenAt` |
| v2.6 | 2026-08-19 | 地址默认由系统维护；新增 `PUT /takeout/addresses/{id}/default`；POST 不接受 isDefault |
| v2.5 | 2026-08-18 | 订单 status 枚举统一大写（PENDING_LOAD 等） |
| v2.4 | 2026-08-18 | PENDING_LOAD 建单、取消、拍照、外呼、超时关闭；删提前取出；3 分钟倒计时 |
| v2.3 | 2026-08-14 | 0 元支付与 Banner |
