export const TASK_TYPES = [
  'classification',
  'customer_support',
  'code_generation',
  'content_generation',
  'data_extraction',
  'summarization',
  'reasoning',
  'translation',
  'other',
] as const;

export type TaskType = (typeof TASK_TYPES)[number];

export const LLM_PROVIDERS = [
  'openai',
  'anthropic',
  'google',
  'mistral',
  'deepseek',
  'other_self_hosted',
] as const;

export type LlmProvider = (typeof LLM_PROVIDERS)[number];

export const QUALITY_REQUIREMENTS = ['basic', 'medium', 'high', 'critical'] as const;

export type QualityRequirement = (typeof QUALITY_REQUIREMENTS)[number];

export const LATENCY_REQUIREMENTS = ['flexible', 'under_5s', 'under_2s', 'under_500ms'] as const;

export type LatencyRequirement = (typeof LATENCY_REQUIREMENTS)[number];

export interface Workload {
  id: string;
  name: string;
  taskType: TaskType;
  provider: LlmProvider;
  modelName: string;
  monthlyRequests: number;
  averageInputTokens: number;
  averageOutputTokens: number;
  cacheableInputPercentage: number;
  batchEligible: boolean;
  qualityRequirement: QualityRequirement;
  latencyRequirement: LatencyRequirement;
  notes: string;
}

export type WorkloadDraft = Omit<Workload, 'id'>;
