import { create } from 'zustand';

/**
 * Other users currently typing a new post, per section. useRealtimeSubscription fills it from
 * the `writing` / `stop-writing` broadcasts and drops a user when their broadcasts stop.
 */
type TypingState = {
  typingBySection: Record<string, string[]>;
  setTyping: (sectionId: string, userId: string, isTyping: boolean) => void;
  reset: () => void;
};

export const useTypingStore = create<TypingState>()((set) => ({
  typingBySection: {},

  setTyping: (sectionId, userId, isTyping) =>
    set((state) => {
      const users = state.typingBySection[sectionId] ?? [];

      if (users.includes(userId) === isTyping) {
        return state;
      }

      return {
        typingBySection: {
          ...state.typingBySection,
          [sectionId]: isTyping ? [...users, userId] : users.filter((id) => id !== userId)
        }
      };
    }),

  reset: () => set({ typingBySection: {} })
}));
