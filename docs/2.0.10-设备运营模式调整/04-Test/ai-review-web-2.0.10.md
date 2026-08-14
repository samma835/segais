# master → feature-2.0.9 代码评审问题清单

> 评审范围：`master` 到 `feature-2.0.9` 的源码差异（不含文档）。
> 评审时间：2026-08-12
> 评审对象文件：
> - `src/components/tdl/device/business-mode/CTdlDeviceBusinessModeForm.vue`（新增）
> - `src/components/tdl/device/business-mode/util.ts`（新增）
> - `src/components/tdl/device/device-detail/CTdlDeviceDetail.vue`（删除业务模式相关代码）
> - `src/pages/tdl/device/list/_dialogs.ts`（新增 `businessModeDialog`）
> - `src/pages/tdl/device/list/index.ts`（新增 action 与列）
> - `test/tdl/device/device-detail-business.spec.ts`（测试改写）

---

## 0. 排查优先级总览

| 优先级 | 编号 | 一句话描述 | 位置 |
|--------|------|------------|------|
| 🔴 P0 | 1.1 | `queryBusinessMode` 响应解包与标准 Result 包装体不一致 | `CTdlDeviceBusinessModeForm.vue:74-83` |
| 🔴 P0 | 1.2 | 子组件直接 mutate 父级 row 数据，存在复用污染风险 | `CTdlDeviceBusinessModeForm.vue:66,92-97` |
| 🟠 P1 | 1.6 | 弹窗 keep-alive 时表单残留/接口未重拉 | `_dialogs.ts:386-391` |
| 🟠 P1 | 1.4 | `buildBusinessModePayload` 对 DELIVERY 写死不带 price | `util.ts:91-101` |
| 🟡 P2 | 1.3 | `BusinessModeFormItem.price` 类型缺 `null` | `util.ts:12` |
| 🟡 P2 | 1.5 | `isWholeVehicleRow` 的"测试兼容"分支需要明确来源 | `util.ts:139-148` |
| 🟢 P3 | 2.1 | `validateBusinessModeForm` 含不可能触发的分支 | `util.ts:107-118` |
| 🟢 P3 | 2.2/2.3 | el-input-number 已限 precision，正则/NaN 检查冗余 | `util.ts:127-133` |
| 🟢 P3 | 3.4 | `businessMode` action `perm:false` 是否合规 | `index.ts:65` |
| 🟢 P3 | 4.1 | 测试缺少 `getBusinessModeDisabledTip` / 多选 payload 等用例 | `device-detail-business.spec.ts` |

---

## 1. 可能影响行为的问题

### 🔴 P0-1.1 `queryBusinessMode` 响应解包不一致

- **文件**：`src/components/tdl/device/business-mode/CTdlDeviceBusinessModeForm.vue`
- **行号**：74-83

```ts
const res = await app.request({
  api: '/sys/admin/device/queryBusinessMode',
  params: { snCode },
  isSilent: true
})
if (Array.isArray(res)) {
  rowModel.value.businessModeList = res
  syncFormItems(res)
}
```

- **问题**：API 文档（`docs/V2.0.9/PC-设备运营模式前端API文档.md:229`）约定响应是标准包装体 `Result<List<...>>`，即：

```json
{ "status": true, "statusCode": "SYS000", "result": [ ... ] }
```

  当前用 `Array.isArray(res)` 直接判断，依赖 `app.request` 是否会自动 unwrap 到 `result`。若项目内 `app.request` 不 unwrap，`res` 是包装对象，那么这个分支永远进不去，**列表回显永远是空**。

- **排查方式**：
  1. 在浏览器 DevTools Network 里抓一次 `queryBusinessMode` 请求，看前端拿到的 `res` 实际形状；
  2. 搜索项目内其他使用 `app.request` 且后端返回 `Result<List<...>>` 的接口（例如设备列表 pageList），确认是否一致；
  3. 如确需手动 unwrap，应改为 `const list = Array.isArray(res) ? res : res?.result || []`。

- **修复建议**：显式按 `res?.result` 取值，并在 dev 环境做一次日志确认形状。

---

### 🔴 P0-1.2 子组件直接 mutate 父级 row 数据

- **文件**：`src/components/tdl/device/business-mode/CTdlDeviceBusinessModeForm.vue`
- **行号**：66、92-97

```ts
function syncFormItems(list?: any[]) {
  formItems.value = createBusinessModeFormItems(list)
  rowModel.value._businessModeFormItems = formItems.value   // ← 在 props/model 上挂载内部状态
}

watch(
  formItems,
  items => {
    rowModel.value._businessModeFormItems = items           // ← 同样在 props/model 上写
  },
  { deep: true }
)
```

