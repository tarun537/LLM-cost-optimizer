import { AppError } from '../../utils/appError';
import { GeminiExtractionProvider } from './geminiProvider';
import type { LlmExtractionProvider } from './llmProvider';
import { OpenAiExtractionProvider } from './openaiProvider';

export interface ProviderFactoryOptions {
  providerName: string;
  apiKey: string;
  timeoutMs: number;
}

export function createLlmExtractionProvider(
  options: ProviderFactoryOptions,
): LlmExtractionProvider {
  const normalized = options.providerName.trim().toLowerCase();

  switch (normalized) {
    case 'gemini':
      return new GeminiExtractionProvider(options.apiKey, options.timeoutMs);
    case 'openai':
      return new OpenAiExtractionProvider(options.apiKey, options.timeoutMs);
    default:
      throw new AppError(
        `Configured AI provider "${options.providerName}" is not supported.`,
        503,
        'AI_PROVIDER_UNSUPPORTED',
      );
  }
}
