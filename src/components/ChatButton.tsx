import { useEffect, useState } from 'react';
import { type RealtimeChannel } from '@supabase/supabase-js';
import { MessagesSquareIcon } from 'lucide-react';

import { useRetrospectiveId } from '@/hooks/useRetrospectiveId';
import REALTIME_EVENT_KEYS from '@/constants/realtimeEventKeys';
import { createRealtimeChannel } from '@/lib/realtimeChannel';
import { usePresenceStore } from '@/stores/usePresenceStore';
import { supabase } from '@/supabaseClient';
import { ChatSidebar } from './ChatSidebar';
import { Button } from './ui/button';

function ChatNotificationDot() {
  return (
    <span className="absolute top-1.5 right-1.5 flex size-2.5">
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-destructive opacity-60" />
      <span className="relative inline-flex size-2.5 rounded-full bg-destructive ring-2 ring-background" />
    </span>
  );
}

export function ChatButton() {
  const retrospectiveId = useRetrospectiveId();
  const currentUser = usePresenceStore((state) => state.currentUser);

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [chatNotification, setChatNotification] = useState(false);

  const handleToogleSidebar = () => {
    // Remove the notification when opening the chat
    if (chatNotification) {
      setChatNotification(false);
    }

    setIsSidebarOpen((prev) => !prev);
  };

  useEffect(() => {
    let channel: RealtimeChannel | undefined;
    let cancelled = false;

    void createRealtimeChannel(`notifications:${retrospectiveId}`).then((ch) => {
      if (cancelled) {
        void supabase.removeChannel(ch);
        return;
      }

      channel = ch;
      ch.on('broadcast', { event: REALTIME_EVENT_KEYS.CHAT_NOTIFICATION }, ({ payload }) => {
        if (payload.user !== currentUser.id) {
          setChatNotification(true);
        }
      }).subscribe();
    });

    return () => {
      cancelled = true;
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [retrospectiveId, currentUser.id]);

  const hasNotification = chatNotification && !isSidebarOpen;

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="relative text-muted-foreground hover:text-foreground"
        onClick={handleToogleSidebar}
      >
        <MessagesSquareIcon />
        {hasNotification && <ChatNotificationDot />}
        <span className="sr-only">
          {hasNotification ? 'Open chat (new messages)' : 'Open chat'}
        </span>
      </Button>
      <ChatSidebar setIsSidebarOpen={setIsSidebarOpen} isSidebarOpen={isSidebarOpen} />
    </>
  );
}