- **问题**：
  1. `rowModel` 直接返回 `props.model`（即列表中的行数据），子组件在 props 上挂 `_businessModeFormItems`；
  2. 若列表行被 zpage 缓存或后续逻辑复用，会把脏的 formItems 带过去；
  3. Vue 中子组件直接 mutate props 是反模式；
  4. `_dialogs.ts:395` 的 `beforeSubmit` 又从这个字段读取，等于"借道"行对象传递 UI 状态。

- **排查方式**：
  1. 搜索 `_businessModeFormItems` 的所有引用，确认没有其它副作用；
  2. 在打开第二个不同 SN 的弹窗前，console.log 当前 row，看是否残留前一次 formItems。

- **修复建议**：
  - 在 dialog 端使用 `actions: [...]` 自定义提交按钮，弹窗组件 `defineExpose` 暴露 `getFormItems()` 方法；
  - 或者子组件 emit `update:formItems`，dialog 在本地 state 中保存；
  - 最简改造：把 formItems 存放在 `data` 中由 dialog 自己管理，而不是塞回 row。

---

### 🟠 P1-1.6 弹窗 keep-alive 时表单残留 / 接口未重拉

- **文件**：`src/pages/tdl/device/list/_dialogs.ts`
- **行号**：386-391

```ts
onShow: ({ data }: PageContext) => {
  return {
    payload: {
      ...data,
      businessModeList: data.businessModeList || []
    }
  }
}
```

- **问题**：
  - 组件 `onMounted` 只触发一次；
  - `watch(() => rowModel.value?.snCode, ...)` 仅在 snCode 变化时刷新；
  - 若 zpage dialog 是 keep-alive 复用（关闭不销毁），**第二次打开相同 SN 的弹窗** 会保留上次未保存的勾选状态，且不会再次请求接口。

- **排查方式**：
  1. 在浏览器打开列表 → 模式设置 → 改几个 checkbox → 关闭 → 再次打开同一行，确认是否回显到上次状态；
  2. 在 `loadBusinessModeList` 入口处 `console.count('loadBusinessModeList')`，观察是否仅触发 1 次。

- **修复建议**：
  - 在 `onShow` 中调用 `formItems.value = createBusinessModeFormItems(data.businessModeList)`，强制重置；
  - 或在 dialog 顶层用 `:key="data.snCode"` 强制每次重建组件实例。

---

### 🟠 P1-1.4 `buildBusinessModePayload` 对 DELIVERY 写死不带 price

- **文件**：`src/components/tdl/device/business-mode/util.ts`
- **行号**：91-101

```ts
export function buildBusinessModePayload(formItems: BusinessModeFormItem[]) {
  return formItems
    .filter(item => item.checked)
    .map(item => {
      const payload: DeviceBusinessModeItem = { businessMode: item.businessMode }
      if (item.businessMode !== 'DELIVERY') {
        payload.price = item.price
      }
      return payload
    })
}
```

- **问题**：写死字符串 `'DELIVERY'`，没有走 `TDL_DEVICE_BUSINESS_MODE_CONFIG` 的 `needPrice` 字段。新增模式或调整规则时要同步改这里。

- **修复建议**：

```ts
const config = TDL_DEVICE_BUSINESS_MODE_CONFIG.find(c => c.code === item.businessMode)
const payload: DeviceBusinessModeItem = { businessMode: item.businessMode }
if (config?.needPrice) payload.price = item.price
return payload
```

---

### 🟡 P2-1.3 `BusinessModeFormItem.price` 类型缺 `null`

- **文件**：`src/components/tdl/device/business-mode/util.ts`
- **行号**：12

```ts
export interface BusinessModeFormItem {
  businessMode: BusinessModeCode
  checked: boolean
  price?: number
}
```

- **问题**：`el-input-number` 在用户清空时 v-model 会置为 `null`，类型上漏声明。运行时校验已用 `=== undefined || === null` 覆盖，但严格 TS 检查下 `item.price === null` 会报错。

- **修复建议**：

```ts
price?: number | null
```

  或在 `createBusinessModeFormItems` 中归一化 `price ?? undefined`。

---

### 🟡 P2-1.5 `isWholeVehicleRow` 的"测试环境兜底"分支需要明确来源

- **文件**：`src/components/tdl/device/business-mode/util.ts`
- **行号**：139-148

```ts
export function isWholeVehicleRow(row?: {...}) {
  if (!row || row.deviceType !== TdlDeviceType.VEHICLE) return false
  if (!row.parentSn) return true
  // 测试/部分环境整车 parentSn 会与 snCode 相同
  return !!(row.snCode && row.parentSn === row.snCode)
}
```

