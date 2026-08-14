# feature-2.0.9 代码审阅问题清单

> 比对范围：`master` → `feature-2.0.9`
> 审阅重点：新增 Java 源代码中的书写、命名、逻辑问题
> 生成时间：2026-08-12

---

## 🔴 严重 Bug（建议立即修复）

### 1. `SystemException` / `DomainException` 的 `getHttpStatus()` 调用了错误的 ErrorCode 枚举

**文件**：
- `tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/core/exception/DomainException.java:32`
- `tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/core/exception/SystemException.java:36`

**问题描述**：
两个异常的 `getHttpStatus()` 方法都错误地调用了 `BusinessErrorCode.getHttpStatus(...)`，应分别调用对应的 `DomainErrorCode` 和 `SystemErrorCode`。

```java
// DomainException.java:32（错误）
@Override
public HttpStatus getHttpStatus() {
    return BusinessErrorCode.getHttpStatus(getCode()); // 应为 DomainErrorCode
}

// SystemException.java:36（错误）
@Override
public HttpStatus getHttpStatus() {
    return BusinessErrorCode.getHttpStatus(getCode()); // 应为 SystemErrorCode
}
```

**影响**：所有 `DomainException` 和 `SystemException` 抛出的 HTTP 状态都会回退到 `INTERNAL_SERVER_ERROR` 默认值，丢失了精确的 HTTP 状态映射。

**建议修复**：
```java
// DomainException
return DomainErrorCode.getHttpStatus(getCode());

// SystemException
return SystemErrorCode.getHttpStatus(getCode());
```

---

### 2. `Wave.java` 中三个 `DateUtil.between` 参数顺序反了，得到负数 duration

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/domain/dispatch/model/Wave.java`

**问题描述**：
`DateUtil.between(begin, end, unit)` 返回 `end - begin`。以下三处传参顺序都反了，导致 duration 为负数。

| 行号 | 当前（错） | 应改为 |
|------|------------|--------|
| 394 | `between(departTime, startLoadTime, SECOND)` | `between(startLoadTime, departTime, SECOND)` |
| 426 | `between(leaveBaseTime, departTime, SECOND)` | `between(departTime, leaveBaseTime, SECOND)` |
| 532 | `between(arriveTime, startLoadTime, SECOND)` | `between(startLoadTime, arriveTime, SECOND)` |

**影响**：`loadDuration`、`departDuration`、`waveDuration` 都将被存为负数。

**建议修复**：
```java
// Wave.java:394
this.loadDuration = DateUtil.between(this.startLoadTime, this.departTime, DateUnit.SECOND);

// Wave.java:426
this.departDuration = DateUtil.between(this.departTime, this.leaveBaseTime, DateUnit.SECOND);

// Wave.java:532
this.waveDuration = DateUtil.between(this.startLoadTime, this.arriveTime, DateUnit.SECOND);
```

---

### 3. `RedisDistributedLockTemplateImpl` 每次调用都 new 一个新实例，`unlock` 在未获锁时也会被调用

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/infrastructure/core/lock/RedisDistributedLockTemplateImpl.java`

**问题描述**：
```java
// 第38行：每次调用都 new 一个新的 RedisDistributedLock
RedisDistributedLock lock = new RedisDistributedLock(stringRedisTemplate);
...
} finally {
    lock.unlock(lockKey); // 第64行：即便没拿到锁也会进入 finally 执行 unlock
}
```

**影响**：
- `ThreadLocal<String> lockHolder` 在每次调用都是全新的，跨方法调用无法传递（虽然这里 tryLock/unlock 配对，影响不明显）。
- 当 `tryLock` 返回 false 时进入 `finally`，`unlock()` 会用 `null` 作为 `ARGV[1]` 走 lua 脚本，虽不会误删别人的锁，但日志噪音（"Lock:{} is already released"）会增加。
- **该模板类在整个工程中没有被任何地方调用**，是死代码。

**建议**：
- 移除 `try-finally` 中的 `unlock()`，仅在 `getLock == true` 时调用 unlock。
- 或者直接将模板类删除（如果确认不会被使用）。

---

