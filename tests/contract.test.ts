import { describe, it, expect } from 'vitest';
import { VersionContractSchema, StatusSchema } from '../src/types/contract.js';
import { ContractManager } from '../src/core/contract-manager.js';

const validContract = {
  version: 'v9.9.9',
  name: 'gate-test',
  description: 'temp contract for gate validation',
  type: 'feature' as const,
  requirements: {
    functional: {
      user_stories: [
        { story: 's', acceptance_criteria: ['a'], priority: 'high' as const }
      ],
      business_rules: []
    }
  },
  deliverables: [{ type: 'code' as const, path: 'src/x.ts' }],
  quality_gates: [
    {
      name: 'lint',
      tool: 'eslint',
      command: 'echo lint-fail && exit 1',
      threshold: 'no-errors',
      failOnError: true
    }
  ],
  status: 'dev' as const
};

describe('ContractManager validation', () => {
  it('accepts a complete contract', () => {
    const manager = new ContractManager('./noop');
    const result = manager.validate(VersionContractSchema.parse(validContract));
    expect(result.valid).toBe(true);
  });

  it('rejects contract without deliverables', () => {
    const manager = new ContractManager('./noop');
    const parsed = VersionContractSchema.parse({ ...validContract, deliverables: [] });
    const result = manager.validate(parsed);
    expect(result.valid).toBe(false);
    expect(result.errors.join()).toContain('交付物');
  });

  it('rejects contract without quality gates', () => {
    const manager = new ContractManager('./noop');
    const parsed = VersionContractSchema.parse({ ...validContract, quality_gates: [] });
    expect(manager.validate(parsed).valid).toBe(false);
  });

  it('rejects when allowed path also forbidden', () => {
    const manager = new ContractManager('./noop');
    const parsed = VersionContractSchema.parse({
      ...validContract,
      execution: {
        allowed_paths: ['src/**'],
        forbidden_paths: ['src/**']
      }
    });
    const result = manager.validate(parsed);
    expect(result.valid).toBe(false);
    expect(result.errors.join()).toContain('冲突');
  });

  it('blocks operations requiring approval', () => {
    const manager = new ContractManager('./noop');
    const parsed = VersionContractSchema.parse({
      ...validContract,
      execution: {
        allowed_paths: ['src/**'],
        require_approval: ['deploy']
      }
    });
    expect(manager.isOperationAllowed(parsed, 'deploy')).toBe(false);
    expect(manager.isOperationAllowed(parsed, 'commit', 'src/a.ts')).toBe(true);
    expect(manager.isOperationAllowed(parsed, 'commit', '.env')).toBe(false);
    expect(manager.isOperationAllowed(parsed, 'commit', 'other/x.ts')).toBe(false);
  });

  it('knows valid statuses', () => {
    expect(StatusSchema.options).toContain('review');
  });
});