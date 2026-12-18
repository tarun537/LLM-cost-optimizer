import { ApiError, GoogleGenAI, ThinkingLevel } from '@google/genai';
import { GEMINI_EXTRACTION_JSON_SCHEMA } from './aiIntake.schema';
import {
  LlmProviderError,
  type LlmExtractionCallInput,
  type LlmExtractionCallResult,
  type LlmExtractionProvider,
} from './llmProvider';

export class GeminiExtractionProvider implements LlmExtractionProvider {
  private readonly client: GoogleGenAI;

  constructor(apiKey: string, timeoutMs: number) {
    this.client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: timeoutMs,
        // Disable automatic SDK retries so a single budget reservation never
        // triggers hidden duplicate upstream billing attempts.
        retryOptions: { attempts: 1 },
      },
    });
  }

  async extractWorkloadJson(input: LlmExtractionCallInput): Promise<LlmExtractionCallResult> {
    try {
      const response = await this.client.models.generateContent({
        model: input.model,
        contents: input.userPrompt,
        config: {
          systemInstruction: input.systemPrompt,
          temperature: 0,
          maxOutputTokens: input.maxOutputTokens,
          responseMimeType: 'application/json',
          responseJsonSchema: GEMINI_EXTRACTION_JSON_SCHEMA,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.MINIMAL,
          },
          abortSignal: AbortSignal.timeout(input.timeoutMs),
        },
      });

      const rawText = response.text;
      if (!rawText || typeof rawText !== 'string' || rawText.trim().length === 0) {
        throw new LlmProviderError(
          'AI provider returned an empty response',
          502,
          'AI_MALFORMED_OUTPUT',
          false,
        );
      }

      const metadata = response.usageMetadata;
      const usage =
        metadata &&
        typeof metadata.promptTokenCount === 'number' &&
        typeof metadata.candidatesTokenCount === 'number'
          ? {
              inputTokens: metadata.promptTokenCount,
              // Gemini bills reasoning/thinking tokens at the output token rate.
              outputTokens: metadata.candidatesTokenCount + (metadata.thoughtsTokenCount ?? 0),
            }
          : undefined;

      return { rawText, usage };
    } catch (error) {
      if (error instanceof LlmProviderError) {
        throw error;
      }

      if (error instanceof ApiError) {
        if (error.status === 401 || error.status === 403) {
          throw new LlmProviderError(
            'Gemini API authentication failed. Please check server LLM configuration.',
            503,
            'AI_PROVIDER_AUTH_FAILED',
            true,
          );
        }

        if (error.status === 429) {
          throw new LlmProviderError(
            'Gemini API quota or rate limit exceeded. Please try again shortly or enter the workload manually.',
            429,
            'AI_PROVIDER_RATE_LIMITED',
            true,
          );
        }

        if (error.status === 400 || error.status === 404) {
          const isApiKeyInvalid = /api[_\s]?key/i.test(error.message);
          if (isApiKeyInvalid) {
            throw new LlmProviderError(
              'Gemini API authentication failed. Please check server LLM configuration.',
              503,
              'AI_PROVIDER_AUTH_FAILED',
              true,
            );
          }

          throw new LlmProviderError(
            'Configured Gemini model or extraction request is invalid or unavailable.',
            502,
            'AI_PROVIDER_REJECTED',
            true,
          );
        }

        if (error.status === 408 || error.status === 504) {
          throw new LlmProviderError(
            'Gemini API request timed out. Please try again or enter the workload manually.',
            504,
            'AI_PROVIDER_TIMEOUT',
            false,
          );
        }

        throw new LlmProviderError(
          'Gemini extraction service is temporarily unavailable. Please try again or enter the workload manually.',
          503,
          'AI_PROVIDER_UNAVAILABLE',
          false,
        );
      }

      if (
        error instanceof Error &&
        (error.name === 'AbortError' ||
          error.name === 'TimeoutError' ||
          /timeout/i.test(error.message))
      ) {
        throw new LlmProviderError(
          'Gemini API request timed out. Please try again or enter the workload manually.',
          504,
          'AI_PROVIDER_TIMEOUT',
          false,
        );
      }

      throw new LlmProviderError(
        'Gemini extraction service is temporarily unavailable. Please try again or enter the workload manually.',
        503,
        'AI_PROVIDER_UNAVAILABLE',
        false,
      );
    }
  }
}
