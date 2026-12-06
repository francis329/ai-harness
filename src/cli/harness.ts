#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { writeFile, mkdir } from 'fs/promises';
import { join, resolve } from 'path';
import { stringify } from 'yaml';
import { Orchestrator } from '../core/orchestrator.js';
import { EnvironmentManager } from '../core/environment-manager.js';
import type { VersionContract } from '../types/contract.js';

const program = new Command();

program
  .name('harness')
  .description('AI Development Harness - Autonomous agent-driven development')
  // 使用 -V/--vers 作为程序版本标志，把 --version 让给子命令（合约版本）
  .version('0.1.0', '-V, --vers', 'output the harness version');

/**
 * 解析项目根目录：优先 --project，否则当前工作目录
 */
function projectRoot(opts: { project?: string }): string {
  return resolve(opts.project || process.cwd());
}

function orchestratorFor(root: string): Orchestrator {
  return new Orchestrator(
    join(root, 'contracts'),
    root,
    join(root, 'artifacts')
  );
}

/**
 * 创建新任务的合约骨架（不强制通过校验，供后续人工/Agent 补全）
 */
program
  .command('new')
  .description('Scaffold a new version contract in the target project')
  .requiredOption('--name <name>', 'Task name')
  .option('--version <version>', 'Version number', 'v0.1.0')
  .option('--type <type>', 'Task type', 'feature')
  .option('--description <desc>', 'Task description', '')
  .option('--project <path>', 'Target project root', '.')
  .option('--worktree', 'Also create an isolated git worktree', false)
  .action(async (options) => {
    const spinner = ora('Scaffolding version contract...').start();
    try {
      const root = projectRoot(options);
      const contractsDir = join(root, 'contracts');
      await mkdir(contractsDir, { recursive: true });

      const contract: VersionContract = {
        version: options.version,
        name: options.name,
        description: options.description,
        type: options.type,
        requirements: {
          functional: { user_stories: [], business_rules: [] }
        },
        deliverables: [],
        quality_gates: [
          {
            name: 'lint',
            tool: 'eslint',
            command: 'npm run lint',
            threshold: 'no-errors',
            failOnError: true
          },
          {
            name: 'test',
            tool: 'vitest',
            command: 'npm run test:coverage',
            threshold: 'coverage >= 70%',
            failOnError: true
          },
          {
            name: 'type-check',
            tool: 'typescript',
            command: 'npm run type-check',
            threshold: 'no-errors',
            failOnError: true
          }
        ],
        status: 'spec',
        metadata: {
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          created_by: 'agent'
        }
      };

      const filePath = join(contractsDir, `${options.version}.yaml`);
      await writeFile(filePath, stringify(contract), 'utf-8');

      let worktreePath = '';
      if (options.worktree) {
        const env = new EnvironmentManager(root);
        worktreePath = await env.createWorktree(options.version);
      }

      spinner.succeed(chalk.green('Contract scaffolded'));
      console.log(`  Contract: ${filePath}`);
      if (worktreePath) console.log(`  Worktree: ${worktreePath}`);
      console.log(chalk.yellow('\nNext: fill in requirements/deliverables, then run verify.'));
    } catch (error) {
      spinner.fail(chalk.red('Failed to scaffold contract'));
      console.error(error);
      process.exit(1);
    }
  });

/**
 * 运行质量门禁
 */
program
  .command('verify')
  .description('Run quality gates for a version')
  .requiredOption('--version <version>', 'Version to verify')
  .option('--project <path>', 'Target project root', '.')
  .action(async (options) => {
    const spinner = ora(`Running quality gates for ${options.version}...`).start();
    try {
      const root = projectRoot(options);
      const result = await orchestratorFor(root).runQualityGates(options.version);
      if (result.success) {
        spinner.succeed(chalk.green(result.message));
      } else {
        spinner.fail(chalk.red(result.message));
        process.exit(1);
      }
    } catch (error) {
      spinner.fail(chalk.red('Verification failed'));
      console.error(error);
      process.exit(1);
    }
  });

/**
 * 推进状态
 */
program
  .command('advance')
  .description('Advance task to next status')
  .requiredOption('--version <version>', 'Version to advance')
  .requiredOption('--to <status>', 'Target status')
  .option('--project <path>', 'Target project root', '.')
  .option('--skip-gate', 'Skip quality gate', false)
  .action(async (options) => {
    const spinner = ora(`Advancing ${options.version} to ${options.to}...`).start();
    try {
      const root = projectRoot(options);
      const result = await orchestratorFor(root).advanceStatus(
        options.version,
        options.to,
        options.skipGate
      );
      if (result.success) {
        spinner.succeed(chalk.green(result.message));
      } else {
        spinner.fail(chalk.red(result.message));
        process.exit(1);
      }
    } catch (error) {
      spinner.fail(chalk.red('Failed to advance status'));
      console.error(error);
      process.exit(1);
    }
  });

/**
 * 查看任务状态
 */
program
  .command('status')
  .description('Show task status')
  .requiredOption('--version <version>', 'Version to check')
  .option('--project <path>', 'Target project root', '.')
  .action(async (options) => {
    try {
      const root = projectRoot(options);
      const status = await orchestratorFor(root).getTaskStatus(options.version);

      console.log(chalk.blue('\n📋 Task Status\n'));
      console.log(`Name: ${chalk.bold(status.contract.name)}`);
      console.log(`Version: ${chalk.bold(status.contract.version)}`);
      console.log(`Status: ${chalk.bold(status.contract.status)}`);
      console.log(`Type: ${status.contract.type}`);

      if (status.worktreeStatus) {
        console.log(chalk.blue('\n🌳 Worktree Status\n'));
        console.log(
          `Clean: ${status.worktreeStatus.clean ? chalk.green('yes') : chalk.red('no')}`
        );
        console.log(`Uncommitted changes: ${status.worktreeStatus.uncommittedChanges.length}`);
        console.log(`Unpushed commits: ${status.worktreeStatus.unpushedCommits.length}`);
      }

      console.log(chalk.blue('\n📦 Deliverables\n'));
      if (status.contract.deliverables.length === 0) {
        console.log('  (none defined yet)');
      }
      status.contract.deliverables.forEach((d, i) => {
        console.log(`  ${i + 1}. [${d.type}] ${d.path}`);
      });

      console.log(chalk.blue('\n✅ Quality Gates\n'));
      status.contract.quality_gates.forEach((g, i) => {
        console.log(`  ${i + 1}. ${g.name} (${g.tool}) — ${g.threshold}`);
      });
    } catch (error) {
      console.error(chalk.red('Failed to get status'));
      console.error(error);
      process.exit(1);
    }
  });

/**
 * 任务完成并可选清理 worktree
 */
program
  .command('complete')
  .description('Complete a task and optionally remove its worktree')
  .requiredOption('--version <version>', 'Version to complete')
  .option('--project <path>', 'Target project root', '.')
  .option('--remove-worktree', 'Remove the worktree after completion', false)
  .action(async (options) => {
    try {
      const root = projectRoot(options);
      await orchestratorFor(root).completeTask(options.version, {
        removeWorktree: options.removeWorktree
      });
    } catch (error) {
      console.error(chalk.red('Failed to complete task'));
      console.error(error);
      process.exit(1);
    }
  });

program.parse();