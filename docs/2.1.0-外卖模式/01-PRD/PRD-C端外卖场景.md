# PRD · C 端外卖场景（越凡逻辑）

| 项目 | 内容 |
|------|------|
| **文档版本** | v2.7 |
| **最后更新** | 2026-08-14 |
| **作者** | 产品团队 |
| **状态** | 待审核 |
| **版本目录** | `C端外卖场景-越凡逻辑-20260814` |
| **关联文档** | [设备运营模式-20260805](../设备运营模式-20260805/01-PRD/PRD-设备运营模式多选.md)；[选择小区定位-20260714](../选择小区定位-20260714/01-PRD/PRD-增加小区配置&其他优化.md)；[C端订单退款取消-20260812](../C端订单退款取消-20260812/01-PRD/PRD-C端订单退款取消.md)；[接口契约-C端外卖场景.md](接口契约-C端外卖场景.md) |

---

## 1. 背景与目标

### 1.1 背景

越凡机器人外卖履约与现有「用户选车下单」模式不同：用户在 C 端**不选车、不主动下单**，仅维护收货地址并将**配送码（手机号后四位）**备注给外卖平台骑手；骑手到车身扫码装货，**关门发车后才生成 C 端订单**；住户在车辆到站或配送途中，输入手机号后四位完成**取货支付与开门**。

本期在复刻上述链路的同时，需支持运营将外卖单价配置为 **0 元**，并在取货环节走「0 元确认」而非拉起收银台。

### 1.2 目标

| 编号 | 目标 |
|------|------|
| G1 | 用户进入外卖模式后优先维护收货地址，支持多地址、默认地址与跨小区地址管理 |
| G2 | 开门凭证为用户手机号后四位（固定、非订单随机码），装货与取货共用 |
| G3 | 骑手输入手机后四位匹配小区内地址，装货关门后创建 `delivering` 订单 |
| G4 | 订单状态：配送中 → 待取货 → 已完成；取货时支付；配送中支持提前取出 |
| G5 | 外卖模式支持 **0～999.99 元**单价与服务时段配置（后台与 B 端工作台一致） |
| G6 | 外卖首页不展示车辆，按小区聚合展示最低价格与服务时段并集 |
| G7 | **支持 0 元取货支付**；0 元订单支付成功后**不支持退款** |
| G8 | 非 0 元且 `payStatus=success` 的订单，退款规则与 [C端订单退款取消](../C端订单退款取消-20260812/01-PRD/PRD-C端订单退款取消.md) 对齐 |

---

## 2. 范围说明

| 纳入 |
|------|
| 地址簿、配送码复制、地址双态首页；我的页地址管理入口 |
| 租赁首页 Banner + 车辆列表；外卖首页 Banner + 地址卡片 / 无服务空态 |
| 骑手扫码装货（三屏引导、多地址居中弹窗选择） |
| 配送中提前取出、到站取货、**0 元支付（免收银台）** |
| 订单详情/后台展示下单人手机号、下单时间 |
| 后台与 B 端工作台运营模式（含外卖服务时段、0 元单价） |
| 后台小区 Banner 上传（JPG/PNG/JPEG/GIF） |

### 2.1 支付与退款边界（重点）

| 场景 | 支付行为 | 退款 |
|------|----------|------|
| `amountFen > 0` | 取货时拉起支付；成功后 `payStatus=success` | 可按退款 PRD 发起退款（后台/用户侧规则以退款 PRD 为准） |
| **`amountFen = 0`** | **不拉起收银台**；用户点击「支付并开门」或等价按钮后，系统直接记 `payStatus=success`、`paidAt=now` | **不支持退款**（无实付金额、无支付流水） |
| 未支付 | `payStatus=unpaid` 或等价态 | 不涉及退款 |

**说明**：

- 0 元付是本期**必须支持**的能力，用于试运营、活动免单等场景。
- 后台「发起退款」入口对 0 元订单应**置灰或拦截**，提示「0 元订单无需退款」。
- 非 0 元外卖订单在支付成功后，与兄弟 PRD 退款规则对齐；本期 C 端原型可不实现退款入口。

