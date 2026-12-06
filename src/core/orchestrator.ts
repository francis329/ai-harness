import { ContractManager } from './contract-manager.js';
import { EnvironmentManager } from './environment-manager.js';
import { EvidenceCollector } from '../verification/evidence-collector.js';
import type { VersionContract, Status } from '../types/contract.js';
import { join, isAbsolute } from 'path';

/**
 * 任务编排器
 * 
 * 职责：
 * - 协调合约管理、环境隔离、证据收集
 * - 控制开发流程的状态跃迁
 * - 在关键节点暂停等待人工确认
 */
export class Orchestrator {
  private contractManager: ContractManager;
  private environmentManager: EnvironmentManager;
  private evidenceCollector: EvidenceCollector;
  private projectRoot: string;

  constructor(
    contractsDir: string,
    projectRoot: string,
    artifactsDir: string
  ) {
    this.projectRoot = projectRoot;
    this.contractManager = new ContractManager(contractsDir);
    this.environmentManager = new EnvironmentManager(projectRoot);
    this.evidenceCollector = new EvidenceCollector(artifactsDir, projectRoot);
  }

  /**
   * 启动新任务
   */
  async startTask(contract: VersionContract): Promise<{
    contractPath: string;
    worktreePath: string;
  }> {
    console.log(`🚀 Starting task: ${contract.name} (${contract.version})`);

    // 1. 验证合约
    const validation = this.contractManager.validate(contract);
    if (!validation.valid) {
      throw new Error(`Invalid contract: ${validation.errors.join(', ')}`);
    }

    // 2. 创建版本合约
    const contractPath = await this.contractManager.create(contract);
    console.log(`✅ Contract created: ${contractPath}`);

    // 3. 创建隔离的 Worktree
    const worktreePath = await this.environmentManager.createWorktree(
      contract.version
    );

    // 4. 更新合约元数据
    await this.contractManager.update(contract.version, {
      metadata: {
        ...contract.metadata,
        worktree_path: worktreePath,
        branch_name: `feature/${contract.version}`
      }
    });

    console.log(`✅ Task environment ready`);
    console.log(`   Contract: ${contractPath}`);
    console.log(`   Worktree: ${worktreePath}`);

    return { contractPath, worktreePath };
  }

  /**
   * 推进任务到下一个状态
   */
  async advanceStatus(
    version: string,
    targetStatus: Status,
    skipGate: boolean = false
  ): Promise<{ success: boolean; message: string }> {
    const contract = await this.contractManager.read(version);
    const currentStatus = contract.status;

    console.log(`📊 Advancing ${version} from ${currentStatus} to ${targetStatus}`);

    // 验证状态转换是否合法
    if (!this.isValidTransition(currentStatus, targetStatus)) {
      return {
        success: false,
        message: `Invalid status transition: ${currentStatus} -> ${targetStatus}`
      };
    }

    // 检查是否需要运行质量门禁
    if (!skipGate && this.requiresGate(targetStatus)) {
      const gateResult = await this.runQualityGates(version);
      if (!gateResult.success) {
        return {
          success: false,
          message: `Quality gate failed: ${gateResult.message}`
        };
      }
    }

    // 更新状态
    await this.contractManager.update(version, { status: targetStatus });

    return {
      success: true,
      message: `Status advanced to ${targetStatus}`
    };
  }

  /**
   * 运行质量门禁
   */
  async runQualityGates(version: string): Promise<{
    success: boolean;
    message: string;
  }> {
    const contract = await this.contractManager.read(version);
    // 优先使用 worktree；未创建 worktree 时回落到项目根目录，使门禁可在原地运行
    const worktreePath = contract.metadata?.worktree_path;
    const workDir = worktreePath
      ? (isAbsolute(worktreePath) ? worktreePath : join(this.projectRoot, worktreePath))
      : this.projectRoot;
    this.evidenceCollector.setProjectRoot(workDir);

    console.log(`🔍 Running quality gates for ${version} in ${workDir}...`);

    const evidences = await this.evidenceCollector.collectAll(
      version,
      contract.quality_gates
    );

    const passed = evidences.every(e => e.passed);
    const failedGates = evidences
      .filter(e => !e.passed)
      .map(e => e.type)
      .join(', ');

    if (passed) {
      console.log(`✅ All quality gates passed`);
      return { success: true, message: 'All quality gates passed' };
    } else {
      console.log(`❌ Quality gates failed: ${failedGates}`);
      return {
        success: false,
        message: `Failed gates: ${failedGates}`
      };
    }
  }

  /**
   * 验证状态转换是否合法
   */
  private isValidTransition(from: Status, to: Status): boolean {
    const validTransitions: Record<Status, Status[]> = {
      spec: ['design', 'blocked'],
      design: ['dev', 'spec', 'blocked'],
      dev: ['test', 'design', 'blocked'],
      test: ['review', 'dev', 'blocked'],
      review: ['deploy', 'dev', 'blocked'],
      deploy: ['done', 'blocked'],
      done: [],
      blocked: ['spec', 'design', 'dev', 'test', 'review']
    };

    return validTransitions[from]?.includes(to) || false;
  }

  /**
   * 判断状态转换是否需要质量门禁
   */
  private requiresGate(status: Status): boolean {
    return ['test', 'review', 'deploy'].includes(status);
  }

  /**
   * 获取任务状态
   */
  async getTaskStatus(version: string): Promise<{
    contract: VersionContract;
    worktreeStatus: any;
    lastEvidence: any;
  }> {
    const contract = await this.contractManager.read(version);
    const worktreePath = contract.metadata?.worktree_path;

    let worktreeStatus = null;
    if (worktreePath) {
      worktreeStatus = await this.environmentManager.getWorktreeStatus(
        worktreePath
      );
    }

    // TODO: 读取最近的证据报告
    const lastEvidence = null;

    return {
      contract,
      worktreeStatus,
      lastEvidence
    };
  }

  /**
   * 完成任务并清理
   */
  async completeTask(
    version: string,
    options: { removeWorktree?: boolean } = {}
  ): Promise<void> {
    const contract = await this.contractManager.read(version);

    // 确保任务处于 done 状态
    if (contract.status !== 'done') {
      throw new Error(`Task must be in 'done' status before completion`);
    }

    // 检查 worktree 状态
    const worktreePath = contract.metadata?.worktree_path;
    if (worktreePath) {
      const status = await this.environmentManager.getWorktreeStatus(
        worktreePath
      );

      if (!status.clean) {
        console.warn(`⚠️  Worktree has uncommitted changes or unpushed commits`);
        console.warn(`   Uncommitted: ${status.uncommittedChanges.length}`);
        console.warn(`   Unpushed: ${status.unpushedCommits.length}`);
      }

      // 如果需要，移除 worktree
      if (options.removeWorktree) {
        await this.environmentManager.removeWorktree(version);
      }
    }

    console.log(`✅ Task ${version} completed`);
  }
}
