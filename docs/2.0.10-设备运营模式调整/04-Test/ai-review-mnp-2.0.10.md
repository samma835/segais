# Master → feature-2.0.9 代码评审报告

> 评审范围：`git diff master...HEAD`
> 评审时间：2026-08-12
> 评审方式：全量 diff 阅读（62 个文件，+1887 / -1164）

---

## 📊 整体概览

本次分支主要做了 3 类改动：

1. **API 封装升级**：将 `_.tryExec(app.request, ...)` 统一替换为 `app.tryRequest(...)`，导入别名由 `@core` 切到 `@base`
2. **业务模式重构**：移除 `RobotRentalView`，新增 `RobotInvalidView`，并在 `robot-list` 中引入 `tdl-robot-business-mode-modal`
3. **租赁途径点缓存**：新增 `rentalUtils.loadCommunityPoints / loadLatestRentalWaypoints / cacheLatestRentalWaypoints`，并在 `entry/lease` 接入

主要风险点：替换类改动**有遗漏**（变量名残留、未声明变量），业务语义变化**未与产品对齐**。

---

## 🚨 P0 - 必修（影响功能）

### [BUG-01] `bind-shop/index.vue` 中引用了未声明的变量 `_app`

- **文件**：`src/pages/tdl/bind-shop/index.vue`
- **行号**：约 246（`sendSmsCode` 函数内）
- **现象**：点击"获取验证码"按钮时立即抛 `ReferenceError: _app is not defined`
- **代码片段**：
  ```js
  // 第 246 行附近
  const sendSmsCode = code => {
    return new Promise(async (resolve, reject) => {
      const { success, result, error } = await _app.tryRequest({  // ❌ _app 未定义
        api: 'sys/api/site/sendVerificationForStoreBind',
        ...
  ```
- **上下文**：同一个文件里 `queryDepotByCode` 和 `bindStore` 都正确使用了 `app.tryRequest`，唯独 `sendSmsCode` 写成了 `_app.tryRequest`，明显是批量替换时漏掉了
- **修复**：
  ```js
  const { success, result, error } = await app.tryRequest({
  ```
- **影响**：整个站点绑定流程无法完成（无法获取验证码 → 无法提交绑定）
- **验证方式**：进入页面 → 输入门店编号 → 点击"查询门店" → 点击"获取验证码"，确认控制台无报错且倒计时启动

---

### [BUG-02] `request.js` 中 `app.tryRequest` 调用无 try/catch，可能导致 Promise 永远 pending

- **文件**：`src/utils/request.js`
- **行号**：约 148（`request` 函数内）
- **现象**：当 `app.tryRequest` 内部抛出异常（如网络断开、JSON 解析失败、底层 uni.request reject），外层 Promise 既不 resolve 也不 reject，调用方 await 永远挂起
- **代码片段**：
  ```js
  return new Promise(async (resolve, reject) => {
    const { success, result, error } = await app.tryRequest({
      api: url,
      params: params
    })
    if (success) {
      resolve({ result, status: true, message: '' })
    } else {
      reject({ result, status: false, message: error.message })
    }
  })
  ```
- **历史背景**：原写法 `_.tryExec(app.request, ...)` 内部有 try/catch，所以走 else 分支 reject 是对的。新版 `app.tryRequest` 是否在失败时也 resolve 未确认；如果它 resolve，那 else 永远不会触发；如果它内部 throw 而没被外层捕获，就是 unhandled rejection 永久 pending
- **修复建议**：
  ```js
  return new Promise(async (resolve, reject) => {
    try {
      const { success, result, error } = await app.tryRequest({
        api: url,
        params: params
      })
      if (success) {
        resolve({ result, status: true, message: '' })
      } else {
        reject({ result, status: false, message: error.message })
      }
    } catch (e) {
      reject({ result: null, status: false, message: e?.message || '网络异常' })
    }
  })
  ```
- **影响**：影响所有走 `request()` 工具函数的接口；token 失效、网络异常场景可能让用户看到加载中菊花一直转
- **建议**：在调用 `app.tryRequest` 之前先看 `@base` 包文档，确认其契约（resolve/reject 行为）；若无法确认，加 try/catch 兜底
- **验证方式**：关闭网络 → 调用任意业务接口，确认是否会出现"菊花一直转 + 无错误提示"

---

## ⚠️ P1 - 高优（功能可用但有缺陷）

### [BUG-03] `business/my/my.vue` 中切换站点时未清理 `saved_area_code`

- **文件**：`src/pages/business/my/my.vue`
- **行号**：`onStationChange` 方法（约 580 行）
- **现象**：切换站点后，`saved_area_code` 这个 storage key 还保留着旧值，可能被其他页面读取并误判
- **代码片段**：
  ```js
  onStationChange(item) {
    if (this.currentStation.siteCode === item.siteCode) return
    // ❌ 原版这里有：txApp.storage.set('saved_area_code', '')
    this.currentStation = item
    this.showPicker = false
    tdlUtil.setCurrentSiteInfo(this.currentStation)
    this.getDeviceList()
  }
  ```
