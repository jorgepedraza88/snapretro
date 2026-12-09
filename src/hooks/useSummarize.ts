import { useEffect, useRef } from 'react';
import { useCompletion } from '@ai-sdk/react';

import { RetrospectiveData } from '@/types/Retro';
import { tryDecryptMessage } from '@/lib/cryptoClient';
import { buildSummaryInput, type SummaryRequest } from '@/lib/summary';
import { usePresenceStore } from '@/stores/usePresenceStore';
import { useRetroSummaryStore } from '@/stores/useRetroSummaryStore';
import { edgeFunctionRequest } from '@/supabaseClient';

const summarizeFunction = edgeFunctionRequest('summarize');

/**
 * The AI summary, from the `summarize` Edge Function. The posts are decrypted here and only
 * their text and vote count are sent: the key never leaves the browser.
 */
export const useSummarize = (data: RetrospectiveData) => {
  const symmetricKey = usePresenceStore((state) => state.symmetricKey);
  const participantHistory = usePresenceStore((state) => state.participantHistory);
  const setDisplayedContent = useRetroSummaryStore((state) => state.setDisplayedContent);
  // Shows the text while it streams, and only then: after a failure, the summary that replaces
  // it must not be overwritten by a late update.
  const isStreamingRef = useRef(false);

  const { complete, completion } = useCompletion({
    api: summarizeFunction.url,
    headers: summarizeFunction.headers,
    onError: (error) => console.error('Error generating the AI summary:', error)
  });

  useEffect(() => {
    if (isStreamingRef.current && completion) {
      setDisplayedContent(completion);
    }
  }, [completion, setDisplayedContent]);

  /** Streams the summary into the summary store. Resolves with the full text, rejects if it failed. */
  const generateSummary = async (): Promise<string> => {
    if (!symmetricKey) {
      throw new Error('Missing encryption key');
    }

    const body: SummaryRequest = {
      retro: buildSummaryInput(
        data,
        participantHistory.map((user) => user.name),
        (content) => tryDecryptMessage(content, symmetricKey)
      )
    };

    setDisplayedContent('');
    isStreamingRef.current = true;

    try {
      // Null or undefined when the request or the stream failed.
      const summary = await complete('generate', { body });

      if (!summary) {
        throw new Error('The AI summary failed');
      }

      return summary;
    } finally {
      isStreamingRef.current = false;
    }
  };

  return { generateSummary };
};
