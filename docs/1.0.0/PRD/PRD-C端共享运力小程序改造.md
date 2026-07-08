# PRD · C 端共享运力小程序改造

| 项目 | 内容 |
|------|------|
| **文档版本** | v1.9 |
| **最后更新** | 2026-06-12 |
| **作者** | 产品团队 |
| **状态** | 待审核 |
| **关联文档** | [社区共享运力模式需求文档.pdf](社区共享运力模式需求文档.pdf)、[无人车B端小程序-现状总结.md](../现状总结/无人车B端小程序-现状总结.md)、[无人车状态梳理.md](../现状总结/无人车状态梳理.md)、[接口契约-C端租赁.md](接口契约-C端租赁.md)、[研发移交映射.md](研发移交映射.md) |
| **交互原型** | [demo/index.html](demo/index.html) |

> 状态体系详细说明已合并入本文 **§3**；[C端租赁状态对接方案.md](C端租赁状态对接方案.md) 仅作历史备查。

---

## 1. 背景与目标

### 1.1 背景

现有「兔大力 toodali」小程序面向 B 端站点操作员，主链路为格口投递与滑动发车。业务规划将机器人升级为**社区共享运力基础设施**，面向社区居民、周边商家等提供无人车租赁服务（详见业务规划 PDF）。

### 1.2 目标

| 序号 | 目标 |
|------|------|
| G1 | 小程序默认进入 **C 端** 模式，三 Tab：首页 / 订单 / 我的 |
| G2 | 用户须先选择**后台已维护**的服务小区，方可进入首页与下单 |
| G2a | 用户须**绑定手机号**后方可租车下单 |
| G3 | B 端作业能力收拢至「我的 → 无人车工作台」，保留现有格口投递 + 发车链路 |
| G4 | 站点负责人在满足 §3.10 全部校验条件时可切换 **快递配送 / 用户租赁** 模式 |
| G5 | C 端租赁订单全生命周期可查询；与 B 端包裹运单列表**数据隔离** |

---

## 2. 范围说明

| 纳入（本期） |
|--------------|
| C 端三 Tab 框架、**全部小区列表**选择（一期不支持定位/搜索）、租赁首页、下单支付、订单 Tab 与详情 |
| 计费方式：按次（**按小区维度**配置价格） |
| 「我的」：**绑定手机（租车前置）**、当前小区、客服；站点成员可见「无人车工作台」入口 |
| 无人车工作台：原 B 端三 Tab（订单/首页格口/我的）+ 运营模式切换 |
| 异常取消、超时、低电量等规则（见 §8） |
| HTML 交互原型 + 接口契约 + 研发移交映射 |

---

## 3. 状态体系与对接方案

参考文档 [无人车状态梳理.md](../现状总结/无人车状态梳理.md)

### 3.1 设计原则

| # | 结论 | 说明 |
|---|------|------|
| 1 | **C 端与 B 端共用 `DeviceStatusEnum`（设备状态枚举）** | 一台物理车、一套 `RobotService`（机器人设备服务），C 端不另建车辆枚举 |
| 2 | **C 端不考虑格口粒度** | 租赁单 1:1 占满整车，抽象为 **`FULL_VEHICLE`（整车虚拟占用）**；C 端 API/UI 不暴露格口 |
| 3 | **C 端租赁不走 `Wave`（波次）** | 由 `RentalDispatchService`（租赁调度服务）直接调 `RobotService`，不创建波次 |
| 4 | **`pending_pickup`（待取货）仅属订单态** | 车辆仍为 `delivery_in_progress`（配送中）；C 端步骤条看 `RentalOrder.status` |

### 3.2 术语与关键词对照

| 英文关键词 | 中文说明 |
|------------|----------|
| `operationMode` | 运营模式 |
| `express` / `rental` | 快递配送模式 / 用户租赁模式 |
| `DeviceStatusEnum` | 设备状态枚举（B/C 共用车辆态） |
| `standby` / `loading_in_progress` / `departing` / `delivery_in_progress` / `under_recall` | 待命 / 装货中 / 发车中 / 配送中 / 召回中 |
| `RentalOrder` / `RentalOrder.status` | 租赁订单 / 租赁订单状态 |
| `pending_pay` / `paying` / `pending_load` / `pending_depart` / `delivering` / `pending_pickup` / `completed` / `cancelled` / `timeout_closed` | 待支付 / 支付中 / 待装货 / 准备发车 / 配送中 / 待取货 / 已完成 / 已取消 / 超时关闭 |
| `FULL_VEHICLE` / `PER_SLOT` | 整车虚拟占用 / 按格口占用 |
| `Wave` / `WaveStatusEnum` / `OrderStatusEnum` | 波次 / 波次状态枚举 / B 端包裹订单状态枚举 |
| `DispatchService` / `RentalDispatchService` / `RobotService` | 快递调度 / 租赁调度 / 机器人设备服务 |
| `checkModeSwitch` / `allowed` / `reasons[]` / `blocking` | 模式切换校验 / 是否允许 / 拒绝原因 / 阻塞详情 |


### 3.3 状态分层

| 层级 | 模型 | 共用 | 消费者 |
|------|------|------|--------|
| L0 | `operationMode`（运营模式） | ✓ | 站点负责人、C 端首页 |
| L1 | `DeviceStatusEnum`（设备状态枚举） | ✓ | B/C 端、设备平台、调度 |
| L2 | 格口占用 | B 端 `PER_SLOT`；C 端 `FULL_VEHICLE` | B 端格口页；C 端不可见 |
| L3 | B 端订单 + 波次 | B 专用 | B 端包裹投递 |
| L4 | `RentalOrder.status`（租赁订单状态） | C 专用 | C 端订单/详情 |

