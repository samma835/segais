# 示例 PRD

这是 `docs/` 目录下的 Markdown 示例，支持多级目录、表格、代码块和 Mermaid 图。

## 功能范围

| 模块 | 说明 |
| --- | --- |
| docs | 预览 Markdown 文档 |
| html | 预览静态 HTML 页面 |

## Mermaid 流程图

```mermaid
flowchart LR
  A[读取目录树] --> B{选择文件}
  B -->|Markdown| C[渲染 Markdown]
  B -->|HTML| D[iframe 预览]
  C --> E[右侧展示]
  D --> E
```

## 备注

后续可以在这个基础上接入 Git 同步、账号体系和权限控制。
