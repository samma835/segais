# PRD · C 端外卖场景（越凡逻辑）

| 项目 | 内容 |
|------|------|
| **文档版本** | v2.12 |
| **最后更新** | 2026-08-20 |
| **作者** | 产品团队 |
| **状态** | 待审核 |
| **版本目录** | `C端外卖场景-越凡逻辑-20260814` |
| **关联文档** | [设备运营模式-20260805](../设备运营模式-20260805/01-PRD/PRD-设备运营模式多选.md)；[选择小区定位-20260714](../选择小区定位-20260714/01-PRD/PRD-增加小区配置&其他优化.md)；[C端订单退款取消-20260812](../C端订单退款取消-20260812/01-PRD/PRD-C端订单退款取消.md)；[接口契约-C端外卖场景.md](接口契约-C端外卖场景.md) |

---

## 1. 背景与目标

### 1.1 背景

越凡机器人外卖履约与现有「用户选车下单」模式不同：用户在 C 端**不选车、不主动下单**，仅维护收货地址并将**配送码（手机号后四位）**备注给外卖平台骑手；骑手到车身扫码、输入顾客手机后四位匹配地址后**即创建 `PENDING_LOAD` 订单**；装货关门发车后转 `DELIVERING`；住户在车辆到站后输入手机号后四位完成**取货支付与开门**。

本期在复刻上述链路的同时，需支持运营将外卖单价配置为 **0 元**，并在取货环节走「0 元确认」而非拉起收银台。

### 1.2 目标

| 编号 | 目标 |
|------|------|
| G1 | 用户进入外卖模式后优先维护收货地址，支持多地址、按小区分组管理；**每个小区有且仅一个默认地址** |
| G2 | 开门凭证为用户手机号后四位（固定、非订单随机码），装货与取货共用 |
| G3 | 骑手输入手机后四位匹配小区内地址后创建 `PENDING_LOAD` 订单；关门发车转 `DELIVERING` |
| G4 | 订单状态：待装货 → 配送中 → 待取货 → 已完成；取货时支付；**不支持配送中提前取出** |
| G5 | 外卖模式支持 **0～999.99 元**单价与服务时段配置（后台与 B 端工作台一致） |
| G6 | 外卖首页不展示车辆，按小区聚合展示最低价格与服务时段并集 |
| G7 | **支持 0 元取货支付**；0 元订单支付成功后**不支持退款** |
| G8 | 非 0 元且 `payStatus=success` 的订单，退款规则与 [C端订单退款取消](../C端订单退款取消-20260812/01-PRD/PRD-C端订单退款取消.md) 对齐 |
| G9 | 装货异常可取消订单；装货/取货履约拍照落库并在后台展示 |
| G10 | 车辆到站 `PENDING_PICKUP` 后立即外呼收货人；10 分钟未取货回起点后订单 `TIMEOUT_CLOSED` |
| G11 | 外卖订单与租赁订单独立列表页；后台订单详情补齐金额、状态、收货信息、C 端用户与外卖员信息 |

---

## 2. 范围说明

| 纳入 | 不纳入（本期） |
|------|----------------|
| 地址簿、配送码复制、地址双态首页；我的页地址管理入口 | 配送中提前取出 |
| 租赁首页 Banner + 车辆列表；外卖首页 Banner + 地址卡片 / 无服务空态 | 部分退款 |
| 骑手扫码装货（三屏引导、多地址居中弹窗、收货人姓名、3 分钟关门倒计时、取消订单、客服电话） | 客服电话按小区差异化（**平台统一号**） |
| `PENDING_LOAD` 态及取消；到站取货、**0 元支付（免收银台）** | — |
| 装货关门前 / 取货开门后拍照；后台订单详情展示 | — |
| 10 分钟未取货 → 车辆回起点 → `TIMEOUT_CLOSED` | — |
| 外卖/租赁订单独立列表页 | — |
| 到站 `PENDING_PICKUP` 立即外呼收货人 | — |
| 后台与 B 端工作台运营模式（含外卖服务时段、0 元单价） | — |
| 后台小区 Banner 上传（JPG/PNG/JPEG/GIF） | — |

### 2.1 支付与退款边界（重点）

