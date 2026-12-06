#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { Orchestrator } from '../core/orchestrator.js';
import type { VersionContract } from '../types/contract.js';

const program = new Command();

program
  .name('harness')
  .description('AI Development Harness - Autonomous agent-driven development')
  .version('0.1.0');

/**
 * 创建新任务
 */
program
  .command('new')
  .description('Create a new development task with version contract')
  .requiredOption('--name <name>', 'Task name')
  .option('--version <version>', 'Version number', 'v0.1.0')
  .option('--type <type>', 'Task type', 'feature')
  .option('--description <desc>', 'Task description', '')
  .action(async (options) => {
    const spinner = ora('Creating new task...').start();

    try {
      // 创建简单的合约
      const contract: VersionContract = {
        version: options.version,
        name: options.name,
        description: options.description,
        type: options.type,
        requirements: {
          functional: {
            user_stories: [],
            business_rules: []
          }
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
            tool: 'jest',
            command: 'npm test -- --coverage',
            threshold: 'coverage >= 80%',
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
        status: 'spec'
      };

      const orchestrator = new Orchestrator(
        './contracts',
        process.cwd(),
        './artifacts'
      );

      const result = await orchestrator.startTask(contract);

      spinner.succeed(chalk.green('Task created successfully!'));
      console.log(chalk.blue('\nTask Details:'));
      console.log(`  Name: ${chalk.bold(options.name)}`);
      console.log(`  Version: ${chalk.bold(options.version)}`);
      console.log(`  Contract: ${result.contractPath}`);
      console.log(`  Worktree: ${result.worktreePath}`);
      console.log(
        chalk.yellow('\nNext steps:')
      );
      console.log(`  1. Edit the contract: ${result.contractPath}`);
      console.log(`  2. Run: npm run harness:dev -- --version ${options.version}`);
    } catch (error) {
      spinner.fail(chalk.red('Failed to create task'));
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
  .action(async (options) => {
    const spinner = ora(`Running quality gates for ${options.version}...`).start();

    try {
      const orchestrator = new Orchestrator(
        './contracts',
        process.cwd(),
        './artifacts'
      );

      const result = await orchestrator.runQualityGates(options.version);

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
  .option('--skip-gate', 'Skip quality gate', false)
  .action(async (options) => {
    const spinner = ora(
      `Advancing ${options.version} to ${options.to}...`
    ).start();

    try {
      const orchestrator = new Orchestrator(
        './contracts',
        process.cwd(),
        './artifacts'
      );

      const result = await orchestrator.advanceStatus(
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
  .action(async (options) => {
    try {
      const orchestrator = new Orchestrator(
        './contracts',
        process.cwd(),
        './artifacts'
      );

      const status = await orchestrator.getTaskStatus(options.version);

      console.log(chalk.blue('\n📋 Task Status\n'));
      console.log(`Name: ${chalk.bold(status.contract.name)}`);
      console.log(`Version: ${chalk.bold(status.contract.version)}`);
      console.log(`Status: ${chalk.bold(status.contract.status)}`);
      console.log(`Type: ${status.contract.type}`);

      if (status.worktreeStatus) {
        console.log(chalk.blue('\n🌳 Worktree Status\n'));
        console.log(
          `Clean: ${status.worktreeStatus.clean ? chalk.green('✓') : chalk.red('✗')}`
        );
        console.log(
          `Uncommitted changes: ${status.worktreeStatus.uncommittedChanges.length}`
        );
        console.log(
          `Unpushed commits: ${status.worktreeStatus.unpushedCommits.length}`
        );
      }

      console.log(chalk.blue('\n📦 Deliverables\n'));
      status.contract.deliverables.forEach((d, i) => {
        console.log(`  ${i + 1}. [${d.type}] ${d.path}`);
      });

      console.log(chalk.blue('\n✅ Quality Gates\n'));
      status.contract.quality_gates.forEach((g, i) => {
        console.log(`  ${i + 1}. ${g.name} (${g.tool})`);
      });
    } catch (error) {
      console.error(chalk.red('Failed to get status'));
      console.error(error);
      process.exit(1);
    }
  });

program.parse();