### 3.4 设备状态 `DeviceStatusEnum`（B/C 共用）

| 状态码 | 中文 | 含义 |
|--------|------|------|
| `standby`（待命） | 待命 | 在基站、空闲 |
| `loading_in_progress`（装货中） | 装货中 | 正在装载 |
| `departing`（发车中） | 发车中 | 已提交发车，尚未离站 |
| `delivery_in_progress`（配送中） | 配送中 | 已离站；含门口待命 |
| `under_recall`（召回中） | 召回中 | 返站途中 |

### 3.5 租赁订单状态 `RentalOrder.status`

```mermaid
flowchart LR
  PP["pending_pay<br/>待支付"]
  PY["paying<br/>支付中"]
  PL["pending_load<br/>待装货"]
  PD["pending_depart<br/>准备发车"]
  DV["delivering<br/>配送中"]
  PU["pending_pickup<br/>待取货"]
  CP["completed<br/>已完成"]
  CN["cancelled<br/>已取消"]
  TO["timeout_closed<br/>超时关闭"]

  PP -->|发起支付| PY
  PY -->|微信回调成功| PL
  PY -->|支付失败/关闭| PP
  PL -->|已装货发车| PD
  PD -->|MQTT离站| DV
  DV -->|到达门口| PU
  PU -->|取货完成| CP

  PP -->|取消订单| CN
  PL -->|取消订单| CN
  PP -->|支付超时| TO
  PL -->|30min 未发车| TO
```

| 状态 | 用户文案 | 说明 |
|------|----------|------|
| `pending_pay`（待支付） | 待支付 | 已创建订单，待调起支付 |
| `paying`（支付中） | 支付中 | 已调起微信支付，等待回调 |
| `pending_load`（待装货） | 待装货 | 支付成功，用户自行装货 |
| `pending_depart`（准备发车） | 准备发车 | 用户点击发车，车辆尚未离开发车点 |
| `delivering`（配送中） | 配送中 | 车辆已离站，在途配送 |
| `pending_pickup`（待取货） | 待取货 | 已到达取货点；车辆在门口等待，用户可取货 |
| `completed`（已完成） | 已完成 | 用户取货完成或车辆返站后完成 |
| `cancelled`（已取消） | 已取消 | 用户主动取消 |
| `timeout_closed`（超时关闭） | 超时关闭 | 支付超时或 30min 未发车等系统自动关闭 |

C 端订单 Tab 筛选项与上述枚举的聚合关系见 **§5.1**。

### 3.6 租赁订单 ↔ 设备状态映射

| `RentalOrder.status` | `DeviceStatusEnum` | 触发（C 端） |
|----------------------|-------------------|--------------|
| `pending_pay`（待支付） | `loading_in_progress` | 创建订单成功；`FULL_VEHICLE` 预占，车辆进入装货中 |
| `paying`（支付中） | `loading_in_progress` | 用户调起微信支付 |
| `pending_load`（待装货） | `loading_in_progress` | 微信支付回调成功 |
| `pending_depart`（准备发车） | `departing` | 用户点击「已装货，发车」 |
| `delivering`（配送中） | `delivery_in_progress` | MQTT 离站 `confirmDeparted` |
| `pending_pickup`（待取货） | `delivery_in_progress` | 已到门口；**订单态**区分 |
| `completed`（已完成） | `under_recall` → `standby` | 取货完成 → 返航 → 回站 |
| `cancelled`（已取消） | `standby` | **待支付 / 待装货**阶段取消；释放 `FULL_VEHICLE` |
| `timeout_closed`（超时关闭） | `standby` | **待支付 / 待装货**阶段超时关闭；释放占用 |

### 3.7 C 端首页车辆展示映射

C 端首页聚合 **`DeviceStatusEnum` + `operationMode` + 进行中租赁单**，映射如下（非新枚举）：

| `DeviceStatusEnum` | 进行中租赁单 | C 端展示 | 可租 |
|--------------------|--------------|----------|------|
| `standby` | 无 | 可租用 | 是 |
| `loading_in_progress` | `pending_pay` | 使用中 · 待支付 | 否 |
| `loading_in_progress` | `paying` | 使用中 · 支付中 | 否 |
| `loading_in_progress` | `pending_load` | 使用中 · 待装货 | 否 |
| `departing` | `pending_depart` | 使用中 · 准备发车 | 否 |
| `departing` | `delivering`（离站前兜底） | 使用中 · 发车中 | 否 |
| `delivery_in_progress` | `delivering` | 使用中 · 配送中 | 否 |
| `delivery_in_progress` | `pending_pickup` | 使用中 · 待取货 | 否 |
| `under_recall` | 结束/超时返航 | 返航中 | 否 |
| — | — | 快递配送模式（`express`） | 否 |

### 3.8 格口抽象（C 端）

| 模式 | 占用模型 | C 端是否展示格口 |
|------|----------|------------------|
| `express`（快递配送） | `PER_SLOT` 多格口 | 否（B 端工作台展示） |
| `rental`（用户租赁） | `FULL_VEHICLE` 虚拟单格口 | **否** |

租赁装货/释放：服务端整占整释，内部可调用 `refreshGridStatus`，对 C 端透明。

### 3.9 调度链路与 B/C 并存

**C 端租赁调度（不走波次）：**

