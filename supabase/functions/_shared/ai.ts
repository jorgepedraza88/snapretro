import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { APICallError, LoadSettingError } from 'ai';

/**
 * The OpenRouter model behind the AI features (summaries, card sorting). Set the secrets with
 * `supabase secrets set` (production) or in the env file of `pnpm dev:functions` (local).
 */
export function getAiModel() {
  const apiKey = Deno.env.get('OPENROUTER_API_KEY')?.trim();
  const modelId = Deno.env.get('OPENROUTER_MODEL')?.trim();

  if (!apiKey || !modelId) {
    throw new LoadSettingError({
      message: 'Set OPENROUTER_API_KEY and OPENROUTER_MODEL to enable the AI features.'
    });
  }

  return createOpenRouter({ apiKey })(modelId);
}

/** Logs a failed AI call. `feature` names it in the log, e.g. 'AI summary'. */
export function logAiError(feature: string, error: unknown) {
  // Provider errors can contain the decrypted prompt in their request details.
  if (LoadSettingError.isInstance(error)) {
    console.error(error.message);
  } else {
    console.error(`${feature} failed`, {
      name: error instanceof Error ? error.name : 'UnknownError',
      status: APICallError.isInstance(error) ? error.statusCode : undefined
    });
  }
}