---

## 3. 整体流程

### 3.1 状态机

```mermaid
stateDiagram-v2
  [*] --> delivering: 骑手关门发车（创建订单）
  delivering --> pending_pickup: 车辆到站
  delivering --> pending_pickup: 提前取出（验证手机后四位）
  pending_pickup --> completed: 取货支付（含0元）后关门
```

### 3.2 用户侧

```mermaid
flowchart TB
  enter[进入外卖首页] --> svc{小区有外卖服务?}
  svc -->|否| empty[空态：暂未开通]
  svc -->|是| banner[头图+待命卡片]
  banner --> hasAddr{当前小区已绑地址?}
  hasAddr -->|否| bindCard[绑定地址引导]
  bindCard --> addrEdit[新增/编辑地址]
  hasAddr -->|是| codeCard[配送码卡片]
  codeCard --> copyCode[复制备注给骑手]
  copyCode --> wait[等待骑手装货]
  wait --> orderDel[订单配送中]
  orderDel --> early{提前取出?}
  early -->|是| pickupPage[扫码取货页]
  early -->|否| arrive[到站待取货]
  pickupPage --> pay{应付金额}
  arrive --> pay
  pay -->|>0元| cashier[拉起支付]
  pay -->|=0元| zeroConfirm[0元确认]
  cashier --> open[开门取货]
  zeroConfirm --> open
  open --> done[已完成]
```

### 3.3 骑手装货

```mermaid
flowchart TB
  scan[扫车身码] --> input[输入顾客手机后四位]
  input --> match{小区内匹配地址数}
  match -->|0| err[提示未找到+装货指引]
  match -->|多条| sheet[居中弹窗选择地址并确认开门]
  match -->|1条| confirm[二次确认收货信息]
  sheet --> open[开门装货]
  confirm --> open
  open --> load[放入外卖]
  load --> close[关门发车]
  close --> create[创建订单 status=delivering]
```

### 3.4 取货支付（含 0 元）

```mermaid
flowchart TB
  pickupEnter[进入取货页/待取货详情] --> code[输入手机号后四位]
  code --> valid{校验通过?}
  valid -->|否| codeErr[提示错误]
  valid -->|是| amt{amountFen}
  amt -->|>0| payGw[调起支付]
  amt -->|=0| directPaid[直接记 payStatus=success]
  payGw --> paid{支付成功?}
  paid -->|否| payErr[停留待支付]
  paid -->|是| roomConfirm[确认房间信息]
  directPaid --> roomConfirm
  roomConfirm --> doorOpen[开门]
  doorOpen --> doorClose[关门]
  doorClose --> completed[订单 completed]
```

### 3.5 配送中提前取出

```mermaid
flowchart TB
  scanDel[配送中扫车身码] --> delPage[配送中说明页]
  delPage --> earlyBtn[提前取出]
  earlyBtn --> pickupLand[取货落地页 pickup=1]
  pickupLand --> code[输入手机号后四位]
  code --> earlyOk[订单转 pending_pickup + earlyPickup=true]
  earlyOk --> payFlow[进入取货支付流程]
```

---

## 4. 功能点一览

