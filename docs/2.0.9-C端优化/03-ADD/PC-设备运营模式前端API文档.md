# PC 后台 · 设备运营模式 API 文档（V2.0.9）

> 基于概要设计与当前后端代码整理，前端可直接按本文对接。  
> **网关前缀**：`/sys`（与设计文档一致）  
> **鉴权**：PC 管理端登录态 + 权限码（见各接口说明）  
> **Content-Type**：`application/json`  
> **Method**：均为 `POST`

---

## 一、通用说明

### 1.1 统一响应结构 `Result<T>`

```json
{
  "status": true,
  "statusCode": "SYS000",
  "message": "操作成功",
  "result": {}
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| status | boolean | `true` 成功，`false` 失败 |
| statusCode | string | 成功一般为 `SYS000`；失败见下表 |
| message | string | 提示信息 |
| result | T | 业务数据，无数据时为 `null` |

**常见错误码**

| statusCode | 场景 |
|------------|------|
| SYS000 | 成功 |
| 400 | 参数/业务校验失败（`message` 为具体原因） |
| 500 | 系统异常 |

### 1.2 运营模式枚举 `BusinessModeCode`

| code | 名称 | 单价 price |
|------|------|------------|
| `DELIVERY` | 快递 | 不需要 |
| `RENTAL` | 用户租赁 | **必填**，0.01 ~ 999.99 元，最多两位小数 |
| `TAKEOUT` | 外卖 | **必填**（PRD/入参注释），0.01 ~ 999.99 元 |

> 每辆车可同时配置 **1～3** 种模式，**不可重复**。  
> 保存策略为 **先删后增**：每次提交的是该设备的**完整运营模式列表**，未提交的 mode 会被删除。

### 1.3 前端展示建议（列表/弹窗）

```
快递 | 用户租赁(0.01元) | 外卖(1.00元)
```

- `DELIVERY`：只展示「快递」
- `RENTAL` / `TAKEOUT`：展示「名称(价格元)」

---

## 二、设备列表（含运营模式展示）

### 2.1 设备分页列表

**用途**：PC 设备列表页；每行新增 `businessModeList` 用于展示当前运营模式。

| 项 | 值 |
|----|-----|
| URL | `/sys/admin/device/device-list/pageList` |
| 权限 | `tdl/admin/device/device-list/pageList` |
| Controller | `com.tuxi.toodali.entry.controller.admin.device.DeviceListController#pageList` |

#### 请求体 `QueryDeviceListReq`

