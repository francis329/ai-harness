/**
 * AI Development Harness
 * 
 * A reusable framework for autonomous agent-driven development
 */

export { ContractManager } from './core/contract-manager.js';
export { EnvironmentManager } from './core/environment-manager.js';
export { Orchestrator } from './core/orchestrator.js';
export { EvidenceCollector } from './verification/evidence-collector.js';

export type {
  VersionContract,
  UserStory,
  Deliverable,
  QualityGate,
  Status,
  EvidenceType
} from './types/contract.js';

export type { Evidence } from './verification/evidence-collector.js';
