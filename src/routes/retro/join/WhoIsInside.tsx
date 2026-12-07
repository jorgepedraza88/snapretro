import { UsersIcon } from 'lucide-react';

import { type LobbyPresence } from '@/hooks/useLobbyPresence';
import { countPeople, formatNames } from '@/lib/lobby';
import { cn } from '@/lib/utils';
import { UserAvatarStack } from '@/routes/retro/components/OnlineUsers';

const panelClassName =
  'flex min-h-18 items-center gap-4 rounded-xl bg-card/80 px-4 py-3 shadow-xs ring-1 ring-foreground/10 backdrop-blur-sm';

function LiveDot() {
  return (
    <span aria-hidden className="relative flex size-2 shrink-0">
      <span className="absolute inline-flex size-full rounded-full bg-primary opacity-60 motion-safe:animate-ping" />
      <span className="relative inline-flex size-2 rounded-full bg-primary" />
    </span>
  );
}

interface WhoIsInsideProps {
  lobby: LobbyPresence;
  adminId: string;
  className?: string;
}

/** The host and how many people are already in the retrospective, live. */
export function WhoIsInside({ lobby, adminId, className }: WhoIsInsideProps) {
  const { status, onlineUsers } = lobby;

  // Without Realtime we cannot tell, and an empty room would be a guess.
  if (status === 'unavailable') {
    return null;
  }

  if (status === 'connecting') {
    return (
      <div className={cn(panelClassName, className)}>
        <div aria-hidden className="flex -space-x-2">
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              className="size-9 rounded-full bg-muted ring-2 ring-card motion-safe:animate-pulse"
            />
          ))}
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          Checking who&apos;s in…
        </p>
      </div>
    );
  }

  const host = onlineUsers.find((user) => user.id === adminId);
  const count = onlineUsers.length;

  return (
    <div className={cn(panelClassName, className)}>
      {count > 0 ? (
        <UserAvatarStack
          users={onlineUsers}
          adminId={adminId}
          avatarClassName="size-9 ring-2 ring-card"
          className="shrink-0"
        />
      ) : (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-foreground/25 text-muted-foreground">
          <UsersIcon className="size-4" />
        </span>
      )}

      <div role="status" className="grid min-w-0 gap-0.5">
        <p className="truncate text-sm font-medium">
          {count === 0 && <>Nobody&apos;s in yet</>}
          {host && (
            <>
              Hosted by <span className="font-semibold">{host.name}</span>
            </>
          )}
          {count > 0 && !host && <>{countPeople(count)} already in</>}
        </p>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          {count === 0 ? (
            <>You&apos;ll be the first to arrive</>
          ) : (
            <>
              <LiveDot />
              <span className="truncate">
                {host && count === 1 && <>{host.name} is waiting for you</>}
                {host && count > 1 && <>{countPeople(count)} are already in</>}
                {!host && formatNames(onlineUsers.map((user) => user.name))}
              </span>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
