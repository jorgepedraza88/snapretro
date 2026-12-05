import { memo, startTransition, useOptimistic, useRef, useState } from 'react';
import { CornerDownLeftIcon, PencilIcon, ThumbsUpIcon, Trash2Icon } from 'lucide-react';
import { nanoid } from 'nanoid';
import { useShallow } from 'zustand/shallow';

import { RetrospectiveSection } from '@/types/Retro';
import {
  useCreatePostMutation,
  useDeletePostMutation
} from '@/hooks/api/mutation/usePostMutations';
import { useUpdateSectionTitleMutation } from '@/hooks/api/mutation/useSectionMutations';
import { useAddVoteMutation, useRemoveVoteMutation } from '@/hooks/api/mutation/useVoteMutations';
import { useRealtimeActions } from '@/hooks/useRealtimeActions';
import { encryptMessage, tryDecryptMessage } from '@/lib/cryptoClient';
import { cn } from '@/lib/utils';
import { usePresenceStore } from '@/stores/usePresenceStore';
import { useTypingStore } from '@/stores/useTypingStore';
import { ColumnDragHandle, SORTABLE_CARD_CLASSES } from './SortableColumn';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Input } from './ui/input';

/** While typing, the `writing` broadcast is renewed at most this often (receivers expire it). */
const TYPING_BROADCAST_INTERVAL_MS = 2000;

interface RetroCardProps {
  description?: string;
  section: RetrospectiveSection;
  allowMessages: boolean;
  allowVotes: boolean;
}

/**
 * One column of the board. Memoized with primitive props: reordering the columns, or a refetch
 * that leaves this section untouched (React Query keeps its object), does not re-render it, so its
 * posts are not decrypted again.
 */
