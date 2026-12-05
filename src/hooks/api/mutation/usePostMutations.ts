import { useMutation, useQueryClient } from '@tanstack/react-query';

import { retrospectiveQueryKey } from '@/hooks/api/query/useRetrospectiveQuery';
import { createPost, deletePost } from '@/lib/retrospectiveApi';

export function useCreatePostMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createPost,
    onSuccess: (_data, { retrospectiveId }) => {
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) });
    }
  });
}

export function useDeletePostMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deletePost,
    onSuccess: (_data, { retrospectiveId }) => {
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) });
    }
  });
}