### 4. `DeviceBusinessModeRepositoryImpl.saveOrUpdateBatch` 中的 `AssertUtil.isTrue` 误用

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/infrastructure/repository/impl/device/DeviceBusinessModeRepositoryImpl.java:79-103`

**问题描述**：
```java
int deleteCount = deviceBusinessModeMapper.delete(...);
AssertUtil.isTrue(deleteCount <= 3, "删除设备原运营模式失败！");  // 第 92 行：语义错误
...
for (TdlDeviceBusinessMode addRecord : addRecords) {
    int addCount = deviceBusinessModeMapper.insert(addRecord);
    AssertUtil.isTrue(addCount == 1, "新增设备运营模式失败！");  // 第 98 行：MyBatis-Plus 返回值并非严格 == 1
}
```

**影响**：
- `deleteCount == 0`（无历史数据）才是正常情况，不是失败。
- MyBatis-Plus 的 `insert` 在某些配置下（如开启了 `logicNotDelete` 或 `idType`）返回 0 而不是 1，用 `== 1` 判断过于严苛。

**建议修复**：
```java
// 删除的"最多 3 条"应该在参数校验层做（Command 里已经校验过 ≤ 3）
int deleteCount = deviceBusinessModeMapper.delete(new QueryWrapper<TdlDeviceBusinessMode>()
    .eq("sn_code", snCode));
AssertUtil.isTrue(deleteCount >= 0, "删除设备原运营模式失败！");

// insert 改用主键判断或直接信任 mapper
for (TdlDeviceBusinessMode addRecord : addRecords) {
    deviceBusinessModeMapper.insert(addRecord);
}
```

---

## 🟠 重要问题（命名/契约不一致）

### 5. `DeviceBusinessModeRepository.queryBySiteCodeList` 方法名与参数名不符

**文件**：
- `tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/domain/device/repository/DeviceBusinessModeRepository.java:22`
- `tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/infrastructure/repository/impl/device/DeviceBusinessModeRepositoryImpl.java:44`
- `tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/application/device/impl/DeviceApplicationServiceImpl.java:117`

**问题描述**：
```java
// 接口定义
List<DeviceBusinessMode> queryBySiteCodeList(List<String> snCodeList); // 方法名是 SiteCodeList，但传的是 snCodeList

// 实现：实际是按 sn_code 查询
example.in("sn_code", snCodeList);

// 调用方
deviceBusinessModeRepository.queryBySiteCodeList(snCodeList); // 变量名是 snCodeList
```

同样的命名错误也出现在 `SiteServiceImpl.java:175`：
```java
List<DeviceBusinessModeDTO> businessModeList = deviceInfoDaoService.queryDeviceBusinessModeBySiteCodeList(snCodeList);
```

**建议**：将方法名统一改为 `queryBySnCodeList` / `queryDeviceBusinessModeBySnCodeList`。

---

### 6. `DeviceBusinessModeConverter.toEntitylList` 命名笔误（lowercase L）

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/infrastructure/repository/converter/DeviceBusinessModeConverter.java:23`

**问题描述**：
```java
List<TdlDeviceBusinessMode> toEntitylList(List<DeviceBusinessMode> entityList);
                            ^ 小写 L（看起来像"toEntity One List"）
```

工程内其他 converter（如 `DevicePutStatisticsInfraConverter`、`SysConfigConverter`、`SettleOrderBillConverter` 等）都叫 `toEntityList`（大写 I），这里是唯一的小写 L，极易混淆且违反命名一致性。

**建议**：重命名为 `toEntityList`，并修改 `DeviceBusinessModeRepositoryImpl.java:85` 的调用点。

---

### 7. `UpdateBusinessModeDetailCommand.checkBusinessModePrice` 文档与实现不一致

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/application/device/command/UpdateBusinessModeDetailCommand.java:36-60`

**问题描述**：
```java
/**
 * 单价(运营模式为 RENTAL / TAKEOUT 模式必填，限制0.01~999.99元)
 */
@Schema(description = "单价(运营模式为 RENTAL / TAKEOUT 模式必填，限制0.01~999.99元)")
private BigDecimal price;