- **问题**：把 `parentSn === snCode` 当作"整车"是兼容测试数据的特殊逻辑，但调用方有 `canEditBusinessMode` / `getBusinessModeDisabledTip`，影响面较广。这种"测试兼容"逻辑应当：
  1. 有显式的开关/环境变量控制（生产不启用）；
  2. 或者改为"业务字段"（如 `isMain`），由数据源层修复；
  3. 至少要补充注释，标明"该逻辑依赖后端 XX 字段为空时整车无 parentSn 的约定"。

- **排查方式**：
  1. 与后端确认生产环境中 `parentSn === snCode` 是否会出现；
  2. 决定是保留兼容还是直接拒绝（`return false`）。

---

## 2. 冗余 / 死代码（功能正确，建议清理或加注释）

### 🟢 P3-2.1 `validateBusinessModeForm` 含不可能触发的分支

- **文件**：`src/components/tdl/device/business-mode/util.ts`
- **行号**：107-118

```ts
if (selectedItems.length < 1 || selectedItems.length > 3) {
  return '请选择 1～3 种运营模式'
}

const codes = selectedItems.map(item => item.businessMode)
if (new Set(codes).size !== codes.length) {
  return '运营模式不能重复'
}
```

- **现状**：
  - `>3` 永远不会成立（只有 3 种模式）；
  - 重复检查不会触发（每个 `businessMode` 唯一）。

- **处理建议**：保留但加注释说明"为后续扩展做的防御性校验"；若不打算扩展，可删除。

---

### 🟢 P3-2.2/2.3 el-input-number 已限 precision，正则/NaN 检查冗余

- **文件**：`src/components/tdl/device/business-mode/util.ts`
- **行号**：127-133

```ts
const price = Number(item.price)
if (Number.isNaN(price) || price < 0.01 || price > 999.99) {
  return '单价必须在0.01-999.99元之间'
}

if (!/^\d+(\.\d{1,2})?$/.test(String(item.price))) {
  return '单价最多保留两位小数'
}
```

- **现状**：`el-input-number` 的 `:precision="2"` + `:min="0.01"` + `:max="999.99"` 已经覆盖了大部分情况，正则/NaN 检查属于兜底。
- **处理建议**：保留（兜底），加注释 `// 兜底校验：UI 已限制，此处防御异常数据`。

---

## 3. 风格 / 约定问题

### 🟢 P3-3.1 新组件未确认全局注册

- **位置**：`CTdlDeviceBusinessModeForm.vue` 在 `_dialogs.ts:411` 通过 `cmpt: ({ data }) => ({ type: 'CTdlDeviceBusinessModeForm', ... })` 使用。
- **排查方式**：搜索 `CTdlDeviceBusinessModeForm` 在项目内的注册位置（zpage 全局组件注册通常在某个入口文件），确认已经注册。
- **风险**：未注册会在弹窗打开时控制台报错。

---

### 🟢 P3-3.2 `useCurrentAppInstance` 来源不一致

- **文件**：`src/components/tdl/device/business-mode/CTdlDeviceBusinessModeForm.vue:38`

```ts
import { computed, onMounted, ref, useCurrentAppInstance, watch } from '@zto/zpage'
```

- **现状**：项目内既有从 `@zto/zpage` 导入的，也有从 `@zto/zpage-runtime` 导入的（如 `BindConfirmDialog.vue`）。
- **处理建议**：与团队约定统一来源；若 `@zto/zpage` 是官方推荐入口，统一用 `@zto/zpage` 即可。

---

### 🟢 P3-3.3 `Message` 导入已正确清理

- **文件**：`src/components/tdl/device/device-detail/CTdlDeviceDetail.vue:148`
- **现状**：原本 `const { Message } = app.useMessage()` 已随业务模式代码删除。无需动作，但建议 grep 一次 `Message\b` 确认无残留。

---

### 🟢 P3-3.4 `businessMode` action `perm: false` 是否合规

- **文件**：`src/pages/tdl/device/list/index.ts:65`

```ts
businessMode: {
  label: '模式设置',
  api: '/sys/admin/device/updateBusinessMode',
  perm: false,
  dialog: businessModeDialog()
}
```

- **现状**：关闭了前端权限检查，依赖后端 `tdl/admin/device/updateBusinessMode` 权限点兜底。
- **排查方式**：与团队约定确认。若要求前端按权限显隐按钮，需要补回 `perm: true` 或显式权限码。

---

### 🟢 P3-3.5 "运营模式"列格式化样式需确认

- **文件**：`src/pages/tdl/device/list/index.ts:160-165`
- **现状**：`formatBusinessModeList` 输出 `快递 | 用户租赁(0.01元) | 外卖(1元)`。
- **排查方式**：与设计师/产品确认单元格内的展示样式（API 文档未规定具体格式）。

---

