import { LockIcon, ThumbsUpIcon } from 'lucide-react';

import { type RetrospectivePost, type RetrospectiveSection } from '@/types/Retro';
import { cn } from '@/lib/utils';
import { type UserPresence } from '@/stores/usePresenceStore';

/** Cards drawn per column; the rest are counted. */
const MAX_CARDS = 3;
/** Avatars drawn in the window bar before the guest's own. */
const MAX_AVATARS = 3;
/** Lengths of the placeholder text lines, so the cards do not all look the same. */
const LINE_WIDTHS = ['w-11/12', 'w-2/3', 'w-5/6', 'w-1/2', 'w-3/4', 'w-7/12'];

function initialOf(name: string) {
  return name.trim().slice(0, 1).toUpperCase();
}

/** A card whose text is hidden: it is encrypted until the guest joins and gets the key. */
function PlaceholderCard({ post, index }: { post: RetrospectivePost; index: number }) {
  const votes = post.votes.length;

  return (
    <div className="rounded-lg bg-card p-2 shadow-xs ring-1 ring-foreground/5">
      <div className={cn('h-1.5 rounded-full bg-muted-foreground/20', LINE_WIDTHS[index % 6])} />
      <div
        className={cn(
          'mt-1.5 h-1.5 rounded-full bg-muted-foreground/20',
          LINE_WIDTHS[(index + 3) % 6]
        )}
      />
      {votes > 0 && (
        <div className="mt-2 flex items-center gap-1 text-[0.625rem] leading-none font-medium text-muted-foreground tabular-nums">
          <ThumbsUpIcon className="size-2.5" />
          {votes}
        </div>
      )}
    </div>
  );
}

function PreviewColumn({ section }: { section: RetrospectiveSection }) {
  const { posts } = section;
  const hiddenCount = posts.length - MAX_CARDS;

  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-xl bg-surface p-2 sm:p-2.5">
      <div className="flex items-start justify-between gap-1.5 px-0.5">
        <span className="line-clamp-2 text-[0.6875rem] leading-snug font-semibold wrap-break-word sm:text-xs">
          {section.title}
          <span className="sr-only">
            : {posts.length} {posts.length === 1 ? 'card' : 'cards'}
          </span>
        </span>
        <span
          aria-hidden
          className="hidden shrink-0 rounded-full bg-background px-1.5 py-px text-[0.625rem] font-medium text-muted-foreground tabular-nums sm:inline"
        >
          {posts.length}
        </span>
      </div>

      <div aria-hidden className="flex flex-col gap-1.5">
        {posts.slice(0, MAX_CARDS).map((post, index) => (
          <PlaceholderCard key={post.id} post={post} index={index} />
        ))}
        {hiddenCount > 0 && (
          <span className="px-0.5 text-[0.625rem] font-medium text-muted-foreground">
            +{hiddenCount} more
          </span>
        )}
        {posts.length === 0 && (
          <div className="h-11 rounded-lg border border-dashed border-foreground/15" />
        )}
      </div>
    </li>
  );
}

interface BoardPreviewProps {
  name: string;
  sections: RetrospectiveSection[];
  onlineUsers: UserPresence[];
  adminId: string;
  /** What the guest has typed as their name so far. */
  guestName: string;
  className?: string;
}

/**
 * Picture of the retrospective the guest is about to enter: its real columns, how many cards
 * (and votes) each one has, and who is there. The text of the cards stays hidden: it is
 * encrypted, and the key only reaches participants.
 */
export function BoardPreview({
  name,
  sections,
  onlineUsers,
  adminId,
  guestName,
  className
}: BoardPreviewProps) {
  const cardCount = sections.reduce((total, section) => total + section.posts.length, 0);
  const hostFirst = [...onlineUsers].sort(
    (a, b) => Number(b.id === adminId) - Number(a.id === adminId)
  );
  const visibleUsers = hostFirst.slice(0, MAX_AVATARS);
  const hiddenUserCount = onlineUsers.length - visibleUsers.length;
  const guestInitial = initialOf(guestName);

  return (
    <figure aria-labelledby="board-preview-caption" className={cn('relative', className)}>
      <div
        aria-hidden
        className="absolute -inset-x-6 -inset-y-10 -z-10 bg-[radial-gradient(closest-side,color-mix(in_oklch,var(--primary)_22%,transparent),transparent)] blur-2xl"
      />

      <div className="overflow-hidden rounded-2xl bg-card shadow-2xl ring-1 shadow-primary/10 ring-foreground/10">
        <div aria-hidden className="flex items-center gap-3 border-b px-4 py-2.5">
          <div className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-muted-foreground/25" />
            <span className="size-2.5 rounded-full bg-muted-foreground/25" />
            <span className="size-2.5 rounded-full bg-muted-foreground/25" />
          </div>
          <span className="min-w-0 flex-1 truncate text-center text-xs font-medium text-muted-foreground">
            {name}
          </span>
          <div className="flex items-center gap-1">
            <div className="flex -space-x-1.5">
              {visibleUsers.map((user) => (
                <span
                  key={user.id}
                  className="flex size-6 items-center justify-center rounded-full bg-secondary text-[0.625rem] font-semibold text-secondary-foreground ring-2 ring-card"
                >
                  {initialOf(user.name)}
                </span>
              ))}
              {hiddenUserCount > 0 && (
                <span className="flex size-6 items-center justify-center rounded-full bg-muted text-[0.625rem] font-medium text-muted-foreground ring-2 ring-card">
                  +{hiddenUserCount}
                </span>
              )}
            </div>
            <span className="flex size-6 items-center justify-center rounded-full border border-dashed border-primary bg-card text-[0.625rem] font-semibold text-primary">
              {guestInitial || '?'}
            </span>
          </div>
        </div>

        <figcaption
          id="board-preview-caption"
          className="flex items-start gap-1.5 px-3 pt-3 text-xs text-muted-foreground sm:px-4 sm:pt-4"
        >
          <LockIcon aria-hidden className="mt-px size-3.5 shrink-0" />
          <span>
            {cardCount > 0 ? (
              <>
                <span className="font-medium text-foreground">
                  {cardCount} {cardCount === 1 ? 'card' : 'cards'} so far
                </span>
                , end-to-end encrypted. You&apos;ll read them once you join.
              </>
            ) : (
              'No cards yet. Everything you write is end-to-end encrypted.'
            )}
          </span>
        </figcaption>

        {/* Bottom padding leaves room for the guest's floating chip. */}
        <ul
          aria-label="Columns"
          className="grid gap-2 px-3 pt-3 pb-9 sm:gap-3 sm:px-4 sm:pb-10"
          style={{ gridTemplateColumns: `repeat(${sections.length}, minmax(0, 1fr))` }}
        >
          {sections.map((section) => (
            <PreviewColumn key={section.id} section={section} />
          ))}
        </ul>
      </div>

      <div
        aria-hidden
        className="absolute right-4 -bottom-5 flex max-w-[calc(100%-2rem)] items-center gap-2 rounded-full bg-popover py-1.5 pr-4 pl-1.5 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 sm:right-8"
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
          {guestInitial || '?'}
        </span>
        <span className="max-w-40 truncate font-medium">{guestName.trim() || 'You'}</span>
        <span className="shrink-0 text-muted-foreground">joining…</span>
      </div>
    </figure>
  );
}
