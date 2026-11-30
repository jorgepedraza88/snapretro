import { useParams } from 'react-router';

/**
 * Id of the current retrospective, read from the `/retro/:id` route.
 * Only call it from components rendered inside that route.
 */
export function useRetrospectiveId(): string {
  const { id } = useParams<{ id: string }>();

  if (!id) {
    throw new Error('useRetrospectiveId must be used inside the /retro/:id route');
  }

  return id;
}