| 场景 | 支付行为 | 退款 |
|------|----------|------|
| `amountFen > 0` | 取货时拉起支付；成功后 `payStatus=success` | 可按退款 PRD 发起退款（后台/用户侧规则以退款 PRD 为准） |
| **`amountFen = 0`** | **不拉起收银台**；用户点击「确认开门」或等价按钮后，系统直接记 `payStatus=success`、`paidAt=now` | **不支持退款**（无实付金额、无支付流水） |
| 未支付 | `payStatus=unpaid` | 不涉及退款 |
| 支付中 | `payStatus=paying` | 不涉及退款；**防重复提交**，须等待结果 |
| 支付失败 | `payStatus=failed` | 不涉及退款；可重新发起支付 |

**说明**：

- 0 元付是本期**必须支持**的能力，用于试运营、活动免单等场景。
- 后台「发起退款」入口对 0 元订单应**置灰或拦截**，提示「0 元订单无需退款」。
- 越凡外卖订单在 `PENDING_LOAD` 取消时不涉及退款（尚未支付）。

---

## 3. 整体流程

### 3.1 订单状态机

```mermaid
stateDiagram-v2
  [*] --> PENDING_LOAD: 骑手输码匹配成功（创建订单）
  PENDING_LOAD --> CANCELLED: 骑手/后台取消
  PENDING_LOAD --> DELIVERING: 装货关门发车
  DELIVERING --> PENDING_PICKUP: 车辆到站
  PENDING_PICKUP --> COMPLETED: 取货支付+输码开门+关门
  PENDING_PICKUP --> TIMEOUT_CLOSED: 10分钟未取货且车辆回起点
  DELIVERING --> TIMEOUT_CLOSED: 回起点通知（异常未取）
  CANCELLED --> [*]
  COMPLETED --> [*]
  TIMEOUT_CLOSED --> [*]
  state "待装货 PENDING_LOAD" as PENDING_LOAD
  state "配送中 DELIVERING" as DELIVERING
  state "待取货 PENDING_PICKUP" as PENDING_PICKUP
  state "已完成 COMPLETED" as COMPLETED
  state "已取消 CANCELLED" as CANCELLED
  state "超时关闭 TIMEOUT_CLOSED" as TIMEOUT_CLOSED
```

### 3.2 支付状态流转

支付状态 `payStatus` 与订单主状态正交；仅在取货环节发生支付，建单至到站前保持 `unpaid`。

```mermaid
stateDiagram-v2
  [*] --> unpaid: 建单 PENDING_LOAD
  unpaid --> paying: 发起取货支付
  paying --> success: 支付成功或0元确认
  paying --> failed: 支付失败/超时
  failed --> paying: 用户重新支付
  success --> [*]: 取货开门
  state "未支付 unpaid" as unpaid
  state "支付中 paying" as paying
  state "支付失败 failed" as failed
  state "已支付 success" as success
```

| payStatus | 说明 | 防重规则 |
|-----------|------|----------|
| `unpaid` | 建单至取货前默认态 | 可发起支付 |
| `paying` | 已提交支付请求，等待网关/收银台结果 | **不可重复提交**；前端按钮置灰；服务端幂等拦截 |
| `failed` | 支付失败或回调超时 | 可重新发起；回到取货页重试 |
| `success` | 支付成功或 0 元确认完成 | 不可再次支付；方可开门 |

| 订单状态 | payStatus | 说明 |
|----------|-----------|------|
| `PENDING_LOAD` | `unpaid` | 建单时写入 |
| `DELIVERING` | `unpaid` | 发车后不支付 |
| `PENDING_PICKUP` | `unpaid` / `paying` / `failed` / `success` | 取货时支付；`paying` 期间防重 |
| `COMPLETED` | `success` | 取货完成 |

### 3.3 用户侧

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
  orderDel --> arrive[到站待取货]
  arrive --> code[输入手机号后四位]
  code --> pay{应付金额}
  pay -->|>0元| cashier[拉起支付]
  pay -->|=0元| zeroConfirm[0元确认]
  cashier --> open[开门取货]
  zeroConfirm --> open
  open --> done[已完成]
```

### 3.4 骑手装货

```mermaid
flowchart TB
  scan[扫车身码] --> input[输入顾客手机后四位]
  input --> match{小区内匹配地址数}
  match -->|0| err[提示未找到+装货指引]
  match -->|多条| sheet[居中弹窗选地址含姓名]
  match -->|1条| confirm[二次确认含收货人姓名]
  sheet --> create[创建订单 status=PENDING_LOAD]
  confirm --> create
  create --> open[开门装货]
  open --> load[放入外卖]
  load --> rescan{装货开门后再次扫码?}
  rescan -->|装货骑手| resume[恢复装货页·关门发车]
  rescan -->|非装货骑手| busyIntro[装货中介绍页]
  resume --> close[3分钟倒计时关门发车]
  load --> close
  close --> photoLoad[关门前拍照]
  photoLoad --> depart[status=DELIVERING]
  open --> cancelBtn{取消订单?}
  cancelBtn -->|是| CANCELLED[status=CANCELLED]
