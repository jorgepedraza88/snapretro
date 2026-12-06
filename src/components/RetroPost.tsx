import { useId, useState } from 'react';
import { ChevronDownIcon, ThumbsUpIcon, Trash2Icon } from 'lucide-react';

import { RetrospectivePost } from '@/types/Retro';
import { type PostStack } from '@/lib/categorization';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';

/** A post the current user can read, with its decrypted text. */
export interface VisiblePost {
  post: RetrospectivePost;
  text: string;
}

export interface PostActions {
  currentUserId: string;
  allowVotes: boolean;
  /** Messages are allowed: authors can delete their posts. */
  canPost: boolean;
  onVote: (postId: string, hasVoted: boolean) => void;
  onDelete: (postId: string) => void;
}

/** Looks like a second card behind the post (drawn with shadows, so it takes no room). */
const STACKED_CARD_CLASSES = 'shadow-[0_4px_0_-2px_var(--card),0_4px_0_-1px_var(--border)]';

function PostRow({
  post,
  text,
  currentUserId,
  allowVotes,
  canPost,
  onVote,
  onDelete
}: VisiblePost & PostActions) {
  const votes = post.votes.length;
  const hasVoted = post.votes.includes(currentUserId);
  const canVote = currentUserId !== post.userId && allowVotes;
  const canDestroyPost = currentUserId === post.userId && canPost;

  return (
    <div className="group/post flex items-start justify-between gap-3 py-2 pr-2 pl-3">
      <p className="min-w-0 py-1 leading-relaxed wrap-break-word whitespace-pre-wrap">{text}</p>
      <div className="flex shrink-0 items-center gap-0.5">
        {canVote ? (
          <Button
            variant="ghost"
            size="xs"
            aria-pressed={hasVoted}
            className={cn(
              'h-7 text-muted-foreground tabular-nums',
              hasVoted &&
                'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary dark:hover:bg-primary/15',
              !hasVoted &&
                votes === 0 &&
                'pointer-fine:opacity-0 pointer-fine:group-focus-within/post:opacity-100 pointer-fine:group-hover/post:opacity-100'
            )}
            onClick={() => onVote(post.id, hasVoted)}
          >
            <ThumbsUpIcon className={cn(hasVoted && 'fill-current')} />
            {votes > 0 && votes}
            <span className="sr-only">{hasVoted ? 'Remove your vote' : 'Vote'}</span>
          </Button>
        ) : (
          votes > 0 && (
            <span className="inline-flex h-7 items-center gap-1 px-2 text-xs font-medium text-muted-foreground tabular-nums">
              <ThumbsUpIcon className="size-3" />
              {votes}
              <span className="sr-only">votes</span>
            </span>
          )
        )}
        {canDestroyPost && (
          <Button
            variant="ghost"
            size="icon-xs"
            className="size-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive dark:hover:bg-destructive/10 pointer-fine:opacity-0 pointer-fine:group-focus-within/post:opacity-100 pointer-fine:group-hover/post:opacity-100"
            onClick={() => onDelete(post.id)}
          >
            <Trash2Icon />
            <span className="sr-only">Delete post</span>
          </Button>
        )}
      </div>
    </div>
  );
}

/** A post of the board. Its duplicates, if any, are stacked under it and shown on demand. */
export function RetroPost({
  item,
  duplicates = [],
  ...actions
}: { item: VisiblePost; duplicates?: VisiblePost[] } & PostActions) {
  const [showDuplicates, setShowDuplicates] = useState(false);
  const duplicatesId = useId();
  const isStack = duplicates.length > 0;

  return (
    <li
      className={cn(
        'rounded-lg border bg-card text-sm text-card-foreground',
        isStack ? STACKED_CARD_CLASSES : 'shadow-xs'
      )}
    >
      <PostRow {...item} {...actions} />
      {isStack && (
        <>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-expanded={showDuplicates}
            aria-controls={duplicatesId}
            className="mb-1.5 ml-1.5 text-muted-foreground"
            onClick={() => setShowDuplicates((show) => !show)}
          >
            <ChevronDownIcon
              data-icon="inline-start"
              className={cn('transition-transform', showDuplicates && 'rotate-180')}
            />
            {duplicates.length} similar
          </Button>
          <ul
            id={duplicatesId}
            hidden={!showDuplicates}
            aria-label="Similar posts"
            className="divide-y rounded-b-lg border-t bg-muted/50"
          >
            {duplicates.map((duplicate) => (
              <li key={duplicate.post.id}>
                <PostRow {...duplicate} {...actions} />
              </li>
            ))}
          </ul>
        </>
      )}
    </li>
  );
}

/** A category of a sorted column: its name, then its posts (stacked with their duplicates). */
export function PostGroup({
  title,
  stacks,
  ...actions
}: { title: string; stacks: PostStack<VisiblePost>[] } & PostActions) {
  const titleId = useId();
  const count = stacks.reduce((total, stack) => total + 1 + stack.duplicates.length, 0);

  return (
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 px-1 text-xs font-semibold text-muted-foreground">
        <span id={titleId} className="truncate">
          {title}
        </span>
        <span className="font-normal tabular-nums">
          {count}
          <span className="sr-only"> posts</span>
        </span>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </h3>
      <ul className="flex flex-col gap-2">
        {stacks.map((stack) => (
          <RetroPost
            key={stack.item.post.id}
            item={stack.item}
            duplicates={stack.duplicates}
            {...actions}
          />
        ))}
      </ul>
    </div>
  );
}
