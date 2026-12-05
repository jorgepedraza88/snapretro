import { Navigate } from 'react-router';

import { RetrospectiveData } from '@/types/Retro';
import { ROUTES } from '@/constants/routes';
import { usePresenceStore } from '@/stores/usePresenceStore';
import { NewUserDialog } from './NewUserDialog';

interface UserSessionWrapperProps {
  data: RetrospectiveData;
  children: React.ReactNode;
}

export function UserSessionWrapper({ data, children }: UserSessionWrapperProps) {
  const currentUser = usePresenceStore((state) => state.currentUser);
  const isGuestUser = currentUser.id === 'guest';
  const hasBeenDisconnected = currentUser.hasBeenDisconnected;
  const hasRetroEnded = data.status === 'ended';

  // Handle redirects before rendering anything
  if (hasBeenDisconnected) {
    return <Navigate to={ROUTES.DISCONNECTED} replace />;
  }

  if (hasRetroEnded && isGuestUser) {
    return <Navigate to={ROUTES.NOT_FOUND} replace />;
  }

  // If there is no user session and the user is trying to access a retro meeting
  if (isGuestUser) {
    return <NewUserDialog data={data} />;
  }

  return children;
}
