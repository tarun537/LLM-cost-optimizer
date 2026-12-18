import type {
  LatencyRequirement,
  LlmProvider,
  QualityRequirement,
  TaskType,
  WorkloadDraft,
} from '@/types/workload';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

export const TASK_TYPE_OPTIONS: SelectOption<TaskType>[] = [
  { value: 'classification', label: 'Classification' },
  { value: 'customer_support', label: 'Customer support' },
  { value: 'code_generation', label: 'Code generation' },
  { value: 'content_generation', label: 'Content generation' },
  { value: 'data_extraction', label: 'Data extraction' },
  { value: 'summarization', label: 'Summarization' },
  { value: 'reasoning', label: 'Reasoning' },
  { value: 'translation', label: 'Translation' },
  { value: 'other', label: 'Other' },
];

export const PROVIDER_OPTIONS: SelectOption<LlmProvider>[] = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'google', label: 'Google' },
  { value: 'mistral', label: 'Mistral' },
  { value: 'deepseek', label: 'DeepSeek' },
  { value: 'other_self_hosted', label: 'Other / Self-hosted' },
];

export const QUALITY_OPTIONS: SelectOption<QualityRequirement>[] = [
  { value: 'basic', label: 'Basic', description: 'Simple formatting, tagging, or routing' },
  { value: 'medium', label: 'Medium', description: 'Standard extraction or support replies' },
  { value: 'high', label: 'High', description: 'Nuanced synthesis, RAG, or code generation' },
  {
    value: 'critical',
    label: 'Critical',
    description: 'Complex reasoning or high-stakes outputs',
  },
];

export const LATENCY_OPTIONS: SelectOption<LatencyRequirement>[] = [
  { value: 'flexible', label: 'Flexible', description: 'Asynchronous or non-interactive' },
  { value: 'under_5s', label: 'Under 5 seconds', description: 'Standard interactive tasks' },
  { value: 'under_2s', label: 'Under 2 seconds', description: 'Responsive chat or UX flows' },
  {
    value: 'under_500ms',
    label: 'Under 500 milliseconds',
    description: 'Real-time autocomplete or guardrails',
  },
];

export const NOTES_MAX_LENGTH = 500;

export const DEFAULT_WORKLOAD_DRAFT: WorkloadDraft = {
  name: '',
  taskType: 'customer_support',
  provider: 'openai',
  modelName: '',
  monthlyRequests: 10000,
  averageInputTokens: 800,
  averageOutputTokens: 250,
  cacheableInputPercentage: 0,
  batchEligible: false,
  qualityRequirement: 'medium',
  latencyRequirement: 'under_2s',
  notes: '',
};

export function getOptionLabel<T extends string>(options: SelectOption<T>[], value: T): string {
  return options.find((opt) => opt.value === value)?.label ?? value;
}

export function createClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `wl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}
