import { exec } from 'child_process';
import { promisify } from 'util';
import { join, resolve } from 'path';
import { mkdir } from 'fs/promises';

const execAsync = promisify(exec);

/**
 * 环境管理器
 * 
 * 职责：
 * - 创建和管理 Git Worktree
 * - 隔离不同需求的开发环境
 * - 清理和回收环境
 */
export class EnvironmentManager {
  private projectRoot: string;
  private worktreeRoot: string;

  constructor(projectRoot: string, worktreeRoot: string = '.worktrees') {
    this.projectRoot = resolve(projectRoot);
    this.worktreeRoot = join(this.projectRoot, worktreeRoot);
  }

  /**
   * 创建新的 Worktree
   * 
   * @param version 版本号，如 v0.1.0
   * @param baseBranch 基准分支，默认为 main
   * @returns Worktree 路径
   */
  async createWorktree(version: string, baseBranch: string = 'main'): Promise<string> {
    const worktreePath = join(this.worktreeRoot, version);
    const branchName = `feature/${version}`;

    try {
      // 确保 worktree 根目录存在
      await mkdir(this.worktreeRoot, { recursive: true });

      // 检查分支是否已存在
      const { stdout: branches } = await execAsync('git branch --list', {
        cwd: this.projectRoot
      });

      const branchExists = branches.includes(branchName);

      // 创建 worktree
      if (branchExists) {
        // 使用已有分支
        await execAsync(`git worktree add "${worktreePath}" ${branchName}`, {
          cwd: this.projectRoot
        });
      } else {
        // 从基准分支创建新分支
        await execAsync(
          `git worktree add -b ${branchName} "${worktreePath}" ${baseBranch}`,
          { cwd: this.projectRoot }
        );
      }

      console.log(`✅ Worktree created: ${worktreePath}`);
      return worktreePath;
    } catch (error) {
      throw new Error(`Failed to create worktree: ${error}`);
    }
  }

  /**
   * 列出所有 Worktree
   */
  async listWorktrees(): Promise<Array<{ path: string; branch: string; version: string }>> {
    try {
      const { stdout } = await execAsync('git worktree list --porcelain', {
        cwd: this.projectRoot
      });

      const worktrees: Array<{ path: string; branch: string; version: string }> = [];
      const lines = stdout.split('\n');
      let currentWorktree: any = {};

      for (const line of lines) {
        if (line.startsWith('worktree ')) {
          if (currentWorktree.path) {
            worktrees.push(currentWorktree);
          }
          currentWorktree = { path: line.substring(9) };
        } else if (line.startsWith('branch ')) {
          currentWorktree.branch = line.substring(7);
          // 从分支名提取版本号 (feature/v0.1.0 -> v0.1.0)
          const match = currentWorktree.branch.match(/feature\/(v[\d.]+)/);
          currentWorktree.version = match ? match[1] : 'unknown';
        }
      }

      if (currentWorktree.path) {
        worktrees.push(currentWorktree);
      }

      return worktrees.filter(w => w.path.includes(this.worktreeRoot));
    } catch (error) {
      throw new Error(`Failed to list worktrees: ${error}`);
    }
  }

  /**
   * 移除 Worktree
   * 
   * 注意：只有在以下条件都满足时才能安全移除：
   * - 所有提交已推送
   * - 发布记录完整
   * - 证据已持久化
   */
  async removeWorktree(version: string, force: boolean = false): Promise<void> {
    const worktreePath = join(this.worktreeRoot, version);

    try {
      // 检查是否有未提交的更改
      if (!force) {
        const { stdout: status } = await execAsync('git status --porcelain', {
          cwd: worktreePath
        });

        if (status.trim()) {
          throw new Error(
            `Worktree has uncommitted changes. Use force=true to remove anyway.`
          );
        }

        // 检查是否有未推送的提交
        const { stdout: unpushed } = await execAsync(
          'git log @{u}.. --oneline',
          { cwd: worktreePath }
        );

        if (unpushed.trim()) {
          throw new Error(
            `Worktree has unpushed commits. Use force=true to remove anyway.`
          );
        }
      }

      // 移除 worktree
      await execAsync(`git worktree remove "${worktreePath}" ${force ? '--force' : ''}`, {
        cwd: this.projectRoot
      });

      // 清理引用
      await execAsync('git worktree prune', { cwd: this.projectRoot });

      console.log(`✅ Worktree removed: ${worktreePath}`);
    } catch (error) {
      throw new Error(`Failed to remove worktree: ${error}`);
    }
  }

  /**
   * 验证工作树的基线是否为期望的提交的祖先
   * 即：expectedBaseline 必须已包含在当前 HEAD 中
   */
  async verifyBaseline(worktreePath: string, expectedBaseline: string): Promise<boolean> {
    try {
      await execAsync(`git merge-base --is-ancestor ${expectedBaseline} HEAD`, {
        cwd: worktreePath
      });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 获取 Worktree 状态
   */
  async getWorktreeStatus(worktreePath: string): Promise<{
    clean: boolean;
    uncommittedChanges: string[];
    unpushedCommits: string[];
  }> {
    try {
      // 获取未提交的更改
      const { stdout: statusOutput } = await execAsync('git status --porcelain', {
        cwd: worktreePath
      });
      const uncommittedChanges = statusOutput
        .trim()
        .split('\n')
        .filter(line => line.length > 0);

      // 获取未推送的提交
      const { stdout: unpushedOutput } = await execAsync(
        'git log @{u}.. --oneline',
        { cwd: worktreePath }
      );
      const unpushedCommits = unpushedOutput
        .trim()
        .split('\n')
        .filter(line => line.length > 0);

      return {
        clean: uncommittedChanges.length === 0 && unpushedCommits.length === 0,
        uncommittedChanges,
        unpushedCommits
      };
    } catch (error) {
      throw new Error(`Failed to get worktree status: ${error}`);
    }
  }
}
