# AGENTS.md

Project-level instructions for coding agents working in this repository.

## Working Style

- Think before coding. State assumptions and ask when the requested behavior is ambiguous.
- Prefer the minimum code that solves the requested problem.
- Keep changes surgical. Touch only files that are needed for the current request.
- Match the repository's existing style and conventions as they emerge.
- Do not refactor, reformat, or clean up unrelated code without an explicit request.

## Verification

- Define a concrete success check before finishing a change.
- Run the narrowest useful verification for the change.
- For documentation-only changes, `git diff --check` is usually sufficient.
- If verification cannot be run, explain why in the final response.

## Git Workflow

- After completing and verifying requested code or documentation changes, commit the changes directly.
- Use a concise commit message that describes the requested change.
- Stage only files related to the current request.
- Do not include unrelated existing working-tree changes in the commit.
- If the user explicitly asks not to commit, follow that instruction for the current task.

## CHANGELOG 更新约定（强制）

- **每次**提交包含用户可见功能、行为变更、修复或可见的 UI/交互调整时，必须在**同一个 commit**里更新 `CHANGELOG.md`。
- 纯内部重构、纯文档调整、纯测试调整、纯注释/格式化：可以**不更新** CHANGELOG，但要在 commit message 里说明。
- 如果不确定是否用户可见，按"可见"处理。

### 版本号格式

- 新建条目格式：`## vX.Y.Z - YYYY-MM-DD`（`YYYY-MM-DD` 取 commit 当天日期，按本地时区）。
- 遵循 semver，相对上一个版本：
  - 修复（bug fix、行为纠偏）：`vX.Y.(Z+1)` patch
  - 新功能（用户能看到的新能力、新的 UI 入口）：`vX.(Y+1).0` minor
  - 破坏性变更（删除接口、改变既有行为）：`(X+1).0.0` major
- 如果一次 commit 包含多个级别，默认按**更高级别**升一次；不确定时按 minor 处理。

### 条目写法

- 用中文写，bullet list（`-` 开头），每条独立一行。
- 面向**用户视角**：说"做了什么变了 / 用户能做什么新事"，不要写技术实现细节。
- 一条对应一个变化点；如果一个 commit 包含多个独立变化点，**分开写多条**，不要合并。
- 措辞简洁，避免"实现了...机制"这种内部表达，改成"支持... / 增加... / 修复..."这种用户能感知到的表达。

### 写入位置

- 新条目接在 `CHANGELOG.md` 已有的最新版本条目**下面**（顶部），不要插到中间或底部。
- 不要改写历史版本的措辞，只新增。

## Product Direction

- This repository is intended to become a Node.js document hosting service.
- Keep the initial implementation focused on Git-backed document hosting, Markdown preview with Mermaid support, static HTML preview, and backend account/permission management.
- Avoid speculative features until the core service is working and verified.
