1. 域名解析
- CNAME
- alb-wljr3325uodrt4f0mh.cn-hangzhou.alb.aliyuncsslb.com (fat)
2. 生成上传证书
- acme.sh --issue --dns dns_ali -d 'car.toodali.com' --keylength ec-256
- vi upload_cert.sh
- sh upload_cert.sh
3. alb 配置
- 添加监听证书
- 添加服务器组
- 添加转发规则