export const RetroCard = memo(function RetroCard({
  description,
  section,
  allowMessages,
  allowVotes
}: RetroCardProps) {
  const { currentUser, adminId, symmetricKey } = usePresenceStore(
    useShallow((state) => ({
      symmetricKey: state.symmetricKey,
      adminId: state.adminId,
      currentUser: state.currentUser
    }))
  );

  const { writingAction, revalidatePageBroadcast } = useRealtimeActions();
  const postFormRef = useRef<HTMLFormElement>(null);
  const lastTypingBroadcastRef = useRef(0);
  const isSomeoneElseTyping = useTypingStore(
    (state) => (state.typingBySection[section.id]?.length ?? 0) > 0
  );

  const createPostMutation = useCreatePostMutation();
  const deletePostMutation = useDeletePostMutation();
  const addVoteMutation = useAddVoteMutation();
  const removeVoteMutation = useRemoveVoteMutation();
  const updateSectionTitleMutation = useUpdateSectionTitleMutation();

  const [isEditingSectionTitle, setIsEditingSectionTitle] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState(section.title);

  const [optimisticTitle, addOptimisticTitle] = useOptimistic(section.title);
  const [optimisticPosts, addOptimisticPosts] = useOptimistic(section.posts);

  const retrospectiveId = section.retrospectiveId;
  const isCurrentUserAdmin = adminId === currentUser.id;

  // Copy before sorting: these arrays come from the query cache.
  const sortedPostsByVotes = [...optimisticPosts].sort((a, b) => b.votes.length - a.votes.length);

  // Posts encrypted with another key cannot be read and are hidden.
  const visiblePosts = sortedPostsByVotes.flatMap((post) => {
    const text = symmetricKey ? tryDecryptMessage(post.content, symmetricKey) : null;
    return text ? [{ post, text }] : [];
  });

  const stopTypingBroadcast = () => {
    if (lastTypingBroadcastRef.current === 0) {
      return;
    }

    lastTypingBroadcastRef.current = 0;
    writingAction(retrospectiveId, section.id, currentUser.id, 'stop');
  };

  const handleNewPostChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.value === '') {
      stopTypingBroadcast();
      return;
    }

    const now = Date.now();
    if (now - lastTypingBroadcastRef.current >= TYPING_BROADCAST_INTERVAL_MS) {
      lastTypingBroadcastRef.current = now;
      writingAction(retrospectiveId, section.id, currentUser.id, 'start');
    }
  };

  const handleSavePost = async (formData: FormData) => {
    const postContent = (formData.get('content') as string).trim();

    stopTypingBroadcast();

    if (!postContent) {
      return;
    }

    try {
      const temporalId = nanoid(5);

      if (!symmetricKey) {
        throw new Error('Symmetric key not found');
      }

      const encryptedContent = encryptMessage(postContent, symmetricKey);

      const newPost = {
        id: temporalId,
        userId: currentUser.id,
        content: encryptedContent,
        votes: []
      };

      addOptimisticPosts((prev) => [...prev, { ...newPost, content: encryptedContent }]);

      postFormRef.current?.reset();

      await createPostMutation.mutateAsync({
        retrospectiveId,
        sectionId: section.id,
        userId: newPost.userId,
        content: newPost.content
      });

      revalidatePageBroadcast(retrospectiveId);
    } catch (error) {
      console.error('Error creating post:', error);
    }
  };

  const handleDestroyPost = async (postId: string) => {
    startTransition(() => {
      addOptimisticPosts((prev) => prev.filter((post) => post.id !== postId));
    });

    await deletePostMutation.mutateAsync({ retrospectiveId, postId });

    revalidatePageBroadcast(retrospectiveId);
  };

  const handleChangeSectionTitle = async () => {
    addOptimisticTitle(newSectionTitle);

    await updateSectionTitleMutation.mutateAsync({
      retrospectiveId,
      sectionId: section.id,
      name: newSectionTitle
    });

    revalidatePageBroadcast(retrospectiveId);

    setIsEditingSectionTitle(false);
  };

  const handlePostVoting = async (postId: string, hasVoted: boolean) => {
    if (hasVoted) {
      startTransition(() => {
        addOptimisticPosts((prev) =>
          prev.map((post) => {
            if (post.id === postId) {
              return {
                ...post,
                votes: post.votes.filter((id) => id !== currentUser.id)
              };
            }
            return post;
          })
        );
      });
      await removeVoteMutation.mutateAsync({ retrospectiveId, postId, userId: currentUser.id });

      revalidatePageBroadcast(retrospectiveId);
    } else {
      startTransition(() => {
        addOptimisticPosts((prev) =>
          prev.map((post) => {
            if (post.id === postId) {
              return {
                ...post,
                votes: [...post.votes, currentUser.id]
              };
            }
            return post;
          })
        );
      });
      await addVoteMutation.mutateAsync({ retrospectiveId, postId, userId: currentUser.id });
      revalidatePageBroadcast(retrospectiveId);
    }
  };

  const canPost = allowMessages;

  return (
    <div className="flex flex-1 flex-col">
      <section
        className={cn(
          'flex flex-1 flex-col rounded-xl border bg-surface md:min-h-72',
          SORTABLE_CARD_CLASSES
        )}
      >
        <header className="group/title flex min-h-14 items-center justify-between gap-2 px-4 pt-3 pb-2">
          {isEditingSectionTitle ? (
            <form action={handleChangeSectionTitle} className="flex-1">
              <Input
                value={newSectionTitle}
                className="h-8 bg-card font-semibold"
                name="title"
                aria-label="Column name"
                onChange={(e) => setNewSectionTitle(e.target.value)}
                onBlur={() => setIsEditingSectionTitle(false)}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setIsEditingSectionTitle(false);
                  }
                }}
              />
            </form>
          ) : (
            <h2 className="flex min-w-0 items-center gap-2 font-heading text-sm font-semibold">
              <span className="truncate">{optimisticTitle}</span>
              <Badge variant="secondary" className="tabular-nums">
                {visiblePosts.length}
              </Badge>
            </h2>
          )}
          {isCurrentUserAdmin && !isEditingSectionTitle && (
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                size="icon-sm"
                variant="ghost"
                className="text-muted-foreground pointer-fine:opacity-0 pointer-fine:group-hover/title:opacity-100 pointer-fine:focus-visible:opacity-100"
                onClick={() => setIsEditingSectionTitle(true)}
              >
                <PencilIcon />
                <span className="sr-only">Rename column</span>
              </Button>
              {/* The dragged column has no hover (pointer-events: none), so keep the grip shown. */}
              <ColumnDragHandle
                title={optimisticTitle}
                className="text-muted-foreground pointer-fine:opacity-0 pointer-fine:group-hover/title:opacity-100 pointer-fine:focus-visible:opacity-100 pointer-fine:in-data-[dnd-dragging]:opacity-100"
              />
            </div>
          )}
        </header>
        {description && <p className="px-4 pb-2 text-sm text-muted-foreground">{description}</p>}

        <form ref={postFormRef} action={handleSavePost} className="px-3">
          <div className="flex items-center gap-1 rounded-lg border bg-card p-1 shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-disabled:opacity-60">
            <Input
              disabled={!canPost}
              name="content"
              aria-label={`New post in ${optimisticTitle}`}
              autoComplete="off"
              className="h-8 border-0 bg-transparent shadow-none focus-visible:ring-0 disabled:opacity-100 dark:bg-transparent"
              placeholder={canPost ? 'Share your thoughts...' : 'The host has paused new posts'}
              onChange={handleNewPostChange}
            />
            <Button type="submit" size="icon-sm" variant="secondary" disabled={!canPost}>
              <CornerDownLeftIcon />
              <span className="sr-only">Add post</span>
            </Button>
          </div>
        </form>

        {visiblePosts.length === 0 ? (
          <p className="m-3 flex flex-1 items-center justify-center rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            No posts yet
          </p>
        ) : (
          <ul className="flex flex-col gap-2 p-3">
            {visiblePosts.map(({ post, text }) => {
              const votes = post.votes.length;
              const hasVoted = post.votes.includes(currentUser.id);
              const canVote = currentUser.id !== post.userId && allowVotes;
              const canDestroyPost = currentUser.id === post.userId && canPost;

              return (
                <li
                  key={post.id}
                  className="group/post flex items-start justify-between gap-3 rounded-lg border bg-card py-2 pr-2 pl-3 text-sm text-card-foreground shadow-xs"
                >
                  <p className="min-w-0 py-1 leading-relaxed wrap-break-word whitespace-pre-wrap">
                    {text}
                  </p>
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
                        onClick={() => handlePostVoting(post.id, hasVoted)}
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
                        onClick={() => handleDestroyPost(post.id)}
                      >
                        <Trash2Icon />
                        <span className="sr-only">Delete post</span>
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <p
        aria-live="polite"
        className={cn(
          'mt-2 flex h-4 items-center gap-1.5 px-1 text-xs text-muted-foreground transition-opacity',
          !isSomeoneElseTyping && 'opacity-0'
        )}
      >
        {isSomeoneElseTyping && (
          <>
            <span className="flex gap-0.5" aria-hidden>
              <span className="size-1 animate-bounce rounded-full bg-current [animation-delay:-0.3s]" />
              <span className="size-1 animate-bounce rounded-full bg-current [animation-delay:-0.15s]" />
              <span className="size-1 animate-bounce rounded-full bg-current" />
            </span>
            Typing...
          </>
        )}
      </p>
    </div>
  );
});