public void checkBusinessModePrice(String businessMode, BigDecimal price) {
    if (!BusinessModeCode.isRental(businessMode)) {  // 只校验 RENTAL，TAKEOUT 未校验
        return;
    }
    ...
}
```

注释说 RENTAL 和 TAKEOUT 都必填单价，但代码只对 RENTAL 校验单价。

同时 `DeviceHelper.checkBusinessModePrice` 也是同样的实现，存在重复代码。

**建议**：
- 明确业务规则（TAKEOUT 是否必填？），统一文档与代码。
- 抽离到 `DeviceHelper` 共用。

---

### 8. `UpdateDeviceBusinessModeCommandHandler` 有大量注释掉的死代码，且与 `UpdateAdminBusinessModeCommandHandler` 重复

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/application/device/command/UpdateDeviceBusinessModeCommandHandler.java:50-89`

**问题描述**：
保留了 40 多行的注释代码（旧的单模式实现），并且整段重复了 `UpdateAdminBusinessModeCommandHandler` 的核心逻辑。两个 Handler 本质做的是同一件事，应整合到一个 CommandHandler 中，通过参数或权限字段区分场景。

**建议**：
- 删除注释代码。
- 抽取公共逻辑到 `UpdateBusinessModeDetailCommand.buildDeviceBusinessModes()`（已部分抽离）。
- 或将两个 Handler 合并为一个。

---

### 9. `DeviceApplicationServiceImpl.updateBusinessMode` 缺少 `@Override`

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/application/device/impl/DeviceApplicationServiceImpl.java:59`

**问题描述**：
```java
public void updateBusinessMode(UpdateDeviceBusinessModeCommand command) {  // 没有 @Override
    updateDeviceBusinessModeCommandHandler.handle(command);
}
```

但接口 `DeviceApplicationService` 已经声明了这个方法，且同文件其他实现都加了 `@Override`。

**建议**：补上 `@Override`。

---

### 10. `V2GlobalExceptionHandler` 类注释与实现行为不一致

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/entry/common/web/interceptor/V2GlobalExceptionHandler.java:30,41-46`

**问题描述**：
类注释：
> "HTTP 状态码策略：始终返回 200，错误码置于 Result.statusCode（保持现有前端约定）"

但 `handleBusinessException` 方法实际使用了 `e.getHttpStatus()` 作为 HTTP 响应码，其他 handler 都返回 200，前后端契约不一致。

```java
@ExceptionHandler(BaseException.class)
public ResponseEntity<Result<?>> handleBusinessException(BaseException e) {
    return ResponseEntity
        .status(e.getHttpStatus())  // 实际返回的 HTTP 状态 != 200
        .body(Result.error(e.getCode(), e.getMessage()));
}
```

**建议**：根据前端约定，统一所有 handler 的 HTTP 状态行为（全 200 或全用异常 HTTP 状态）。

---

## 🟡 一般问题（可改进）

### 11. `DispatchLoadContextLoaderImpl` 中多处错误信息文案

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/application/dispatch/context/DispatchLoadContextLoaderImpl.java:68,70,83-85`

**问题描述**：
`notBlank`（空值校验）的错误信息写成"不存在"，但实际上业务模式/编码为空和不存在是两种语义，应统一为"不能为空"。

```java
// 第68行
BusinessAssertUtil.notBlank(businessMode, "业务模式不存在");  // 应为 "业务模式不能为空"

// 第70行
BusinessAssertUtil.notBlank(communityCode, "小区编码不存在");  // 应为 "小区编码不能为空"

// 第83行
BusinessAssertUtil.notBlank(businessMode, "业务模式不存在");  // 应为 "业务模式不能为空"

// 第84行
BusinessAssertUtil.notBlank(snCode, "无人车编码不存在");  // 应为 "无人车编码不能为空"

// 第85行
BusinessAssertUtil.notBlank(communityCode, "小区编码不存在");  // 应为 "小区编码不能为空"
```

注意第43行已正确使用"业务模式不能为空"，此处保持一致即可。

---

### 12. `DeviceInfoController` 缺少 `@Valid` 触发参数校验

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/entry/controller/device/DeviceInfoController.java:53-54`

**问题描述**：
`UpdateDeviceBusinessModeRequest` 上有 `@NotEmpty`、`@Size` 注解，但 `DeviceInfoController.updateBusinessMode` 没有在 `@RequestBody` 上加 `@Valid`，导致这些 Bean Validation 注解不会生效。

