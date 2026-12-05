import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { APICallError, LoadSettingError } from 'ai';
import { DateTime } from 'luxon';

import type { RetrospectiveData } from '@/types/Retro';
import { decryptMessage } from '@/lib/cryptoClient';

export interface SummaryRequest {
  data: RetrospectiveData;
  participants: string[];
}

export const SUMMARY_ERROR_MESSAGE = 'Unable to generate the AI summary. Please try again later.';

export function getSummaryModel() {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  const modelId = process.env.OPENROUTER_MODEL?.trim();

  if (!apiKey || !modelId) {
    throw new LoadSettingError({
      message: 'Set OPENROUTER_API_KEY and OPENROUTER_MODEL to enable AI summaries.'
    });
  }

  return createOpenRouter({ apiKey })(modelId);
}

export function formatSummaryInput({ data, participants }: SummaryRequest, symmetricKey: string) {
  const { adminName, date, sections } = data;

  return {
    adminName,
    date: DateTime.fromJSDate(new Date(date)).toFormat('MM/dd/yyyy'),
    sections: sections.map((section) => ({
      ...section,
      posts: section.posts.map((post) => ({
        ...post,
        content: decryptMessage(post.content, symmetricKey)
      }))
    })),
    participants
  };
}

export function logSummaryError(error: unknown) {
  // Provider errors can contain the decrypted prompt in their request details.
  if (LoadSettingError.isInstance(error)) {
    console.error(error.message);
  } else {
    console.error('AI summary failed', {
      name: error instanceof Error ? error.name : 'UnknownError',
      status: APICallError.isInstance(error) ? error.statusCode : undefined
    });
  }
}
