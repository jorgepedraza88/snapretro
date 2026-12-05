import { useMutation, useQueryClient } from '@tanstack/react-query';

import { retrospectiveQueryKey } from '@/hooks/api/query/useRetrospectiveQuery';
import { addVote, removeVote } from '@/lib/retrospectiveApi';

export function useAddVoteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: addVote,
    onSuccess: (_data, { retrospectiveId }) => {
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) });
    }
  });
}

export function useRemoveVoteMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: removeVote,
    onSuccess: (_data, { retrospectiveId }) => {
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) });
    }
  });
}
