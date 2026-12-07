// AI summary: what the browser sends to the `summarize` Edge Function (supabase/functions).
// The browser decrypts the posts and sends only their text and how many votes they got: no ids,
// authors, voters or key.
//
// No runtime imports: `node --test` runs it as is (tests/unit).
import type { RetrospectiveData } from '@/types/Retro';

export interface SummaryInput {
  host: string;
  /** MM/dd/yyyy */
  date: string;
  participants: string[];
  /** Each column's readable posts, most-voted first. */
  sections: { title: string; posts: { text: string; votes: number }[] }[];
}

/** Body of the `summarize` function (useCompletion adds a `prompt` it ignores). */
export interface SummaryRequest {
  retro: SummaryInput;
}

/** MM/dd/yyyy in local time. */
export function formatSummaryDate(date: Date | string): string {
  const value = new Date(date);
  const pad = (number: number) => String(number).padStart(2, '0');

  return `${pad(value.getMonth() + 1)}/${pad(value.getDate())}/${value.getFullYear()}`;
}

/**
 * The summary input of a retrospective. `readPost` decrypts a post's content, or returns null
 * when it cannot (encrypted with another key): those posts are left out.
 */
export function buildSummaryInput(
  data: Pick<RetrospectiveData, 'adminName' | 'date' | 'sections'>,
  participants: string[],
  readPost: (content: string) => string | null
): SummaryInput {
  return {
    host: data.adminName,
    date: formatSummaryDate(data.date),
    participants,
    sections: data.sections.map((section) => ({
      title: section.title,
      posts: section.posts
        .flatMap((post) => {
          const text = readPost(post.content);
          return text ? [{ text, votes: post.votes.length }] : [];
        })
        // Stable: posts with the same votes keep their creation order.
        .sort((a, b) => b.votes - a.votes)
    }))
  };
}
