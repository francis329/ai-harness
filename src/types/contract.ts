import { z } from 'zod';

/**
 * 版本合约 Schema
 * 
 * 定义了一个完整的开发任务所需的所有信息：
 * - 需求（功能性、非功能性）
 * - 交付物清单
 * - 质量门禁
 * - 证据要求
 */

// 用户故事
export const UserStorySchema = z.object({
  story: z.string().describe('用户故事描述'),
  acceptance_criteria: z.array(z.string()).describe('验收标准列表'),
  priority: z.enum(['high', 'medium', 'low']).default('medium')
});

// 功能性需求
export const FunctionalRequirementsSchema = z.object({
  user_stories: z.array(UserStorySchema),
  business_rules: z.array(z.string()).optional().describe('业务规则')
});

// 非功能性需求
export const NonFunctionalRequirementsSchema = z.object({
  performance: z.array(z.string()).optional().describe('性能要求'),
  security: z.array(z.string()).optional().describe('安全要求'),
  scalability: z.array(z.string()).optional().describe('可扩展性要求'),
  maintainability: z.array(z.string()).optional().describe('可维护性要求')
});

// 交付物
export const DeliverableSchema = z.object({
  type: z.enum(['code', 'test', 'docs', 'config', 'migration']),
  path: z.string().describe('文件路径'),
  description: z.string().optional()
});

// 质量门禁
export const QualityGateSchema = z.object({
  name: z.string(),
  tool: z.string(),
  command: z.string().optional(),
  threshold: z.string().describe('阈值条件，如 "coverage >= 80%"'),
  failOnError: z.boolean().default(true)
});

// 证据类型
export const EvidenceTypeSchema = z.enum([
  'test-results',
  'coverage-report',
  'lint-report',
  'type-check',
  'security-scan',
  'performance-metrics',
  'manual-acceptance',
  'deployment-log'
]);

// 状态类型
export const StatusSchema = z.enum([
  'spec',      // 需求规格
  'design',    // 设计方案
  'dev',       // 开发中
  'test',      // 测试中
  'review',    // 评审中
  'deploy',    // 部署中
  'done',      // 完成
  'blocked'    // 阻塞
]);

// 版本合约
export const VersionContractSchema = z.object({
  // 元信息
  version: z.string().describe('版本号，如 v0.1.0'),
  name: z.string().describe('需求名称'),
  description: z.string().describe('需求描述'),
  type: z.enum(['feature', 'bugfix', 'refactor', 'docs', 'chore']),
  
  // 需求
  requirements: z.object({
    functional: FunctionalRequirementsSchema.optional(),
    non_functional: NonFunctionalRequirementsSchema.optional()
  }),
  
  // 交付物
  deliverables: z.array(DeliverableSchema),
  
  // 质量门禁
  quality_gates: z.array(QualityGateSchema),
  
  // 执行边界
  execution: z.object({
    allowed_paths: z.array(z.string()).describe('允许修改的路径'),
    forbidden_paths: z.array(z.string()).optional().describe('禁止修改的路径'),
    max_file_size: z.number().default(10000).describe('单文件最大行数'),
    require_approval: z.array(z.string()).optional().describe('需要人工确认的操作')
  }).optional(),
  
  // 状态
  status: StatusSchema.default('spec'),
  
  // 证据要求
  evidence_requirements: z.array(EvidenceTypeSchema).optional(),
  
  // 元数据
  metadata: z.object({
    created_at: z.string().optional(),
    updated_at: z.string().optional(),
    created_by: z.enum(['human', 'agent']).optional(),
    worktree_path: z.string().nullish().describe('worktree 路径'),
    branch_name: z.string().nullish().describe('分支名')
  }).optional()
});

export type VersionContract = z.infer<typeof VersionContractSchema>;
export type UserStory = z.infer<typeof UserStorySchema>;
export type Deliverable = z.infer<typeof DeliverableSchema>;
export type QualityGate = z.infer<typeof QualityGateSchema>;
export type Status = z.infer<typeof StatusSchema>;
export type EvidenceType = z.infer<typeof EvidenceTypeSchema>;