| 功能点 | 描述 | 原型 |
|--------|------|------|
| 小程序·外卖·首页·无外卖服务 | <ol><li>当前小区无外卖车辆时展示空态，不展示地址卡片。</li><li>原型入口：切换至 <code>c5</code> 远郊示范小区。</li></ol> | [takeout-home.html?community=c5](../02-Prototype/demo/takeout-home.html?community=c5) |
| 小程序·外卖·首页·未绑地址 | <ol><li>顶部租赁模式头图 + 文案「外卖送到家，不用下楼取」。</li><li>有可用外卖车辆时，展示「机器人空闲中」待命卡片。</li><li>下方绑定地址引导：绑定按钮、收费标准（¥xxx 起）、服务时段并集、使用指南。</li><li>是否已绑地址<strong>仅看当前已选小区</strong>。</li></ol> | 同上 |
| 小程序·外卖·首页·已绑地址 | <ol><li>头图与待命卡片同上。</li><li>配送码卡片：复制文案、地址管理入口、收费与服务时段。</li></ol> | 同上 |
| 小程序·租车·首页 | <ol><li>小区维度租赁 Banner + 可租车辆列表。</li></ol> | [rental-home.html](../02-Prototype/demo/rental-home.html) |
| 后台·小区列表·Banner | <ol><li>按小区 ID 配置租赁/外卖首页 Banner。</li><li>支持上传或 URL；JPG/PNG/JPEG/GIF；建议 750×320。</li></ol> | [admin/小区列表.html](../02-Prototype/admin/小区列表.html) |
| 小程序·地址管理 | <ol><li><strong>始终展示用户全部地址</strong>；无地址时空态。</li><li>非当前小区标注「超出配送范围」；不可设默认。</li><li>增删改；仅本小区可设默认。</li></ol> | [takeout-address-list.html](../02-Prototype/demo/takeout-address-list.html) |
| 小程序·新增/编辑地址 | <ol><li>小区下拉选择；新增默认带入首页小区。</li><li>楼栋/单元/房间级联。</li><li>保存前二次确认；陌生电话提示。</li></ol> | [takeout-address-edit.html](../02-Prototype/demo/takeout-address-edit.html) |
| 小程序·骑手扫码装货 | <ol><li>输入顾客手机后四位。</li><li>0 条：报错+指引；多条：居中弹窗选地址后「确认开门」；1 条：二次确认。</li><li>开门后关门发车创建订单。</li><li>三屏装货引导轮播。</li></ol> | [vehicle-load.html](../02-Prototype/demo/vehicle-load.html) |
| 小程序·配送中扫码 | <ol><li>展示配送中说明。</li><li>「提前取出」进入取货落地页。</li></ol> | [vehicle-pickup.html](../02-Prototype/demo/vehicle-pickup.html) |
| 小程序·订单详情 | <ol><li>配送中/待取货/已完成。</li><li>下单人手机号、下单时间、开门码。</li><li>配送中：「提前取出」链接。</li><li>待取货：支付（0 元直接确认）后开门。</li></ol> | [takeout-detail.html](../02-Prototype/demo/takeout-detail.html) |
| 小程序·扫码取货 | <ol><li>输码 → 支付（0 元免收银台）→ 确认房间 → 开门 → 关门完成。</li></ol> | [vehicle-pickup.html](../02-Prototype/demo/vehicle-pickup.html) |
| 后台·设备模式设置 | <ol><li>外卖单价 0～999.99 元。</li><li>服务时段、放置点必填。</li></ol> | [admin/设备列表.html](../02-Prototype/admin/设备列表.html) |
| B 端·工作台·运营模式 | <ol><li>与后台字段一致，含 0 元与服务时段。</li></ol> | [workbench/vehicles.html](../02-Prototype/demo/workbench/vehicles.html) |
| 后台·C 端用户 | <ol><li>列表：昵称、手机号、租赁/外卖订单数（非取消）、地址数量、注册时间、最近下单时间。</li><li>筛选：手机号、昵称、地址（有/无）、注册时间区间、最近下单时间区间。</li><li>详情：基础信息、收货地址明细、下单记录；订单号跳转订单详情。</li></ol> | [admin/C端用户.html](../02-Prototype/admin/C端用户.html) |
| 后台·C 端订单 | <ol><li>下单时间、下单人手机号；提前取出节点。</li><li>0 元订单不可发起退款。</li><li>支持 <code>?orderNo=</code> 直达详情。</li></ol> | [admin/C端订单.html](../02-Prototype/admin/C端订单.html) |
| 小程序·我的 | <ol><li>「地址管理」入口。</li></ol> | [mine.html](../02-Prototype/demo/mine.html) |

---

## 5. 数据与规则

### 5.1 开门码（手机号后四位）

