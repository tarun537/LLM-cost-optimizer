import OpenAI from 'openai';
import { OPENAI_EXTRACTION_JSON_SCHEMA } from './aiIntake.schema';
import {
  LlmProviderError,
  type LlmExtractionCallInput,
  type LlmExtractionCallResult,
  type LlmExtractionProvider,
} from './llmProvider';

export class OpenAiExtractionProvider implements LlmExtractionProvider {
  private readonly client: OpenAI;

  constructor(apiKey: string, timeoutMs: number) {
    this.client = new OpenAI({
      apiKey,
      timeout: timeoutMs,
      maxRetries: 0,
    });
  }

  async extractWorkloadJson(input: LlmExtractionCallInput): Promise<LlmExtractionCallResult> {
    try {
      const completion = await this.client.chat.completions.create(
        {
          model: input.model,
          temperature: 0,
          max_tokens: input.maxOutputTokens,
          messages: [
            { role: 'system', content: input.systemPrompt },
            { role: 'user', content: input.userPrompt },
          ],
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'workload_extraction',
              strict: true,
              schema: OPENAI_EXTRACTION_JSON_SCHEMA,
            },
          },
        },
        { timeout: input.timeoutMs },
      );

      const rawText = completion.choices[0]?.message?.content;
      if (!rawText || typeof rawText !== 'string') {
        throw new LlmProviderError(
          'AI provider returned an empty response',
          502,
          'AI_MALFORMED_OUTPUT',
          false,
        );
      }

      const usage = completion.usage
        ? {
            inputTokens: completion.usage.prompt_tokens,
            outputTokens: completion.usage.completion_tokens,
          }
        : undefined;

      return { rawText, usage };
    } catch (error) {
      if (error instanceof LlmProviderError) {
        throw error;
      }

      if (error instanceof OpenAI.AuthenticationError) {
        throw new LlmProviderError(
          'AI provider authentication failed. Please check server LLM configuration.',
          503,
          'AI_PROVIDER_AUTH_FAILED',
          true,
        );
      }

      if (error instanceof OpenAI.PermissionDeniedError) {
        throw new LlmProviderError(
          'AI provider rejected access for the configured credentials.',
          503,
          'AI_PROVIDER_AUTH_FAILED',
          true,
        );
      }

      if (error instanceof OpenAI.RateLimitError) {
        throw new LlmProviderError(
          'AI provider rate limit exceeded. Please try again shortly or enter the workload manually.',
          429,
          'AI_PROVIDER_RATE_LIMITED',
          true,
        );
      }

      if (error instanceof OpenAI.BadRequestError || error instanceof OpenAI.NotFoundError) {
        throw new LlmProviderError(
          'AI provider rejected the configured extraction request.',
          502,
          'AI_PROVIDER_REJECTED',
          true,
        );
      }

      if (error instanceof OpenAI.APIConnectionTimeoutError) {
        throw new LlmProviderError(
          'AI provider request timed out. Please try again or enter the workload manually.',
          504,
          'AI_PROVIDER_TIMEOUT',
          false,
        );
      }

      if (error instanceof OpenAI.APIConnectionError || error instanceof OpenAI.APIError) {
        throw new LlmProviderError(
          'AI extraction service is temporarily unavailable. Please try again or enter the workload manually.',
          503,
          'AI_PROVIDER_UNAVAILABLE',
          false,
        );
      }

      throw new LlmProviderError(
        'AI extraction failed unexpectedly. Please enter your workload manually.',
        502,
        'AI_PROVIDER_UNAVAILABLE',
        false,
      );
    }
  }
}
