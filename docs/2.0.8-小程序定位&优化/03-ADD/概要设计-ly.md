# CD-概要设计-优化

**版本信息**

4天

开发时间：7月27日 - 30日

联调时间：7月31日-7月31日

冒烟时间：

提测时间：

测试时间：

上线时间：

功能清单 

|  **序号**  |  **功能**  |  **描述**  |  **关键点**  |  **备注**  |  **设计人**  |  **开发人**  |  **工时**  |
| --- | --- | --- | --- | --- | --- | --- | --- |
|  0  |  小程序登录页面验证时机调整  |  梳理小程序C端要求用户登录时机  |  只有用户在提交租赁请求（创建订单是，要求用户登录）  |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |  2  |
|  0  |  波次完结还有待确认订单的问题  |  小程序确认页，按钮逻辑调整  |   |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |  1  |
|  1  |  增加小区维度配置  |  停靠点停留时长配置  |  area\_community新增停留时长配置字段 waypoint\_wait\_duration int default 600 原apollo配置保留，作为默认停留时长  |  接口入参：communityCode, duration 修改表 时长接口  |   |   $\color{#0089FF}{@刘毅(上海)}$   |  2（前端+后端）  |
|  |  |  查询停靠点配置  |  停靠点配置时长获取，原commonConfig查询接口调整，支持从area\_community表中查询停留时长  |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |  1  |
|  |  |  租赁模式修改发车接口  |  发车时 先查询 停留时长查询逻辑抽取  |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |  1  |
|  2  |  设备物料：快捷下单二维码  |  设备物料生成  |  前端直接拿 设备表新增设备物料地址字段，rental\_qrcode\_url 点击下载时，生成设备物料，后端生成二维码，存base64，将地址通过接口保存到数据库 参考：https://mp.weixin.qq.com/wxamp/devprofile/get\_profile?token=368075722&lang=zh\_CN  |  补详细设计 查询，如果不存在则查询 保存物料接口： snCode: 设备编号 url: 物料地址 物料地址规格  weiinurl?sn=xxx&scene=rental  |   |   $\color{#0089FF}{@刘毅(上海)}$   |  2  |
|  |  |  查询设备关联小区  |  修改接口 sys/api/community/rental/list 支持通过参数 snCode查询 通过设备查询关联站点，通过站点过滤关联小区 支持通过范围过滤小区 支持通过传入communityCode查询指定小区  |  参数： snCode: 设备snCode range: 5000(单位m) extraCommunityCodeList: 扩展社区编号  |   |   $\color{#0089FF}{@王璐(上海)}$   |   |
|  |  |  小程序中间页（扫码流程）  |  后端直接生成跳转页面，解析url返回跳转地址，中间页请求通用跳转地址接口 1.  用户扫码，跳转中间页      2.  中间页获取参数及scene(固定为rental)      3.  查询车可租用状态，如果不可租用，则直接返回首页（结束）      4.  查询车所在小区列表      5.  获取本地 currentCommunity 缓存      6.  如果currentCommunity在小区列表中，则直接进入租赁页面      7.  如果车只有一个小区，则直接修改currentCommunity，并进入租赁页面      8.  其他情况，进入首页       |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |  4（前端+后端）  |
|  3  |  C端即将离开通知调整  |  车辆到达站点提醒  |  发送标记redis segment 新增 arrive\_notice\_sent标识，默认0，发送后设置为1 (不论成功失败，考虑到用户未订阅) 文案调整： 车辆已到达指定站点，请及时装货/卸货，并在完成后点击继续  |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |  1  |
|  |  |  车辆即将离开停靠点提醒  |  发送标记redis segment 新增 leave\_notice\_sent标识，默认0，发送后设置为1 (不论成功失败，考虑到用户未订阅) rentalJob定时任务（10秒一次） 查询所有in\_progress的租赁订单的波次号， 查询其等待中的路段，且 等待结束时间 < 当前时间 + 5min 并且没有发送过通知的（leave\_notice\_sent = 0） redis\_key: 设计 提醒 1.  区域名称：`停靠点名称`      2.  离开时间：等待时间时长      3.  关注对象调整：**您租赁的车辆即将离开{停靠点名称}，请及时操作！**（`{停靠点名称}` 取 `displayName`）       |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |  2  |
|  4  |  管理后台token过期优化  |  规范后端错误码  |  token过期或无效应当返回401错误（认证错误），目前是403错误（鉴权错误）  |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |  5  |
|  |  后台新建账号，输入密码格式不对  |  规范后端错误码  |  调整：PARAM\_ERROR 整理 user下验证错误，错误码统一由 ResultCodeEnum 定义  |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |
|  5  |  B端判断送达不再以照片为准，现在有明确的到达字段，不需要通过照片来判断  |  订单送达时间触发调整  |  在请求中加入isFinished方法，在对象内部判断是否送达，替换原判断方式  |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |  2  |
|  |  |  兜底订单查询Job触发调整  |   |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |
|  ~~6~~  |  ~~支付状态需要和发车状态解耦~~  |  ~~支付直接丢MQ（发送端）~~  |  ~~支付丢MQ，MQ内容需包含业务模式，~~ ~~MQ名称：~~ ~~订单ID，~~ ~~支付ID，payNo~~ ~~支付状态~~  |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |  ~~1~~  |
|  |  |  ~~RentalPaymentEventListener（消费端）~~  |  ~~通过payNo查询订单，根据订单结果查询订单状态~~ ~~支付失败处理方式(不处理)~~ ~~支付成功处理方式：沿用 RentalDomainService.handlePaymentResult~~  |  ~~发车失败处理逻辑~~  |   |   $\color{#0089FF}{@刘毅(上海)}$   |  ~~1~~  |
|   |   |   |   |   |   |   |   |
|  8  |  房间表冗余building\_number和unit\_number  |  目前通过房间号查询配送点的需求非常频繁，目前获取方式较繁琐，需要优化  |  生成房间表时，进行字段冗余 buildingNumber、buildingName和unitNumber, unitName 原始数据，刷表  |  补详细设计  |   |   $\color{#0089FF}{@刘毅(上海)}$   |  2  |
|  9  |  RobotClient调整  |  优化robotClient，优化请求方式，异常告警  |  迁移同步问题  |   |   |   $\color{#0089FF}{@刘毅(上海)}$   |  8  |

**详细设计**

小程序登录页面验证时机调整

用户进入主页面时不进行任何校验，只有在点击进行租赁时要求登录，登录完成后返回原页面。其他页面保持原逻辑

增加小区维度配置

**小区停留时长设置**

|  **接口**  |  sys/admin/api/region/community/updateWaypointStayDuration  |
| --- | --- |
|  **入参**  |  communityCode String // 社区编号 waypointStayDuration Integer // 停留时间（秒）  |
|  **出参**  |  boolean  |
|  **设计**  |  1.  社区表area\_community新增停留时长配置字段 waypoint\_stay\_duration  int default 600（途径点停留时长）       |
|  **其他**  |   |

**查询小区停留时长设置**

|  **接口**  |  sys/admin/api/region/community/getWaypointStayDuration  |
| --- | --- |
|  **入参**  |  communityCode String // 社区编号  |
|  **出参**  |  waypointStayDuration: Integer 途径点停留时长（秒）  |
|  **设计**  |  2.  查询社区社区表area\_community 字段 waypoint\_stay\_duration      3.  移除原commonConfig停留时长配置       |
|  **其他**  |   |

**发车时停留时长查询逻辑抽取**

涉及方法：RentalDomainService.startRobot

设备物料：快捷下单二维码

设备物料生成

小程序配置扫普通链接二维码打开小程序

物料二维码直接在管理页面实时生成并下载

|  配置  |  生产  |
| --- | --- |
|  小程序二维码url  |  https://yxg.toodali.com/mini/launch  |
|  小程序中间页地址  |  pages/launch  |
|  物料参数  |  ?scene=rental&sn=无人车编号  |

**小程序中间页跳转逻辑**

|  **接口**  |  sys/api/platform/launch/getLaunchUrl  |
| --- | --- |
|  **入参**  |  scene: String 场景 snCode: String // 无人车编号 communityCode: String // 社区编号  |
|  **出参**  |  url: 加载地址（地址包含communityCode, snCode）  |
|  **设计**  |  sequenceDiagram     participant User as 用户     participant Browser as 小程序     participant Cache as 本地缓存     participant API as 服务端     User->>Browser: 扫码访问中间页     Browser->>Cache: 获取本地缓存communityCode     Cache-->>Browser: 返回缓存值(若有)     Browser->>API: 请求/base/mini/getLaunchUrl(获取请求地址)     API->>API: 查询车辆可租用状态     alt 车辆不可租用         API-->>Browser: 小程序首页地址     else 车辆可租用         API-->>API: 查询车所属站点，并通过站点查询关联小区         alt 缓存communityCode有值，不在关联小区中             API-->>Browser: 小程序首页地址         else 缓存communityCode有值，且在关联小区中             API-->>Browser: 跳转租赁页面         else 缓存communityCode无值，有多个关联小区             API-->>Browser: 小程序首页地址         else 缓存communityCode无值，有1个关联小区             API-->>Browser: 返回租赁页面         else 8. 其他情况             API-->>Browser: 跳转序首页地址         end     end     Browser-->>User: 根据返回URL跳转目标页  |
|  **其他**  |   |

**小程序调整**

在租赁页通过返回的communityCode请求社区信息并缓存，其他逻辑保持不变

**C端通知调整**

**车辆到达站点提醒**

redisKey格式：tdl:rental:wechat:arrive\_notice:<orderId>:<segment\_no>

sequenceDiagram     participant MQTT as MQTT Broker     participant Consumer as MQTT消费者     participant Redis as Redis缓存     participant PushService as 推送服务     MQTT->>Consumer: 1. 接收车辆到达MQTT消息<br/>(包含车辆/订单/站点等信息)     Consumer->>Consumer: 2. 解析消息内容     alt 消息格式异常或缺少必要字段         Consumer->>Consumer: 2a. 记录错误日志，丢弃消息     else 消息格式正确         Consumer->>Redis: 3. 查询该事件通知是否已发送<br/>(key: 车辆ID/订单号+到达事件标识)         Redis-->>Consumer: 返回查询结果         alt 通知已发送             Consumer->>Consumer: 3a. 忽略，消息消费完成         else 通知未发送             Consumer->>PushService: 4a. 发送到达提醒(推送/短信等)             PushService-->>Consumer: 发送结果返回             Consumer->>Redis: 4b. 记录已发送通知<br/>(key: 车辆ID/订单号+到达事件标识, TTL: 30分钟)             Redis-->>Consumer: 记录成功             Consumer->>Consumer: 4c. 消息消费完成         end     end

**车辆即将离开停靠点提醒**

redisKey格式：tdl:rental:wechat:leave\_notice:<orderId>:<segment\_no>

考虑MQ延时消息

30秒触发一次

sequenceDiagram     participant Scheduler as 定时调度器     participant Job as rentalJob     participant DB as 数据库     participant Redis as Redis缓存     loop 每10秒执行一次         Scheduler->>Job: 触发定时任务         Job->>DB: 1. 查询所有 in\_progress 状态的租赁订单         DB-->>Job: 返回订单列表(含波次号)         loop 遍历每个订单             Job->>DB: 2. 通过波次号查询等待中的路段<br/>(等待结束时间 < 当前时间 + 5min)             DB-->>Job: 返回待提醒路段列表             loop 遍历每个待提醒路段                 Job->>Redis: 3. 查询该路段通知是否已发送<br/>(key: 订单号+路段标识)                 Redis-->>Job: 返回查询结果                 alt 通知已发送                     Job->>Job: 3a. 忽略，跳过该路段                 else 通知未发送                     Job->>Job: 4a. 执行提醒发送(推送/短信等)                     Job->>Redis: 4b. 记录已发送<br/>(key: 订单号+路段标识, TTL: 10分钟)                     Redis-->>Job: 记录成功                 end             end         end     end

User模块后端错误码规范

统一管理Controller层错误处理，新增 ExceptionFilter统一处理Controller层错误处理

目前终点关注三类错误

1.  BusinessException: 业务错误（自定义错误码，一般为 400XXX）
    
2.  ParamsException: 参数错误（**400**）
    
3.  AuthException: 
    
    1.  认证错误（401）用户token无效/过期
        
    2.  鉴权错误（403）用户token有效，但是无权限访问
        

1.  后台token过期优化
    

token过期或无效应当返回401错误（认证错误），目前是403错误（鉴权错误）

2.  后台新建账号，输入密码格式不对
    

调整：PARAM\_ERROR

整理 user下验证错误，错误码统一由 ResultCodeEnum 定义

|  模块  |  Controller  |  备注  |
| --- | --- | --- |
|  管理后台账号控制器  |  BaseAdminAccountController  |   |
|  管理后台资源控制器  |  BaseAdminResourceController  |   |
|  管理后台角色控制器  |  BaseAdminRoleController  |   |
|  管理后台用户控制器  |  BaseAdminUserController  |   |
|  微信用户控制器  |  WechatUserController  |  微信用户登录/电话注册  |

**RobotClient调整**

1.  规范RobotClient接口、参数及实现
    
2.  优化请求方式，签名逻辑
    
    1.  目前接口请求无超时、连接池大小、重试策略等参数
        
3.  对无人车的所有操作记入操作日志，并完善异常记录
    
4.  代码Mock
    

|  功能  |  供应商接口  |  涉及模块  |  改造点  |  备注  |
| --- | --- | --- | --- | --- |
|  发车  |  /api/car/going  |  B端发车接口：DeliveryDepartCommandHandler C端支付完成发车： RentalDomainService  |  参数规范： *   address.type      *   address.is\_unload       |   |
|  继续发车  |  /api/car/continue  |  C端继续： ContinueTripCommandHandler  |  参数规范： *   address参数      *   type 类型       |   |
|  召回  |  /api/car/callBack  |  管理后台召回 DispatchRecallCommandHandler B端小程序召回（目前未使用） DeliveryRecallCommandHandler C端释放波次（用户取消订单、用户结束配送） RentalDomainService.releaseDispatch  |   |   |
|  获取车可配送房间  |  /api/car/openRoom  |  无人车房间差异比对提醒 DeviceService.syncDeviceDeliverable  |   |   |
|  获取车可配送平面点  |  /api/openapi/reach/pointlist  |  C端平面点同步： StopPullSyncCommandHandler  |   |   |