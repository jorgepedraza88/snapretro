import { useMutation, useQueryClient } from '@tanstack/react-query';

import { retrospectiveQueryKey } from '@/hooks/api/query/useRetrospectiveQuery';
import {
  createRetrospective,
  endRetrospective,
  updateRetrospectiveSettings
} from '@/lib/retrospectiveApi';

export function useEndRetroMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ retrospectiveId }: { retrospectiveId: string }) =>
      endRetrospective(retrospectiveId),
    onSuccess: (_data, { retrospectiveId }) => {
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) });
    }
  });
}

export function useUpdateSettingsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateRetrospectiveSettings,
    onSuccess: (_data, { retrospectiveId }) => {
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) });
    }
  });
}

export function useCreateRetroMutation() {
  return useMutation({
    mutationFn: createRetrospective
  });
}
