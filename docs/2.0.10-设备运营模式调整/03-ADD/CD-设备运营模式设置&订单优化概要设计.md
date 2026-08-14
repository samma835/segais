# CD-设备运营模式设置&订单优化概要设计

# 一、需求prd：

C 端体验优化 PRD

[https://docs.toodali.com/?type=docs&path=2.0.9-C%E7%AB%AF%E4%BC%98%E5%8C%96%2F01-PRD%2FPRD-C%E7%AB%AF%E4%BD%93%E9%AA%8C%E4%BC%98%E5%8C%96.md](https://docs.toodali.com/?type=docs&path=2.0.9-C%E7%AB%AF%E4%BC%98%E5%8C%96%2F01-PRD%2FPRD-C%E7%AB%AF%E4%BD%93%E9%AA%8C%E4%BC%98%E5%8C%96.md)

设备运营模式多选 PRD

[https://docs.toodali.com/?type=docs&path=2.0.10-%E8%AE%BE%E5%A4%87%E8%BF%90%E8%90%A5%E6%A8%A1%E5%BC%8F%E8%B0%83%E6%95%B4%2F01-PRD%2FPRD-%E8%AE%BE%E5%A4%87%E8%BF%90%E8%90%A5%E6%A8%A1%E5%BC%8F%E5%A4%9A%E9%80%89.md](https://docs.toodali.com/?type=docs&path=2.0.10-%E8%AE%BE%E5%A4%87%E8%BF%90%E8%90%A5%E6%A8%A1%E5%BC%8F%E8%B0%83%E6%95%B4%2F01-PRD%2FPRD-%E8%AE%BE%E5%A4%87%E8%BF%90%E8%90%A5%E6%A8%A1%E5%BC%8F%E5%A4%9A%E9%80%89.md)

# 二、设计：

## SQL：

    CREATE TABLE `tdl_device_business_mode` (
      `id` bigint unsigned NOT NULL AUTO_INCREMENT COMMENT '自增主键',
      `sn_code` varchar(256) NOT NULL DEFAULT '' COMMENT '设备编码',
      `business_mode` varchar(64) NOT NULL DEFAULT '' COMMENT '业务模式(BusinessModeCode,DELIVERY:快递、RENTAL:用户租赁、TAKEOUT:外卖)',
      `price` decimal(12,2) DEFAULT NULL COMMENT '模式单价(单位：元，用户租赁、外卖模式必填)',
      `gmt_create` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
      `gmt_modified` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '修改时间',
      `creator_id` varchar(64)  NOT NULL DEFAULT '' COMMENT '创建人ID',
      `creator` varchar(64) NOT NULL DEFAULT '' COMMENT '创建人',
      `modifier_id` varchar(64)  NOT NULL DEFAULT '' COMMENT '修改人ID',
      `modifier` varchar(64) NOT NULL DEFAULT '' COMMENT '修改人',
      `version` int NOT NULL DEFAULT '1' COMMENT '版本号',
      `yn` char(1) NOT NULL DEFAULT 'Y' COMMENT '有效标记(Y:正常 N:删除)',
      PRIMARY KEY (`id`),
      UNIQUE KEY `uk_sn_code_business_mode` (`sn_code`,`business_mode`)
    ) COMMENT='设备模式配置表';

## 2.3 详细功能点：

接口定义：

[https://test-api.toodali.com/sys/doc.html#/home](https://test-api.toodali.com/sys/doc.html#/home)

任务清单： 

|  模块  |  任务(改:已有功能，外:外部依赖)  |  开发人员  |  工作量(h)  |  接口名称  |  备注  |
| --- | --- | --- | --- | --- | --- |
|  设备运营模式多选 PRD  |  PC-切换运营模式保存  |   |  2  |  原接口 /sys/admin/device/updateBusinessMode  |  1、入参修改为支持批量设置 2、校验必须 1～3 3、校验非快递模式必须填写价格 4、支持批量保存 或者 批量更新 5、修改日志记录  |
|   |  PC-运营模式lsit查询  |   |  2  |  新接口 /sys/admin/device/queryBusinessMode 原接口 sys/admin/device/device-list/pageList 新增：     /\*\* 运营模式列表 \*/     private List<DeviceBusinessModeResp> businessModeList;  |  ![image](https://docs-body.zto.com/res/8KPLqDKOGJwDE76e/img/96a764b3-d2df-47cf-bddc-353c1038b5c2.png?Expires=1786340149&OSSAccessKeyId=file-s3-gateway-ak&Signature=6xy9aZDhteYj6jVaPC6B4sJa1so%3D) ![image](https://docs-body.zto.com/res/8KPLqDKOGJwDE76e/img/e6328fa7-120b-4d8d-abc9-7c3328c6d1e3.png?Expires=1786340149&OSSAccessKeyId=file-s3-gateway-ak&Signature=Q%2B1HEHLqoZN39jGoNQaEx%2BW8YsM%3D)  |
|   |  C-切换运营模式保存  |   |  1  |  原接口 /sys/device/business-mode/update  |  ![image](https://docs-body.zto.com/res/8KPLqDKOGJwDE76e/img/f2667cd3-78c2-4586-8411-fe40f65a5448.png?Expires=1786340149&OSSAccessKeyId=file-s3-gateway-ak&Signature=IDTMC9NWKqOpOy05252a%2BJ6yzOQ%3D)  |
|   |  C-运营模式list查询  |   |  1  |  新接口 /sys/device/business-mode/queryBusinessMode  |   |
|   |  C-设备查询  |   |   |  新接口 /sys/device/queryDevice  |  入参：站点编号 出参：设备信息+设置运营模式配置信息  |
|   |  C-金额计算  |   |  1  |  原接口 /sys/api/rental/order/calculatePrice  |  校验 车必须已配置 （用户租赁） 模式， 且 价格不能为空并大于0  |
|   |  C-下单  |   |  1  |  原接口 /sys/api/rental/order/createV2  |  校验 车必须已配置 （用户租赁） 模式， 且 价格不能为空并大于0  |
|   |  C-附近5km小区查询  |   |  1  |  原接口 /sys/api/community/rental/queryNearby  |  计算车辆个数（仅计算用户租赁）模式  |
|   |  C-根据条件查询小区  |   |  1  |  原接口 /sys/api/community/rental/queryList  |  计算车辆个数（仅计算用户租赁）模式  |
|   |  B-装货  |  刘毅  $\color{#0089FF}{@刘毅(上海)}$   |   |  原接口 com.tuxi.toodali.v2.entry.controller.delivery.DeliveryController#load  |  校验 车必须已配置 （快递） 模式  |
|  C 端体验优化 PRD  |  C-查询最新进行中的一条订单  |   |  2  |  新接口 /sys/api/rental/order/getLatestOnOrder  |  1、入参：用户编号+小区编号 2、查询最新【更新时间】【待支付+进行中】的订单 3、查询设备信息 4、查询子波段终点站 5、返回展示订单+设备+终点信息，复用详情出参  |
|   |   |   |  12h  |  PC前端：4h  总计：12+4=16h  |   |