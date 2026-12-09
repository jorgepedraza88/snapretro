import { useMutation, useQueryClient } from '@tanstack/react-query';

import { retrospectiveQueryKey } from '@/hooks/api/query/useRetrospectiveQuery';
import { reorderSections, updateSectionName } from '@/lib/retrospectiveApi';

export function useUpdateSectionTitleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateSectionName,
    // Returning the promise keeps mutateAsync pending until the new name has been fetched, so the
    // optimistic title never flips back to the old one. Also resyncs on error.
    onSettled: (_data, _error, { retrospectiveId }) =>
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) })
  });
}

export function useReorderSectionsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: reorderSections,
    // Reorders run one after another, in the order the host made them, so the last one wins.
    scope: { id: 'reorder-sections' },
    // Returning the promise keeps mutateAsync pending until the saved order has been fetched,
    // so the optimistic order on screen never flips back to the old one. Also resyncs on error.
    onSettled: (_data, _error, { retrospectiveId }) =>
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) })
  });
}
