import { useMutation, useQueryClient } from '@tanstack/react-query';

import { retrospectiveQueryKey } from '@/hooks/api/query/useRetrospectiveQuery';
import { savePostCategories } from '@/lib/retrospectiveApi';

export function useSavePostCategoriesMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: savePostCategories,
    // Each save replaces the previous one: run them in the order the host made them.
    scope: { id: 'save-post-categories' },
    // Returning the promise keeps mutateAsync pending until the new grouping has been fetched.
    onSettled: (_data, _error, { retrospectiveId }) =>
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) })
  });
}