```mermaid
sequenceDiagram
    participant U as C端用户
    participant RD as RentalDispatchService
    participant R as RobotService
    participant DB as DB

    U->>RD: 创建订单
    RD->>DB: RentalOrder=pending_pay
    RD->>R: FULL_VEHICLE预占
    R->>DB: standby→loading_in_progress

    U->>RD: 调起微信支付
    RD->>DB: RentalOrder=paying

    U->>RD: 支付回调成功
    RD->>DB: RentalOrder=pending_load, paidAt

    U->>RD: 已装货，发车
    RD->>DB: RentalOrder=pending_depart
    RD->>R: depart()
    R->>DB: loading→departing
    Note over R,DB: MQTT离站 confirmDeparted
    R->>DB: departing→delivery_in_progress
    RD->>DB: RentalOrder=delivering

    Note over RD,DB: 到达门口
    RD->>DB: RentalOrder=pending_pickup, arrivedAt
    RD->>R: 门口等待10min

    alt 用户手动取货
      U->>RD: 取货完成
      RD->>R: 立即返航
    else 等待超时
      R->>R: 自行返回出发点
    end
    Note over R,DB: MQTT返站 confirmReturned
    RD->>DB: 订单未完成则 completed
    RD->>R: standby + 释放FULL_VEHICLE
    R->>DB: delivery→under_recall→standby
```

**B/C 双调度并存：**

```mermaid
flowchart LR
  OM{operationMode}
  OM -->|express| BD[DispatchService\n波次+PER_SLOT]
  OM -->|rental| RD[RentalDispatchService\n无波次+FULL_VEHICLE]
  BD --> RS[RobotService]
  RD --> RS
  RS --> DS[DeviceStatusEnum]
```

同一辆车 **同一时刻只能处于一种 `operationMode`**；切换前须满足 §3.10。

### 3.10 运营模式切换限制

- **操作人**：仅站点负责人。
- **切换对象**：单车 `vehicleId` 的 `operationMode`：`express` ↔ `rental`。
- **成功条件**：下列 **全部** 满足；否则 `allowed=false` 并返回 `reasons[]`（接口见契约 §6）。

```mermaid
flowchart TD
    A[发起切换 express ↔ rental] --> B{负责人?}
    B -->|否| X[拒绝]
    B -->|是| C{standby 且在线?}
    C -->|否| X
    C -->|是| D{无 B/C 进行中作业?}
    D -->|否| X
    D -->|是| E{格口与租赁占用已释放?}
    E -->|否| X
    E -->|是| OK[允许切换]
```

#### 3.10.1 按 `DeviceStatusEnum`（硬约束）

| 设备状态 | 可否切换 | 拒绝文案（示例） |
|----------|----------|------------------|
| `standby` | **可以** | — |
| `loading_in_progress` | **不可** | 车辆装货中，请完成或取消当前任务 |
| `departing` | **不可** | 车辆发车中，请稍后再试 |
| `delivery_in_progress` | **不可** | 车辆配送中，请等待任务结束 |
| `under_recall` | **不可** | 车辆召回返航中，请等待回站 |

#### 3.10.2 按 B 端波次 / 订单（快递作业残留）

**进行中波次**（`WaveStatusEnum` 非终态）不可切换：`LOADING` / `DEPARTING` / `DEPARTED` / `RECALLING` / `RECALLED` / `BACKED`；`CANCELLED` / `ENDED` 不阻塞。

**进行中 B 端订单**（`OrderStatusEnum` 非终态）不可切换：`already_loaded` / `departing` / `delivering` / `waiting` / `reloaded`；`delivered` / `cancel` 不阻塞。

#### 3.10.3 按 C 端租赁单

| 租赁单状态 | 可否切换 |
|------------|----------|
| `pending_pay` / `paying` / `pending_load` / `pending_depart` / `delivering` / `pending_pickup` | **不可** |
| `completed` / `cancelled` / `timeout_closed` | 可以 |

#### 3.10.4 按格口 / 占用

| 切换方向 | 检查 |
|----------|------|
| `express` → `rental` | 全部物理格口空闲 |
| `rental` → `express` | 无 `FULL_VEHICLE` 占用且无进行中 C 端租赁单 |

#### 3.10.5 检查项汇总

| 检查项 | express → rental | rental → express |
|--------|:----------------:|:----------------:|
| 负责人权限 | ✓ | ✓ |
| 非目标模式 | ✓ | ✓ |
| `deviceStatus = standby` 且在线 | ✓ | ✓ |
| 无进行中 B 端波次/订单 | ✓ | ✓ |
| 无进行中 C 端租赁单 | ✓ | ✓ |
| 全部物理格口空闲 | ✓ | ✓ |
| 无 FULL_VEHICLE 占用 | ✓ | ✓ |

---

## 4. 整体方案流程图

### 4.1 C 端启动与租赁主路径

```mermaid
flowchart TB
  subgraph entry [启动]
    A[打开小程序] --> B{已选小区?}
    B -->|否| C[展示全部已启用小区列表]
    C --> D[点选小区]
    B -->|是| E[C端首页]
    D --> E
  end

  subgraph rent [租赁]
    E --> F{已绑手机?}
    F -->|否| BP[绑定手机号页]
    BP --> E
    F -->|是| G{有可租车辆?}
    G -->|是| H[立即租赁]
    H --> I[选楼栋房号+支付]
    I --> J[待支付→支付中→待装货]
    J --> K[已装货发车→准备发车]
    K --> L[离站→配送中]
    L --> M[待取货]
    M --> N[取货完成]
    N --> O[已完成]
  end
```

### 4.2 B/C 双模式与子系统

```mermaid
flowchart LR
  subgraph cSide [C端居民端]
    CHome[租赁首页]
    COrder[租赁订单]
    CMine[我的]
  end

  subgraph bSide [无人车工作台]
    WBOrder[B端已送达订单]
    WBHome[格口投递发车]
    WBMine[站点我的]
    WBMode[运营模式切换]
  end

  CMine -->|站点成员| bSide
  WBMode -->|用户租赁模式| CHome
  WBMode -->|快递配送模式| WBHome
```

