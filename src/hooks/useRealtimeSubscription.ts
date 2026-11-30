import { useEffect } from 'react';
import { RealtimeChannel } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';

import { type RetrospectiveData } from '@/types/Retro';
import { retrospectiveQueryKey } from '@/hooks/api/query/useRetrospectiveQuery';
import REALTIME_EVENT_KEYS from '@/constants/realtimeEventKeys';
import { createRealtimeChannel } from '@/lib/realtimeChannel';
import { setRetrospectiveAdmin } from '@/lib/retrospectiveApi';
import { useAdminStore } from '@/stores/useAdminStore';
import { usePresenceStore, UserPresence } from '@/stores/usePresenceStore';
import { useRetroSummaryStore } from '@/stores/useRetroSummaryStore';
import { useTypingStore } from '@/stores/useTypingStore';
import { supabase } from '@/supabaseClient';
import { useToast } from './useToast';

/** How long the host may be offline (e.g. reloading the page) before someone else takes over. */
const HOST_GRACE_PERIOD_MS = 5000;
/** A `writing` broadcast shows "Typing..." for this long unless the writer renews it. */
const TYPING_TIMEOUT_MS = 6000;

/** One entry per online user (the same user can be connected from several tabs). */
function getOnlineUsers(channel: RealtimeChannel): UserPresence[] {
  const users = new Map<string, UserPresence>();

  for (const user of Object.values(channel.presenceState<UserPresence>()).flat()) {
    const known = users.get(user.id);
    if (!known || (user.joinedAt ?? Infinity) < (known.joinedAt ?? Infinity)) {
      users.set(user.id, user);
    }
  }

  return [...users.values()];
}

/** The user connected the longest; every client sees the same presence data, so all agree. */
function pickNextHost(users: UserPresence[]): UserPresence | undefined {
  return [...users].sort(
    (a, b) => (a.joinedAt ?? Infinity) - (b.joinedAt ?? Infinity) || a.id.localeCompare(b.id)
  )[0];
}

/**
 * Joins the retrospective's Realtime channel: presence (who is online, who hosts) and the
 * broadcasts that keep every participant in sync. Handlers read the stores when an event
 * arrives, so they always act on the current host, key and user.
 */
