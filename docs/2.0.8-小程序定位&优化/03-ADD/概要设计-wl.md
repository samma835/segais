# CD-三期定位&优化概要设计

# 一、需求prd：

[《PRD-增加小区配置&其他优化》](https://docs.zto.com/i/nodes/gNKMlbrq3WXAWoQa7Mns4Gv5p6Ad9nL1)

[《PRD-通过定位选择小区》](https://docs.zto.com/i/nodes/gNKMlbrq3WXAWaPjjPeC4Gv5p6Ad9nL1)

# 二、设计：

## 2.1 流程

角色分工：

    ```text
    ┌─────────────────┐     lat/lng      ┌──────────────────┐
    │  微信小程序      │ ───────────────► │  toodali 后端     │
    │  调用定位 API    │                  │  算距离、过滤排序  │
    │  展示列表/空态   │ ◄─────────────── │  返回小区+distance │
    └─────────────────┘   小区列表 JSON   └──────────────────┘
             │                                      │
             │ 写入本地 communityCode                │ 读 area_community.lat/lng
             ▼                                      ▼
       用户「当前小区」缓存                    MySQL + Nacos 价格配置
    ```

### 整体概览：

flowchart TB   subgraph mini \[小程序\]     A\[打开选择小区页\] --> B\[wx.getLocation / 隐私授权\]     B --> C{定位成功?}     C -->|是| D\[调用 nearby lat/lng\]     C -->|否| E\[展示开启定位引导\]     E --> F\[展示上次选择如有\]     D --> G\[渲染附近列表 + radiusKm\]     G --> H{上次选择在附近?}     H -->|是| I\[行内标「上次选择」\]     H -->|否| J\[单独「上次选择」分组\]     K\[输入 keyword\] --> L\[调用 search\]     L --> M\[切换为搜索结果视图\]     N\[点选小区\] --> O\[写本地当前小区 / 调 PUT\]     O --> P\[回首页刷新车辆\]   end   subgraph server \[服务端\]     D --> S1\[读半径配置\]     S1 --> S2\[可租赁小区 ∩ 有坐标\]     S2 --> S3\[Haversine 过滤排序\]     L --> S4\[名称模糊 + 可租赁\]     S4 --> S5\[可选附带距离\]   end

### 详细流程图：

![image](https://docs-body.zto.com/res/vdNV7Dl47weDQG0Z/img/00b8c91f-cdb4-4933-8eab-2c48084d02ef.png?Expires=1785290858&OSSAccessKeyId=file-s3-gateway-ak&Signature=8opkwW3XUPkpqgnvUjsdZofvzHw%3D)

## 2.2 SQL：

    ALTER TABLE tdl_device_info ADD (
        `price` decimal(12,2) DEFAULT NULL COMMENT '单价(元)'
    );
    -- todo:从租赁改为快递不清空价格
    
    -- 线上已执行
    ALTER TABLE tdl_base_user ADD (
        `open_id` varchar(128) DEFAULT NULL COMMENT '微信openId(该字段已废弃)'
    );
    
    -- 小区主数据补充经纬度（直线距离匹配依赖）
    ALTER TABLE area_community ADD (
        `bd_longitude` decimal(15,10) NOT NULL DEFAULT '0.0000000000' COMMENT '经度(BD-09)',
        `bd_latitude` decimal(15,10) NOT NULL DEFAULT '0.0000000000' COMMENT '纬度(BD-09)',
        `gcj_longitude` decimal(15,10) NOT NULL DEFAULT '0.0000000000' COMMENT '经度(GCJ-02)',
        `gcj_latitude` decimal(15,10) NOT NULL DEFAULT '0.0000000000' COMMENT '纬度(GCJ-02)'
    );

## 2.3 详细功能点：

任务清单： 

接口定义：

[https://test-api.toodali.com/sys/doc.html#/home](https://test-api.toodali.com/sys/doc.html#/home)

|  模块  |  任务(改:已有功能，外:外部依赖)  |  开发人员  |  工作量(h)  |  接口名称  |  备注  |
| --- | --- | --- | --- | --- | --- |
|  [《PRD-增加小区配置&其他优化》](https://docs.zto.com/i/nodes/gNKMlbrq3WXAWoQa7Mns4Gv5p6Ad9nL1) 2.3 支持后台切换设备运营模式  |  PC-切换运营模式保存.  |   |  2  |  新接口 /sys/admin/device/updateBusinessMode  |  1、支持修改运营模式(配送、租赁) 2、校验租赁模式单价不能为空 3、校验价格必须0.01-999.99（元） 4、校验只有整车才能切换 5、不允许清空，切换模式也不清空【前端把原值传过来】-》又变更成切换快递模式清空价格 6、保存配置信息 入参：     @Schema(description = "切换运营模式入参")     public class UpdateBusinessModeRequest implements Serializable {              @Serial         private static final long serialVersionUID = 1L;              /** 设备 SN 编码 */         @NotBlank(message = "SN编号不能为空")         @Size(max = 64, message = "SN编号长度超出限制")         @Schema(description = "设备 SN 编码", requiredMode = Schema.RequiredMode.REQUIRED)         private String snCode;              /**          * 运营模式（DELIVERY / RENTAL）          *          * @see BusinessModeEnum          */         @NotBlank(message = "运营模式不能为空")         @Size(max = 64, message = "运营模式长度超出限制")         @Schema(description = "运营模式", example = "RENTAL", requiredMode = Schema.RequiredMode.REQUIRED)         private String businessMode;              /**          * 单价(运营模式为RENTAL租赁模式必填，限制0.01~999.99元)          *          * @see BusinessModeEnum          */         @Schema(description = "单价(运营模式为RENTAL租赁模式必填，限制0.01~999.99元)", example = "0.01")         private BigDecimal price;     }  |
|   |  PC-运营模式查询展示.  |   |  1  |  原接口 /sys/admin/device/device-list/detail  |   |
|   |  C-切换运营模式兼容保存价格.  |   |  1  |  原接口 /sys/device/business-mode/update  |  1、新增入参价格 2、校验租赁模式单价不能为空 3、校验价格必须0.01-999.99（元） 4、不允许清空，切换模式也不清空【前端把原值传过来】 5、校验只有整车才能切换 6、校验必须是站点负责人 7、保存配置信息  |
|   |  C-金额计算.  |   |  1  |  原接口 /sys/api/rental/order/calculatePrice  |  修改： 1、前端入参传小区-》传车sn 2、计算价格从小区计算 -》根据车进行计算价格 新增校验： 1、车必须已配置 租赁 模式 2、车必须配置价格且价格必须大于0  |
|   |  C-下单.  |   |  1  |  原接口 /sys/api/rental/order/createV2  |  修改： 下单从阿波罗取小区金额- 改为查询车的配置金额 新增校验： 1、车必须已配置租赁模式 2、车必须配置价格且价格必须大于0  |
|  技术优化  |  ~~C-支付状态需要和发车状态解耦，支付直接丢MQ给到毅哥~~  |   |  ~~1~~  |  ~~保持原状 try catch~~  |   |
|   |  PC-扣款页面报错问题.  |   |  1  |  原接口  |   |
|   |   |   |  9h  |   |   |
|  [《PRD-通过定位选择小区》](https://docs.zto.com/i/nodes/gNKMlbrq3WXAWaPjjPeC4Gv5p6Ad9nL1)  |  PC-创建小区，保存经纬度.  |   |  2  |  原接口 /sys/admin/api/region/community/create  |  1、新增经纬度入参 2、调用百度经纬度转GCJ-02经纬度 3、保存百度经纬度+GCJ-02经纬度 入参：     -- 原来入参保持不变，新增经纬度字段：         @Schema(description = "经度(BD-09，百度地图选点)", requiredMode = Schema.RequiredMode.REQUIRED)         private BigDecimal bdLongitude;         @Schema(description = "纬度(BD-09，百度地图选点)", requiredMode = Schema.RequiredMode.REQUIRED)         private BigDecimal bdLatitude;  |
|   |  PC-编辑小区，保存经纬度.  |   |  1  |  原接口 /sys/admin/api/region/community/update  |  同上  |
|   |  PC-小区详情，展示经纬度.  |   |  1  |  原接口 /sys/admin/api/region/community/detail  |      -- 原来出参保持不变，新增经纬度字段：         @Schema(description = "经度(BD-09，百度地图选点)", requiredMode = Schema.RequiredMode.REQUIRED)         private BigDecimal bdLongitude;         @Schema(description = "纬度(BD-09，百度地图选点)", requiredMode = Schema.RequiredMode.REQUIRED)         private BigDecimal bdLatitude;  |
|   |   |   |  4h  |   |   |
|   |  C-附近5km小区查询 1、小区查询 2、距离计算 3、车辆查询 ~~4、金额展示？不是成设备维度了吗？~~ 5、小区过滤超出5km、小区未配置经纬度 6、按照直线距离排序  |   |  3  |  新接口 /sys/api/community/rental/queryNearby  |  入参：     public class QueryNearbyCommunityRequest implements Serializable {         @Serial         private static final long serialVersionUID = 1L;              /** 经度(GCJ-02) */         @Schema(description = "经度(GCJ-02)", requiredMode = Schema.RequiredMode.REQUIRED)         private BigDecimal gcjLongitude;         /** 纬度(GCJ-02) */         @Schema(description = "纬度(GCJ-02)", requiredMode = Schema.RequiredMode.REQUIRED)         private BigDecimal gcjLatitude;          } 出参和以前一致，新增一个距离字段： @Schema(description = "直线距离（米）") private Long distanceM;  |
|   |  C-按名称、小区编号、经纬度、搜索小区查询 这个没有距离限制，不会过滤 如果传用户经纬度会算距离，不传不算距离  |   |  3  |  新接口 /sys/api/community/rental/queryList  |  入参：     /**      * 小区租赁列表响应      *      * @author wanglu      */     @Data     public class QueryCommunityListRequest implements Serializable {              @Serial         private static final long serialVersionUID = 1L;              /**          * 小区编号          */         @Schema(description = "小区编号")         private String communityCode;              /**          * 小区名称          */         @Schema(description = "小区名称")         private String communityName;              /**          * 经度(GCJ-02)          */         @Schema(description = "经度(GCJ-02)")         private BigDecimal gcjLongitude;              /**          * 纬度(GCJ-02)          */         @Schema(description = "纬度(GCJ-02)")         private BigDecimal gcjLatitude;               } 出参和以前一致，新增一个距离字段： @Schema(description = "直线距离（米）") private Long distanceM;  |
|   |  通用方法抽取： 百度坐标(BD-09)  转换为  微信小程序(GCJ-02)经纬度  |   |  3  |  新接口，内部接口  |  ![image](https://docs-body.zto.com/res/vdNV7Dl47weDQG0Z/img/51ee03c7-bc23-42dd-8f32-6aec597568fa.png?Expires=1785290858&OSSAccessKeyId=file-s3-gateway-ak&Signature=iuLuzF6Etna8PbLxRQPgspG5p9Q%3D) ![image](https://docs-body.zto.com/res/vdNV7Dl47weDQG0Z/img/5422fc34-af47-4e62-95e3-8eedbb91dd20.png?Expires=1785290858&OSSAccessKeyId=file-s3-gateway-ak&Signature=epSsthWOPQYKEzisXeEqFHLeCiM%3D)  |
|   |  通通用方法抽取： 经纬度 Haversine 计算  |   |  3  |  新接口，内部接口  |  ![image](https://docs-body.zto.com/res/vdNV7Dl47weDQG0Z/img/e8b327ca-13ad-4f99-aa52-1053f5f9c497.png?Expires=1785290858&OSSAccessKeyId=file-s3-gateway-ak&Signature=SQTKsd1XNgyH2zaN7f8Q%2F0HOrF4%3D)  |
|   |  C-上次选择小区  |   $\color{#0089FF}{@刘毅(上海)}$   |   |  前端缓存  |   |
|   |   |   |  12h  |  总：25h  |   |

# 三、其他

## 坐标转换

百度地图：

https://lbs.baidu.com/maptool/getpoint

高德地图：

[https://lbs.amap.com/tools/picker](https://lbs.amap.com/tools/picker)

坐标转换：

[https://tool.lu/coordinate/](https://tool.lu/coordinate/)

## 距离计算

[https://www.movable-type.co.uk/scripts/latlong.html](https://www.movable-type.co.uk/scripts/latlong.html)

[https://www.nhc.noaa.gov/gccalc.shtml](https://www.nhc.noaa.gov/gccalc.shtml)

121.21,31.23

121.21,31.24