---

## 5. 页面与交互说明（功能点一览）

| 功能点 | 描述 | 截图 |
|--------|------|------|
| 小程序·小区列表 | <ol><li>一期展示<strong>全部已启用</strong>共享运力的小区列表，供用户点选。</li><li>列表项：小区名、可租车辆数（可选）。</li><li><strong>不支持</strong>定位匹配、距离排序、关键词搜索。</li><li>未选小区时拦截 Tab 首页。</li></ol> | `screenshots/01-community-select.png` |
| 小程序·C端首页 | <ol><li>顶栏展示当前小区，可切换。</li><li>业务介绍；标签展示<strong>当前小区</strong>按次计费价格（§7.1）。</li><li>无人车列表：名称、编号、电量、状态；<strong>可租用</strong>显示「立即租赁」。</li><li>点击「立即租赁」前校验是否已绑定手机号，未绑定跳转绑定页（§5.2.6）。</li><li>使用中/快递模式车辆置灰，仅展示不可租原因（§3.7）。</li></ol> | `screenshots/02-home-vehicles.png` |
| 小程序·租赁下单 | <ol><li>前置：已选小区、已绑手机。</li><li>车辆信息只读；发车点根据小区配置。</li><li>目的楼栋/房号级联（禁手输）；物品类型：快递/外卖/生鲜/药品/其他。</li><li>计费：按次，价格取<strong>小区维度</strong>配置；提交后生成<strong>待支付</strong>订单，车辆进入装货中。</li><li>调起支付进入<strong>支付中</strong>；回调成功进入<strong>待装货</strong>。</li></ol> | `screenshots/03-rental-create.png` |
| 小程序·租赁订单详情 | <ol><li>步骤条固定 5 步：支付 → 装货 → 配送 → 取货 → 完成（<strong>已取消/超时关闭不展示</strong>，见 §5.2.4）。</li><li>展示<strong>支付信息区</strong>：支付单号、支付成功时间、支付状态；有退款时展示退款相关字段（§5.2.4）。</li><li>待支付/待装货展示倒计时通知条；配送中、待取货无页面倒计时。</li><li><strong>待支付</strong>：支付超时倒计时；「继续支付」「取消订单」。</li><li><strong>支付中</strong>：展示「支付处理中」；支付失败可重试。</li><li><strong>待装货</strong>：页面仅展示<strong>发车倒计时</strong>；可退时限弱展示在「取消订单」按钮内；左取消右发车。</li><li><strong>准备发车</strong>：车辆离站前；无取消；展示等待离站文案。</li><li><strong>待取货</strong>：展示车辆等待提示（无页面倒计时）；服务端向车下发门口等待 10 分钟指令，超时车辆自行返航；返站后订单未完成则置为已完成。</li><li><strong>已取消 / 超时关闭</strong>：展示关闭原因、关闭时间、退款信息（如有）；操作「返回订单列表」「返回首页」。</li><li>支付成功后弹出微信订阅消息弹窗（§5.2.4）。</li></ol> | `screenshots/04-rental-detail-load.png` |
| 小程序·C端订单Tab | <ol><li>筛选 Tab：全部 / 进行中 / 已完成 / 已取消。</li><li>与 <code>RentalOrder.status</code> 对应关系见 §5.1。</li><li>卡片：状态徽章、订单号、地址、车辆、金额、时间；点击进入详情。</li><li>与 B 端订单 Tab 数据隔离。</li></ol> | `screenshots/05-orders-tab.png` |
| 小程序·我的 | <ol><li>绑定手机、当前小区、联系客服。</li><li>站点成员展示「无人车工作台」入口。</li></ol> | `demo/mine.html` |
| 小程序·无人车工作台 | <ol><li>二级栈，保留 B 端三 Tab：订单（仅已送达）/ 首页格口 / 我的。</li><li>顶部「返回居民端」。</li><li>无人车管理 → 运营模式切换（负责人）。</li></ol> | `screenshots/06-workbench-home.png` |
| 工作台·运营模式切换 | <ol><li>两种模式：快递配送、用户租赁。</li><li>仅站点负责人可操作。</li><li>切换前须满足 §3.10 全部条件；不满足时展示全部拒绝原因并禁用切换按钮。</li><li>满足条件时点击切换须<strong>二次确认弹窗</strong>（移动端底部 Sheet）。</li></ol> | `screenshots/07-vehicle-mode.png` |
| 运营后台·租赁订单详情 | <ol><li>列表筛选、统计与 C 端订单一致。</li><li>详情展示订单基础信息、<strong>支付流水</strong>、支付时间、退款信息。</li><li>展示<strong>订单操作日志</strong>时间线（§5.2.8）。</li><li>后台只读，状态由 C 端用户操作及服务端规则驱动。</li></ol> | `admin/rental-orders.html` |

### 5.1 C 端订单 Tab 筛选 ↔ 状态枚举

C 端订单 Tab 的筛选项为**聚合 Tab**，与 `RentalOrder.status` 并非一一对应。

| Tab 筛选项 | 接口参数 | 包含的 `RentalOrder.status` | 说明 |
|------------|----------|----------------------------|------|
| 全部 | `all` | 全部 9 种状态 | 默认 Tab |
| 进行中 | `ongoing` | `pending_pay`、`paying`、`pending_load`、`pending_depart`、`delivering`、`pending_pickup` | 含待支付、支付中与履约中 |
| 已完成 | `completed` | `completed` | 仅终态「已完成」 |
| 已取消 | `cancelled` | `cancelled`、`timeout_closed` | 用户取消 + 系统自动关闭 |

**不在 Tab 中单独出现的枚举：**

