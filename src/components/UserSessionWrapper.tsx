import { Navigate } from 'react-router';

import { RetrospectiveData } from '@/types/Retro';
import { ROUTES } from '@/constants/routes';
import { JoinRetroPage } from '@/routes/retro/join/JoinRetroPage';
import { usePresenceStore } from '@/stores/usePresenceStore';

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

  // Someone who opened the link and has not picked a name yet.
  if (isGuestUser) {
    return <JoinRetroPage data={data} />;
  }

  return children;
}