## 4. 测试相关

### 🟢 P3-4.1 测试覆盖度不足

- **文件**：`test/tdl/device/device-detail-business.spec.ts`

现有用例覆盖：
- `formatBusinessModeList` ✓
- `createBusinessModeFormItems` ✓
- `validateBusinessModeForm` + `buildBusinessModePayload`（仅单选 DELIVERY）✓
- `isWholeVehicleRow` + `canEditBusinessMode` ✓
- `getBusinessModeLabel` ✓

缺失用例：
1. `getBusinessModeDisabledTip` 的多分支（无 row / 非整车 / 无 siteCode / 非 standby）
2. `buildBusinessModePayload` 多选场景下 DELIVERY 不带 price 的锁定
3. `formatBusinessModeItem` 空 price / null price 的边界
4. `CTdlDeviceBusinessModeForm.vue` 组件自身的最小用例（`@vue/test-utils` 验证 watch + 加载逻辑）

- **建议新增的用例**：

```ts
test('buildBusinessModePayload omits price for DELIVERY in multi-mode', () => {
  const items = createBusinessModeFormItems([
    { businessMode: 'DELIVERY' },
    { businessMode: 'RENTAL', price: 1.5 },
    { businessMode: 'TAKEOUT', price: 2 }
  ])
  items.forEach(i => (i.checked = true))
  expect(buildBusinessModePayload(items)).toEqual([
    { businessMode: 'DELIVERY' },
    { businessMode: 'RENTAL', price: 1.5 },
    { businessMode: 'TAKEOUT', price: 2 }
  ])
})

test('getBusinessModeDisabledTip covers all branches', () => {
  expect(getBusinessModeDisabledTip(undefined)).toBe('无法修改运营模式')
  expect(getBusinessModeDisabledTip({ deviceType: TdlDeviceType.CHASSIS })).toBe('仅整车支持设置运营模式')
  expect(
    getBusinessModeDisabledTip({
      deviceType: TdlDeviceType.VEHICLE,
      snCode: 'a',
      parentSn: 'a'
    })
  ).toBe('设备未绑定站点')
  expect(
    getBusinessModeDisabledTip({
      deviceType: TdlDeviceType.VEHICLE,
      snCode: 'a',
      parentSn: 'a',
      siteCode: 'S1',
      deviceStatus: TdlDeviceStatus.DELIVERY_IN_PROGRESS
    })
  ).toBe('设备非待命状态，无法修改运营模式')
  expect(
    getBusinessModeDisabledTip({
      deviceType: TdlDeviceType.VEHICLE,
      snCode: 'a',
      parentSn: 'a',
      siteCode: 'S1',
      deviceStatus: TdlDeviceStatus.STANDBY
    })
  ).toBe('')
})
```

---

## 5. 排查顺序建议（按 ROI）

1. **打开浏览器抓一次 `queryBusinessMode` 的真实响应**（§1.1）—— 5 分钟决定是否需要 unwrap；
2. **关闭再打开同一行弹窗**（§1.6）—— 5 分钟确认 keep-alive 行为；
3. **跑一遍测试 + 在测试环境连开两次弹窗**（§1.2）—— 确认无 formItems 残留；
4. **看后端字段定义**（§1.4、§1.5）—— 与后端确认 DELIVERY 是否真的不带 price、`parentSn === snCode` 在生产是否出现；
5. **跑 `tsc --noEmit`**（§1.3）—— 看类型严格模式是否报错；
6. **按 §3 检查组件注册 / `perm` 配置 / UI 样式**；
7. **补 §4 测试用例**。

---

## 6. 修复 checklist（可直接复制使用）

- [ ] §1.1 确认 `app.request` 是否 unwrap `result`，必要时改为 `res?.result || []`
- [ ] §1.2 重构 formItems 传递方式（emit / dialog 端 state）
- [ ] §1.3 `price` 类型加 `null`
- [ ] §1.4 `buildBusinessModePayload` 改用 `config.needPrice` 判定
- [ ] §1.5 与后端确认 `parentSn === snCode` 出现条件，决定保留/移除
- [ ] §1.6 弹窗 keep-alive 时强制重置 formItems 或 `:key="data.snCode"`
- [ ] §2.1 给"不可能条件"加防御性注释（或删除）
- [ ] §2.2/2.3 给冗余校验加注释
- [ ] §3.1 确认 `CTdlDeviceBusinessModeForm` 已全局注册
- [ ] §3.2 与团队确认 `useCurrentAppInstance` 来源
- [ ] §3.4 与团队确认 `perm: false` 是否合规
- [ ] §3.5 与设计/产品确认列展示样式
- [ ] §4.1 补 `getBusinessModeDisabledTip` / 多选 payload / 组件用例
