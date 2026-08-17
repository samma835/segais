# 梯控MQTT对接

**SN及ProductId生成**

SN 由 LUNA 系统直接导出，板卡出厂时烧写在硬件上，一板一码。板卡上需要在明显位置粘贴 SN 码标签。
ProductID 由 LUNA 系统提供，在服务通信时，作为关键参数。

**MQTT连接**

系统交互

```mermaid
sequenceDiagram
    actor U as Actor
    participant LUNA as LUNA 系统
    participant MQTT

    U->>LUNA: 1、请求修改密码接口
    LUNA->>U: 2、LUNA系统返回新密码
    U->>MQTT: 3、带着新密码链接MQTT
    MQTT->>LUNA: 4、请求LUNA系统校验用户链接
    LUNA->>MQTT: 5、返回校验结果
    MQTT->>U: 6、客户端正常链接上MQTT
```

**获取设备密钥 & 激活 (http)**

*   测试地址: https://api-fat.luna.toodali.com/luna-service/device/modifyRegisterInfo
    
    *   appKey：7K2L9S5P8R4T1X3G
        
    *   appSecret：Z9B7D2F5H1J6K4M8N
        

*   生产地址：地址、appkey和appSecret联系兔喜产品提供
    

**网关支持的签名规则：编码参数请使用utf-8编码**

**请求头**

|  键  |  说明  |  示例  |  备注  |
| --- | --- | --- | --- |
|  x-appKey  |  应用Key  |  7K2L9S5P8R4T1X3G  |   |
|  x-xf  |  数据签名  |  4uSJSUbjw2NmPXBrVGe2Nw==  |  参考数据签名生成规则计算  |

数据签名生成规则

**数据签名=base64(md5(body+appSecret))**

    //Java 参考代码
    package com.luna.common.util;
    
    import org.apache.commons.lang3.StringUtils;
    import org.jetbrains.annotations.Nullable;
    import org.springframework.util.DigestUtils;
    
    import java.nio.charset.StandardCharsets;
    import java.security.MessageDigest;
    import java.util.Base64;
    
    
    public class MD5Util {
    
        private static final String SALT_DEFAULT = "pjXXkb9ik";
    
    
        /**
         * body 与 appSecret 拼接后做 MD5，再经 Base64 编码（无换行）。
         */
        public static String digest(String body, String appSecret) throws Exception {
            byte[] input = (body + appSecret).getBytes(StandardCharsets.UTF_8);
            return Base64.getEncoder().encodeToString(encryptMD5(input));
        }
    
        /**
         * Base64 编码；请使用 {@link java.util.Base64}，勿使用 JDK 内部 API。
         */
        public static String encryptBASE64(byte[] md5) {
            return Base64.getEncoder().encodeToString(md5);
        }
    
        public static byte[] encryptMD5(byte[] data) throws Exception {
            MessageDigest md5 = MessageDigest.getInstance("MD5");
            md5.update(data);
            return md5.digest();
        }
    }

**请求参数**

|  参数  |  说明  |  示例  |  备注  |
| --- | --- | --- | --- |
|  deviceId  |  设备Id（snCode）  |  SN-1F12E10E92925C  |   |
|  oldPassword  |  当前使用的密码  |  12345  |   |

    {
        "deviceId": "DEV20260324001",
        "oldPassword": "12345"
    }

**响应**

|  字段  |  说明  |  类型  |  备注  |
| --- | --- | --- | --- |
|  messageKey  |  消息体AES对称加密密钥  |  String  |   |
|  password  |  新密码  |  String  |   |
|  deviceId  |  设备编码SN码  |  String  |   |

    {
        "status": true, // true:请求成功，false:请求失败
        "message": "操作成功", // 对接口返回状态码的解释
        "statusCode": "SYS000", // 成功:SYS000; 失败:根据不同失败场景自定义
        "result": {
            "deviceId": "DEV20260324001",
            "password": "a2785b4d99094b41acc3d8b7e3568805",
            "messageKey": "599a78ea9f2a4484"
        },
    }

**请求curl示例**

    curl --location --request POST 'https://api-fat.luna.toodali.com/luna-service/device/modifyRegisterInfo' \
    --header 'Content-Type: application/json' \
    --header 'x-datadigest: 4uSJSUbjw2NmPXBrVGe2Nw==' \
    --header 'x-appKey: 7K2L9S5P8R4T1X3G' \
    --header 'Cookie: acw_tc=0a2d516917744074262181994e4baf69eedc04b12cb5155c47291e357788ce' \
    --data-raw '{
        "deviceId": "DEV20260324001",
        "oldPassword": "12345"
    }'

**MQTT连接**

