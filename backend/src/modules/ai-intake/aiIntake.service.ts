import { env } from '../../config/env';
import { AppError } from '../../utils/appError';
import { workloadDraftSchema, type WorkloadDraft } from '../workload/workload.schema';
import {
  AI_EXTRACTION_MAX_OUTPUT_TOKENS,
  PrismaBudgetStore,
  reconcileDailyBudget,
  reserveDailyBudget,
  type BudgetStore,
} from './aiBudget.service';
import { AI_EXTRACTION_SYSTEM_PROMPT, buildExtractionUserPrompt } from './aiIntake.prompt';
import {
  aiRawExtractionSchema,
  type AiRawExtraction,
  type ExtractedWorkloadResult,
  type WorkloadFieldKey,
} from './aiIntake.schema';
import { LlmProviderError, type LlmExtractionProvider } from './llmProvider';
import { createLlmExtractionProvider } from './llmProviderFactory';

const FIELD_QUESTION_HINTS: Partial<Record<WorkloadFieldKey, string>> = {
  name: 'What descriptive name should be used for this workload?',
  provider: 'Which LLM provider currently runs this workload?',
  modelName:
    'Which exact model identifier are you currently using (e.g., gpt-4o, claude-3-7-sonnet)?',
  monthlyRequests: 'Approximately how many requests does this workload process per month?',
  averageInputTokens: 'What is the average number of input tokens per request?',
  averageOutputTokens: 'What is the average number of output tokens per response?',
  qualityRequirement:
    'What output quality tier does this task require (basic, medium, high, or critical)?',
  latencyRequirement: 'What is your maximum acceptable response latency?',
};

export function normalizeExtractedWorkload(raw: AiRawExtraction): ExtractedWorkloadResult {
  const missingFields: WorkloadFieldKey[] = [];

  const trackMissing = <T>(field: WorkloadFieldKey, value: T | null, conservativeDefault: T): T => {
    if (value === null) {
      missingFields.push(field);
      return conservativeDefault;
    }
    return value;
  };

  const candidateWorkload: WorkloadDraft = {
    name: trackMissing('name', raw.name, 'Untitled Workload'),
    taskType: trackMissing('taskType', raw.taskType, 'other'),
    provider: trackMissing('provider', raw.provider, 'other_self_hosted'),
    modelName: trackMissing('modelName', raw.modelName, 'unspecified'),
    monthlyRequests: trackMissing('monthlyRequests', raw.monthlyRequests, 1000),
    averageInputTokens: trackMissing('averageInputTokens', raw.averageInputTokens, 500),
    averageOutputTokens: trackMissing('averageOutputTokens', raw.averageOutputTokens, 200),
    cacheableInputPercentage: trackMissing(
      'cacheableInputPercentage',
      raw.cacheableInputPercentage,
      0,
    ),
    batchEligible: trackMissing('batchEligible', raw.batchEligible, false),
    qualityRequirement: trackMissing('qualityRequirement', raw.qualityRequirement, 'medium'),
    latencyRequirement: trackMissing('latencyRequirement', raw.latencyRequirement, 'under_2s'),
    notes: raw.notes ?? '',
  };

  // Validate normalized object against the canonical workload schema.
  const validatedWorkload = workloadDraftSchema.parse(candidateWorkload);

  const uncertainSet = new Set<WorkloadFieldKey>(raw.uncertainFields);
  const questions = [...raw.clarificationQuestions];
  const existingQuestionsLower = new Set(questions.map((q) => q.toLowerCase()));

  for (const missingField of missingFields) {
    const hint = FIELD_QUESTION_HINTS[missingField];
    if (hint && questions.length < 8 && !existingQuestionsLower.has(hint.toLowerCase())) {
      questions.push(hint);
      existingQuestionsLower.add(hint.toLowerCase());
    }
  }

  return {
    workload: validatedWorkload,
    confidence: Number(raw.confidence.toFixed(2)),
    missingFields,
    uncertainFields: Array.from(uncertainSet),
    clarificationQuestions: questions,
  };
}

export interface ExtractWorkloadDeps {
  provider?: LlmExtractionProvider;
  budgetStore?: BudgetStore;
  llmProviderName?: string;
  llmApiKey?: string;
  llmModel?: string;
  timeoutMs?: number;
  dailyCapUsd?: number;
  maxInputChars?: number;
}

export async function extractWorkloadFromDescription(
  description: string,
  deps: ExtractWorkloadDeps = {},
): Promise<ExtractedWorkloadResult> {
  const providerName = deps.llmProviderName ?? env.LLM_PROVIDER;
  const apiKey = deps.llmApiKey !== undefined ? deps.llmApiKey : env.LLM_API_KEY;
  const model = deps.llmModel ?? env.LLM_MODEL;
  const timeoutMs = deps.timeoutMs ?? env.LLM_TIMEOUT_MS;
  const maxInputChars = deps.maxInputChars ?? env.AI_MAX_INPUT_LENGTH;
  const budgetStore = deps.budgetStore ?? new PrismaBudgetStore();

  if (!apiKey || !apiKey.trim()) {
    throw new AppError(
      'AI workload extraction is not configured on the server. Please enter your workload manually.',
      503,
      'AI_NOT_CONFIGURED',
    );
  }

  const provider =
    deps.provider ??
    createLlmExtractionProvider({
      providerName,
      apiKey,
      timeoutMs,
    });

  const reservation = await reserveDailyBudget({
    provider: providerName,
    model,
    maxInputChars,
    dailyCapUsd: deps.dailyCapUsd,
    store: budgetStore,
  });

  const userPrompt = buildExtractionUserPrompt(description);

  let callResult;
  try {
    callResult = await provider.extractWorkloadJson({
      model,
      systemPrompt: AI_EXTRACTION_SYSTEM_PROMPT,
      userPrompt,
      timeoutMs,
      maxOutputTokens: AI_EXTRACTION_MAX_OUTPUT_TOKENS,
    });
  } catch (error) {
    const safeToRollback = error instanceof LlmProviderError ? error.safeToRollbackBudget : false;
    try {
      await reconcileDailyBudget(reservation, { status: 'failed', safeToRollback }, budgetStore);
    } catch {
      // Budget reconciliation error should not mask the primary provider failure.
    }

    if (error instanceof LlmProviderError) {
      throw new AppError(error.message, error.statusCode, error.code);
    }
    throw new AppError(
      'AI extraction service is temporarily unavailable. Please enter your workload manually.',
      503,
      'AI_PROVIDER_UNAVAILABLE',
    );
  }

  try {
    await reconcileDailyBudget(
      reservation,
      { status: 'succeeded', usage: callResult.usage },
      budgetStore,
    );
  } catch {
    throw new AppError(
      'AI daily budget accounting failed during reconciliation',
      503,
      'AI_BUDGET_UNAVAILABLE',
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(callResult.rawText);
  } catch {
    throw new AppError(
      'AI provider returned malformed JSON output. Please try again or enter the workload manually.',
      422,
      'AI_INVALID_OUTPUT',
    );
  }

  const validated = aiRawExtractionSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new AppError(
      'AI provider returned an output that failed schema validation. Please try again or enter the workload manually.',
      422,
      'AI_INVALID_OUTPUT',
    );
  }

  return normalizeExtractedWorkload(validated.data);
}