- **历史背景**：原版同时清空 `saved_area_code` 和写入 `current_site_info`；新版只做了后者
- **建议**：
  1. 确认 `saved_area_code` 是否已被废弃
  2. 若已废弃：从全局清理（grep `saved_area_code`，确认无引用后删除）
  3. 若仍在用：补回 `txApp.storage.set('saved_area_code', '')`（或对应新 API）
- **验证方式**：切换站点 → 跳到涉及 `saved_area_code` 的页面 → 检查是否还会被旧值干扰

---

### [BUG-04] `entry/home/index.vue` 中过滤条件叠加，可能导致列表完全为空

- **文件**：`src/pages/entry/home/index.vue`
- **行号**：`queryCarBySiteCode` 方法（约 365 行）
- **现象**：当一个站点只有"未设置价格"的 RENTAL 设备时，整个列表为空
- **代码片段**：
  ```js
  // 过滤掉非RENTAL模式设备
  robotList.value = rawList.filter((it: any) => {
    return (it.businessModeList || []).some(
      it => it.businessMode === TdlBusinessMode.RENTAL && it.price  // ← 注意 && it.price
    )
  })
  ```
- **对比**：原逻辑 `it.price !== null && it.price !== undefined && it.price !== ''`（只看 price）；新版同时要求 **RENTAL 模式 && 有 price**
- **建议**：
  - 与产品确认：刚配置好但没设置价格的 RENTAL 设备是否应展示
  - 若应展示：去掉 `&& it.price`
  - 若不应展示：注释清楚意图
- **验证方式**：构造一个返回 `businessModeList: [{businessMode: 'RENTAL', price: null}]` 的接口响应，确认 UI 表现

---

### [BUG-05] `business/home/index.vue` 中 `isCurrentInvalidMode` 业务语义变化，未与产品对齐

- **文件**：`src/pages/business/home/index.vue`
- **行号**：computed `isCurrentInvalidMode`（约 475 行）
- **现象**：组件名从 `isCurrentRentalMode` 改为 `isCurrentInvalidMode`，逻辑也变了
- **代码片段**：
  ```js
  isCurrentInvalidMode() {
    if (!this.currentCar) return false
    const isDeliveryMode = (this.currentCar.businessModeList || []).some(
      it => it.businessMode === TdlBusinessMode.DELIVERY
    )
    // 不支持配送模式
    return !isDeliveryMode
  }
  ```
- **对比**：
  - 旧 `isCurrentRentalMode`：`businessMode === 'RENTAL'`（只有 RENTAL 才显示无效面板）
  - 新 `isCurrentInvalidMode`：`!isDeliveryMode`（DELIVERY 之外的都显示，包括 RENTAL、TAKEOUT、RENTAL+TAKEOUT 混合）
- **风险**：
  1. **语义混淆**：`invalid` 这个词不够精确，纯 TAKEOUT 设备应该走无效面板吗？
  2. **CSS 类名同步改名**：`.main-content.invalid`（原 `.main-content.rental`），样式也要重写或迁移
  3. **其他相关样式**：`.rental` 类是否还有其他地方引用？需全局搜索
- **建议**：
  1. 与产品/设计确认：纯 TAKEOUT 设备是否走无效面板
  2. 确认 `.rental` 类是否还有其他 CSS 引用
  3. 若仅是重命名：将名称改成更清晰的，比如 `isNotSupportDelivery`
- **验证方式**：
  1. 业务模式只有 RENTAL：显示无效面板 ✓
  2. 业务模式只有 TAKEOUT：是否显示无效面板？（需确认）
  3. 业务模式 DELIVERY：不显示无效面板 ✓

---

## 🧹 P2 - 中优（代码规范/可维护性）

### [TODO-01] `entry/lease/index.vue` 中 `loadLatestRentalWaypoints` 异步未 await

- **文件**：`src/pages/entry/lease/index.vue`
- **行号**：`onLoad` 中 eventChannel 分支（约 218 行）
- **现象**：eventChannel 触发时，`loadLatestRentalWaypoints` 是 async 函数但没 await。`points.value` 会在用户进入页面后异步被覆盖，造成"先空 → 后填满"的闪烁
- **代码片段**：
  ```js
  eventChannel?.on('largeData', data => {
    robotData.value = data.robotData || {}
    currentCommunity.value = data.currentCommunity || {}
    loadLatestRentalWaypoints()  // ← async，未 await
  })
  ```
