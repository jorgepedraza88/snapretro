import { useMutation, useQueryClient } from '@tanstack/react-query';

import { retrospectiveQueryKey } from '@/hooks/api/query/useRetrospectiveQuery';
import { updateSectionName } from '@/lib/retrospectiveApi';

export function useUpdateSectionTitleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: updateSectionName,
    onSuccess: (_data, { retrospectiveId }) => {
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) });
    }
  });
}