```json
{
  "deviceType": "vehicle",
  "snCode": "WL-SN-20260702160601",
  "modelName": "型号A",
  "siteCode": "SITE001",
  "manufacturerName": "厂商",
  "deviceStatus": "standby",
  "onlyBoundSite": true,
  "hasAlarm": false,
  "pageIndex": 1,
  "pageSize": 15
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| deviceType | string | 否 | 设备类型编码 |
| snCode | string | 否 | SN，精确匹配 |
| modelName | string | 否 | 型号名称，模糊 |
| siteCode | string | 否 | 站点编码，精确 |
| manufacturerName | string | 否 | 厂商名称，模糊 |
| deviceStatus | string | 否 | 业务状态，如 `standby`（待命）、`loading_in_progress`（装货中）等 |
| onlyBoundSite | boolean | 否 | 仅已绑定站点，默认 `true` |
| hasAlarm | boolean | 否 | 是否有报警 |
| pageIndex | number | 否 | 页码，默认 1 |
| pageSize | number | 否 | 每页条数，默认 15 |

#### 响应体 `Result<QueryDeviceListResp>`

```json
{
  "status": true,
  "statusCode": "SYS000",
  "message": "操作成功",
  "result": {
    "total": 100,
    "pageIndex": 1,
    "pageSize": 15,
    "list": [
      {
        "id": 1,
        "snCode": "WL-SN-20260702160601",
        "name": "1号车",
        "deviceType": "vehicle",
        "parentSn": null,
        "manufacturerCode": "M001",
        "manufacturerName": "某某厂商",
        "modelCode": "MODEL001",
        "modelName": "型号A",
        "siteCode": "SITE001",
        "siteName": "测试站点",
        "manufacturingDate": "2026-01-01T00:00:00.000+00:00",
        "communityCode": "C001",
        "communityName": "测试小区",
        "onlineStatus": "ONLINE",
        "errStatus": null,
        "deviceStatus": "standby",
        "power": 80,
        "finalReportingTime": "2026-08-10T10:00:00.000+00:00",
        "remark": "",
        "gmtCreate": "2026-06-01T00:00:00.000+00:00",
        "gmtModified": "2026-08-10T10:00:00.000+00:00",
        "businessModeList": [
          {
            "id": 10,
            "snCode": "WL-SN-20260702160601",
            "businessMode": "DELIVERY",
            "price": null,
            "gmtCreate": "2026-08-10T10:00:00",
            "gmtModified": "2026-08-10T10:00:00",
            "creatorId": "USER001",
            "creator": "管理员",
            "modifierId": "USER001",
            "modifier": "管理员",
            "version": 1,
            "yn": "Y"
          },
          {
            "id": 11,
            "snCode": "WL-SN-20260702160601",
            "businessMode": "RENTAL",
            "price": 0.01,
            "gmtCreate": "2026-08-10T10:00:00",
            "gmtModified": "2026-08-10T10:00:00",
            "creatorId": "USER001",
            "creator": "管理员",
            "modifierId": "USER001",
            "modifier": "管理员",
            "version": 1,
            "yn": "Y"
          }
        ]
      }
    ]
  }
}
```

#### `list[]` 行字段说明（与运营模式相关）

| 字段 | 类型 | 说明 |
|------|------|------|
| snCode | string | 设备 SN，切换运营模式时使用 |
| deviceStatus | string | 业务状态；**仅 `standby` 时可切换运营模式** |
| onlineStatus | string | `ONLINE` / `OFFLINE` |
| businessModeList | array | **V2.0.9 新增**，当前有效运营模式；无配置时 `[]` |

#### `businessModeList[]` 结构 `DeviceBusinessModeResp`

| 字段 | 类型 | 说明 |
|------|------|------|
| id | number | 主键 |
| snCode | string | 设备 SN |
| businessMode | string | `DELIVERY` / `RENTAL` / `TAKEOUT` |
| price | number \| null | 单价（元）；快递一般为 `null` |
| gmtModified | string | 最后修改时间 |
| modifier | string | 最后修改人 |
| yn | string | `Y` 有效 |

#### 列表页前端逻辑

1. 列表加载：直接读 `list[].businessModeList` 渲染运营模式列。
2. 点击「切换运营模式」：
   - 可直接用行内 `businessModeList` 回填弹窗；
   - 或再调 **查询运营模式接口** 获取最新数据（推荐保存前刷新一次）。
3. 仅 **整车**（`deviceType=vehicle` 且无 `parentSn`）且 **已绑定站点** 的设备可操作；后端保存时还会校验 **待命状态**。

---

## 三、查询运营模式（弹窗回显）

### 3.1 查询设备运营模式列表

**用途**：切换运营模式弹窗打开时，按 SN 查询当前配置。

| 项 | 值 |
|----|-----|
| URL | `/sys/admin/device/queryBusinessMode` |
| 权限 | `tdl/admin/device/queryBusinessMode` |
| Controller | `com.tuxi.toodali.v2.entry.controller.admin.device.DeviceAdminController#queryBusinessMode` |

#### 请求体 `QueryBusinessModeRequest`

