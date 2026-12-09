import { useMutation, useQueryClient } from '@tanstack/react-query';

import { retrospectiveQueryKey } from '@/hooks/api/query/useRetrospectiveQuery';
import { addVote, removeVote } from '@/lib/retrospectiveApi';

// Votes are shown optimistically: returning the refetch keeps mutateAsync pending until the saved
// votes are on screen, so the count never flips back for a moment. Also resyncs on error.

export function useAddVoteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: addVote,
    onSettled: (_data, _error, { retrospectiveId }) =>
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) })
  });
}

export function useRemoveVoteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: removeVote,
    onSettled: (_data, _error, { retrospectiveId }) =>
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) })
  });
}
