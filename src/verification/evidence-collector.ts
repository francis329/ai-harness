import { exec } from 'child_process';
import { promisify } from 'util';
import { writeFile, mkdir, readFile } from 'fs/promises';
import { join } from 'path';
import type { EvidenceType, QualityGate } from '../types/contract.js';

const execAsync = promisify(exec);

/**
 * 证据收集结果
 */
export interface Evidence {
  type: EvidenceType;
  timestamp: string;
  passed: boolean;
  data: any;
  artifacts?: string[];
}

/**
 * 证据收集器
 * 
 * 职责：
 * - 执行质量门禁检查
 * - 收集测试、Lint、类型检查等证据
 * - 生成可复查的证据报告
 */
export class EvidenceCollector {
  private artifactsDir: string;
  private projectRoot: string;

  constructor(artifactsDir: string, projectRoot: string) {
    this.artifactsDir = artifactsDir;
    this.projectRoot = projectRoot;
  }

  /** 切换执行目录（例如进入 worktree） */
  setProjectRoot(path: string): void {
    this.projectRoot = path;
  }

  /**
   * 收集所有证据
   */
  async collectAll(
    version: string,
    qualityGates: QualityGate[]
  ): Promise<Evidence[]> {
    const evidences: Evidence[] = [];

    for (const gate of qualityGates) {
      const evidence = await this.collectEvidence(version, gate);
      evidences.push(evidence);
    }

    // 保存证据报告
    await this.saveEvidenceReport(version, evidences);

    return evidences;
  }

  /**
   * 收集单个质量门禁的证据
   */
  private async collectEvidence(
    version: string,
    gate: QualityGate
  ): Promise<Evidence> {
    const timestamp = new Date().toISOString();
    const evidenceDir = join(this.artifactsDir, version, 'evidence');
    await mkdir(evidenceDir, { recursive: true });

    try {
      let evidence: Evidence;

      switch (gate.name) {
        case 'lint':
          evidence = await this.collectLintEvidence(gate, evidenceDir);
          break;
        case 'test':
          evidence = await this.collectTestEvidence(gate, evidenceDir);
          break;
        case 'type-check':
          evidence = await this.collectTypeCheckEvidence(gate, evidenceDir);
          break;
        case 'security':
          evidence = await this.collectSecurityEvidence(gate, evidenceDir);
          break;
        default:
          evidence = await this.collectGenericEvidence(gate, evidenceDir);
      }

      evidence.timestamp = timestamp;
      return evidence;
    } catch (error) {
      return {
        type: 'lint-report', // fallback type
        timestamp,
        passed: false,
        data: { error: String(error) }
      };
    }
  }

  /**
   * 收集 Lint 证据
   */
  private async collectLintEvidence(
    gate: QualityGate,
    evidenceDir: string
  ): Promise<Evidence> {
    const command = gate.command || 'npm run lint';
    const outputFile = join(evidenceDir, 'lint-report.log');

    // 以退出码为核心判据；若输出为 JSON，则额外解析出 errorCount
    let exitOk = true;
    let output = '';
    try {
      const { stdout, stderr } = await execAsync(command, { cwd: this.projectRoot });
      output = stdout + stderr;
    } catch (error: any) {
      exitOk = false;
      output = `${error?.stdout ?? ''}${error?.stderr ?? ''}${String(error)}`;
    }

    let errorCount: number | null = null;
    try {
      const parsed = JSON.parse(output);
      if (Array.isArray(parsed)) {
        errorCount = parsed.reduce(
          (sum: number, file: { errorCount?: number }) => sum + (file.errorCount ?? 0),
          0
        );
      }
    } catch {
      // 非 JSON 输出（如文本报告），忽略
    }
    await writeFile(outputFile, output, 'utf-8');

    // 退出码为 0 即通过；若有结构化 errorCount，则两者都要满足
    const passed = exitOk && (errorCount === null || errorCount === 0);
    return {
      type: 'lint-report',
      timestamp: '',
      passed: gate.failOnError ? passed : true,
      data: { exitOk, errorCount, output: output.slice(0, 5000) },
      artifacts: [outputFile]
    };
  }