```json
{
  "snCode": "WL-SN-20260702160601"
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| snCode | string | 是 | 设备 SN，最长 64 |

#### 响应体 `Result<List<QueryAdminBusinessModeResponse>>`

```json
{
  "status": true,
  "statusCode": "SYS000",
  "message": "操作成功",
  "result": [
    {
      "snCode": "WL-SN-20260702160601",
      "businessMode": "DELIVERY",
      "price": null,
      "gmtCreate": "2026-08-10T10:00:00",
      "gmtModified": "2026-08-10T10:00:00",
      "creatorId": "USER001",
      "creator": "管理员",
      "modifierId": "USER001",
      "modifier": "管理员",
      "version": 1,
      "yn": "Y"
    },
    {
      "snCode": "WL-SN-20260702160601",
      "businessMode": "RENTAL",
      "price": 0.01,
      "gmtCreate": "2026-08-10T10:00:00",
      "gmtModified": "2026-08-10T10:00:00",
      "creatorId": "USER001",
      "creator": "管理员",
      "modifierId": "USER001",
      "modifier": "管理员",
      "version": 1,
      "yn": "Y"
    }
  ]
}
```

| 说明 | |
|------|--|
| 无配置 | `result: []` |
| 与列表差异 | 字段与 `pageList.list[].businessModeList[]` 基本一致，以本接口为准做弹窗回显 |

---

## 四、切换运营模式（保存）

### 4.1 保存设备运营模式

**用途**：弹窗确认后提交；**全量覆盖**该 SN 下的运营模式配置。

| 项 | 值 |
|----|-----|
| URL | `/sys/admin/device/updateBusinessMode` |
| 权限 | `tdl/admin/device/updateBusinessMode` |
| Controller | `com.tuxi.toodali.v2.entry.controller.admin.device.DeviceAdminController#updateBusinessMode` |

#### 请求体 `UpdateBusinessModeRequest`

```json
{
  "snCode": "WL-SN-20260702160601",
  "businessModeList": [
    {
      "businessMode": "DELIVERY"
    },
    {
      "businessMode": "RENTAL",
      "price": 0.01
    },
    {
      "businessMode": "TAKEOUT",
      "price": 1.00
    }
  ]
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| snCode | string | 是 | 设备 SN，最长 256 |
| businessModeList | array | 是 | 运营模式列表，**1～3 条** |
| businessModeList[].businessMode | string | 是 | `DELIVERY` / `RENTAL` / `TAKEOUT` |
| businessModeList[].price | number | 条件必填 | `RENTAL` 必填；`DELIVERY` 不传；`TAKEOUT` 按 PRD 必填 |

#### 响应体

```json
{
  "status": true,
  "statusCode": "SYS000",
  "message": "操作成功",
  "result": null
}
```

#### 后端校验规则（前端需对齐）

| 规则 | 错误提示示例 |
|------|--------------|
| SN 不能为空 | SN编号不能为空 |
| 运营模式 1～3 个 | 运营模式，不能为空 / 运营模式，限制1～3！ |
| 运营模式不可重复 | 运营模式不能重复: RENTAL |
| 非法运营模式 | 不支持的运营模式: XXX |
| 租赁模式需价格 | 租赁模式单价不能为空 |
| 租赁价格范围 | 单价必须在0.01-999.99元之间 |
| 租赁价格精度 | 单价最多保留两位小数 |
| 设备存在 | 设备不存在 |
| 已绑定站点 | 设备未绑定站点 |
| 整车 | （非整车时后端拒绝） |
| 待命状态 | 设备非待命状态，无法修改运营模式 |

#### 前端表单校验建议

```typescript
// 伪代码
const MODES = [
  { code: 'DELIVERY', label: '快递', needPrice: false },
  { code: 'RENTAL', label: '用户租赁', needPrice: true },
  { code: 'TAKEOUT', label: '外卖', needPrice: true },
];

