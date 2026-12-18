import { z } from 'zod';
import {
  LATENCY_REQUIREMENTS,
  LLM_PROVIDERS,
  NOTES_MAX_LENGTH,
  QUALITY_REQUIREMENTS,
  TASK_TYPES,
  type WorkloadDraft,
} from '../workload/workload.schema';

export const WORKLOAD_FIELD_KEYS = [
  'name',
  'taskType',
  'provider',
  'modelName',
  'monthlyRequests',
  'averageInputTokens',
  'averageOutputTokens',
  'cacheableInputPercentage',
  'batchEligible',
  'qualityRequirement',
  'latencyRequirement',
  'notes',
] as const;

export type WorkloadFieldKey = (typeof WORKLOAD_FIELD_KEYS)[number];

export function createExtractWorkloadRequestSchema(maxInputLength: number) {
  return z
    .object({
      description: z
        .string({ required_error: 'Workload description is required' })
        .trim()
        .min(10, 'Please enter at least 10 characters describing your LLM workload')
        .max(maxInputLength, `Workload description must be ${maxInputLength} characters or fewer`),
    })
    .strict();
}

const optionalPositiveInt = z
  .number()
  .finite('Value must be a finite number')
  .int('Value must be a whole number')
  .gt(0, 'Value must be greater than zero')
  .max(1_000_000_000, 'Value exceeds supported bound')
  .nullable();

export const aiRawExtractionSchema = z
  .object({
    name: z.string().trim().min(1).max(100).nullable(),
    taskType: z.enum(TASK_TYPES).nullable(),
    provider: z.enum(LLM_PROVIDERS).nullable(),
    modelName: z.string().trim().min(1).max(120).nullable(),
    monthlyRequests: optionalPositiveInt,
    averageInputTokens: optionalPositiveInt,
    averageOutputTokens: optionalPositiveInt,
    cacheableInputPercentage: z.number().finite().int().min(0).max(100).nullable(),
    batchEligible: z.boolean().nullable(),
    qualityRequirement: z.enum(QUALITY_REQUIREMENTS).nullable(),
    latencyRequirement: z.enum(LATENCY_REQUIREMENTS).nullable(),
    notes: z.string().trim().max(NOTES_MAX_LENGTH).nullable(),
    confidence: z.number().finite().min(0).max(1),
    uncertainFields: z.array(z.enum(WORKLOAD_FIELD_KEYS)).max(WORKLOAD_FIELD_KEYS.length),
    clarificationQuestions: z.array(z.string().trim().min(1).max(240)).max(8),
  })
  .strict();

export type AiRawExtraction = z.infer<typeof aiRawExtractionSchema>;

export interface ExtractedWorkloadResult {
  workload: WorkloadDraft;
  confidence: number;
  missingFields: WorkloadFieldKey[];
  uncertainFields: WorkloadFieldKey[];
  clarificationQuestions: string[];
}

export const GEMINI_EXTRACTION_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'name',
    'taskType',
    'provider',
    'modelName',
    'monthlyRequests',
    'averageInputTokens',
    'averageOutputTokens',
    'cacheableInputPercentage',
    'batchEligible',
    'qualityRequirement',
    'latencyRequirement',
    'notes',
    'confidence',
    'uncertainFields',
    'clarificationQuestions',
  ],
  properties: {
    name: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    taskType: { anyOf: [{ type: 'string', enum: [...TASK_TYPES] }, { type: 'null' }] },
    provider: { anyOf: [{ type: 'string', enum: [...LLM_PROVIDERS] }, { type: 'null' }] },
    modelName: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    monthlyRequests: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    averageInputTokens: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    averageOutputTokens: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    cacheableInputPercentage: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    batchEligible: { anyOf: [{ type: 'boolean' }, { type: 'null' }] },
    qualityRequirement: {
      anyOf: [{ type: 'string', enum: [...QUALITY_REQUIREMENTS] }, { type: 'null' }],
    },
    latencyRequirement: {
      anyOf: [{ type: 'string', enum: [...LATENCY_REQUIREMENTS] }, { type: 'null' }],
    },
    notes: { anyOf: [{ type: 'string' }, { type: 'null' }] },
    confidence: { type: 'number' },
    uncertainFields: {
      type: 'array',
      items: { type: 'string', enum: [...WORKLOAD_FIELD_KEYS] },
    },
    clarificationQuestions: {
      type: 'array',
      items: { type: 'string' },
    },
  },
} as const;

export const OPENAI_EXTRACTION_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'name',
    'taskType',
    'provider',
    'modelName',
    'monthlyRequests',
    'averageInputTokens',
    'averageOutputTokens',
    'cacheableInputPercentage',
    'batchEligible',
    'qualityRequirement',
    'latencyRequirement',
    'notes',
    'confidence',
    'uncertainFields',
    'clarificationQuestions',
  ],
  properties: {
    name: { type: ['string', 'null'] },
    taskType: { type: ['string', 'null'], enum: [...TASK_TYPES, null] },
    provider: { type: ['string', 'null'], enum: [...LLM_PROVIDERS, null] },
    modelName: { type: ['string', 'null'] },
    monthlyRequests: { type: ['integer', 'null'] },
    averageInputTokens: { type: ['integer', 'null'] },
    averageOutputTokens: { type: ['integer', 'null'] },
    cacheableInputPercentage: { type: ['integer', 'null'] },
    batchEligible: { type: ['boolean', 'null'] },
    qualityRequirement: { type: ['string', 'null'], enum: [...QUALITY_REQUIREMENTS, null] },
    latencyRequirement: { type: ['string', 'null'], enum: [...LATENCY_REQUIREMENTS, null] },
    notes: { type: ['string', 'null'] },
    confidence: { type: 'number' },
    uncertainFields: {
      type: 'array',
      items: { type: 'string', enum: [...WORKLOAD_FIELD_KEYS] },
    },
    clarificationQuestions: {
      type: 'array',
      items: { type: 'string' },
    },
  },
} as const;
