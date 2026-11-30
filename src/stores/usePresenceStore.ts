import { RealtimeChannel } from '@supabase/supabase-js';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type UserPresence = {
  id: string;
  name: string;
  avatarUrl?: string;
  hasBeenDisconnected?: boolean;
  symmetricKey?: string;
  /** When this connection started (ms). The longest-present user succeeds a host who leaves. */
  joinedAt?: number;
};

type PresenceState = {
  /** Retrospective that adminId, symmetricKey, onlineUsers and participantHistory belong to. */
  retrospectiveId: string | null;
  onlineUsers: UserPresence[];
  currentUser: UserPresence;
  channel: RealtimeChannel | null;
  adminId: string | null;
  symmetricKey?: string;
  participantHistory: UserPresence[];
  enterRetrospective: (retrospectiveId: string) => void;
  setSymmetricKey: (key: string) => void;
  setAdminId: (adminId: string) => void;
  setChannel: (channel: RealtimeChannel | null) => void;
  setCurrentUser: (user: UserPresence) => void;
  getCurrentUser: () => UserPresence;
  updateOnlineUsers: (users: UserPresence[]) => void;
  addToParticipantHistory: (user: UserPresence) => void;
};

export const usePresenceStore = create<PresenceState>()(
  persist(
    (set, get) => ({
      retrospectiveId: null,
      onlineUsers: [],
      currentUser: { id: 'guest', name: 'Guest' },
      channel: null,
      adminId: null,
      symmetricKey: undefined,
      participantHistory: [],

      enterRetrospective: (retrospectiveId) => {
        if (get().retrospectiveId === retrospectiveId) {
          return;
        }

        // Nothing from another retrospective (its key, host or participants) may leak into this one.
        set({
          retrospectiveId,
          adminId: null,
          symmetricKey: undefined,
          onlineUsers: [],
          participantHistory: []
        });
      },
      setSymmetricKey: (symmetricKey: string) => set({ symmetricKey }),
      setAdminId: (adminId) => set({ adminId }),
      setChannel: (channel) => set({ channel }),
      getCurrentUser: () => get().currentUser,
      setCurrentUser: (user) => set({ currentUser: user }),
      updateOnlineUsers: (users) => set({ onlineUsers: users }),

      addToParticipantHistory: (user) => {
        const { participantHistory } = get();
        const userExists = participantHistory.some((participant) => participant.id === user.id);

        if (!userExists) {
          set({ participantHistory: [...participantHistory, user] });
        }
      }
    }),
    {
      name: 'snapretro-session',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({ currentUser: state.currentUser })
    }
  )
);
