import { startTransition, useOptimistic, useRef, useState } from 'react';
import {
  HiPencil as EditIcon,
  HiTrash as RemoveIcon,
  HiHandThumbUp as VoteIcon,
  HiOutlineChatBubbleOvalLeftEllipsis as WritingIcon
} from 'react-icons/hi2';
import { MdKeyboardReturn as EnterIcon } from 'react-icons/md';
import { nanoid } from 'nanoid';
import { useShallow } from 'zustand/shallow';

import { RetrospectiveData, RetrospectiveSection } from '@/types/Retro';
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
import { Button } from './ui/button';
import { Card, CardDescription, CardTitle } from './ui/card';
import { Input } from './ui/input';

/** While typing, the `writing` broadcast is renewed at most this often (receivers expire it). */
const TYPING_BROADCAST_INTERVAL_MS = 2000;

interface RetroCardProps {
  title: string;
  description?: string;
  section: RetrospectiveSection;
  retrospectiveData: RetrospectiveData;
}

export function RetroCard({ title, description, section, retrospectiveData }: RetroCardProps) {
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
  const [newSectionTitle, setNewSectionTitle] = useState(title);

  const [optimisticTitle, addOptimisticTitle] = useOptimistic(section.title);
  const [optimisticPosts, addOptimisticPosts] = useOptimistic(section.posts);

  const retrospectiveId = section.retrospectiveId;
  const isCurrentUserAdmin = adminId === currentUser.id;

  const sortedPostsByVotes = optimisticPosts.sort((a, b) => b.votes.length - a.votes.length);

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
    const postContent = formData.get('content') as string;

    stopTypingBroadcast();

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

  return (
    <div className="h-full">
      <Card className="flex h-full flex-col justify-between bg-gray-100 pb-4 dark:bg-neutral-600">
        <div>
          <div className="group mb-2 rounded-t-lg bg-violet-100 p-2 dark:bg-neutral-700">
            <CardTitle className="flex items-center justify-between text-lg text-violet-900 dark:text-neutral-100">
              {isEditingSectionTitle ? (
                <form action={handleChangeSectionTitle}>
                  <Input
                    value={newSectionTitle}
                    className="w-full"
                    name="title"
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
                optimisticTitle
              )}
              {isCurrentUserAdmin && !isEditingSectionTitle && (
                <Button
                  size="icon"
                  className="bg-invisible invisible text-violet-900 hover:bg-violet-200 group-hover:visible"
                  onClick={() => setIsEditingSectionTitle(true)}
                >
                  <EditIcon size={24} className="shrink-0" />
                </Button>
              )}
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          <div>
            <form
              ref={postFormRef}
              action={handleSavePost}
              className="group mx-2 mb-4 flex items-center rounded-md border bg-white pr-2 focus-within:outline-[1px] focus-within:outline-offset-0 focus-within:ring-[1px] focus-within:ring-violet-500 dark:bg-neutral-800"
            >
              <Input
                disabled={!retrospectiveData.allowMessages}
                name="content"
                className="border-0 p-2 text-sm focus:outline-none focus-visible:outline-offset-0 focus-visible:ring-0 focus-visible:ring-offset-0"
                placeholder="Share your thoughts..."
                onChange={handleNewPostChange}
              />
              <Button type="submit" size="sm" variant="secondary" className="h-8 p-1.5 text-xs">
                <EnterIcon className="shrink-0" size={14} />
              </Button>
            </form>

            {sortedPostsByVotes.map((post) => {
              const hasVoted = post.votes.includes(currentUser.id);
              const canVote = currentUser.id !== post.userId && retrospectiveData.allowVotes;
              const canDetroyPost =
                currentUser.id === post.userId && retrospectiveData.allowMessages;

              const decryptedMessage = symmetricKey
                ? tryDecryptMessage(post.content, symmetricKey)
                : null;

              if (!decryptedMessage) {
                return null;
              }

              return (
                <Card key={post.id} className="group mx-2 my-2">
                  <div className="flex items-center justify-between gap-2 p-2 text-sm">
                    <p>{decryptedMessage}</p>
                    <div className="flex items-center gap-2">
                      <div className="mt-px text-xs">
                        {post.votes.length !== 0 && `+${post.votes.length}`}
                      </div>
                      {canVote && (
                        <Button
                          variant="ghost"
                          className={cn('invisible h-auto p-1.5 group-hover:visible', {
                            'visible text-violet-500': hasVoted
                          })}
                          onClick={() => handlePostVoting(post.id, hasVoted)}
                        >
                          <VoteIcon className="shrink-0" />
                        </Button>
                      )}
                      {canDetroyPost && (
                        <Button
                          variant="ghost"
                          className="h-auto p-1.5"
                          onClick={() => handleDestroyPost(post.id)}
                        >
                          <RemoveIcon className="shrink-0" />
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      </Card>
      {isSomeoneElseTyping && (
        <div className="mb-2 mt-2 flex gap-1">
          <WritingIcon className="text-gray-500" />
          <span className="text-xs text-gray-500">Typing...</span>
        </div>
      )}
    </div>
  );
}
