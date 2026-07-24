# 概要设计 · 2.0.8 小程序定位 & 优化

| 项目 | 内容 |
|------|------|
| **文档版本** | v0.1.1 |
| **最后更新** | 2026-07-24 |
| **作者** | （待补充） |
| **状态** | 草稿 |
| **关联文档** | [PRD-选择小区定位.md](../01-PRD/PRD-选择小区定位.md)；[PRD-增加小区配置&其他优化.md](../01-PRD/PRD-增加小区配置&其他优化.md) |

---

## 目录

- [2. 功能设计](#2-功能设计)
  - [2.1 增加小区维度配置](#21-增加小区维度配置--刘毅)
  - [2.2 设备物料：快捷下单二维码](#22-设备物料快捷下单二维码--刘毅)
  - [2.3 设备运营模式与价格](#23-增加支持设置设备运营模式和价格--王璐--马山虎)
  - [2.5 C 端即将离开通知调整](#25-c-端即将离开通知调整--刘毅)
- [3. 技术优化](#3-技术优化)
  - [3.1 小程序分包](#31-小程序分包--马山虎)
  - [3.2 管理后台 token 过期优化](#32-管理后台-token-过期优化--刘毅)
  - [3.3 B 端送达判断调整](#33-b-端判断送达不再以照片为准--刘毅)
  - [3.5 新建账号密码格式提示](#35-后台新建账号密码格式提示--刘毅)
  - [3.6 PC 扣款页面报错](#36-pc-扣款页面报错--王璐)
  - [3.7 波次完结待确认订单](#37-波次完结还有待确认订单的问题--刘毅)
- [修订记录](#修订记录)

---

## 2. 功能设计

### 2.1 增加小区维度配置 · @刘毅

（待补充）

---

### 2.2 设备物料：快捷下单二维码 · @刘毅

（待补充）

---

### 2.3 增加支持设置设备运营模式和价格 · @王璐 · @马山虎

**小程序改动点**

| 改动项 | 接口 | 字段 | 说明 |
|--------|------|------|------|
| 无人车管理增加当前价格展示 | （待补充） | （待补充） | |
| 修改当前价格 | （待补充） | （待补充） | |
| 去掉首页统一价格展示，改为按车获取并展示价格 | （待补充） | （待补充） | |

---

### 2.5 C 端即将离开通知调整 · @刘毅

（待补充）

---

## 3. 技术优化

### 3.1 小程序分包 · @马山虎

#### 3.1.1 分包总览

```text
主包 (pages)
├── 启动 / 登录 (login)
└── C 端用车（entry）

分包
├── operator-business  → pages/business   B 端用车
├── cabinet            → pages/cabinet    营销柜
└── operator-tdl       → pages/tdl        无人车、账户、佣金管理
```

```mermaid
flowchart TB
  subgraph main [主包 pages]
    launch[启动 / 登录]
    entry[C 端用车 entry · TabBar]
  end

  subgraph packs [分包]
    biz[operator-business<br/>pages/business<br/>B 端用车]
    tdl[operator-tdl<br/>pages/tdl<br/>无人车 / 账户 / 佣金]
    cab[cabinet<br/>pages/cabinet<br/>营销柜]
  end

  main --> packs
```

#### 3.1.2 主包（pages）

**定位**：启动页 + 登录 + C 端共享运力核心路径（含 TabBar）

| 路径 | 说明 |
|------|------|
| `pages/launch` | 启动页 |
| `pages/entry/home/index` | 首页（Tab） |
| `pages/entry/order/index` | 订单（Tab） |
| `pages/entry/my/my` | 我的（Tab） |
| `pages/entry/lease/index` | 下单租车 |
| `pages/entry/lease-detail/index` | 订单详情 |
| `pages/login/login` | 登录 |
| `pages/login/welcome-bind` | 绑定 |
| `pages/login/kdcs-agreement` | 隐私协议 |

#### 3.1.3 分包一：`operator-business`（B 端运营）

| 配置项 | 值 |
|--------|-----|
| **root** | `pages/business` |
| **name** | `operator-business` |

| 路径 | 说明 |
|------|------|
| `home/index` | B 端首页 |
| `order/index` | B 端订单 |
| `my/my` | B 端我的 |
| `order-detail/index` | 订单详情 |
| `grid-change/index` | 更换格口 |
| `order-confirm/index` | 包裹投递 |
| `grid-order/index` | 包裹列表 |

#### 3.1.4 分包二：`operator-tdl`（无人车 / 财务）

| 配置项 | 值 |
|--------|-----|
| **root** | `pages/tdl` |
| **name** | `operator-tdl` |

| 路径 | 说明 |
|------|------|
| `robot-list/index` | 无人车管理 |
| `bind/index` | 绑定无人车 |
| `bind-shop/index` | 绑定兔喜门店 |
| `remain/index` | 账户余额 |
| `remain/recharge-list/index` | 充值记录 |
| `remain/deduct-list/index` | 扣款记录 |
| `brokerage/index` | 佣金余额 |
| `brokerage/withdraw-cash/index` | 提现记录 |

#### 3.1.5 分包三：`cabinet`（柜机商城）

| 配置项 | 值 |
|--------|-----|
| **root** | `pages/cabinet` |
| **name** | `cabinet` |

| 路径 | 说明 |
|------|------|
| `goods/detail` | 商品详情 |
| `payment/result` | 支付结果 |
| `order/index` | 我的订单 |
| `order/detail` | 订单详情 |

#### 3.1.6 预下载规则（`preloadRule`）

| 触发页面 | 网络 | 预下载分包 | 意图 |
|----------|------|------------|------|
| `pages/entry/my/my`（C 端我的） | `all` | `pages/business` | C 端「我的」可能进 B 端，提前拉运营包 |
| `pages/business/home/index` | `wifi` | `pages/tdl` | B 端首页可能进无人车 / 账户 |
| `pages/business/my/my` | `wifi` | `pages/tdl` + `pages/cabinet` | B 端「我的」可能进财务 / 柜机 |

---

### 3.2 管理后台 token 过期优化 · @刘毅

（待补充）

---

### 3.3 B 端判断送达不再以照片为准 · @刘毅

现有明确的到达字段，不再通过照片判断送达。

（待补充设计细节）

---

### 3.5 后台新建账号密码格式提示 · @刘毅

**问题**：新建账号时，输入密码格式不对，不提示密码格式问题，直接报登录失效并退出登录态。

（待补充）

---

### 3.6 PC 扣款页面报错 · @王璐

（待补充）

---

### 3.7 波次完结还有待确认订单的问题 · @刘毅

（待补充）

---

## 修订记录

| 版本 | 日期 | 作者 | 说明 |
|------|------|------|------|
| v0.1.1 | 2026-07-24 | | 美化 Markdown 结构：目录、表格化分包说明、去掉重复段落与乱码 |
| v0.1.0 | 2026-07-24 | | 创建文档骨架，待逐步补充 |