| 状态 | 用户文案 | 归属 Tab |
|------|----------|----------|
| `pending_pay` | 待支付 | 进行中 |
| `paying` | 支付中 | 进行中 |
| `pending_depart` | 准备发车 | 进行中 |
| `timeout_closed` | 超时关闭 | 已取消 |

### 5.2 模块详细说明

#### 5.2.1 小区选择

| 项 | 说明 |
|----|------|
| 触发 | 首次进入或没有已保存的 `communityId` |
| 列表 | 调用 `GET /communities` 返回**全部** `enabled=true` 的小区；展示小区名、可租车辆数（可选） |
| 一期限制 | **不支持** GPS 定位、距离排序、3km 筛选、关键词搜索 |
| 交互 | 点选写入用户当前小区并缓存本地 |
| 拦截 | 未选小区时 C 端首页 Tab 不可进入，引导回本页 |
| 切换 | 顶栏可重新进入本页切换小区，切换后刷新首页车辆列表 |

#### 5.2.2 C 端首页

| 项 | 说明 |
|----|------|
| 顶栏 | 当前小区名 + 下拉，跳转小区选择 |
| 营销区 | 三步流程说明 + **当前小区按次价格**标签（读取 `Community.perUsePrice`） |
| 车辆列表 | 调用 `GET /communities/{id}/vehicles`；展示 rental + express 模式车辆 |
| 租车门禁 | 点击「立即租赁」→ 校验 `users/me.phone` 已绑定；**未绑定** `redirect` 至绑定手机号页，绑定成功后回跳 |
| 可租 | `operationMode=rental` 且 `rentable=true` → 「立即租赁」 |
| 占用 | rental 模式但有进行中的订单 → 置灰「使用中」（映射见 §3.7） |
| 快递 | express 模式 → 置灰「快递配送中」 |
| 空态 | 无空闲租赁车 → 提示联系客服或切换小区 |

#### 5.2.3 租赁下单

| 项 | 说明 |
|----|------|
| 入口 | 首页「立即租赁」携带 `vehicleId`（须已通过手机绑定校验） |
| 只读 | 车辆名、SN、电量、发车点（小区名 + 小区门口） |
| 地址 | 楼栋 → 单元 → 房号三级联动，禁止手输 |
| 物品 | express / takeout / fresh / medicine / other |
| 计费 | 一期仅按次；**价格取自当前小区配置** `perUsePrice`，展示 30 分钟发车规则 |
| 提交 | `POST /rental-orders` → `status=pending_pay`；服务端 `FULL_VEHICLE` 预占，车辆 `loading_in_progress` |
| 支付 | 调起微信支付 → `status=paying`；回调成功 → `pending_load` + `paidAt`；失败/关闭 → 回 `pending_pay` |
| 结果 | 跳转订单详情 |

#### 5.2.4 订单详情

| 状态 | 主操作 | 详情页倒计时 | 按钮布局 |
|------|--------|--------------|----------|
| `pending_pay` | 继续支付、取消订单 | **支付剩余**（15min → `timeout_closed`） | 纵向：支付主按钮 |
| `paying` | —（等待支付结果） | — | 展示支付处理中；可返回重试 |
| `pending_load` | 已装货发车、取消订单（仅 `paidAt` 起 10min 内） | **发车剩余**（paidAt+30min） | 左取消（按钮内弱展示可退倒计时）右发车 |
| `pending_depart` | — | — | 展示「准备发车，等待车辆离站」；不可取消 |
| `delivering` | 取货完成（信号延迟兜底） | **无倒计时** | 纵向 |
| `pending_pickup` | 取货完成 | **无页面倒计时**（车辆端等待 10min 后返航） | 纵向 |
| `completed` | 返回首页 / 再来一单 | — | — |
| `cancelled` | 返回列表 / 返回首页 | — | 展示取消时间、退款信息（已支付取消时） |
| `timeout_closed` | 返回列表 / 返回首页 | — | 展示关闭原因、关闭时间 |

**顶部步骤条（固定 5 步）：**

| 步骤 | 1 | 2 | 3 | 4 | 5 |
|------|---|---|---|---|---|
| 文案 | 支付 | 装货 | 配送 | 取货 | 完成 |

| `RentalOrder.status` | 高亮步骤 |
|----------------------|----------|
| `pending_pay` / `paying` | 1 支付 |
| `pending_load` / `pending_depart` | 2 装货 |
| `delivering` | 3 配送 |
| `pending_pickup` | 4 取货 |
| `completed` | 全部完成 |
| `cancelled` / `timeout_closed` | **不展示**步骤条 |

**支付与退款信息区（C 端详情 & 后台详情共用）：**

| 展示项 | 字段 | 说明 |
|--------|------|------|
| 支付单号 | `payNo` | 微信支付单号；**支持复制**（C 端） |
| 支付成功时间 | `paidAt` | 微信回调成功时间 |
| 支付状态 | `payStatus` | `unpaid` / `paying` / `success` / `failed` |
| 退款单号 | `refundNo` | 微信退款单号；**有退款时展示** |
| 退款状态 | `refundStatus` | `refunding` / `refunded` / `failed`；**有退款时展示** |
| 退款成功时间 | `refundedAt` | 退款到账时间；**退款成功时展示** |

> **未发生退款**（`refundStatus` 为空或 `none`）时，**不展示**退款单号、退款状态、退款成功时间。  
> **未支付**（`pending_pay`）时，不展示支付信息区。

兼容字段：`payTransactionId` → `payNo`，`refundTransactionId` → `refundNo`。

**履约计时规则（摘要）：**

