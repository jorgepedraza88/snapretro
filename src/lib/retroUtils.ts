import { Duration } from 'luxon';

import { RetrospectiveData } from '@/types/Retro';
import { tryDecryptMessage } from './cryptoClient';

// Default column names are assigned by the database (private.default_section_name).

export function generateMarkdownFromJSON(
  json: RetrospectiveData,
  participants: string[],
  symmetricKey: string
) {
  let markdownTemplate = `# Retrospective\n\n`;

  // Add header details
  markdownTemplate += `**Retrospective Meeting:**\n\n`;
  markdownTemplate += `* **Host**: ${json.adminName || 'Not specified'}\n`;
  markdownTemplate += `* **Date**: ${new Date(json.date).toLocaleString()}\n`;
  markdownTemplate += `* **Participants**: ${participants?.join(', ') || 'Not specified'}\n\n`;

  json.sections.forEach((section) => {
    markdownTemplate += `- **${section.title}:**\n`;

    // Posts encrypted with another key are hidden on the board, so they are left out here too.
    const posts = section.posts.flatMap((post) => {
      const text = tryDecryptMessage(post.content, symmetricKey);
      return text ? [{ text, votes: post.votes.length }] : [];
    });

    if (posts.length > 0) {
      posts.forEach((post) => {
        markdownTemplate += `    - ${post.text} (${post.votes} votes)\n`;
      });
    } else {
      markdownTemplate += `  *No posts yet.*\n`;
    }

    markdownTemplate += `\n`;
  });

  return markdownTemplate;
}

/**
 * Opens the browser's print dialog, from which the page can be saved as a PDF. Browsers suggest
 * document.title as the file name, so it is `title` until printing is over.
 */
export function printWithTitle(title: string) {
  const previousTitle = document.title;

  window.addEventListener(
    'afterprint',
    () => {
      document.title = previousTitle;
    },
    { once: true }
  );

  document.title = title;
  window.print();
}

export const formatTimer = (value: number) => {
  const milliseconds = value * 1000;
  const duration = Duration.fromObject({ milliseconds });
  const minutes = duration.toFormat('mm:ss');

  return minutes;
};