```

### 3.5 取货支付（含 0 元）

```mermaid
flowchart TB
  pickupEnter[订单详情点取外卖或扫码进入取货页] --> code[输入手机号后四位]
  code --> valid{校验通过?}
  valid -->|否| codeErr[提示错误]
  valid -->|是| amt{amountFen}
  amt -->|>0| paySubmit[写 payStatus=paying]
  amt -->|=0| directPaid[直接记 payStatus=success]
  paySubmit --> payGw[调起支付]
  payGw --> paid{支付结果}
  paid -->|成功| roomConfirm[确认房间信息]
  paid -->|失败| payFail[写 payStatus=failed]
  payFail --> code
  directPaid --> roomConfirm
  roomConfirm --> doorOpen[开门]
  doorOpen --> photoPickup[开门后拍照]
  photoPickup --> doorClose[关门]
  doorClose --> COMPLETED[订单 completed]
```

### 3.6 到站外呼

```mermaid
flowchart TB
  arrive[车辆到站回调] --> mark[订单 status=PENDING_PICKUP 写入 arrivedAt]
  mark --> outbound[立即外呼 recipientPhone]
  outbound --> callLog[记录 calledAt；失败不阻断取货]
```

### 3.7 超时关闭

```mermaid
flowchart TB
  wait[待取货 PENDING_PICKUP] --> timer{10分钟内取货?}
  timer -->|是| pickup[正常取货流程]
  timer -->|否| return[车辆自动返回起点]
  return --> notify[服务端收到回起点通知]
  notify --> close[关联 PENDING_PICKUP/DELIVERING 订单 TIMEOUT_CLOSED]
  close --> reason[closeReason=10分钟未取货，车辆已返回起点]
