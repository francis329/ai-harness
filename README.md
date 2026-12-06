# AI Development Harness

一个可复用的AI辅助开发框架，支持AI Agent自主循环迭代开发，人类仅在关键节点评审。

## 核心理念

基于**Delivery Harness**设计哲学，通过四个核心组件确保AI开发的可控性：

1. **Version Contract（版本合约）** - 锁定需求、交付物和质量标准
2. **Execution Boundary（执行边界）** - 限制AI的修改范围和权限
3. **Evidence Gate（证据门禁）** - 每个状态跃迁必须有证据支撑
4. **Repair Loop（修复循环）** - 从失败中学习，持续优化规则库

## 快速开始

```bash
# 初始化Harness
npm install

# 创建新需求
npm run harness:new -- --name "feature-name" --type "feature"

# 启动AI开发循环
npm run harness:dev -- --contract "contracts/v0.1.0.yaml"

# 运行质量门禁
npm run harness:verify

# 生成验收报告
npm run harness:report
```

## 架构设计

```
┌─ Orchestration Layer (任务调度 + 合约管理 + 人类评审)
├─ Execution Layer (多Agent协作 + 环境隔离 + Repair Loop)
└─ Verification Layer (自动测试 + 证据收集 + 质量门禁)
```

## 目录结构

```
ai-harness/
├── core/                  # 核心框架
│   ├── orchestrator/      # 任务编排器
│   ├── agents/            # AI Agent定义
│   ├── environment/       # 环境管理（Worktree/Docker）
│   └── protocol/          # Agent通信协议
├── verification/          # 验证层
│   ├── quality-gates/     # 质量门禁规则
│   ├── evidence/          # 证据收集器
│   └── repair/            # 修复循环引擎
├── contracts/             # 版本合约模板
│   └── schemas/           # 合约JSON Schema
├── config/                # 配置文件
├── artifacts/             # 运行时产物（测试报告、日志等）
├── tools/                 # 工具链集成
└── examples/              # 示例项目
```

## 工作流程

### 1. 定义需求合约

```yaml
# contracts/feature-001.yaml
version: "v0.1.0"
requirements:
  functional:
    - story: "用户可以查看聚合的内容列表"
      acceptance_criteria:
        - "显示标题、来源、时间"
        - "支持分页加载"
  non_functional:
    - "响应时间 < 200ms"
    - "测试覆盖率 > 80%"
deliverables:
  - type: "api"
    path: "src/api/content.ts"
  - type: "test"
    path: "tests/api/content.test.ts"
  - type: "docs"
    path: "docs/api/content.md"
quality_gates:
  - name: "lint"
    tool: "eslint"
    threshold: "error"
  - name: "test"
    tool: "jest"
    threshold: "coverage >= 80%"
  - name: "type-check"
    tool: "typescript"
    threshold: "no-errors"
```

### 2. AI Agent自主开发

```bash
# Harness会自动：
# 1. 创建隔离的worktree
# 2. 分析需求生成设计方案
# 3. 实现代码和测试
# 4. 运行质量门禁
# 5. 收集证据
# 6. 提交评审请求
```

### 3. 人工评审节点

系统会在以下节点暂停，等待人工确认：

- 需求理解偏差检测
- 架构设计决策
- 执行边界冲突（需要修改不在允许范围内的文件）
- 质量门禁失败（超过重试阈值）
- 最终验收

### 4. 生成证据报告

```
artifacts/
└── v0.1.0/
    ├── evidence/
    │   ├── test-results.json
    │   ├── coverage-report.html
    │   ├── lint-report.json
    │   └── type-check.log
    ├── acceptance/
    │   ├── checklist.md
    │   └── screenshots/
    └── repairs/
        └── repair-001.yaml
```

## 核心特性

### 版本合约系统

- **需求形式化**：用YAML描述用户故事、验收标准、技术约束
- **交付物清单**：明确列出需要产出的代码、文档、测试
- **质量标准**：定义可自动检查的质量门禁

### 执行边界控制

- **Git Worktree隔离**：每个需求独立工作树
- **文件修改白名单**：限制AI只能修改允许的文件
- **权限检查**：敏感操作（部署、删除、外部调用）需要人工确认

### 证据门禁

- **状态机**：`spec → design → dev → test → review → deploy`
- **证据要求**：每个状态必须有对应的证据才能跃迁
- **自动化验证**：Lint、Test、Type Check、Security Scan

### 修复循环

- **失败分析**：自动提取失败原因和上下文
- **知识库检索**：查找历史相似问题的解决方案
- **规则演进**：成功修复后自动更新规则库
- **回归测试**：确保修复不会引入新问题

## 配置文件

### `harness.config.ts`

```typescript
export default {
  // Agent配置
  agents: {
    planner: { model: "gpt-4o", temperature: 0.3 },
    developer: { model: "claude-opus-5", temperature: 0.2 },
    reviewer: { model: "gpt-4o", temperature: 0.1 }
  },
  
  // 执行边界
  execution: {
    allowedPaths: ["src/**", "tests/**"],
    forbiddenPaths: [".env", "*.key", "secrets/**"],
    maxFileSize: 10000, // lines
    requireApproval: ["deploy", "delete", "external-call"]
  },
  
  // 质量门禁
  qualityGates: [
    { name: "lint", command: "npm run lint", failOnError: true },
    { name: "test", command: "npm test", coverage: 80 },
    { name: "type-check", command: "npm run type-check", failOnError: true }
  ],
  
  // 修复循环
  repairLoop: {
    maxRetries: 3,
    learningRate: 0.1,
    knowledgeBasePath: "artifacts/knowledge-base"
  }
};
```

## 集成到现有项目

1. 安装Harness依赖
2. 创建`harness.config.ts`配置文件
3. 定义第一个版本合约
4. 运行`npm run harness:init`初始化环境
5. 开始AI辅助开发

## 最佳实践

### 需求合约编写

- 用验收标准代替模糊描述
- 明确技术约束和性能要求
- 列出交付物清单和质量标准

### Agent协作

- 规划Agent负责架构设计
- 开发Agent负责实现和测试
- 评审Agent负责代码审查和优化

### 证据收集

- 自动化可以验证的（测试、Lint、类型检查）
- 人工确认需要判断的（UX、业务逻辑、架构权衡）

### 修复循环

- 限制最大重试次数
- 记录每次失败的上下文
- 成功修复后更新规则库

## 项目状态

- [x] 架构设计
- [ ] 核心框架实现
- [ ] 质量门禁集成
- [ ] 证据收集器
- [ ] 修复循环引擎
- [ ] Web Dashboard
- [ ] 文档和示例

## 参考资料

- [得物技术：用 Harness 构建可控 AI 交付](https://mp.weixin.qq.com/s/...)
- [AutoGPT - 多Agent协作框架](https://github.com/Significant-Gravitas/AutoGPT)
- [MetaGPT - SOP驱动的AI软件公司](https://github.com/geekan/MetaGPT)
- [OpenHands - 自托管Agent控制中心](https://github.com/All-Hands-AI/OpenHands)

## License

MIT
