import { useEffect, useState } from 'react';
import { type RealtimeChannel } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';

import { retrospectiveQueryKey } from '@/hooks/api/query/useRetrospectiveQuery';
import REALTIME_EVENT_KEYS from '@/constants/realtimeEventKeys';
import { getOnlineUsers } from '@/lib/presence';
import { createRealtimeChannel } from '@/lib/realtimeChannel';
import { type UserPresence } from '@/stores/usePresenceStore';
import { supabase } from '@/supabaseClient';

export type LobbyStatus = 'connecting' | 'live' | 'unavailable';

export interface LobbyPresence {
  /** `unavailable` when Realtime cannot be reached: the page then says nothing about who is in. */
  status: LobbyStatus;
  /** Participants inside the retrospective (other visitors still choosing a name are not). */
  onlineUsers: UserPresence[];
}

/**
 * Who is inside the retrospective, for someone who has not joined yet. Listens to the
 * retrospective's channel without tracking presence: the visitor is invisible, so nobody greets
 * them, hands them the key or counts them for the host succession until they join (then
 * useRealtimeSubscription takes over the channel). Also refetches the retrospective when the
 * participants announce a change (a new host, new cards, renamed columns, the end).
 */
export function useLobbyPresence(retrospectiveId: string): LobbyPresence {
  const queryClient = useQueryClient();
  const [lobby, setLobby] = useState<LobbyPresence>({ status: 'connecting', onlineUsers: [] });

  useEffect(() => {
    let channel: RealtimeChannel | undefined;
    let cancelled = false;

    const refetchRetrospective = () => {
      void queryClient.invalidateQueries({ queryKey: retrospectiveQueryKey(retrospectiveId) });
    };

    const watch = async () => {
      const ch = await createRealtimeChannel(`retrospective:${retrospectiveId}`);

      if (cancelled) {
        void supabase.removeChannel(ch);
        return;
      }

      channel = ch;

      ch.on('presence', { event: 'sync' }, () => {
        setLobby({ status: 'live', onlineUsers: getOnlineUsers(ch) });
      })
        .on('broadcast', { event: REALTIME_EVENT_KEYS.ASSIGN_NEW_ADMIN }, refetchRetrospective)
        .on('broadcast', { event: REALTIME_EVENT_KEYS.REVALIDATE }, refetchRetrospective)
        .on('broadcast', { event: REALTIME_EVENT_KEYS.END_RETRO }, refetchRetrospective)
        .subscribe((status) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            setLobby((current) => ({ ...current, status: 'unavailable' }));
          }
        });
    };

    void watch();

    return () => {
      cancelled = true;

      if (channel) {
        supabase.removeChannel(channel).catch((err) => console.error('Cleanup error:', err));
      }
    };
  }, [retrospectiveId, queryClient]);

  return lobby;
}