```mermaid
flowchart LR
  A[支付成功 pending_load] --> B{30min 内发车?}
  B -->|否| X[timeout_closed 车辆待命]
  B -->|是| C[pending_depart]
  C --> D[MQTT离站 delivering]
  D --> E[pending_pickup]
  E --> F{用户取货完成?}
  F -->|手动| G[completed]
  F -->|否| H[车端等待10min]
  H --> I[车辆返出发点]
  I --> J{订单已完成?}
  J -->|否| G
  J -->|是| K[结束]
  G --> K
```

**待取货 · 车辆等待与返航（非页面倒计时）：**

| 项 | 规则 |
|----|------|
| 进入待取货 | MQTT/定位写入 `arrivedAt`，`status=pending_pickup` |
| 车辆指令 | 服务端向车下发**门口等待 10 分钟**指令 |
| C 端展示 | **不**以页面倒计时驱动订单完成；可展示静态提示「车辆已在门口等待，10 分钟后将自动返回出发点」 |
| 等待结束 | 车辆**自行**返回出发点（无需 C 端触发） |
| 返站回调 | 车辆回到出发点（MQTT `confirmReturned`）后，若订单**尚未** `completed` → 置为 `completed`，车辆 `standby` |
| 用户提前取货 | 用户点击「取货完成」→ 立即下发返航，`completed` |

**待装货取消与退款：**

| 项 | 规则 |
|----|------|
| 可取消窗口 | 支付成功（`paidAt`）起 **10 分钟**内 |
| 窗口结束 | 禁用「取消订单」；仅可发车或等待 30min 自动关闭 |
| 取消后退款 | 窗口内取消 → `cancelled`；服务端**自动原路全额退款** |
| 车辆释放 | **待支付 / 待装货**阶段取消或超时关闭 → 车辆回 `standby`（§3.6） |

**微信订阅消息（取货提醒模板）：**

| 项 | 说明 |
|----|------|
| 触发 | 支付成功进入详情（`pending_load`）；本单首次且未订阅 |
| 交互 | **居中弹窗** + `wx.requestSubscribeMessage` |
| 模板字段 | 见下表 |

| 模板占位符 | 类型 | 取值说明 |
|------------|------|----------|
| `car_number1` | 车辆号 | 无人车 ID / 展示编号（如 `T7-id043`） |
| `number2` | 货件数 | 固定 **1** |
| `thing4` | 停靠点 | 取货点地址（送达终点楼栋房号） |
| `character_string6` | 货单 ID | 订单号 `orderNo` |
| `thing7` | 备注 | 固定文案：**请在10分钟内取货，超时车辆将自动返回** |

示例预览文案：

> 车辆号 T7-id043  
> 货件数 1  
> 停靠点 阳光花园 3栋1单元1202  
> 货单ID RO20260612001  
> 备注 请在10分钟内取货，超时车辆将自动返回

**已取消 / 超时关闭详情展示：**

| 状态 | 状态区标题 | 说明文案要点 | 操作 |
|------|------------|--------------|------|
| `cancelled` | 订单已取消 | 展示 `cancelledAt`；已支付则展示退款状态/时间 | 返回订单列表、返回首页 |
| `timeout_closed` | 订单已超时关闭 | 展示 `closeReason`（如支付超时、30min 未发车）与 `closedAt` | 返回订单列表、返回首页 |

公共：步骤条（终态已取消/超时关闭不展示）、行程信息、订单信息、支付信息区、客服电话、复制订单号。

#### 5.2.5 C 端订单 Tab

| 项 | 说明 |
|----|------|
| 筛选 | 四 Tab，映射见 §5.1 |
| 排序 | 默认按创建时间倒序 |
| 卡片 | 状态徽章颜色：待支付/待装货橙、配送中蓝、待取货绿、终态灰 |
| 跳转 | 点击卡片 → 订单详情（带 `orderNo`） |
| 隔离 | 仅 C 端 `RentalOrder`；不含 B 端包裹运单 |

#### 5.2.6 我的

| 项 | 说明 |
|----|------|
| 账号 | 微信头像昵称 |
| 绑定手机 | **租车前置条件**；未绑定展示「去绑定」；支持微信授权手机号或短信验证（一期 Demo 可 Mock） |
| 绑定页 | 独立页 `bind-phone`；绑定成功 `PUT /users/me/phone` 后回跳来源页 |
| 小区 | 展示当前服务小区，可切换 |
| 客服 | 展示运营电话，支持 `tel:` 拨号 |
| 工作台 | 站点成员展示「无人车工作台」入口 → B 端三 Tab 栈 |

#### 5.2.7 无人车工作台（B 端）

| 项 | 说明 |
|----|------|
| 入口 | 我的 → 无人车工作台（站点权限） |
| Tab | 订单（仅已送达）/ 首页格口 / 我的 |
| 返回 | 顶栏「返回居民端」 |
| 模式切换 | 无人车管理 → 快递配送 ↔ 用户租赁（§3.10） |
| 租赁模式 | 格口页不可装货/发车，展示提示文案 |

#### 5.2.8 运营后台 · 租赁订单详情

| 项 | 说明 |
|----|------|
| 入口 | 无人车管理平台 → C 端租赁订单 → 点击订单号 |
| 基础信息 | 订单号、状态、小区、车辆、地址、物品、计费、用户昵称、绑定手机 |
| 支付信息 | 支付单号、支付成功时间、支付状态；有退款时另展示退款单号、退款状态、退款成功时间（§5.2.4） |
| 退款信息 | 退款状态、退款时间、退款流水号（如有） |
| 操作日志 | 时间线列表，按时间倒序；事件定义见下表 |
| 权限 | **只读**；客服介入记录工单号，不在此页改状态 |

**订单操作日志事件（`operationLogs[]`）：**

