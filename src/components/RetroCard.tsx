import { memo, startTransition, useOptimistic, useRef, useState } from 'react';
import { CornerDownLeftIcon, PencilIcon } from 'lucide-react';
import { nanoid } from 'nanoid';
import { toast } from 'sonner';
import { useShallow } from 'zustand/shallow';

import { RetrospectiveSection } from '@/types/Retro';
import {
  useCreatePostMutation,
  useDeletePostMutation
} from '@/hooks/api/mutation/usePostMutations';
import { useUpdateSectionTitleMutation } from '@/hooks/api/mutation/useSectionMutations';
import { useAddVoteMutation, useRemoveVoteMutation } from '@/hooks/api/mutation/useVoteMutations';
import { useRealtimeActions } from '@/hooks/useRealtimeActions';
import { groupColumnPosts } from '@/lib/categorization';
import { encryptMessage, tryDecryptMessage } from '@/lib/cryptoClient';
import { cn } from '@/lib/utils';
import { usePresenceStore } from '@/stores/usePresenceStore';
import { useTypingStore } from '@/stores/useTypingStore';
import { PostGroup, RetroPost, type PostActions, type VisiblePost } from './RetroPost';
import { ColumnDragHandle, SORTABLE_CARD_CLASSES } from './SortableColumn';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Input } from './ui/input';

/** While typing, the `writing` broadcast is renewed at most this often (receivers expire it). */
const TYPING_BROADCAST_INTERVAL_MS = 2000;

/** Heading of the posts added to a sorted column after the last sort. */
const UNSORTED_GROUP_TITLE = 'Added after sorting';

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

  // Posts encrypted with another key cannot be read and are hidden. Oldest first.
  const visiblePosts: VisiblePost[] = optimisticPosts.flatMap((post) => {
    const text = symmetricKey ? tryDecryptMessage(post.content, symmetricKey) : null;
    return text ? [{ post, text }] : [];
  });

  // Once the host sorts the cards, the column shows them by category (see categorization.ts).
  const groups =
    section.categories.length > 0
      ? groupColumnPosts(
          visiblePosts,
          section.categories.map((category) => ({
            id: category.id,
            name: (symmetricKey && tryDecryptMessage(category.name, symmetricKey)) || 'Untitled'
          }))
        )
      : null;

  // Most voted first. Array.prototype.sort is stable, so ties keep the creation order.
  const postsByVotes = [...visiblePosts].sort((a, b) => b.post.votes.length - a.post.votes.length);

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
        votes: [],
        categoryId: null,
        duplicateOf: null
      };

      // Shown until the action ends, i.e. once the saved post has been fetched (see
      // useCreatePostMutation). If that refetch lands first, the saved post, with the same
      // ciphertext, takes its place instead of showing twice.
      addOptimisticPosts((prev) =>
        prev.some((post) => post.content === encryptedContent) ? prev : [...prev, newPost]
      );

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

  // Deleting and voting show at once and stay shown while the async transition is pending, which
  // lasts until the saved data has been fetched (see the mutations). If saving fails, the change
  // goes away by itself.
  const handleDestroyPost = (postId: string) => {
    startTransition(async () => {
      addOptimisticPosts((prev) => prev.filter((post) => post.id !== postId));

      try {
        await deletePostMutation.mutateAsync({ retrospectiveId, postId });
        revalidatePageBroadcast(retrospectiveId);
      } catch (error) {
        console.error('Error deleting post:', error);
        toast.error('Could not delete the post');
      }
    });
  };

  const handleChangeSectionTitle = async () => {
    addOptimisticTitle(newSectionTitle);

    try {
      await updateSectionTitleMutation.mutateAsync({
        retrospectiveId,
        sectionId: section.id,
        name: newSectionTitle
      });
      revalidatePageBroadcast(retrospectiveId);
    } catch (error) {
      console.error('Error renaming column:', error);
      toast.error('Could not rename the column');
    }

    setIsEditingSectionTitle(false);
  };

  const handlePostVoting = (postId: string, hasVoted: boolean) => {
    // Idempotent: if the refetch lands before the transition ends, this runs again on its data,
    // which already has the vote.
    const updateVotes = (votes: string[]) =>
      hasVoted
        ? votes.filter((id) => id !== currentUser.id)
        : votes.includes(currentUser.id)
          ? votes
          : [...votes, currentUser.id];

    startTransition(async () => {
      addOptimisticPosts((prev) =>
        prev.map((post) =>
          post.id === postId ? { ...post, votes: updateVotes(post.votes) } : post
        )
      );

      try {
        const vote = { retrospectiveId, postId, userId: currentUser.id };
        if (hasVoted) {
          await removeVoteMutation.mutateAsync(vote);
        } else {
          await addVoteMutation.mutateAsync(vote);
        }
        revalidatePageBroadcast(retrospectiveId);
      } catch (error) {
        console.error('Error voting:', error);
        toast.error('Could not save your vote');
      }
    });
  };

  const canPost = allowMessages;

  const postActions: PostActions = {
    currentUserId: currentUser.id,
    allowVotes,
    canPost,
    onVote: handlePostVoting,
    onDelete: handleDestroyPost
  };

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
        ) : groups ? (
          <div className="flex flex-col gap-4 p-3">
            {groups.uncategorized.length > 0 && (
              <PostGroup
                title={UNSORTED_GROUP_TITLE}
                stacks={groups.uncategorized}
                {...postActions}
              />
            )}
            {groups.categories.map((category) => (
              <PostGroup
                key={category.id}
                title={category.name}
                stacks={category.stacks}
                {...postActions}
              />
            ))}
          </div>
        ) : (
          <ul className="flex flex-col gap-2 p-3">
            {postsByVotes.map((item) => (
              <RetroPost key={item.post.id} item={item} {...postActions} />
            ))}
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
