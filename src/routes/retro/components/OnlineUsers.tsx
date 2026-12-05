import { CrownIcon } from 'lucide-react';
import { useShallow } from 'zustand/shallow';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { usePresenceStore, type UserPresence } from '@/stores/usePresenceStore';

/** Avatars shown before collapsing the rest into a "+N" bubble. */
const MAX_VISIBLE_USERS = 5;

const avatarClassName = 'size-8 ring-2 ring-background';

function UserAvatar({ user, isHost }: { user: UserPresence; isHost: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="relative rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Avatar className={avatarClassName}>
            <AvatarFallback className="bg-secondary text-xs font-semibold text-secondary-foreground">
              {user.name.slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          {isHost && (
            <span className="absolute -top-2 left-1/2 flex -translate-x-1/2 items-center justify-center rounded-full bg-background p-0.5">
              <CrownIcon className="size-3 fill-warning text-warning" />
            </span>
          )}
          <span className="sr-only">
            {user.name}
            {isHost && ' (host)'}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent>
        {user.name}
        {isHost && ' · Host'}
      </TooltipContent>
    </Tooltip>
  );
}

export function OnlineUsers() {
  const { onlineUsers, adminId } = usePresenceStore(
    useShallow((state) => ({
      adminId: state.adminId,
      onlineUsers: state.onlineUsers
    }))
  );

  if (onlineUsers.length === 0) {
    return null;
  }

  // Host first.
  const sortedUsers = [...onlineUsers].sort(
    (a, b) => Number(b.id === adminId) - Number(a.id === adminId)
  );
  const visibleUsers = sortedUsers.slice(0, MAX_VISIBLE_USERS);
  const hiddenUsers = sortedUsers.slice(MAX_VISIBLE_USERS);

  return (
    <div className="flex items-center -space-x-2 pr-1">
      {visibleUsers.map((user) => (
        <UserAvatar key={user.id} user={user} isHost={user.id === adminId} />
      ))}
      {hiddenUsers.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className={cn(
                avatarClassName,
                'relative flex items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50'
              )}
            >
              +{hiddenUsers.length}
              <span className="sr-only"> more online</span>
            </button>
          </TooltipTrigger>
          <TooltipContent>{hiddenUsers.map((user) => user.name).join(', ')}</TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
