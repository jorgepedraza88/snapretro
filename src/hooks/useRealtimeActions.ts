import REALTIME_EVENT_KEYS from '@/constants/realtimeEventKeys';
import { usePresenceStore } from '@/stores/usePresenceStore';

/**
 * Sends on the retrospective channel that useRealtimeSubscription joined, and only on it.
 * Calling supabase.channel() here instead would create the channel before that hook does, and
 * supabase-js hands the same channel back by topic, so the hook's presence config (the user id
 * as presence key) would be ignored. A channel that is not joined also sends through the REST
 * API, which fails while the socket has no access token yet.
 */
function sendBroadcast<T>(retrospectiveId: string, event: string, payload: T) {
  const { channel } = usePresenceStore.getState();

  if (channel?.topic !== `realtime:retrospective:${retrospectiveId}`) {
    return;
  }

  void channel.send({ type: 'broadcast', event, payload });
}

function writingAction(
  retroId: string,
  sectionId: string,
  userId: string,
  action: 'start' | 'stop'
) {
  const event = action === 'start' ? REALTIME_EVENT_KEYS.WRITING : REALTIME_EVENT_KEYS.STOP_WRITING;
  sendBroadcast(retroId, event, { sectionId, userId });
}

function revalidatePageBroadcast(retroId: string) {
  sendBroadcast(retroId, REALTIME_EVENT_KEYS.REVALIDATE, {});
}

function endRetroBroadcast(retroId: string, finalSummary: string) {
  sendBroadcast(retroId, REALTIME_EVENT_KEYS.END_RETRO, { finalSummary });
}

function changeAdminBroadcast(retroId: string, newAdminId: string) {
  sendBroadcast(retroId, REALTIME_EVENT_KEYS.ASSIGN_NEW_ADMIN, { newAdminId });
}

function removeUserBroadcast(retroId: string, userId: string) {
  sendBroadcast(retroId, REALTIME_EVENT_KEYS.DISCONNECT_USER, { userId });
}

function handleTimerBroadcast(
  retroId: string,
  timerState: 'on' | 'off' | 'reset',
  defaultTime?: number
) {
  if (timerState === 'reset') {
    sendBroadcast(retroId, REALTIME_EVENT_KEYS.RESET_TIMER, { defaultTime });
  }
  sendBroadcast(retroId, REALTIME_EVENT_KEYS.TIMER, { timerState });
}

function editAdminSettingsBroadcast(retroId: string, allowMessages: boolean, allowVotes: boolean) {
  sendBroadcast(retroId, REALTIME_EVENT_KEYS.SETTINGS, { allowMessages, allowVotes });
}

function sendSymmetricKeyBroadcast(retroId: string, symmetricKey: string) {
  sendBroadcast(retroId, REALTIME_EVENT_KEYS.DISTRIBUTE_KEY, { symmetricKey });
}

const realtimeActions = {
  writingAction,
  revalidatePageBroadcast,
  endRetroBroadcast,
  changeAdminBroadcast,
  removeUserBroadcast,
  handleTimerBroadcast,
  editAdminSettingsBroadcast,
  sendSymmetricKeyBroadcast
};

export function useRealtimeActions() {
  return realtimeActions;
}