| 规则项 | 说明 |
|--------|------|
| 用户感知 | 统一称「手机号后 4 位」或「开门码」 |
| 来源 | 绑定手机号后四位；预留 `cabinetCodeSource=system` |
| 作用域 | 用户级固定，装货/取货共用 |
| 复制文案 | `对骑手：机器人送，手机尾号：{cabinetCode}` |
| 匹配范围 | 骑手装货时仅在**当前车辆所属小区**内按 `cabinetCode` 检索地址 |

### 5.2 收货地址字段

| 字段 | 类型 | 必填 | 规则 | 交互 |
|------|------|------|------|------|
| recipientName | string | 是 | 1～20 字 | 文本输入 |
| recipientPhone | string | 是 | 11 位大陆手机号 | 失焦校验格式 |
| communityId | string | 是 | 系统小区列表 | 下拉选择；新增默认=首页当前小区 |
| buildingId | string | 是 | 须属于所选小区 | 级联下拉 |
| unitId | string | 是 | 须属于所选楼栋 | 级联下拉 |
| roomId | string | 是 | 须属于所选单元 | 级联下拉 |
| isDefault | boolean | 否 | 同用户同小区仅一个默认 | 仅本小区地址可勾选 |
| cabinetCode | string | — | 冗余账号开门码 | 系统写入，供骑手检索 |
| addressText | string | — | 展示用完整地址 | 系统拼接 |

**地址管理列表规则**：

| 规则 | 说明 |
|------|------|
| 展示范围 | 始终展示用户**全部**地址 |
| 超出配送范围 | 地址所属 `communityId` ≠ 当前已选小区时，展示标签且不可设默认 |
| 空态 | 无任何地址时展示引导，非空白页 |

### 5.3 订单字段（关键）

| 字段 | 类型 | 说明 |
|------|------|------|
| status | enum | `delivering` / `pending_pickup` / `completed` |
| userPhone | string | 下单人手机号（地址所属账号） |
| createdAt | datetime | 骑手关门发车时写入 |
| departedAt | datetime | 同 createdAt |
| amountFen | integer | 装货车辆 `perDeliveryPrice` 快照；**可为 0** |
| payStatus | enum | `unpaid` / `success`；0 元取货确认后直接 `success` |
| paidAt | datetime | 支付成功或 0 元确认时间 |
| openCode | string | 快照用户开门码 |
| earlyPickup | boolean | 是否配送中提前取出 |
| vehicleSn | string | 装货车辆 SN |
| destinationAddress | object | 收货地址快照 |

### 5.4 0 元支付与退款（重点）

| 规则项 | 说明 |
|--------|------|
| 配置来源 | 装货车辆外卖模式 `perDeliveryPrice = 0` |
| 订单创建时 | `amountFen = 0`，`payStatus = unpaid`（或业务等价未支付态） |
| 取货交互 | 主按钮文案可为「确认开门」或「支付并开门」；**不拉起微信/支付宝收银台** |
| 支付落库 | 用户确认后服务端直接写 `payStatus=success`、`paidAt=now`；无 `transactionId` |
| 退款 | **不允许**对 0 元成功订单发起退款；后台按钮禁用并提示 |
| 非 0 元 | 须走真实支付；`payStatus=success` 后可按退款 PRD 退款 |
| 展示 | 待取货页展示「¥0.00」或「免费」；订单详情支付区标明 0 元 |

```mermaid
flowchart LR
  A[amountFen=0] --> B[用户确认取货]
  B --> C[payStatus=success]
  C --> D[可开门]
  C --> E[不可退款]
```

### 5.5 小区首页 Banner

| 字段 | 类型 | 说明 |
|------|------|------|
| rentalBannerUrl / rentalBannerLink | string | 租赁首页 |
| takeoutBannerUrl / takeoutBannerLink | string | 外卖首页 |

后台按小区 `id` 维护；C 端按当前小区读取。

### 5.6 设备外卖模式配置

