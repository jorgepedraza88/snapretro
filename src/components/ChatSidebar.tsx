import { useEffect, useRef, useState } from 'react';
import { type RealtimeChannel } from '@supabase/supabase-js';
import { MessagesSquareIcon, SendHorizontalIcon } from 'lucide-react';
import { nanoid } from 'nanoid';

import { useRetrospectiveId } from '@/hooks/useRetrospectiveId';
import REALTIME_EVENT_KEYS from '@/constants/realtimeEventKeys';
import { createRealtimeChannel } from '@/lib/realtimeChannel';
import { cn } from '@/lib/utils';
import { usePresenceStore } from '@/stores/usePresenceStore';
import { supabase } from '@/supabaseClient';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './ui/sheet';

interface UserMessage {
  id: string | null;
  userId: string;
  name: string;
  text: string;
}

interface AppSidebarProps {
  isSidebarOpen: boolean;
  setIsSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export function ChatSidebar({ isSidebarOpen, setIsSidebarOpen }: AppSidebarProps) {
  const retrospectiveId = useRetrospectiveId();
  const currentUser = usePresenceStore((state) => state.currentUser);

  const [messages, setMessages] = useState<UserMessage[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Keep the latest message in view.
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, isSidebarOpen]);

  useEffect(() => {
    let channel: RealtimeChannel | undefined;
    let cancelled = false;

    // `self`: the sender gets its own messages back, so they show up in its chat too.
    void createRealtimeChannel(`messages:${retrospectiveId}`, {
      config: { broadcast: { self: true } }
    }).then((ch) => {
      if (cancelled) {
        void supabase.removeChannel(ch);
        return;
      }

      channel = ch;
      ch.on('broadcast', { event: REALTIME_EVENT_KEYS.CHAT }, ({ payload }) => {
        setMessages((prev) => [...prev, payload]);
      }).subscribe();
    });

    return () => {
      cancelled = true;
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [retrospectiveId]);

  const sendMessage = () => {
    if (inputMessage.trim()) {
      const messageId = nanoid(5);

      supabase.channel(`messages:${retrospectiveId}`).send({
        type: 'broadcast',
        event: REALTIME_EVENT_KEYS.CHAT,
        payload: {
          id: messageId,
          userId: currentUser.id,
          name: currentUser.name,
          text: inputMessage
        }
      });

      supabase.channel(`notifications:${retrospectiveId}`).send({
        type: 'broadcast',
        event: REALTIME_EVENT_KEYS.CHAT_NOTIFICATION,
        payload: { user: currentUser.id }
      });

      setInputMessage('');
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    sendMessage();
  };

  return (
    <Sheet open={isSidebarOpen} onOpenChange={setIsSidebarOpen}>
      <SheetContent side="right" className="gap-0 sm:max-w-sm">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>Chat</SheetTitle>
          <SheetDescription>
            Messages are not saved: only people here now will see them.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
              <MessagesSquareIcon className="size-6" />
              <p className="text-sm">No messages yet</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {messages.map((msg) => {
                const isOwn = msg.userId === currentUser.id;

                return (
                  <li
                    key={msg.id}
                    className={cn(
                      'flex max-w-[85%] flex-col gap-1',
                      isOwn ? 'items-end self-end' : 'items-start'
                    )}
                  >
                    {!isOwn && (
                      <span className="px-1 text-xs font-medium text-muted-foreground">
                        {msg.name}
                      </span>
                    )}
                    <p
                      className={cn(
                        'rounded-2xl px-3 py-2 text-sm wrap-break-word whitespace-pre-wrap',
                        isOwn
                          ? 'rounded-br-md bg-primary text-primary-foreground'
                          : 'rounded-bl-md bg-muted text-foreground'
                      )}
                    >
                      {msg.text}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          <div ref={messagesEndRef} />
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2 border-t p-4">
          <Input
            placeholder="Type a message"
            aria-label="Message"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            autoFocus
          />
          <Button type="submit" size="icon" disabled={!inputMessage.trim()}>
            <SendHorizontalIcon />
            <span className="sr-only">Send</span>
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
