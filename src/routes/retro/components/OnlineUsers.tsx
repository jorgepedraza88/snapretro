import { CrownIcon } from 'lucide-react';
import { useShallow } from 'zustand/shallow';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { usePresenceStore, type UserPresence } from '@/stores/usePresenceStore';

/** Avatars shown before collapsing the rest into a "+N" bubble. */
const MAX_VISIBLE_USERS = 5;

interface UserAvatarProps {
  user: UserPresence;
  isHost: boolean;
  className: string;
}

function UserAvatar({ user, isHost, className }: UserAvatarProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="relative rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Avatar className={className}>
            <AvatarFallback
              aria-hidden
              className="bg-secondary text-xs font-semibold text-secondary-foreground"
            >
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

interface UserAvatarStackProps {
  users: UserPresence[];
  adminId: string | null;
  /** Size and ring of each avatar; the ring takes the color of what the stack sits on. */
  avatarClassName?: string;
  className?: string;
}

/** Overlapping avatars, host first (with a crown), names in tooltips, the rest as "+N". */
export function UserAvatarStack({
  users,
  adminId,
  avatarClassName = 'size-8 ring-2 ring-background',
  className
}: UserAvatarStackProps) {
  const sortedUsers = [...users].sort(
    (a, b) => Number(b.id === adminId) - Number(a.id === adminId)
  );
  const visibleUsers = sortedUsers.slice(0, MAX_VISIBLE_USERS);
  const hiddenUsers = sortedUsers.slice(MAX_VISIBLE_USERS);

  return (
    <div className={cn('flex items-center -space-x-2', className)}>
      {visibleUsers.map((user) => (
        <UserAvatar
          key={user.id}
          user={user}
          isHost={user.id === adminId}
          className={avatarClassName}
        />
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

  return <UserAvatarStack users={onlineUsers} adminId={adminId} className="pr-1" />;
}