| 字段 | 类型 | 必填 | 规则 |
|------|------|------|------|
| perDeliveryPrice | number | 是 | 0～999.99 元；**0 表示免费配送** |
| takeoutServiceStart | string | 是 | HH:mm |
| takeoutServiceEnd | string | 是 | HH:mm，须晚于开始 |
| takeoutPlacementPointId | string | 是 | 外卖放置点 |

后台设备列表与 B 端工作台共用 `business-modes.js` 校验。

### 5.7 外卖首页收费与服务时段聚合

| 展示项 | 聚合规则 | 示例 |
|--------|----------|------|
| 收费标准 | 当前小区所有外卖车辆 `perDeliveryPrice` **最小值**；多价展示「¥{min}起」 | 0 元、3 元 → `¥0.00起` |
| 服务时段 | 各车时段**并集**（最早开始～最晚结束） | 09:00-20:00 与 10:00-22:00 → `09:00-22:00` |
| 统计范围 | 归属当前小区、勾选外卖、已配置放置点与时段 | — |
| 无车辆 | 空态，不展示地址卡片 | — |

### 5.8 弹窗与确认交互

| 场景 | 形式 | 规则 |
|------|------|------|
| 全部 C 端/后台 Demo 弹窗 | 手机预览区内**居中**弹窗 | 蒙层不超出 phone-shell |
| 地址保存 | 居中确认 | 展示手机号、房间号；陌生电话提示 |
| 装货·单地址 | 居中二次确认 | 突出房间地址 |
| 装货·多地址 | 居中选择弹窗 | 地址加粗；选后「确认开门」直接装货，**不再二次确认** |
| 取货开门前 | 居中确认房间 | 防止开错门 |

---

## 6. 分模块详细说明

### 6.1 外卖首页

| 步骤 | 逻辑 |
|------|------|
| 1 | 读取当前已选小区 `communityId` |
| 2 | 判断是否存在可用外卖车辆（外卖模式 + 放置点 + 时段） |
| 3 | 无服务 → 仅头图（若有）+ 空态 |
| 4 | 有服务 → 头图 + 待命卡片（机器人空闲中） |
| 5 | 查询用户在该小区是否有地址 → 未绑/已绑双态卡片 |
| 6 | 收费与服务时段按 §5.7 聚合；使用指南打开居中图文弹层 |

### 6.2 地址与配送码

| 步骤 | 逻辑 |
|------|------|
| 1 | 用户绑定手机后系统生成 `cabinetCode`（手机后四位） |
| 2 | 用户新增地址须选小区与房间；保存前二次确认 |
| 3 | 首页配送码区展示 `buildRiderCopyText(cabinetCode)` 可复制全文 |
| 4 | 我的页、首页、地址列表均可进入地址管理 |

### 6.3 骑手装货

| 步骤 | 逻辑 |
|------|------|
| 1 | 扫描车身码进入 `vehicle-load`，解析车辆 SN 与小区 |
| 2 | 输入 4 位尾号，`TakeoutAddressStore.lookupByCabinetCode(communityId, code)` |
| 3 | 0 条：toast/alert + 展示三屏指引 |
| 4 | 1 条：`promptRiderAddressConfirm` → 开门 |
| 5 | 多条：`promptRiderAddressPickSheet` 选地址 → 确认开门（合并为一步） |
| 6 | 开门后展示关门倒计时；关门调用 `closeRiderLoadDoor` 创建订单 |
| 7 | 订单 `amountFen` 取该车 `perDeliveryPrice`；`userPhone` 取地址所属用户 |

### 6.4 取货与支付

| 步骤 | 逻辑 |
|------|------|
| 1 | 订单 `pending_pickup` 或提前取出后进入取货页 |
| 2 | 校验输入 4 位与订单 `openCode` 一致 |
| 3 | `amountFen > 0`：调 `payTakeoutOrderAtPickup` 拉起支付 |
| 4 | `amountFen = 0`：不调收银台，直接记支付成功 |
| 5 | 确认房间信息后开门；关门后 `completed` |

### 6.5 配送中提前取出