| eventCode | 展示名称 | 记录时机 | remark 示例 |
|-----------|----------|----------|-------------|
| `order_created` | 创建订单 | `POST /rental-orders` 成功 | 用户提交租赁单，车辆预占 |
| `vehicle_locked` | 车辆预占 | 订单创建同时 | 车辆状态：待命 → 装货中 |
| `payment_initiated` | 发起支付 | 调起微信支付，`status=paying` | 等待微信支付结果 |
| `payment_success` | 支付成功 | 微信回调成功 | 进入待装货，paidAt={time} |
| `payment_failed` | 支付失败 | 支付失败/关闭回退 | 回退待支付 |
| `order_cancelled` | 用户取消 | 用户主动取消 | 待支付/待装货取消；已支付则触发退款 |
| `order_timeout_closed` | 超时关闭 | 支付超时或 30min 未发车 | closeReason={reason} |
| `vehicle_released` | 车辆释放 | 取消/超时关闭后 | 车辆状态：装货中 → 待命 |
| `refund_initiated` | 发起退款 | 待装货窗口内取消 | 自动原路退款，refundStatus=refunding |
| `refund_success` | 退款成功 | 微信退款回调 | refundedAt={time} |
| `refund_failed` | 退款失败 | 退款异常 | 需客服跟进 |
| `depart_requested` | 请求发车 | 用户点击「已装货，发车」 | 进入准备发车 |
| `depart_confirmed` | 车辆离站 | MQTT `confirmDeparted` | 进入配送中 |
| `arrived` | 送达门口 | 写入 `arrivedAt` | 进入待取货 |
| `pickup_done` | 取货完成 | 用户确认或超时自动返航 | 订单完成 |

每条日志：`{ eventCode, eventName, operatorType, operatorId, at, remark }`。`operatorType`：`user` / `system` / `device`。

---

## 6. 与 B 端现状对齐说明

| 维度 | B 端现状（不变） | C 端新增 |
|------|------------------|----------|
| 主入口 | 原 Tab 中间首页=格口 | 默认 C 端首页=租赁 |
| 装车路径 | 格口 → 包裹投递 → 滑动发车 | 用户支付 → 自行装货 → App 内「已装货发车」 |
| 订单含义 | 包裹运单；发车后生成；Tab 仅已送达 | 租赁单；支付后生成；全状态可见 |
| 车辆态 | `DeviceStatusEnum` | **与 B 端共用**（见 §3.4） |
| 格口 | 多格口 `PER_SLOT` | **不展示**；租赁 `FULL_VEHICLE`（§3.8） |
| 调度 | `DispatchService` + 波次 | `RentalDispatchService`（§3.9） |
| 工作台 Demo | V2「订单驱动装车」**不采用** | 工作台回归 B 端格口模型 |

详见 [无人车B端小程序-现状总结.md](../现状总结/无人车B端小程序-现状总结.md) §10。

---

## 7. 数据字段与校验

### 7.1 小区（Community）

| 字段 | 类型 | 说明 |
|------|------|------|
| id | string | 主键 |
| name | string | 小区名称 |
| lat / lng | number | 经纬度（后台维护） |
| enabled | boolean | 是否启用共享运力 |
| perUsePrice | number | **按次租赁单价（分）**，C 端首页/下单展示取此字段 |
| perUseDurationDesc | string | 按次规则说明，如「30 分钟内须发车」 |
| contactPhone | string | 无覆盖时展示 |
| buildingTree | array | 楼栋→单元→房号级联 |

### 7.2 车辆（Vehicle）

| 字段 | 类型 | 说明 |
|------|------|------|
| operationMode | enum | `express` 快递配送 / `rental` 用户租赁 |
| deviceStatus | enum | 共用 `DeviceStatusEnum`，见 §3.4 |
| batteryPercent | number | 电量；&lt;15% 不可 C 端发车 |
| online | boolean | 是否在线；离线不可切换运营模式 |
| rentable | boolean | C 端是否可租（服务端聚合，规则见 §3.7） |
| unrentableReason | string | 不可租原因文案 |

### 7.3 租赁订单（RentalOrder）

| 字段 | 类型 | 说明 |
|------|------|------|
| orderNo | string | 订单号 |
| communityId | string | 服务小区 |
| vehicleId | string | 车辆 |
| buildingId / roomId | string | 目的地址（级联选择） |
| itemType | enum | express/takeout/fresh/medicine/other |
| billingType | enum | per_use / daily / weekly |
| status | enum | 见 §3.5 |
| amount | number | 实付（分）；创建时按 `Community.perUsePrice` 计算 |
| payNo | string | 支付单号（微信） |
| payStatus | enum | `unpaid` / `paying` / `success` / `failed` |
| paidAt | datetime | 支付成功时间；取消退款与发车超时起点 |
| refundNo | string | 退款单号（微信） |
| refundStatus | enum | `none` / `refunding` / `refunded` / `failed` |
| refundedAt | datetime | 退款成功时间 |
| cancelledAt | datetime | 用户取消时间 |
| closedAt | datetime | 超时关闭时间 |
| closeReason | string | 超时关闭原因文案 |
| departedAt | datetime | 用户点击发车时间（进入 `pending_depart`） |
| leftDepotAt | datetime | MQTT 离站时间（进入 `delivering`） |
| arrivedAt | datetime | 到达目的地时间；触发车辆门口等待指令 |
| pickupWaitDeadlineAt | datetime | 车辆门口等待截止时刻（`arrivedAt + 10min`）；**车端计时**，非 C 端页面倒计时 |
| createdAt | datetime | 创建时间；待支付超时起点 |

> C 端租赁 **不分配、不展示格口**；服务端以 `FULL_VEHICLE` 虚拟占用整辆车（§3.8）。

### 7.4 支付流水（PaymentRecord）

