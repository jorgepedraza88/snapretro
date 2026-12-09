import { useQuery } from '@tanstack/react-query';

import { RetrospectiveData, RetrospectiveRecord } from '@/types/Retro';
import { getRetrospective } from '@/lib/retrospectiveApi';

export const retrospectiveQueryKey = (id: string) => ['retrospective', id] as const;

export class RetrospectiveNotFoundError extends Error {
  constructor(id: string) {
    super(`Retrospective ${id} not found`);
    this.name = 'RetrospectiveNotFoundError';
  }
}

// Maps the database record (snake_case) to the shape the UI components use (camelCase).
function mapToRetrospectiveData(record: RetrospectiveRecord): RetrospectiveData {
  const { settings } = record;

  return {
    id: record.id,
    name: record.name,
    adminId: record.admin_id,
    adminName: settings.adminName || '',
    date: new Date(record.created_at),
    enablePassword: settings.enablePassword ?? false,
    // The database treats a missing flag as enabled; keep the UI consistent with it.
    allowMessages: settings.allowMessages ?? true,
    allowVotes: settings.allowVotes ?? true,
    password: record.secret_word || null,
    timer: settings.timer || 300,
    enableChat: settings.enableChat ?? false,
    status: record.status,
    sections: record.sections.map((section) => ({
      id: section.id,
      title: section.name,
      retrospectiveId: section.retrospective_id,
      categories: section.categories.map((category) => ({
        id: category.id,
        name: category.name
      })),
      posts: section.posts.map((post) => ({
        id: post.id,
        userId: post.user_id,
        content: post.content,
        votes: post.votes,
        categoryId: post.category_id,
        duplicateOf: post.duplicate_of
      }))
    }))
  };
}

export function useRetrospectiveQuery(id: string) {
  return useQuery({
    queryKey: retrospectiveQueryKey(id),
    queryFn: async () => {
      const record = await getRetrospective(id);

      if (!record) {
        throw new RetrospectiveNotFoundError(id);
      }

      return mapToRetrospectiveData(record);
    },
    staleTime: Infinity,
    // A missing retrospective will not appear by retrying.
    retry: (failureCount, error) =>
      !(error instanceof RetrospectiveNotFoundError) && failureCount < 1,
    enabled: !!id
  });
}
