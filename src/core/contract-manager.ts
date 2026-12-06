import { readFile, writeFile, mkdir } from 'fs/promises';
import { parse, stringify } from 'yaml';
import { join } from 'path';
import { VersionContract, VersionContractSchema } from '../types/contract.js';

/**
 * 版本合约管理器
 * 
 * 职责：
 * - 创建、读取、更新、验证版本合约
 * - 管理合约的生命周期
 * - 确保合约的一致性和完整性
 */
export class ContractManager {
  private contractsDir: string;

  constructor(contractsDir: string = './contracts') {
    this.contractsDir = contractsDir;
  }

  /**
   * 创建新的版本合约
   */
  async create(contract: VersionContract): Promise<string> {
    // 验证合约
    const validated = VersionContractSchema.parse(contract);

    // 添加元数据
    validated.metadata = {
      ...validated.metadata,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    // 保存合约
    const filePath = join(this.contractsDir, `${validated.version}.yaml`);
    await mkdir(this.contractsDir, { recursive: true });
    await writeFile(filePath, stringify(validated), 'utf-8');

    return filePath;
  }

  /**
   * 读取版本合约
   */
  async read(version: string): Promise<VersionContract> {
    const filePath = join(this.contractsDir, `${version}.yaml`);
    const content = await readFile(filePath, 'utf-8');
    const data = parse(content);
    return VersionContractSchema.parse(data);
  }

  /**
   * 更新版本合约
   */
  async update(version: string, updates: Partial<VersionContract>): Promise<void> {
    const contract = await this.read(version);
    const updated = { ...contract, ...updates };

    // 更新时间戳
    updated.metadata = {
      ...updated.metadata,
      updated_at: new Date().toISOString()
    };

    const filePath = join(this.contractsDir, `${version}.yaml`);
    await writeFile(filePath, stringify(updated), 'utf-8');
  }

  /**
   * 验证合约是否满足当前状态的要求
   */
  validate(contract: VersionContract): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // 检查必填字段
    if (!contract.requirements.functional && !contract.requirements.non_functional) {
      errors.push('至少需要定义功能性需求或非功能性需求');
    }

    if (contract.deliverables.length === 0) {
      errors.push('必须定义至少一个交付物');
    }

    if (contract.quality_gates.length === 0) {
      errors.push('必须定义至少一个质量门禁');
    }

    // 检查路径冲突
    const allowedPaths = contract.execution?.allowed_paths || [];
    const forbiddenPaths = contract.execution?.forbidden_paths || [];
    const conflicts = allowedPaths.filter(p => forbiddenPaths.includes(p));
    if (conflicts.length > 0) {
      errors.push(`路径冲突: ${conflicts.join(', ')}`);
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * 检查合约是否允许操作
   */
  isOperationAllowed(
    contract: VersionContract,
    operation: string,
    targetPath?: string
  ): boolean {
    // 检查需要人工确认的操作
    const requireApproval = contract.execution?.require_approval || [];
    if (requireApproval.includes(operation)) {
      return false;
    }

    // 检查路径权限
    if (targetPath) {
      const allowedPaths = contract.execution?.allowed_paths || [];
      const forbiddenPaths = contract.execution?.forbidden_paths || [];

      // 如果在禁止列表中，直接拒绝
      if (forbiddenPaths.some(p => targetPath.startsWith(p))) {
        return false;
      }

      // 如果定义了允许列表，检查是否在列表中
      if (allowedPaths.length > 0) {
        return allowedPaths.some(p => targetPath.startsWith(p));
      }
    }

    return true;
  }
}