订单详情 `paymentRecords[]`（通常 0–2 条：支付、退款）：

| 字段 | 类型 | 说明 |
|------|------|------|
| type | enum | `pay` / `refund` |
| transactionId | string | 微信流水号 |
| amount | number | 金额（分） |
| status | enum | `success` / `processing` / `failed` |
| at | datetime | 成功时间 |

### 7.5 订单操作日志（OperationLog）

见 §5.2.8；详情接口返回 `operationLogs[]`（后台必展示，C 端可选不展示）。

---

## 8. 异常与业务规则

| 场景 | 规则 |
|------|------|
| 创建订单 | `pending_pay`；车辆 `loading_in_progress` + `FULL_VEHICLE` 预占 |
| 发起支付 | `paying`；等待微信回调 |
| 支付回调成功 | `pending_load`；写入 `paidAt`、`payTransactionId` |
| 支付失败/关闭 | 回 `pending_pay` |
| 下单后未支付 | **15 分钟**内须完成支付，超时 `timeout_closed`；车辆回 `standby` |
| 待支付取消 | 随时可取消 → `cancelled`；车辆回 `standby` |
| 待装货 · 10 分钟内 | 可取消 → `cancelled` + 自动原路退款；车辆回 `standby` |
| 待装货 · 超过 10 分钟 | 不可取消；仅可发车或等 30min 超时 |
| 30 分钟内未发车 | `timeout_closed`；车辆回 `standby` |
| 用户点击发车 | `pending_depart`；车辆 `departing` |
| MQTT 离站 | `delivering`；车辆 `delivery_in_progress` |
| 到达门口 | `pending_pickup`；写入 `arrivedAt`；向车下发门口等待 10min 指令 |
| 车辆等待结束 | 车辆自行返回出发点 |
| 车辆返站 | MQTT 确认返站；订单未完成 → `completed`；车辆 `standby` |
| 用户手动取货 | `completed`；车辆立即返航 |
| 准备发车后 | 不可取消 |
| 电量不足 | &lt;15% 不可发车 |
| 租车前置 | 未绑定手机号不可进入下单页 |

---

## 9. 接口约定

字段表与 REST 路径见 **[接口契约-C端租赁.md](接口契约-C端租赁.md)**。冲突时以服务端 Swagger 为准。

---

## 10. UI 规范（C 端）

| 项 | 规范 |
|----|------|
| 基调 | 明亮、清新；背景 `#F7FAFC`，卡片白底轻阴影 |
| 主色 | `#2ECCAA` / `#3498DB` |
| 状态色 | 可租 `#27AE60`；进行中 `#3498DB`；不可用 `#95A5A6` |
| TabBar | 三 Tab 平铺，无中间凸起 |
| 详情倒计时 | 订单状态卡片**下方**黄色通知条；**仅**待支付、待装货（发车）展示；配送中、待取货不展示页面倒计时 |
| 待装货取消倒计时 | **不单独占通知条**；弱展示在「取消订单」按钮内（小字倒计时）；超时禁用按钮 |
| 订单状态区 | 左右布局：左图标、右标题+说明，压缩纵向高度 |
| 订阅消息 | **居中弹窗**（仿微信系统订阅 UI），非页面内嵌组件 |

样式见 `demo/css/rental-theme.css`。

---

## 11. 验收标准

| ID | 验收项 |
|----|--------|
| AC-1 | 小程序默认进入 C 端；三 Tab 为首页/订单/我的 |
| AC-2 | 未选小区无法进入首页；展示**全部已启用小区列表**；不支持定位与搜索 |
| AC-3 | 首页展示业务图 + 车辆列表 + **小区按次价格**；未绑手机点击租赁跳转绑定页 |
| AC-4 | 下单创建后车辆装货中；支付中→待装货；发车→准备发车→离站配送；详情含支付/退款信息与终态展示；订阅消息字段符合 §5.2.4 |
| AC-5 | 订单 Tab 筛选与 §5.1 一致（含 `paying`、`pending_depart`） |
| AC-6 | 「我的 → 无人车工作台」可进入原 B 端三 Tab |
| AC-7 | 站点负责人在 §3.10 条件全部满足时可切换运营模式；不满足时展示拒绝原因 |
| AC-8 | 车辆态与 B 端共用 `DeviceStatusEnum`；C 端租赁不走波次、不展示格口 |
| AC-9 | 异常规则在 PRD、原型文案与接口契约中一致 |
| AC-10 | 后台订单详情展示支付单号/状态、退款信息（有退款时）、操作日志（§5.2.8） |

---

## 12. 修订记录

| 版本 | 日期 | 说明 |
|------|------|------|
| v1.0 | 2026-06-12 | 初稿：C 端改造 IA、流程、字段、AC；配套 demo 与接口契约 |
| v1.1 | 2026-06-12 | 对齐无人车状态梳理：共用 DeviceStatusEnum、FULL_VEHICLE、不走波次、模式切换限制 |
| v1.2–v1.5 | 2026-06-12 | Tab 映射、倒计时、订阅弹窗、移除首页预计等待等迭代 |
| v1.6 | 2026-06-12 | 合并《C端租赁状态对接方案》入 §3；重组章节；去除 §6/§7 重复状态说明 |
| v1.7 | 2026-06-12 | 待装货：10min 取消窗口结束后不可取消；取消后自动原路退款 |
| v1.8 | 2026-06-12 | 评审调整：全量小区列表；paying/pending_depart 状态；待支付即装货中；绑手机门禁；小区按次价；支付/退款/日志；订阅模板字段；终态详情 |
| v1.9 | 2026-06-12 | 待取货：取消页面倒计时自动完成；改为车端门口等待 10min 后返站驱动订单完成 |