  /**
   * 收集测试证据
   */
  private async collectTestEvidence(
    gate: QualityGate,
    evidenceDir: string
  ): Promise<Evidence> {
    const command = gate.command || 'npm test';
    const outputFile = join(evidenceDir, 'test-results.log');
    const coverageFile = join(evidenceDir, 'coverage-summary.json');

    // 解析阈值（如 "coverage >= 70%"）
    const thresholdMatch = gate.threshold.match(/coverage\s*>=\s*(\d+)/);
    const requiredCoverage = thresholdMatch ? parseInt(thresholdMatch[1], 10) : 0;

    let testsPassed = true;
    let output = '';
    try {
      const { stdout, stderr } = await execAsync(command, { cwd: this.projectRoot });
      output = stdout + stderr;
    } catch (error: any) {
      // 非零退出码 = 测试失败
      testsPassed = false;
      output = `${error?.stdout ?? ''}${error?.stderr ?? ''}${String(error)}`;
    }
    await writeFile(outputFile, output, 'utf-8');

    // 读取覆盖率摘要（若存在）
    let coverage: any = null;
    try {
      const coveragePath = join(this.projectRoot, 'coverage', 'coverage-summary.json');
      coverage = JSON.parse(await readFile(coveragePath, 'utf-8'));
      await writeFile(coverageFile, JSON.stringify(coverage, null, 2), 'utf-8');
    } catch {
      coverage = null;
    }

    const actualCoverage: number | null = coverage?.total?.lines?.pct ?? null;
    let coveragePassed: boolean;
    if (requiredCoverage > 0) {
      coveragePassed = actualCoverage !== null && actualCoverage >= requiredCoverage;
    } else {
      coveragePassed = true;
    }

    const passed = testsPassed && coveragePassed;
    const artifacts = [outputFile];
    if (coverage) artifacts.push(coverageFile);

    return {
      type: 'test-results',
      timestamp: '',
      passed,
      data: {
        testsPassed,
        coverage: actualCoverage,
        requiredCoverage,
        coveragePassed
      },
      artifacts
    };
  }

  /**
   * 收集类型检查证据
   */
  private async collectTypeCheckEvidence(
    gate: QualityGate,
    evidenceDir: string
  ): Promise<Evidence> {
    const command = gate.command || 'npm run type-check';
    const outputFile = join(evidenceDir, 'type-check.log');

    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: this.projectRoot
      });

      const output = stdout + stderr;
      await writeFile(outputFile, output, 'utf-8');

      // TypeScript 成功时退出码为 0
      const passed = !output.includes('error TS');

      return {
        type: 'type-check',
        timestamp: '',
        passed,
        data: { output },
        artifacts: [outputFile]
      };
    } catch (error: any) {
      await writeFile(outputFile, error.stdout + error.stderr, 'utf-8');

      return {
        type: 'type-check',
        timestamp: '',
        passed: false,
        data: { error: error.stdout + error.stderr },
        artifacts: [outputFile]
      };
    }
  }

  /**
   * 收集安全扫描证据
   */
  private async collectSecurityEvidence(
    gate: QualityGate,
    evidenceDir: string
  ): Promise<Evidence> {
    const command = gate.command || 'npm audit --json';
    const outputFile = join(evidenceDir, 'security-scan.json');

    try {
      const { stdout } = await execAsync(command, {
        cwd: this.projectRoot
      });

      await writeFile(outputFile, stdout, 'utf-8');
      const report = JSON.parse(stdout);

      const vulnerabilities = report.metadata?.vulnerabilities || {};
      const highOrCritical =
        (vulnerabilities.high || 0) + (vulnerabilities.critical || 0);

      return {
        type: 'security-scan',
        timestamp: '',
        passed: highOrCritical === 0,
        data: { vulnerabilities },
        artifacts: [outputFile]
      };
    } catch (error) {
      return {
        type: 'security-scan',
        timestamp: '',
        passed: false,
        data: { error: String(error) }
      };
    }
  }

  /**
   * 收集通用证据
   */
  private async collectGenericEvidence(
    gate: QualityGate,
    evidenceDir: string
  ): Promise<Evidence> {
    const command = gate.command || '';
    const outputFile = join(evidenceDir, `${gate.name}.log`);

    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: this.projectRoot
      });

      const output = stdout + stderr;
      await writeFile(outputFile, output, 'utf-8');

      return {
        type: 'lint-report', // fallback
        timestamp: '',
        passed: true,
        data: { output },
        artifacts: [outputFile]
      };
    } catch (error) {
      return {
        type: 'lint-report', // fallback
        timestamp: '',
        passed: !gate.failOnError,
        data: { error: String(error) }
      };
    }
  }

  /**
   * 保存证据报告
   */
  private async saveEvidenceReport(
    version: string,
    evidences: Evidence[]
  ): Promise<void> {
    const reportPath = join(this.artifactsDir, version, 'evidence-report.json');
    await mkdir(join(this.artifactsDir, version), { recursive: true });

    const report = {
      version,
      timestamp: new Date().toISOString(),
      evidences,
      summary: {
        total: evidences.length,
        passed: evidences.filter(e => e.passed).length,
        failed: evidences.filter(e => !e.passed).length
      }
    };

    await writeFile(reportPath, JSON.stringify(report, null, 2), 'utf-8');
    console.log(`✅ Evidence report saved: ${reportPath}`);
  }

  /**
   * 验证是否满足证据门禁
   */
  canProceed(evidences: Evidence[]): boolean {
    return evidences.every(e => e.passed);
  }
}