```java
@PostMapping("/business-mode/update")
public Result<Void> updateBusinessMode(@RequestAttribute("userInfo") UserInfo userInfo,
                                       @RequestBody UpdateDeviceBusinessModeRequest req) {  // 缺少 @Valid
```

`UpdateDeviceBusinessModeDetailRequest` 上虽然也有 `@NotBlank`、`@Size`，但同样不会自动校验。

---

### 13. `DeviceAdminConvert` 有未使用的 import

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/entry/controller/admin/device/convert/DeviceAdminConvert.java:4,5,7`

**问题描述**：
```java
import com.tuxi.toodali.v2.application.device.command.UpdateAdminBusinessModeCommand;   // 第4行：使用
import com.tuxi.toodali.v2.application.device.query.QueryDeviceBusinessModeQuery;      // 第5行：未使用
import com.tuxi.toodali.v2.application.device.query.QueryDeviceBusinessModeResult;    // 第6行：未使用
...
import com.tuxi.toodali.v2.entry.controller.admin.device.request.UpdateBusinessModeDetailRequest; // 第9行：未使用
```

---

### 14. `RedisDistributedLock.lockHolder` 跨线程不安全

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/infrastructure/core/lock/RedisDistributedLock.java:22,36,99`

**问题描述**：
用 `ThreadLocal<String>` 存 lockValue，但调用方通常 tryLock/unlock 配对在同一线程用，看似没问题。如果上层封装（比如 `tryLockAndRun`）在不同线程释放锁，会失效。

**建议**：直接用返回值把 lockValue 传出去，避免 ThreadLocal 跨线程的隐性 bug。

---

### 15. `DistributedLockTemplate` 接口注释有错别字

**文件**：`tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/core/contract/lock/DistributedLockTemplate.java:16,26,42`

**问题描述**：
```java
* 分布式锁中执行，事件单位（秒）...   // "事件" 应为 "时间"
```

---

## 📋 优先级建议

### 第一优先级（立即修复）
1. `SystemException` / `DomainException.getHttpStatus()` 枚举引用错误
2. `Wave.java` 三处 `DateUtil.between` 参数顺序
3. `DeviceBusinessModeRepositoryImpl.saveOrUpdateBatch` 中的断言语义

### 第二优先级（合并发前修复）
4. `queryBySiteCodeList` 命名误导
5. `toEntitylList` 命名笔误
6. `UpdateBusinessModeDetailCommand` 文档与实现不一致
7. 删除 `UpdateDeviceBusinessModeCommandHandler` 中的注释死代码
8. 统一 `V2GlobalExceptionHandler` HTTP 状态策略

### 第三优先级（持续改进）
9. 补充 `@Override`、`@Valid`、清理未使用 import
10. 修正错误信息文案、注释错别字

---

## 📂 文件清单

涉及的文件：

```
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/core/exception/SystemException.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/core/exception/DomainException.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/domain/dispatch/model/Wave.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/infrastructure/core/lock/RedisDistributedLockTemplateImpl.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/infrastructure/core/lock/RedisDistributedLock.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/domain/device/repository/DeviceBusinessModeRepository.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/infrastructure/repository/impl/device/DeviceBusinessModeRepositoryImpl.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/application/device/impl/DeviceApplicationServiceImpl.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/infrastructure/repository/converter/DeviceBusinessModeConverter.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/application/device/command/UpdateBusinessModeDetailCommand.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/application/device/command/UpdateDeviceBusinessModeCommandHandler.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/entry/common/web/interceptor/V2GlobalExceptionHandler.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/application/dispatch/context/DispatchLoadContextLoaderImpl.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/entry/controller/device/DeviceInfoController.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/entry/controller/admin/device/convert/DeviceAdminConvert.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/v2/core/contract/lock/DistributedLockTemplate.java
tuda-robot-chaos/src/main/java/com/tuxi/toodali/application/service/site/impl/SiteServiceImpl.java
```

---

## 📊 总结

| 严重度 | 数量 | 主要表现 |
|--------|------|----------|
| 🔴 严重 Bug | 4 | 异常 HTTP 状态映射错误、duration 负数、断言语义错误 |
| 🟠 重要问题 | 6 | 命名误导、文档/实现不一致、死代码、契约不一致 |
| 🟡 一般问题 | 5 | 文案、校验触发、未用 import、注释错别字 |
| **合计** | **15** | |