function validateBusinessModeForm(selectedModes: ModeItem[]) {
  if (selectedModes.length < 1 || selectedModes.length > 3) {
    return '请选择 1～3 种运营模式';
  }
  const codes = selectedModes.map(m => m.businessMode);
  if (new Set(codes).size !== codes.length) {
    return '运营模式不能重复';
  }
  for (const item of selectedModes) {
    const conf = MODES.find(m => m.code === item.businessMode);
    if (!conf) return '不支持的运营模式';
    if (conf.needPrice) {
      if (item.price == null) return `${conf.label}模式单价不能为空`;
      if (item.price < 0.01 || item.price > 999.99) return '单价必须在0.01-999.99元之间';
      // 两位小数校验
    }
  }
}
```

#### 保存成功后

1. 关闭弹窗；
2. 刷新列表 `pageList`；
3. 或局部更新当前行 `businessModeList`（仍建议整页刷新以保证一致）。

---

## 五、典型前端交互流程

```mermaid
sequenceDiagram
    participant PC as PC设备列表页
    participant ListAPI as pageList
    participant QueryAPI as queryBusinessMode
    participant SaveAPI as updateBusinessMode

    PC->>ListAPI: POST /device-list/pageList
    ListAPI-->>PC: list[].businessModeList 展示运营模式列

    PC->>QueryAPI: POST /queryBusinessMode { snCode }
    QueryAPI-->>PC: 当前运营模式列表（弹窗回显）

    Note over PC: 用户勾选模式并填写价格

    PC->>SaveAPI: POST /updateBusinessMode { snCode, businessModeList }
    SaveAPI-->>PC: 成功

    PC->>ListAPI: 刷新列表
```

### 弹窗 UI 参考（与设计图一致）

| 运营模式 | 控件 | 价格 |
|----------|------|------|
| 快递 DELIVERY | Checkbox | 无 |
| 用户租赁 RENTAL | Checkbox | 输入框（元） |
| 外卖 TAKEOUT | Checkbox | 输入框（元） |

- 至少选 1 项，最多 3 项；
- 保存时提交**全部选中项**组成的 `businessModeList`；
- 设备非待命时按钮置灰，hover 提示：「设备非待命状态，无法修改运营模式」。

---

## 六、TypeScript 类型定义（可直接复制）

```typescript
/** 通用响应 */
interface Result<T> {
  status: boolean;
  statusCode: string;
  message: string;
  result: T;
}

/** 运营模式 */
type BusinessModeCode = 'DELIVERY' | 'RENTAL' | 'TAKEOUT';

interface DeviceBusinessModeResp {
  id?: number;
  snCode: string;
  businessMode: BusinessModeCode;
  price?: number | null;
  gmtCreate?: string;
  gmtModified?: string;
  creatorId?: string;
  creator?: string;
  modifierId?: string;
  modifier?: string;
  version?: number;
  yn?: string;
}

/** 设备列表 */
interface QueryDeviceListReq {
  deviceType?: string;
  snCode?: string;
  modelName?: string;
  siteCode?: string;
  manufacturerName?: string;
  deviceStatus?: string;
  onlyBoundSite?: boolean;
  hasAlarm?: boolean;
  pageIndex?: number;
  pageSize?: number;
}

interface DeviceListRowResp {
  id: number;
  snCode: string;
  name?: string;
  deviceType?: string;
  siteCode?: string;
  siteName?: string;
  onlineStatus?: string;
  deviceStatus?: string;
  businessModeList: DeviceBusinessModeResp[];
  // ... 其他字段见接口响应
}

interface QueryDeviceListResp {
  total: number;
  pageIndex: number;
  pageSize: number;
  list: DeviceListRowResp[];
}

/** 查询运营模式 */
interface QueryBusinessModeRequest {
  snCode: string;
}

/** 保存运营模式 */
interface UpdateBusinessModeDetailRequest {
  businessMode: BusinessModeCode;
  price?: number;
}

interface UpdateBusinessModeRequest {
  snCode: string;
  businessModeList: UpdateBusinessModeDetailRequest[];
}
```

---

## 七、接口速查表

| 功能 | Method | URL | 权限 |
|------|--------|-----|------|
| 设备列表（含运营模式） | POST | `/sys/admin/device/device-list/pageList` | `tdl/admin/device/device-list/pageList` |
| 查询运营模式 | POST | `/sys/admin/device/queryBusinessMode` | `tdl/admin/device/queryBusinessMode` |
| 保存运营模式 | POST | `/sys/admin/device/updateBusinessMode` | `tdl/admin/device/updateBusinessMode` |

---

## 八、关联文档

- [CD-设备运营模式设置&订单优化概要设计](./CD-设备运营模式设置&订单优化概要设计.md)
- 设备运营模式多选 PRD：`2.0.10-设备运营模式调整/01-PRD/PRD-设备运营模式多选.md`
