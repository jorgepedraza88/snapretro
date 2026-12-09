import { Navigate } from 'react-router';

import { useRetrospectiveQuery } from '@/hooks/api/query/useRetrospectiveQuery';
import { useRetrospectiveId } from '@/hooks/useRetrospectiveId';
import { FullPageSpinner } from '@/components/FullPageSpinner';
import { Navigation } from '@/components/Navigation';
import { UserSessionWrapper } from '@/components/UserSessionWrapper';
import { ROUTES } from '@/constants/routes';
import { RetroContextProvider } from './components/RetroContextProvider';
import { MainContent } from './MainContent';
import { MainContentWrapper } from './MainContentWrapper';

export function RetroPage() {
  const id = useRetrospectiveId();

  const { data, isLoading, isError } = useRetrospectiveQuery(id);

  if (isLoading) {
    return <FullPageSpinner />;
  }

  if (isError || !data) {
    return <Navigate to={ROUTES.NOT_FOUND} replace />;
  }

  return (
    <UserSessionWrapper data={data}>
      <RetroContextProvider data={data}>
        <Navigation title={data.name} showChat={data.enableChat} />
        <MainContentWrapper>
          <MainContent data={data} />
        </MainContentWrapper>
      </RetroContextProvider>
    </UserSessionWrapper>
  );
}
