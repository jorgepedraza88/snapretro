import { useMutation, useQueryClient } from '@tanstack/react-query';

import { retrospectiveQueryKey } from '@/hooks/api/query/useRetrospectiveQuery';
import { createPost, deletePost } from '@/lib/retrospectiveApi';

// The board shows these changes optimistically while the action that made them is pending.
// Returning the refetch keeps mutateAsync (and so the action) pending until the saved data is on
// screen: otherwise the optimistic change would vanish for a moment in between. Also resyncs on
// error.

export function useCreatePostMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createPost,
    onSettled: (_data, _error, { retrospectiveId }) =>
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) })
  });
}

export function useDeletePostMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deletePost,
    onSettled: (_data, _error, { retrospectiveId }) =>
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) })
  });
}