**MQTT连接初始化**

    public void connect() {
            String userName = "SN-1F12E10E92925C"; // 设备SN
            String rawPwd = "b1dd737e7c3941efa26a7d46d2021107"; // modifyRegisterInfo 接口返回的password
            String serverURI = "tcp://mqtt-fat.luna.toodali.com"; // mqtt服务器地址
            //clientId
            String clientId = userName + "|signmethod=hmacsha1|timestamp="
                    + System.currentTimeMillis();
            //加密后的密码
            String password = SHA1Util.hmacSHA1Sign(rawPwd, clientId);
            MqttConnectOptions mqttConnectOptions = new MqttConnectOptions();
            //是否清除缓存
            mqttConnectOptions.setCleanSession(true);
            //是否重连
            mqttConnectOptions.setAutomaticReconnect(true);
            //设置心跳,30s
            mqttConnectOptions.setKeepAliveInterval(30);
            //登录的名字
            mqttConnectOptions.setUserName(userName);
            //登录的密码
            mqttConnectOptions.setPassword(password.trim().toCharArray());
            //超时时间
            mqttConnectOptions.setConnectionTimeout(120);
    
            MqttClient client = null;
      
            try {
                client = new MqttClient( serverURI, clientId, new MemoryPersistence());
                // 回调
                client.setCallback(new MqttCallback() {
                    @Override
                    public void connectionLost(Throwable cause) {
                        System.out.println("连接断开，尝试重连到集群其他节点...");
                    }
    
                    @Override
                    public void messageArrived(String topic, MqttMessage message) {
                        System.out.println("收到消息："+topic +"-"+new String(message.getPayload()));
                    }
    
                    @Override
                    public void deliveryComplete(IMqttDeliveryToken token) {
                    }
                });
                client.connect(mqttConnectOptions);
                
                // 需要订阅的topic
                client.subscribe("test/topic1",0);
            } catch (MqttException e) {
                throw new RuntimeException(e);
            }
    }

