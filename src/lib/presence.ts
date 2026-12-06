import { type RealtimeChannel } from '@supabase/supabase-js';

import { type UserPresence } from '@/stores/usePresenceStore';

/** One entry per online user (the same user can be connected from several tabs). */
export function getOnlineUsers(channel: RealtimeChannel): UserPresence[] {
  const users = new Map<string, UserPresence>();

  for (const user of Object.values(channel.presenceState<UserPresence>()).flat()) {
    const known = users.get(user.id);
    if (!known || (user.joinedAt ?? Infinity) < (known.joinedAt ?? Infinity)) {
      users.set(user.id, user);
    }
  }

  return [...users.values()];
}