```

---

## 4. 功能点一览

| 功能点 | 描述 | 原型 |
|--------|------|------|
| 小程序·外卖·首页·无外卖服务 | <ol><li>当前小区无外卖车辆时展示空态，不展示地址卡片。</li><li>原型入口：切换至 <code>c5</code> 远郊示范小区。</li></ol> | [takeout-home.html?community=c5](../02-Prototype/demo/takeout-home.html?community=c5) |
| 小程序·外卖·首页·未绑地址 | <ol><li>顶部租赁模式头图 + 文案「外卖送到家，不用下楼取」。</li><li>有可用外卖车辆时，展示「机器人空闲中」待命卡片。</li><li>下方绑定地址引导：绑定按钮、收费标准（¥xxx 起）、服务时段并集、使用指南。</li><li>是否已绑地址<strong>仅看当前已选小区</strong>。</li></ol> | 同上 |
| 小程序·外卖·首页·已绑地址 | <ol><li>头图与待命卡片同上。</li><li>配送码卡片：复制文案、复制按钮旁引导「复制配送码至外卖平台备注」、地址管理入口、收费与服务时段。</li></ol> | 同上 |
| 小程序·租车·首页 | <ol><li>小区维度租赁 Banner + 可租车辆列表。</li></ol> | [rental-home.html](../02-Prototype/demo/rental-home.html) |
| 后台·小区列表·Banner | <ol><li>按小区 ID 配置租赁/外卖首页 Banner。</li><li>支持上传或 URL；JPG/PNG/JPEG/GIF；建议 750×320。</li></ol> | [admin/小区列表.html](../02-Prototype/admin/小区列表.html) |
| 小程序·地址管理 | <ol><li><strong>始终展示用户全部地址</strong>，按<strong>小区分组</strong>展示；无地址时空态。</li><li>非当前小区分组标注「超出配送范围」。</li><li>每个小区分组内有且仅一个默认地址；列表中可对同小区地址「设为默认」切换。</li><li>支持增删改。</li></ol> | [takeout-address-list.html](../02-Prototype/demo/takeout-address-list.html) |
| 小程序·新增/编辑地址 | <ol><li>小区下拉选择；新增默认带入首页当前小区。</li><li>楼栋/单元/房间级联。</li><li><strong>新增时不提供「设为默认」选项</strong>；该小区首个地址由系统自动设为默认，后续可在地址列表切换。</li><li>编辑时不改变默认归属（默认切换仅在地址列表操作）。</li><li>保存前二次确认；陌生电话提示。</li></ol> | [takeout-address-edit.html](../02-Prototype/demo/takeout-address-edit.html) |
| 小程序·骑手扫码装货 | <ol><li>输入顾客手机后四位；页面最下方展示「我是用户」链至外卖首页。</li><li>0 条：报错+指引；多条：居中弹窗选地址（含<strong>收货人姓名</strong>）后「确认开门」；1 条：二次确认（含姓名）。</li><li>匹配成功即创建 <code>PENDING_LOAD</code> 订单。</li><li>开门后写入 <code>loadDoorOpenAt</code>、<code>riderPhone</code>；展示 3 分钟倒计时关门发车；文案链「机器人门未打开？重新开门」（二次确认）；「订单有误？取消配送订单」（二次确认，仅待装货）；附客服电话。</li><li>完成页：订单号可复制；展示送达地址；异常联系客服（<strong>不含取消任务</strong>）。</li><li>底部装货引导轮播（无「我知道了」按钮）。</li></ol> | [vehicle-load.html](../02-Prototype/demo/vehicle-load.html) |
| 小程序·装货中二次扫码 | <ol><li>触发条件：订单 <code>PENDING_LOAD</code> 且已开门（<code>loadDoorOpenAt</code> 非空）。</li><li><strong>装货骑手</strong>（绑定手机号 = 订单 <code>riderPhone</code>）再次扫码：进入已开门装货页，可继续关门发车、重新开门、取消配送（待装货）。</li><li><strong>非装货骑手</strong>扫码：展示「无人车装货中」说明页 + 服务优势/使用流程（同配送中扫码样式）；底部「用机器人取外卖」。</li><li>不可输码建单、不可代关门发车。</li></ol> | [骑手](../02-Prototype/demo/vehicle-load.html?sn=YF001&demoStatus=PENDING_LOAD&demoLoadOpen=1) / [访客](../02-Prototype/demo/vehicle-load.html?sn=YF001&demoStatus=PENDING_LOAD&demoLoadOpen=1&demoRole=guest) |
| 小程序·配送中扫码 | <ol><li>标题「配送中」；展示当前订单号与配送状态。</li><li>展示无人车业务介绍：<strong>服务优势</strong>与<strong>使用流程</strong>。</li><li>底部仅保留「用机器人取外卖」入口，跳转外卖首页。</li><li><strong>不包含</strong>提前取出、<strong>取消任务</strong>入口。</li></ol> | [vehicle-load.html?demoStatus=DELIVERING](../02-Prototype/demo/vehicle-load.html?sn=YF001&demoStatus=DELIVERING) |
| 小程序·外卖订单列表 | <ol><li>独立页面，仅展示 <code>businessType=takeout</code> 订单。</li><li>状态 Tab：全部、进行中、已完成、已取消。</li></ol> | [takeout-orders.html](../02-Prototype/demo/takeout-orders.html) |
| 小程序·租赁订单列表 | <ol><li>独立页面，仅展示租赁订单。</li></ol> | [rental-orders.html](../02-Prototype/demo/rental-orders.html) |
| 小程序·外卖订单详情 | <ol><li>待装货/配送中/待取货/已完成/已取消/超时关闭。</li><li>展示订单金额、订单状态、收货人姓名与手机、开门码。</li><li>待取货：展示「取外卖」按钮，跳转独立取货页（<strong>不在详情页输入开门码</strong>）。</li><li><strong>不包含</strong>配送中提前取出。</li></ol> | [takeout-detail.html](../02-Prototype/demo/takeout-detail.html) |
| 小程序·扫码取货 | <ol><li>输码校验 → 支付（0 元免收银台）→ 确认房间 → 开门 → 关门完成。</li><li>开门后展示<strong>已支付</strong>、订单号可复制、异常引导文案链。</li></ol> | [vehicle-pickup.html](../02-Prototype/demo/vehicle-pickup.html) |
| 后台·设备模式设置 | <ol><li>外卖单价 0～999.99 元。</li><li>服务时段、放置点必填。</li></ol> | [admin/设备列表.html](../02-Prototype/admin/设备列表.html) |
| B 端·工作台·运营模式 | <ol><li>与后台字段一致，含 0 元与服务时段。</li></ol> | [workbench/vehicles.html](../02-Prototype/demo/workbench/vehicles.html) |
| 后台·C 端用户 | <ol><li>列表：昵称、手机号、租赁/外卖订单数（非取消）、地址数量、注册时间、最近下单时间。</li><li>详情：基础信息、收货地址明细；下单记录拆为<strong>租赁订单 / 外卖订单</strong> 两个 Tab。</li></ol> | [admin/C端用户.html](../02-Prototype/admin/C端用户.html) |
| 后台·C 端订单 | <ol><li>详情展示：订单金额、订单状态、收货信息（姓名+手机）、归属 C 端用户、外卖员信息（装货骑手手机+操作时间）。</li><li>履约照片：装货关门前、取货开门后。</li><li>0 元订单不可发起退款；支持 <code>?orderNo=</code> 直达详情。</li></ol> | [admin/C端订单.html](../02-Prototype/admin/C端订单.html) |
| 小程序·我的 | <ol><li>「地址管理」入口；「外卖订单」「租赁订单」分别跳转独立列表。</li></ol> | [mine.html](../02-Prototype/demo/mine.html) |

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
| isDefault | boolean | — | **同用户同小区有且仅一个默认**；系统维护，新增页不可勾选 | 地址列表「设为默认」切换；删除默认后自动提升同小区首条 |
| cabinetCode | string | — | 冗余账号开门码 | 系统写入，供骑手检索 |
| addressText | string | — | 展示用完整地址 | 系统拼接 |

### 5.3 订单状态枚举

| status | 说明 | 触发条件 |
|--------|------|----------|
| `PENDING_LOAD` | 待装货 | 骑手输码匹配地址成功 |
| `DELIVERING` | 配送中 | 装货关门发车 |
| `PENDING_PICKUP` | 待取货 | 车辆到站 |
| `COMPLETED` | 已完成 | 取货关门 |
| `CANCELLED` | 已取消 | 待装货阶段骑手/后台取消 |
| `TIMEOUT_CLOSED` | 超时关闭 | 10 分钟未取货且车辆回起点 |

### 5.4 订单字段（关键）

| 字段 | 类型 | 说明 |
|------|------|------|
| status | enum | 见 §5.3 |
| userPhone | string | 归属 C 端用户绑定手机 |
| userNickname | string | 归属 C 端用户昵称（后台展示） |
| riderPhone | string | 装货骑手绑定手机（外卖员信息）；开门时写入 |
| riderLoadAt | datetime | 骑手装货开门时间 |
| loadDoorOpenAt | datetime | 装货舱门已打开时间；非空表示装货进行中；关门发车或取消后清空 |
| recipientName | string | 收货人姓名 |
| recipientPhone | string | 收货人手机 |
| createdAt | datetime | 输码匹配建单时写入 |
| departedAt | datetime | 装货关门发车时写入 |
| arrivedAt | datetime | 车辆到站时写入 |
| calledAt | datetime | 到站外呼时间（可选） |
| amountFen | integer | 装货车辆 `perDeliveryPrice` 快照；**可为 0** |
| payStatus | enum | `unpaid` / `paying` / `failed` / `success` |
| payingAt | datetime | 进入支付中时间（可选） |
| paidAt | datetime | 支付成功或 0 元确认时间 |
| openCode | string | 快照用户开门码 |
| vehicleSn | string | 装货车辆 SN |
| destinationAddress | object | 收货地址快照 |
| loadClosePhotoUrl | string | 装货关门前拍照 URL |
| loadClosePhotoAt | datetime | 装货拍照时间 |
| pickupOpenPhotoUrl | string | 取货开门后拍照 URL |
| pickupOpenPhotoAt | datetime | 取货拍照时间 |
| closeReason | string | 超时关闭原因 |
| cancelledAt | datetime | 取消时间 |
| cancelledBy | string | `rider` / `admin` |

### 5.5 0 元支付与退款（重点）

| 规则项 | 说明 |
|--------|------|
| 配置来源 | 装货车辆外卖模式 `perDeliveryPrice = 0` |
| 订单创建时 | `amountFen = 0`，`payStatus = unpaid` |
| 取货交互 | 0 元主按钮「验证并确认」；**不拉起收银台** |
| 非 0 元取货 | 校验开门码通过后写 `payStatus=paying` 并调起支付；**支付中不可重复提交** |
| 支付成功 | 写 `payStatus=success`、`paidAt=now` |
| 支付失败 | 写 `payStatus=failed`；允许用户重新支付 |
| 支付落库 | 0 元确认或非 0 元回调成功后写 `success` |
| 退款 | 0 元成功订单不可退款；后台按钮禁用 |
| 非 0 元 | 须走真实支付；可按退款 PRD 退款 |

### 5.6 关门倒计时

| 规则项 | 说明 |
|--------|------|
| 配置项 | `doorAutoCloseSeconds` |
| 默认值 | **180 秒（3 分钟）** |
| 适用场景 | 装货关门发车、取货关门完成 |
| 文案 | 「N 秒后自动关门发车」/「N 秒后自动关门完成取货」 |

### 5.7 平台客服电话

| 规则项 | 说明 |
|--------|------|
| 来源 | 平台全局配置（阿波罗 `customerServicePhone`） |
| 展示位置 | 装货开门后页面、取消确认弹窗 |
| 交互 | 点击 `tel:` 调起系统拨号 |

### 5.8 履约拍照

| 场景 | 时机 | 字段 |
|------|------|------|
| 装货 | 关门发车前 | `loadClosePhotoUrl`、`loadClosePhotoAt` |
| 取货 | 开门取货后 | `pickupOpenPhotoUrl`、`pickupOpenPhotoAt` |

后台订单详情须展示两张照片及拍摄时间；原型可用占位图。

### 5.9 弹窗与确认交互

| 场景 | 形式 | 规则 |
|------|------|------|
| 装货·单地址 | 居中二次确认 | 展示收货人姓名、地址、脱敏手机 |
| 装货·多地址 | 居中选择弹窗 | 每条含姓名+地址+手机；选后「确认开门」 |
| 装货·重新开门 | 文字链 + 居中确认 | 文案「机器人门未打开？重新开门」；确认后再次下发开门指令 |
| 装货·取消配送 | 文字链 + 居中确认 | 文案「订单有误？取消配送订单」；说明异常场景；附客服电话 |
| 装货·完成页提示 | 页面内提示区 | 展示送达地址与订单号（可复制）；配送异常联系客服电话链；**不含取消任务** |
| 取货开门前 | 居中确认房间 | 须先校验开门码并完成支付 |
| 取货·开门后提示 | 页面内提示区 | 「机器人门未打开？重新开门」文字链；「取货有问题？联系客服」电话链；展示已支付与订单号可复制 |
| 全部弹窗 | 手机预览区内居中 | 蒙层不超出 phone-shell |

### 5.10 提示文案（定稿）

**装货取消确认**：

> 确定取消本次装货？取消后订单将关闭，车辆可继续接单。如遇门关不上、无法配送等异常，也可联系客服 {customerServicePhone}。

**装货完成页提示**：

> 展示送达地址，请骑手再次核对  
> 车辆未启动或配送异常？请联系客服 {customerServicePhone} 处理（电话可 `tel:` 拨号）  
> 订单号带标题，支持复制

**配送中扫码业务介绍**：

> 服务优势：不用下楼送至房间门口、平均 3 分钟送达、全程无接触、备注配送码即可  
> 使用流程：绑定地址 → 备注配送码 → 骑手装货 → 开门取货

**取货开门后提示**：

> 支付状态：已支付  
> 机器人门未打开？重新开门（文字链，二次确认）  
> 取货有问题？请联系客服 {customerServicePhone} 处理

**超时关闭日志 remark**：

> 10 分钟未取货，车辆已返回起点

---

## 6. 分模块详细说明

### 6.1 外卖首页

逻辑同 v2.7 §6.1，无变更。

### 6.2 地址与配送码

| 步骤 | 逻辑 |
|------|------|
| 1 | 地址列表按小区分组；当前小区分组置顶并标注「当前小区」，其他分组标注「超出配送范围」 |
| 2 | 每个小区有且仅一个默认地址；列表内同小区非默认项可「设为默认」 |
| 3 | 新增地址：不提供默认勾选；该小区无地址时首条自动默认，否则保持现有默认不变 |
| 4 | 编辑地址：不通过表单变更默认归属 |
| 5 | 删除默认地址：同小区剩余地址中自动指定新的默认（按创建时间优先） |
| 6 | 配送码、开门码逻辑同 v2.7 |

### 6.3 骑手装货

| 步骤 | 逻辑 |
|------|------|
| 1 | 扫描车身码进入 `vehicle-load`；页面最下方「我是用户」→ `takeout-home.html` |
| 2 | 输入 4 位尾号匹配地址 |
| 3 | 0 条：toast + 三屏指引 |
| 4 | 1 条/多条：弹窗含 `recipientName` → 匹配成功调用 `createTakeoutOrderOnCodeMatch` → `PENDING_LOAD` |
| 5 | 开门装货；展示 3 分钟倒计时；文案链重新开门 / 取消配送订单 + 客服电话 |
| 6 | 取消：`cancelTakeoutOrder`，仅 `PENDING_LOAD` 可取消 |
| 7 | 关门：关门前拍照 → `closeRiderLoadDoor` → `DELIVERING` |
| 8 | 完成页：订单号可复制、送达地址展示；异常仅引导联系客服（**无取消任务**） |
| 9 | 装货开门后再次扫码：见 §6.5 |

### 6.5 装货中二次扫码

| 步骤 | 逻辑 |
|------|------|
| 1 | 前置：订单 `PENDING_LOAD` 且 `loadDoorOpenAt` 非空 |
| 2 | 解析扫码用户绑定手机号与订单 `riderPhone` |
| 3 | 一致（装货骑手）：恢复装货会话 → 已开门装货页（倒计时、关门发车、重新开门、取消配送） |
| 4 | 不一致（非装货骑手）：装货中介绍页（标题「装货中」、文案「无人车装货中」+ 订单号） |
| 5 | 介绍页下方展示服务优势与使用流程（与配送中扫码一致）；底部「用机器人取外卖」 |
| 6 | 非装货骑手不可输码、不可代操作关门 |

### 6.6 取货与支付

| 步骤 | 逻辑 |
|------|------|
| 1 | 订单 `PENDING_PICKUP`：详情页点「取外卖」或扫车身码进入取货页 |
| 2 | 输入 4 位开门码并校验；校验通过后**立即**进入支付（0 元直接确认） |
| 3 | 支付成功后确认房间 → 开门 → 开门后拍照 |
| 4 | 开门后页展示**已支付**、订单号可复制、异常引导文案 |
| 5 | 关门 → `COMPLETED` |

### 6.7 配送中扫码

| 步骤 | 逻辑 |
|------|------|
| 1 | 扫车身码且订单 `DELIVERING` → 展示业务介绍页 |
| 2 | 页面含服务优势与使用流程四步，供配送途中他人扫码了解 |
| 3 | 提供「用机器人取外卖」入口，跳转外卖首页 |
| 4 | **不提供**提前取出、**取消任务**入口 |

### 6.8 到站外呼

| 步骤 | 逻辑 |
|------|------|
| 1 | 车辆到站 → `status=PENDING_PICKUP`，写入 `arrivedAt` |
| 2 | 立即外呼 `recipientPhone`；写入 `calledAt` |
| 3 | 外呼失败：中性记录，不阻断用户取货 |

### 6.9 超时关闭

| 步骤 | 逻辑 |
|------|------|
| 1 | `PENDING_PICKUP` 停留 10 分钟未取货 |
| 2 | 车辆自动返回起点 |
| 3 | 服务端收到回起点通知 → 关联订单 `TIMEOUT_CLOSED` |
| 4 | 适用：`PENDING_PICKUP` 或仍在途的 `DELIVERING`（异常未取） |

### 6.10 后台与 B 端

| 模块 | 要点 |
|------|------|
| C 端订单详情 | 金额、状态、收货信息、C 端用户、外卖员、履约照片 |
| C 端用户详情 | 下单记录 Tab：租赁 / 外卖 |
| 设备列表 | 同 v2.7 |
| B 端工作台 | 同 v2.7 |

---

## 7. 异常与边界

| 编号 | 场景 | 处理 |
|------|------|------|
| E1 | 用户未绑手机 | 拦截进入外卖/租车相关页，引导绑定 |
| E2 | 未选小区 | 引导 `community-select` |
| E3 | 尾号匹配到别小区地址 | 装货检索限定车辆小区 |
| E4 | 装货时车辆非外卖模式 | 拦截开门或提示配置异常 |
| E5 | 取货时未支付（非 0 元） | 拦截开门，提示先支付 |
| E6 | 0 元订单申请退款 | 拦截：「0 元订单不支持退款」 |
| E7 | 重复关门发车 | 幂等或提示已有进行中订单 |
| E8 | 服务时段外装货 | 本期可不硬拦截 |
| E9 | 待装货取消 | 仅 `PENDING_LOAD` 可取消；释放车辆占用 |
| E10 | 超时关闭 | `TIMEOUT_CLOSED`；写 `closeReason` |
| E11 | 配送中异常 | 骑手/用户联系平台客服；**不提供取消任务** |
| E12 | 装货开门后非装货骑手扫码 | 展示装货中介绍页；不可代操作 |
| E13 | 装货开门后装货骑手再扫码 | 恢复装货页与会话；可关门发车 |
| E14 | 外呼失败 | 记录日志；不阻断取货主流程 |

---

## 8. 验收标准

| ID | 验收点 |
|----|--------|
| AC-YF-001 | 有外卖服务：头图 + 待命卡片 + 地址双态；无服务：空态 |
| AC-YF-002 | 地址保存二次确认；陌生电话提示 |
| AC-YF-003 | 已绑地址以当前小区为准；每小区有且仅一个默认 |
| AC-YF-003A | 地址管理全量展示、按小区分组；超出配送范围标签；列表可切换同小区默认 |
| AC-YF-003C | 新增地址无默认勾选；小区首条自动默认 |
| AC-YF-003B | 我的页有地址管理入口 |
| AC-YF-004 | 装货弹窗展示收货人姓名；多地址一步确认 |
| AC-YF-005 | 输码匹配后创建 `PENDING_LOAD`；关门发车转 `DELIVERING` |
| AC-YF-006 | 待取货：非 0 元走支付；0 元免收银台 |
| AC-YF-007 | 取货关门后 `COMPLETED` |
| AC-YF-008 | 后台/B 端可配置 0 元与服务时段 |
| AC-YF-009 | 装货页三屏引导文案正确 |
| AC-YF-010 | 租赁首页 Banner + 车辆列表 |
| AC-YF-011 | 后台小区 Banner 上传格式限制 |
| AC-YF-012 | 后台订单详情：金额、状态、收货信息、C 端用户、外卖员 |
| AC-YF-014 | 0 元已支付订单不可发起退款 |
| AC-YF-015 | C 端弹窗在手机预览区内居中 |
| AC-YF-016 | 装货关门倒计时 3 分钟（180 秒） |
| AC-YF-017 | 装货页文案链「重新开门」「取消配送订单」+ 平台客服电话 |
| AC-YF-018 | 装货完成页：订单号可复制、送达地址展示；无取消任务；异常引导联系客服 |
| AC-YF-019 | 配送中扫码页无提前取出、无取消任务 |
| AC-YF-019A | 装货开门后装货骑手再扫码：恢复装货页，可关门发车 |
| AC-YF-019B | 装货开门后非装货骑手扫码：装货中介绍页 +「用机器人取外卖」 |
| AC-YF-020 | 装货页「我是用户」链至外卖首页 |
| AC-YF-021 | 外卖/租赁订单独立列表页 |
| AC-YF-022 | 后台订单详情展示装货/取货履约照片 |
| AC-YF-023 | 用户详情下单记录双 Tab |
| AC-YF-024 | 到站 `PENDING_PICKUP` 立即外呼收货人 |
| AC-YF-025 | `PENDING_LOAD` 可取消订单 |
| AC-YF-026 | 待取货详情页「取外卖」跳转取货页；取货页校验开门码后支付再开门 |
| AC-YF-027 | 状态机含支付状态 `unpaid`/`paying`/`failed`/`success` 及防重说明 |
| AC-YF-028 | 10 分钟未取货回起点后订单 `TIMEOUT_CLOSED` |

---

## 9. 修订记录

| 版本 | 日期 | 作者 | 变更内容 |
|------|------|------|----------|
| v2.12 | 2026-08-20 | 产品团队 | 装货开门后二次扫码分流：装货骑手恢复装货页，非装货骑手展示装货中介绍页 |
| v2.11 | 2026-08-20 | 产品团队 | 配送中不再支持取消任务；扫码-配送中页与发车成功页移除取消任务入口 |
| v2.10 | 2026-08-19 | 产品团队 | 地址默认逻辑：每小区有且仅一个默认；列表按小区分组并可切换默认；新增页取消默认勾选、首条自动默认 |
| v2.9 | 2026-08-18 | 产品团队 | 订单状态枚举统一为大写：PENDING_LOAD / DELIVERING / PENDING_PICKUP / COMPLETED / CANCELLED / TIMEOUT_CLOSED |
| v2.8 | 2026-08-18 | 产品团队 | 需求评审 14 项：建单前移至 PENDING_LOAD、移除提前取出、3 分钟倒计时、装货取消/客服、履约拍照、订单拆分、外呼、超时关闭等 |
| v2.7 | 2026-08-17 | 董晨阳 | Demo 默认已登录；侧栏增无外卖服务入口；后台 C 端用户管理 |
| v2.6 | 2026-08-14 | 董晨阳 | 扩充分模块说明与异常表；明确 0 元付及不可退款 |
| v2.5 | 2026-08-14 | 董晨阳 | 范围表；无服务空态；地址全量；待命卡片 |
| v2.1 | 2026-08-14 | 董晨阳 | 越凡逻辑独立版本初稿 |