export const useRealtimeSubscription = (retrospectiveData: RetrospectiveData) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const retrospectiveId = retrospectiveData.id;
  const currentUserId = usePresenceStore((state) => state.currentUser.id);

  useEffect(() => {
    usePresenceStore.getState().enterRetrospective(retrospectiveId);
  }, [retrospectiveId]);

  // The database decides who hosts; a host change is saved there and then refetched.
  useEffect(() => {
    usePresenceStore.getState().setAdminId(retrospectiveData.adminId);
  }, [retrospectiveId, retrospectiveData.adminId]);

  useEffect(() => {
    const topic = `retrospective:${retrospectiveId}`;
    const joinedAt = Date.now();
    const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
    let hostTimer: ReturnType<typeof setTimeout> | undefined;
    let channel: RealtimeChannel | undefined;
    let hasSynced = false;
    let cancelled = false;

    const presence = () => usePresenceStore.getState();

    const refetchRetrospective = () =>
      queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) });

    const broadcast = (event: string, payload: Record<string, unknown>) => {
      void channel?.send({ type: 'broadcast', event, payload });
    };

    const stopTyping = (sectionId: string, userId: string) => {
      const timerKey = `${sectionId}:${userId}`;
      clearTimeout(typingTimers.get(timerKey));
      typingTimers.delete(timerKey);
      useTypingStore.getState().setTyping(sectionId, userId, false);
    };

    const startTyping = (sectionId: string, userId: string) => {
      const timerKey = `${sectionId}:${userId}`;
      clearTimeout(typingTimers.get(timerKey));
      typingTimers.set(
        timerKey,
        setTimeout(() => stopTyping(sectionId, userId), TYPING_TIMEOUT_MS)
      );
      useTypingStore.getState().setTyping(sectionId, userId, true);
    };

    const stopTypingEverywhere = (userId: string) => {
      for (const timerKey of [...typingTimers.keys()]) {
        const [sectionId, typingUserId] = timerKey.split(':');
        if (typingUserId === userId) {
          stopTyping(sectionId, userId);
        }
      }
    };

    const isHostOnline = (ch: RealtimeChannel) => {
      const { adminId } = presence();
      return !!adminId && getOnlineUsers(ch).some((user) => user.id === adminId);
    };

    // Checks again after the grace period, while the retrospective has no host online.
    const watchHost = (ch: RealtimeChannel) => {
      if (isHostOnline(ch)) {
        clearTimeout(hostTimer);
        hostTimer = undefined;
      } else if (!hostTimer) {
        hostTimer = setTimeout(() => {
          hostTimer = undefined;
          void takeOverIfHostLeft(ch);
        }, HOST_GRACE_PERIOD_MS);
      }
    };

    // The longest-present user saves themselves as host and tells the others.
    const takeOverIfHostLeft = async (ch: RealtimeChannel) => {
      const retrospective = queryClient.getQueryData<RetrospectiveData>(
        retrospectiveQueryKey(retrospectiveId)
      );

      if (cancelled || isHostOnline(ch) || retrospective?.status === 'ended') {
        return;
      }

      const nextHost = pickNextHost(getOnlineUsers(ch));

      if (nextHost && nextHost.id === presence().currentUser.id) {
        try {
          await setRetrospectiveAdmin(retrospectiveId, nextHost.id);
          broadcast(REALTIME_EVENT_KEYS.ASSIGN_NEW_ADMIN, { newAdminId: nextHost.id });
          toast({ title: 'You are now the host' });
        } catch (error) {
          console.error('Could not take over as host:', error);
        }
      }

      // Also picks up a host change we missed (e.g. while joining). Keep watching until the
      // new host shows up.
      await refetchRetrospective();
      if (!cancelled) {
        watchHost(ch);
      }
    };

    const subscribe = async () => {
      const ch = await createRealtimeChannel(topic, {
        config: { presence: { key: currentUserId } }
      });

      if (cancelled) {
        void supabase.removeChannel(ch);
        return;
      }

      channel = ch;

      ch.on('presence', { event: 'sync' }, () => {
        hasSynced = true;
        const onlineUsers = getOnlineUsers(ch);
        presence().updateOnlineUsers(onlineUsers);
        onlineUsers.forEach((user) => presence().addToParticipantHistory(user));
        watchHost(ch);
      })
        .on('presence', { event: 'join' }, ({ key, newPresences }) => {
          const { currentUser, symmetricKey } = presence();

          if (key === currentUser.id) {
            return;
          }

          // Everyone holding the key hands it over, so newcomers get it even after the host
          // left, and a participant who reloaded the page gets it back.
          if (symmetricKey) {
            broadcast(REALTIME_EVENT_KEYS.DISTRIBUTE_KEY, { symmetricKey });
          }

          // Before the first sync, these are the people who were already here.
          if (hasSynced) {
            toast({ title: `${newPresences[0]?.name} joined` });
            // Their changes from before they (re)joined were not announced.
            void refetchRetrospective();
          }
        })
        .on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
          // Still online in another tab.
          if (key === presence().currentUser.id || getOnlineUsers(ch).some((u) => u.id === key)) {
            return;
          }

          stopTypingEverywhere(key);
          toast({ title: `${leftPresences[0]?.name} left` });
        })
        .on('broadcast', { event: REALTIME_EVENT_KEYS.ASSIGN_NEW_ADMIN }, ({ payload }) => {
          const newHost = getOnlineUsers(ch).find((user) => user.id === payload.newAdminId);
          void refetchRetrospective();
          toast({ title: `${newHost?.name ?? 'Someone else'} is now the host` });
        })
        .on('broadcast', { event: REALTIME_EVENT_KEYS.REVALIDATE }, () => {
          void refetchRetrospective();
        })
        .on('broadcast', { event: REALTIME_EVENT_KEYS.END_RETRO }, ({ payload }) => {
          const { currentUser, adminId } = presence();

          if (currentUser.id !== adminId) {
            useRetroSummaryStore.getState().setDisplayedContent(payload.finalSummary);
            void refetchRetrospective();
          }
        })
        .on('broadcast', { event: REALTIME_EVENT_KEYS.DISCONNECT_USER }, ({ payload }) => {
          const { userId } = payload;
          const { currentUser, setCurrentUser, updateOnlineUsers } = presence();
          const onlineUsers = getOnlineUsers(ch);

          if (userId === currentUser.id) {
            setCurrentUser({ ...currentUser, hasBeenDisconnected: true });
            void ch.untrack();
            return;
          }

          updateOnlineUsers(onlineUsers.filter((user) => user.id !== userId));
          const user = onlineUsers.find((onlineUser) => onlineUser.id === userId);
          toast({
            title: `${user?.name} has been kicked from the session`,
            variant: 'destructive'
          });
        })
        .on('broadcast', { event: REALTIME_EVENT_KEYS.TIMER }, ({ payload }) => {
          useAdminStore.getState().setTimerState(payload.timerState);
        })
        .on('broadcast', { event: REALTIME_EVENT_KEYS.RESET_TIMER }, ({ payload }) => {
          const { setTimerState, setTimeLeft } = useAdminStore.getState();
          setTimerState('off');
          setTimeLeft(payload.defaultTime);
        })
        .on('broadcast', { event: REALTIME_EVENT_KEYS.DISTRIBUTE_KEY }, ({ payload }) => {
          const { symmetricKey, setSymmetricKey } = presence();

          if (!symmetricKey && typeof payload.symmetricKey === 'string') {
            setSymmetricKey(payload.symmetricKey);
          }
        })
        .on('broadcast', { event: REALTIME_EVENT_KEYS.WRITING }, ({ payload }) => {
          startTyping(payload.sectionId, payload.userId);
        })
        .on('broadcast', { event: REALTIME_EVENT_KEYS.STOP_WRITING }, ({ payload }) => {
          stopTyping(payload.sectionId, payload.userId);
        });

      ch.subscribe(async (status) => {
        if (status !== 'SUBSCRIBED' || cancelled) {
          return;
        }

        // Also runs after a reconnection; joinedAt stays the same so the user keeps their
        // place in the host succession.
        const { currentUser } = presence();
        await ch.track({
          id: currentUser.id,
          name: currentUser.name,
          avatarUrl: currentUser.avatarUrl,
          joinedAt
        });
        presence().setChannel(ch);
        presence().addToParticipantHistory(currentUser);
        // Catch up on what changed while we were not listening (cached data, reconnections).
        void refetchRetrospective();
      });
    };

    void subscribe();

    return () => {
      cancelled = true;
      clearTimeout(hostTimer);
      typingTimers.forEach((timer) => clearTimeout(timer));
      useTypingStore.getState().reset();
      presence().setChannel(null);

      if (channel) {
        supabase.removeChannel(channel).catch((err) => console.error('Cleanup error:', err));
      }
    };
  }, [retrospectiveId, currentUserId, queryClient, toast]);
};
