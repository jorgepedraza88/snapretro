import { type RealtimeChannel, type RealtimeChannelOptions } from '@supabase/supabase-js';

import { supabase } from '@/supabaseClient';

/** Closing a channel takes one round trip; a socket finishes disconnecting within ~100 ms. */
const WAIT_TIMEOUT_MS = 2000;
const POLL_MS = 25;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Creates the channel for `topic` with `options`, ready to subscribe. Use it instead of
 * supabase.channel() in components, because of two traps when a component unmounts and mounts
 * again right away (e.g. leaving a retro and coming back):
 * - supabase.channel() returns any existing channel with the same topic, ignoring the options,
 *   and the previous channel is still in the list until the server confirms it left.
 * - Removing the last channel disconnects the socket, and subscribe() cannot reconnect while
 *   it is still disconnecting: the new channel would wait for a connection forever.
 */
export async function createRealtimeChannel(
  topic: string,
  options?: RealtimeChannelOptions
): Promise<RealtimeChannel> {
  const realtimeTopic = `realtime:${topic}`;
  const findLeftover = () => supabase.getChannels().find((c) => c.topic === realtimeTopic);
  const deadline = Date.now() + WAIT_TIMEOUT_MS;

  while (findLeftover() && Date.now() < deadline) {
    await sleep(POLL_MS);
  }

  const leftover = findLeftover();
  if (leftover) {
    await supabase.removeChannel(leftover);
  }

  while (supabase.realtime.isDisconnecting() && Date.now() < deadline + WAIT_TIMEOUT_MS) {
    await sleep(POLL_MS);
  }

  return supabase.channel(topic, options);
}
