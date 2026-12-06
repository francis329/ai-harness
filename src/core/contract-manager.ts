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

      const normalized = normalizePath(targetPath);

      // 如果在禁止列表中，直接拒绝（禁止优先）
      if (forbiddenPaths.some((p) => matchGlob(normalized, p))) {
        return false;
      }

      // 如果定义了允许列表，只有命中才允许
      if (allowedPaths.length > 0) {
        return allowedPaths.some((p) => matchGlob(normalized, p));
      }
    }

    return true;
  }
}

/** 统一路径分隔符并去掉前导 ./ */
function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\.\//, '').trim();
}

/**
 * 极简 glob 匹配，支持：
 * - **  匹配任意层级
 * - *   匹配单层内任意字符
 * - .env / *.key 等直接子串匹配
 */
function matchGlob(path: string, pattern: string): boolean {
  const pat = normalizePath(pattern);
  // 无通配符：目录前缀匹配（src 允许 src/a.ts）或完全相等
  if (!pat.includes('*')) {
    return path === pat || path.startsWith(pat.replace(/\/+$/, '') + '/');
  }
  // 转成正则
  const escaped = pat
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '§§')
    .replace(/\*/g, '[^/]*')
    .replace(/§§/g, '.*');
  const re = new RegExp(`^${escaped}$`);
  return re.test(path);
}
