# AI Harness - 快速开始

本指南将帮助你在5分钟内开始使用AI Harness。

## 安装

```bash
cd ai-harness
npm install
```

## 第一个任务

### 1. 创建新任务

```bash
npm run harness:new -- --name "user-profile" --version "v0.1.0" --type "feature"
```

这会：
- 创建版本合约文件 `contracts/v0.1.0.yaml`
- 创建隔离的Git worktree `.worktrees/v0.1.0/`
- 创建特性分支 `feature/v0.1.0`

### 2. 编辑版本合约

打开 `contracts/v0.1.0.yaml` 并定义你的需求：

```yaml
version: v0.1.0
name: user-profile
description: 用户个人资料页面
type: feature

requirements:
  functional:
    user_stories:
      - story: 用户可以查看个人资料
        acceptance_criteria:
          - 显示用户名、邮箱、头像
          - 支持编辑功能
        priority: high

deliverables:
  - type: code
    path: src/pages/profile.ts
  - type: test
    path: tests/profile.test.ts

quality_gates:
  - name: test
    tool: jest
    command: npm test
    threshold: "coverage >= 80%"
    failOnError: true
```

### 3. 开发（在worktree中）

```bash
cd .worktrees/v0.1.0
# 在这里开发你的代码
```

### 4. 运行质量门禁

```bash
npm run harness:verify -- --version v0.1.0
```

这会：
- 运行所有质量门禁（lint、test、type-check等）
- 收集证据到 `artifacts/v0.1.0/evidence/`
- 生成证据报告

### 5. 推进状态

```bash
# 从 spec -> dev
npm run harness:advance -- --version v0.1.0 --to dev

# 从 dev -> test (会自动运行质量门禁)
npm run harness:advance -- --version v0.1.0 --to test

# 从 test -> review
npm run harness:advance -- --version v0.1.0 --to review

# 从 review -> deploy
npm run harness:advance -- --version v0.1.0 --to deploy

# 从 deploy -> done
npm run harness:advance -- --version v0.1.0 --to done
```

### 6. 查看状态

```bash
npm run harness:status -- --version v0.1.0
```

## 目录结构

执行上述操作后，你会看到：

```
your-project/
├── contracts/
│   └── v0.1.0.yaml           # 版本合约
├── .worktrees/
│   └── v0.1.0/               # 隔离的工作目录
└── artifacts/
    └── v0.1.0/
        ├── evidence/          # 证据文件
        │   ├── test-results.json
        │   ├── lint-report.json
        │   └── coverage-report.html
        └── evidence-report.json  # 汇总报告
```

## 状态流转

```
spec → design → dev → test → review → deploy → done
  ↓      ↓       ↓      ↓       ↓        ↓
  └──────────── blocked ──────────────────┘
```

## 最佳实践

### 1. 一个需求一个Worktree

不要在主分支上开发，使用Harness创建的worktree：

```bash
# ❌ 不好
git checkout -b feature/something
# 在主工作目录开发

# ✅ 好
npm run harness:new -- --name something
cd .worktrees/v0.1.0
# 在隔离环境开发
```

### 2. 先定义合约再开发

确保需求、交付物、质量标准都明确：

```yaml
requirements:
  functional:
    user_stories:
      - story: 清晰的用户故事
        acceptance_criteria:
          - 具体的验收标准
```

### 3. 频繁运行质量门禁

不要等到最后才检查：

```bash
# 开发过程中多次运行
npm run harness:verify -- --version v0.1.0
```

### 4. 保持证据完整

确保每次状态推进都有证据支撑：

```bash
# 查看证据报告
cat artifacts/v0.1.0/evidence-report.json
```

## 集成到现有项目

### 1. 安装依赖

```bash
npm install --save-dev ../ai-harness
```

### 2. 添加脚本

在你的 `package.json` 中：

```json
{
  "scripts": {
    "harness:new": "harness new",
    "harness:verify": "harness verify",
    "harness:advance": "harness advance",
    "harness:status": "harness status"
  }
}
```

### 3. 配置质量门禁

确保你的项目有以下脚本：

```json
{
  "scripts": {
    "lint": "eslint .",
    "test": "jest --coverage",
    "type-check": "tsc --noEmit"
  }
}
```

## 常见问题

### Q: 如何处理多个并行需求？

每个需求创建独立的worktree：

```bash
npm run harness:new -- --name feature-a --version v0.1.0
npm run harness:new -- --name feature-b --version v0.2.0
```

### Q: 如何清理完成的任务？

```bash
# 手动清理worktree
git worktree remove .worktrees/v0.1.0
git worktree prune
```

### Q: 质量门禁失败怎么办？

1. 查看证据报告找到原因
2. 修复问题
3. 重新运行验证
4. 不要跳过门禁（除非确实必要）

### Q: 如何自定义质量门禁？

编辑合约文件：

```yaml
quality_gates:
  - name: custom-check
    tool: my-tool
    command: npm run custom-check
    threshold: "custom-criteria"
    failOnError: true
```

## 下一步

- 了解 [合约Schema](../src/types/contract.ts)
- 查看 [示例合约](../contracts/example-v0.1.0.yaml)
- 阅读 [完整文档](../README.md)