- **建议**：
  - 方案 A：改为 `await loadLatestRentalWaypoints()`（需要外层函数也是 async）
  - 方案 B：在 loading 中显示骨架屏，避免闪烁
- **验证方式**：从 home 进入 lease 页，关注停靠点列表是否一次性渲染完整

---

### [TODO-02] `entry/lease/index.vue` 中 `createOrder` 异步缓存未错误处理

- **文件**：`src/pages/entry/lease/index.vue`
- **行号**：`createOrder` 函数（约 430 行）
- **现象**：`cacheLatestRentalWaypoints()` 是 fire-and-forget 调用
- **代码片段**：
  ```js
  const { success, result, error } = await app.tryRequest({...})
  cacheLatestRentalWaypoints()  // ← 无 await、无错误上报
  ```
- **风险**：缓存失败时静默吞掉，问题难以定位
- **建议**：内部已经有 try/catch，建议在 catch 中加埋点上报

---

### [TODO-03] 大批量变量重命名 `txApp` → `app` 可能遗漏

- **现象**：12+ 个文件里批量把 `const { app: txApp } = useApp()` 改为 `const { app } = useApp()`
- **已确认遗漏**：
  - `grid-order-dialog.vue` 中保留了 `const { app: tdlApp } = useApp()`（后被删除但同文件其他地方用了 `app`）
- **建议**：全局 grep 一次 `txApp|tdlApp`，确认没有遗漏
  ```bash
  git diff master...HEAD | grep -E "txApp|tdlApp"
  ```
- **风险点**：若某文件残留 `txApp`，而 `txApp` 已不再解构，会运行时报 undefined

---

### [TODO-04] 包别名切换 `@core` → `@base` 是否所有引用都已正确替换

- **现象**：所有页面级 `import { ... } from '@core'` 改为 `'@base'`
- **风险**：
  - 如果 `@base` 没有 `_.tryExec`，那 `_.tryExec` 调用被替换为 `app.tryRequest` 是合理的
  - 但如果某些文件**没改干净**（比如没替换 `_.tryExec` 又把 `_` 从 `@core` 切到 `@base`，而 `@base` 没有 `tryExec`），就会编译/运行时失败
- **建议**：
  1. 全局搜索 `_.tryExec`，确认都已被替换为 `app.tryRequest`
  2. 全局搜索 `from '@core'`，确认无遗漏
  ```bash
  git diff master...HEAD --name-only | xargs grep -l "from '@core'"
  git diff master...HEAD --name-only | xargs grep -l "_.tryExec"
  ```

---

### [TODO-05] `pages.json` 中 easycom 规则顺序与组件路径确认

- **文件**：`src/pages.json`
- **现象**：新增了两个 alias
  ```json
  "^tdl-robot-(.*)": "@/components/tdl/robot/$1/index.vue",
  "^tdl-delivery-(.*)": "@/components/tdl/delivery/$1/index.vue",
  "^tdl-rental-(.*)": "@/components/tdl/rental/$1/index.vue",
  "^tdl-(.*)": "@/components/tdl/$1/index.vue",
  ```
- **风险**：
  - 现在 `tdl-rental-foo` 既匹配第二行也匹配第四行（具体取决于 uniapp easycom 解析顺序）
  - 如果组件还没迁移到新路径下，运行会找不到文件
- **建议**：
  1. 确认 `@/components/tdl/robot/` 和 `@/components/tdl/delivery/` 目录是否存在
  2. 在 HBuilderX 中实际运行项目，确认新组件（如 `<tdl-robot-business-mode-modal />`）能正常解析

---

### [TODO-06] `request.js` 中 `refreshTokenHandle` 缺少请求重试机制

- **文件**：`src/utils/request.js`
- **现象**：当 token 失效（code 4010）时，直接跳登录页；已在飞的请求被全部 reject，用户会看到一堆错误 toast
- **建议**：拦截 4010 时统一刷新后再发起原请求，避免用户体验断裂
- **验证方式**：等 token 即将过期时（开发环境可手动改本地存储的 token），触发任意业务请求，观察是否平滑刷新

---

### [TODO-07] `entry/home/index.vue` 中 `<tdl-rental-latest-order-float />` 没传 props

- **文件**：`src/pages/entry/home/index.vue`
- **现象**：直接插入组件，但下面 `points.value` 用的是缓存的 rental 列表——如果这个浮窗依赖当前 community 的 waypoints，可能因为 `loadLatestRentalWaypoints` 的异步加载导致它挂载时拿到空数据
- **建议**：在 `currentCommunity` 加载完成后再 `v-if` 渲染

---

## 🔍 P3 - 小问题（清洁度）

