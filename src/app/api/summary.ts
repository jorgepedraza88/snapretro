import { DateTime } from 'luxon';

import type { RetrospectiveData } from '@/types/Retro';
import { decryptMessage } from '@/lib/cryptoClient';

export interface SummaryRequest {
  data: RetrospectiveData;
  participants: string[];
}

export const SUMMARY_ERROR_MESSAGE = 'Unable to generate the AI summary. Please try again later.';

export function formatSummaryInput({ data, participants }: SummaryRequest, symmetricKey: string) {
  const { adminName, date, sections } = data;

  return {
    adminName,
    date: DateTime.fromJSDate(new Date(date)).toFormat('MM/dd/yyyy'),
    // Without the card sorting fields: the category names are ciphertext.
    sections: sections.map(({ categories: _categories, ...section }) => ({
      ...section,
      posts: section.posts.map(
        ({ categoryId: _categoryId, duplicateOf: _duplicateOf, ...post }) => ({
          ...post,
          content: decryptMessage(post.content, symmetricKey)
        })
      )
    })),
    participants
  };
}