| 条件 | 行为 |
|------|------|
| 订单 `status=delivering` | 详情页展示「提前取出」；配送中扫码页可进入取货落地页 |
| 验证手机后四位 | 调用 `requestTakeoutEarlyPickup` → `pending_pickup` + `earlyPickup=true` |
| 之后 | 与正常待取货支付流程一致 |

### 6.6 后台与 B 端

| 模块 | 要点 |
|------|------|
| 设备列表 | 外卖单价可填 0；服务时段、放置点校验 |
| B 端工作台 | 字段与后台一致，站点负责人可改本车外卖配置 |
| C 端订单 | 展示外卖订单下单人手机号、下单时间；0 元单退款入口不可用 |
| 小区列表 | Banner 按小区维度配置，与 C 端同源 |

---

## 7. 异常与边界

| 编号 | 场景 | 处理 |
|------|------|------|
| E1 | 用户未绑手机 | 拦截进入外卖/租车下单相关页，引导绑定 |
| E2 | 未选小区 | 引导 `community-select` |
| E3 | 尾号匹配到别小区地址 | 装货检索限定车辆小区，不匹配跨小区地址 |
| E4 | 装货时车辆非外卖模式 | 拦截开门或提示配置异常 |
| E5 | 取货时未支付（非 0 元） | 拦截开门，提示先支付 |
| E6 | 0 元订单申请退款 | 拦截：「0 元订单不支持退款」 |
| E7 | 重复关门发车 | 幂等或提示已有进行中订单 |
| E8 | 服务时段外装货 | 本期可不硬拦截；首页仍展示并集时段供用户参考 |

---

## 8. 验收标准

| ID | 验收点 |
|----|--------|
| AC-YF-001 | 有外卖服务：头图 + 待命卡片 + 地址双态；无服务：空态不展示卡片 |
| AC-YF-002 | 地址保存二次确认；陌生电话提示 |
| AC-YF-003 | 已绑地址以当前小区为准；无本小区地址时展示绑定卡片 |
| AC-YF-003A | 地址管理全量展示；超出配送范围标签；无地址空态 |
| AC-YF-003B | 我的页有地址管理入口 |
| AC-YF-004 | 装货：多地址弹窗确认开门无二次确认；单地址二次确认 |
| AC-YF-005 | 关门发车后生成 `delivering` 订单 |
| AC-YF-006 | 待取货支付：非 0 元走支付；**0 元免收银台直接成功** |
| AC-YF-007 | 关门后订单 `completed` |
| AC-YF-008 | 后台/B 端可配置 0 元与服务时段 |
| AC-YF-009 | 装货页三屏引导文案正确 |
| AC-YF-010 | 租赁首页 Banner + 车辆列表 |
| AC-YF-011 | 后台小区 Banner 上传格式限制 |
| AC-YF-012 | 订单详情/后台展示下单人手机号、下单时间 |
| AC-YF-013 | 配送中可提前取出 |
| AC-YF-014 | **0 元已支付订单不可发起退款** |
| AC-YF-015 | C 端/后台 Demo 弹窗在手机预览区内居中 |

---

## 9. 修订记录

| 版本 | 日期 | 作者 | 变更内容 |
|------|------|------|----------|
| v2.7 | 2026-08-17 | 董晨阳 | Demo 默认已登录；侧栏增无外卖服务入口；后台 C 端用户管理 |
| v2.6 | 2026-08-14 | 董晨阳 | 扩充分模块说明与异常表；明确 0 元付及不可退款；统一原型侧栏 |
| v2.5 | 2026-08-14 | 董晨阳 | 范围表去掉不纳入列；无服务空态；地址全量；我的页入口；待命卡片 |
| v2.4 | 2026-08-14 | 董晨阳 | 外卖首页待命提示；地址按小区判定；超出配送范围标签 |
| v2.3 | 2026-08-14 | 董晨阳 | 提前取出、多地址弹窗、Banner 上传、B 端服务时段 |
| v2.2 | 2026-08-14 | 董晨阳 | 外卖首页地址双态，移除车辆列表 |
| v2.1 | 2026-08-14 | 董晨阳 | 越凡逻辑独立版本初稿 |
