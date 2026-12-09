import { useMutation } from '@tanstack/react-query';

import { RetrospectiveData } from '@/types/Retro';
import { useSavePostCategoriesMutation } from '@/hooks/api/mutation/useCategoryMutations';
import { useRealtimeActions } from '@/hooks/useRealtimeActions';
import {
  buildColumnCategories,
  type CategorizeRequest,
  type CategorizeResponse
} from '@/lib/categorization';
import { encryptMessage, tryDecryptMessage } from '@/lib/cryptoClient';
import { type PostCategoryInput } from '@/lib/retrospectiveApi';
import { usePresenceStore } from '@/stores/usePresenceStore';
import { supabase } from '@/supabaseClient';

/** Asks the `categorize` Edge Function (supabase/functions) to sort the cards. */
async function requestCategories(body: CategorizeRequest): Promise<CategorizeResponse> {
  const { data, error } = await supabase.functions.invoke<CategorizeResponse>('categorize', {
    body
  });

  if (error) {
    throw error;
  }

  if (!data) {
    throw new Error('Card sorting returned no answer');
  }

  return data;
}

/**
 * The host's card sorting. `sortCards` sends the text of every readable post to the AI, column by
 * column, and saves the categories it suggests (with encrypted names) and the duplicates it
 * found; posts never change columns. `ungroupCards` brings back the plain columns.
 */
export function useSortCards(retrospectiveData: RetrospectiveData) {
  const { id: retrospectiveId, sections } = retrospectiveData;
  const symmetricKey = usePresenceStore((state) => state.symmetricKey);
  const savePostCategoriesMutation = useSavePostCategoriesMutation();
  const { revalidatePageBroadcast } = useRealtimeActions();

  const saveCategories = async (categories: PostCategoryInput[]) => {
    await savePostCategoriesMutation.mutateAsync({ retrospectiveId, categories });
    revalidatePageBroadcast(retrospectiveId);
  };

  const sortMutation = useMutation({
    mutationFn: async () => {
      if (!symmetricKey) {
        throw new Error('Symmetric key not found');
      }

      // Oldest first, as the database lists them. Posts encrypted with another key are hidden on
      // the board, so they stay out of it (and uncategorized).
      const columns = sections.map((section) => ({
        section,
        cards: section.posts.flatMap((post) => {
          const text = tryDecryptMessage(post.content, symmetricKey);
          return text ? [{ id: post.id, votes: post.votes.length, text }] : [];
        })
      }));

      const answer = await requestCategories({
        columns: columns.map(({ section, cards }) => ({
          title: section.title,
          cards: cards.map((card) => card.text)
        }))
      });

      // Posts added meanwhile are left uncategorized, deleted ones are skipped by the database.
      await saveCategories(
        columns.flatMap(({ section, cards }, index) =>
          buildColumnCategories(cards, answer.columns?.[index]).map((category) => ({
            sectionId: section.id,
            name: encryptMessage(category.name, symmetricKey),
            posts: category.posts
          }))
        )
      );
    }
  });

  const ungroupMutation = useMutation({ mutationFn: () => saveCategories([]) });

  return {
    sortCards: sortMutation.mutateAsync,
    ungroupCards: ungroupMutation.mutateAsync,
    isSorting: sortMutation.isPending,
    isUngrouping: ungroupMutation.isPending
  };
}