部分加密代码参考

    import javax.crypto.Mac;
    import javax.crypto.spec.SecretKeySpec;
    import java.nio.charset.StandardCharsets;
    import java.security.GeneralSecurityException;
    import java.util.Base64;
    
    public class SHA1Util {
        /**
         * HMAC-SHA1 后对结果做标准 Base64（无换行）。
         *
         * @param accessSecret 密钥，不可为 null
         * @param stringToSign 待签名字符串，不可为 null
         * @return Base64 编码的签名
         * @throws IllegalArgumentException 参数为 null 时
         * @throws IllegalStateException    算法不可用或计算失败时（不再吞异常返回 null）
         */
        public static String hmacSHA1Sign(String accessSecret, String stringToSign) {
            if (accessSecret == null || stringToSign == null) {
                throw new IllegalArgumentException("accessSecret 与 stringToSign 不能为空");
            }
            try {
                Mac mac = Mac.getInstance("HmacSHA1");
                mac.init(new SecretKeySpec(accessSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA1"));
                byte[] signData = mac.doFinal(stringToSign.getBytes(StandardCharsets.UTF_8));
                return Base64.getEncoder().encodeToString(signData);
            } catch (GeneralSecurityException e) {
                throw new IllegalStateException("HMAC-SHA1 计算失败", e);
            }
        }
    }

**MQTT指令协议**

MQTT主题

MQTT主题目前有4个，设计到的参数productId和sn需事先获取

|  主题  |  说明  |  备注  |
| --- | --- | --- |
|  iot/${productId}/${sn}/adviceDevice  |  指令消息：此消息由MQTT服务端下发，客户端接收指令后执行约定的动作  |  一般用于服务端向设备端发送指令，完成约定动作  |
|  iot/${productId}/adviceDevice/reply  |  指令回复：此消息由客户端在收到adviceDevice消息并执行约定动作后回复，动作执行成功或失败都需回复  |  用于回复动作完成情况  |
|  iot/${productId}/report  |  上报消息：此消息由客户端主动上报消息  |  一般用来上报设备运行状态信息  |
|  iot/${productId}/${sn}/report/reply  |  上报回复：此消息由服务端在收到客户端上报消息后，执行回复  |  一般用于接收比较重要的设备消息时，需要服务端确认接收，否则重发之类的逻辑。如 重要任务节点状态变化上报。  |

MQTT消息字段

MQTT消息格式

指令消息

由服务端下发

消息主题： iot/${productId}/${sn}/adviceDevice，productId为设备产品Id，初次对接时需对接双方约定，sn为设备sn码

    {
     "messageId": "1468104563071623168",//（全局唯一）
     "deviceId": "SN-1F12E10E92925C",
     "actionCode":"消息类型编码",
     "payload": "", // body字段为字符串类型，可解析为json格式
     "status": true,
     "statusCode":"SYS000",
     "message":"对接口返回状态码的解释",
     "timestamp": 1638858379056
    }

指令回复

由客户端收到服务端下发指令后回复

消息主题：iot/${productId}/adviceDevice/reply

    {
     "messageId": "1468104563071623168", //（与指令的messageId保持一致）
     "deviceId": "SN-1F12E10E92925C",
     "payload": "", // body字段为字符串类型，可解析为json格式
     "status": true,
     "statusCode":"SYS000",
     "message":"对接口返回状态码的解释",
     "timestamp": 1638858379056
    }

上报消息

由客户端主动上报

消息主题：iot/${productId}/report

    {
     "messageId": "1468104563071623168"//（随机生成，不要重复）
     "deviceId": "SN-1F12E10E92925C",
     "actionCode":"100001",
     "payload": "",// json字符串
     "timestamp": 1638858379056
    }

上报回复

由服务端响应上报消息

消息主题：iot/${productId}/${sn}/report/reply

    {
     "messageId": "1468104563071623168"//（与主动上报的消息ID一致）
     "deviceId": "SN-1F12E10E92925C",
     "status": true, // true 代表已经收到上报信息且没有问题 false:代表收到消息了但是消息内容有问题(比如字段确实等),会有对应的statusCode
     "statusCode":"SYS000",
     "message":"已收到/内容不完整等",// 状态编码回复说明
     "timestamp": 1638858379056
    }

MQTT指令

指令分3类

指令消息

|  **名称**  |  **指令类型** **(**actionCode**)**  |  **负载** **(**payload**)**  |  **指令回复负载**  |  **备注**  |
| --- | --- | --- | --- | --- |
|  梯控  |  1001  |  { "elvatorCode": "", // 电梯号 "command": "", // 指令（上/下/开/关/楼层） "floor": "" // 楼层 }  |  {}  |   |
|  设备启用  |  1002  |  {}  |  {}  |   |
|  设备禁用  |  1003  |  {}  |  {}  |   |
|  立即上报运行信息  |  1004  |  {}  |  {}  |  触发主动上报 指令：2004 主动上报的messageId 与下行通知时候保持一致  |
|  立即获取设备信息  |  1005  |  {}  |  {}  |  触发主动上报 指令：2005 主动上报的messageId 与下行通知时候保持一致  |
|  设备重启  |  1006  |  {}  |  {}  |   |
|  恢复出厂设置  |  1007  |  {}  |  {}  |   |
|  固件升级  |  1008  |  { "version":"v4.12.0", "packageUrl":"https://a.app.qq.com/dom/micro/sss.bin" }  |  {}  |  version:版本号 packageUrl：固件地址 设备收到升级指令，如果当前设备之前升级过，现状已经是目标版本的话，需要返回给我们升级成功。  |
|  透传消息  |  1009  |  { "to": "", // 接收方（lora/serial） "payload":"", // 指令内容 "needReply": "1" // 是否需要等待目标回复 }  |  { payload: "" // 如果需要回复，则将目标返回消息进行回传 }  |  梯控只负责对指令进行透传，根据needReply字段确认是否等待目标回复，如需回复，直接将回复消息放入payload进行返回，无需回复，则直接回复空payload to: lora/serial  |

上报消息

|  **名称**  |  **指令类型** **(**actionCode**)**  |  **data**  |  **回复**  |  **备注**  |
| --- | --- | --- | --- | --- |
|  指令操作日志上报  |  2001  |  \[ { "payload":"", // 指令内容 "from": "", // serial/lora "to": "", // serial/lora "status": true, // 执行状态(true: 成功，false: 失败) "statusCode": "200", // 错误码  "message": "", // 错误描述 "time":1773987108962, // 时间戳 } \]  |  无  |  用于跟踪梯控执行指令日志 执行指令时上报，若网络原因，可以待网络恢复时批量上传  |
|  运行信息上报  |  2004  |  { "sn": "id010", // 设备编号 "elvatorCode": "", // 当前所在电梯 "floor"": "", 当前所在楼层 "lng": 116.236, // 经度 "lat": 39.546,  // 纬度 "power": 80, // 电量 "time":1773987108962, // 时间戳 }  |  无  |  用于实时了解设备位置及运行状态 设备开机后主动上报一次，后续间隔N秒上报一次,N:协商 最好可配置  |
|   设备信息上报  |  2005  |  { "messageId":"", "sn": "id010", // SN编号 "model":"", "imei":"", "firmVersion":"", "osVersion":"", "memory":"", "storage":"", "imsi":"", "signalStrength": "",  "simNo":"", "mobileNet":"", "mobileOperator":"", "deviceStatue":"", "aliveDuration":"",  "extField1":"", "extField2":"", "extField3":"", "extField4":"", "extField5":"", }  |  无  |  用于初步问题排查 messageId：下发的消息id // 设备相关参数 sn: SN编号 model:型号 deviceStatue:设备状态，0代表禁用，1代表启用 aliveDuration：开机时长, 距离上次开机的秒数  // LoRa相关参数 baudRate: 波特率 频段等 // 固件相关参数 firmVersion:固件版本 storage:存储 // 网络相关参数 imei:IMEI imsi:IMSI signalStrength: 信号强度, 单位 dBm simNo:SIM卡序列号 networkMode: 移动网络（WIFI/3G/4G/5G） networkOperator: 运营商(移动/电信/联通) extField:扩展字段 默认开机和开机后每24小时上报一次  |