### [NIT-01] JSDoc 错别字
- **文件**：`src/pages/entry/lease/index.vue`
- **行号**：`loadLatestRentalWaypoints` 函数上方注释
- **现象**：「**记**载最近一次保存的停靠点列表」应为「**加**载」
- **建议**：改为 `* 加载最近一次保存的停靠点列表（本地缓存 + 接口拉取）`

---

### [NIT-02] `robot-list/index.vue` 中 `item.occupied` 字段来源需确认
- **文件**：`src/pages/tdl/robot-list/index.vue`
- **行号**：约 30 行
- **代码片段**：
  ```html
  :class="{ disabled: item.occupied }"
  ```
- **风险**：与原版 `modeDisabled` 字段含义完全不同，需确认后端是否返回 `occupied` 字段，否则所有车辆都不可点
- **建议**：与后端确认 `occupied` 字段定义；如未确认，临时改回 `modeDisabled`

---

### [NIT-03] `robot-list/index.vue` 中 `handleBusinessModeSettings` 传参逻辑
- **文件**：`src/pages/tdl/robot-list/index.vue`
- **行号**：`handleBusinessModeSettings` 方法
- **代码片段**：
  ```js
  handleBusinessModeSettings(device) {
    this.currentDevice = device
    if (!this.$refs.businessModeModalRef) return
    ;(this.$refs.businessModeModalRef as any).open()
  }
  ```
- **风险**：设置了 currentDevice 后调用 open()，但 modal 内部可能需要 watcher 响应 currentDevice 变化；如未确认，可能会用旧 device 数据打开
- **建议**：确认 `tdl-robot-business-mode-modal` 内部能正确响应 currentDevice 变化

---

### [NIT-04] 多处文件末尾缺失换行
- **文件**：
  - `src/pages/business/my/saveSiteAction.ts`
  - `src/pages/tdl/bind-shop/index.vue`
- **建议**：编辑器配置 ESLint/Prettier 自动添加文件末尾换行

---

## ✅ 已确认正确的改动

1. ✅ `entry/home/index.vue` `queryCarBySiteCode`：`if (!result || !result)` → 改为 `if (!success || !result)` ✓
2. ✅ `business/home/index.vue` `fetchPageList`：日志从 `txApp.store.user?.userPhone` → `app.store.user?.userPhone` ✓
3. ✅ `entry/my/my.vue`：`txApp` → `app` 全量替换 ✓
4. ✅ `business/my/my.vue`：`txApp` → `app` 全量替换 ✓
5. ✅ `entry/lease/index.vue` 等：`_.tryExec(app.request, ...)` → `app.tryRequest(...)` ✓

---

## 📋 排查清单（建议执行顺序）

| 序号 | 任务 | 优先级 | 估时 | 状态 |
|---|---|---|---|---|
| 1 | 修复 `bind-shop/index.vue` 中 `_app` → `app` | P0 | 1min | ⬜ |
| 2 | 确认 `app.tryRequest` 契约，给 `request.js` 加 try/catch | P0 | 15min | ⬜ |
| 3 | 与产品确认 `isCurrentInvalidMode` 业务语义 | P1 | 30min | ⬜ |
| 4 | 修复 `entry/home` 过滤条件叠加问题 | P1 | 5min | ⬜ |
| 5 | 确认 `saved_area_code` 是否需要清理 | P1 | 10min | ⬜ |
| 6 | `loadLatestRentalWaypoints` 改为 await 或加 loading | P2 | 10min | ⬜ |
| 7 | 全局 grep `txApp\|tdlApp\|from '@core'\|_.tryExec` 确认无残留 | P0 | 5min | ⬜ |
| 8 | 确认 `pages.json` 新增 alias 路径已存在组件目录 | P2 | 5min | ⬜ |
| 9 | 修复 JSDoc 错别字 | P3 | 1min | ⬜ |
| 10 | 补充文件末尾换行 | P3 | 2min | ⬜ |

---

## 🧪 推荐验证脚本

```bash
# 1. 查找残留 txApp / tdlApp
git diff master...HEAD --name-only | xargs grep -l "txApp\|tdlApp"

# 2. 查找残留 _.tryExec
git diff master...HEAD --name-only | xargs grep -l "_.tryExec"

# 3. 查找残留 @core 引用
git diff master...HEAD --name-only | xargs grep -l "from '@core'"

# 4. 查找业务模式相关逻辑变更
git diff master...HEAD -- "*.vue" | grep -E "isCurrentRentalMode|isCurrentInvalidMode|businessMode === TdlBusinessMode"

# 5. 查找 saved_area_code 引用
git diff master...HEAD --name-only | xargs grep -l "saved_area_code"

# 6. 查找 easycom 新增路径
ls src/components/tdl/robot/ src/components/tdl/delivery/ 2>/dev/null || echo "目录不存在"
```

---

**评审完毕。** 重点关注 P0 的 2 个 bug，其余多为代码规范和业务确认类问题。