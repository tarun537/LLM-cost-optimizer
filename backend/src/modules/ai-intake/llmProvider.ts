export interface LlmExtractionUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface LlmExtractionCallResult {
  rawText: string;
  usage?: LlmExtractionUsage;
}

export interface LlmExtractionCallInput {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  timeoutMs: number;
  maxOutputTokens: number;
}

export interface LlmExtractionProvider {
  extractWorkloadJson(input: LlmExtractionCallInput): Promise<LlmExtractionCallResult>;
}

export class LlmProviderError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly safeToRollbackBudget: boolean;

  constructor(message: string, statusCode: number, code: string, safeToRollbackBudget: boolean) {
    super(message);
    this.name = 'LlmProviderError';
    this.statusCode = statusCode;
    this.code = code;
    this.safeToRollbackBudget = safeToRollbackBudget;
    Object.setPrototypeOf(this, LlmProviderError.prototype);
  }
}
