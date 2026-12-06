import { useState } from 'react';
import { MailOpenIcon } from 'lucide-react';

import { type RetrospectiveData } from '@/types/Retro';
import { useLobbyPresence } from '@/hooks/useLobbyPresence';
import { PageBackdrop } from '@/components/PageBackdrop';
import { SiteHeader } from '@/components/SiteHeader';
import { Badge } from '@/components/ui/badge';
import { BoardPreview } from './BoardPreview';
import { HowItWorks } from './HowItWorks';
import { JoinRetroForm } from './JoinRetroForm';
import { WhoIsInside } from './WhoIsInside';

/**
 * What someone who opens a retrospective's link sees before joining: the retrospective's name,
 * its host and who is already in (live), a picture of the board, and the form to join.
 */
export function JoinRetroPage({ data }: { data: RetrospectiveData }) {
  const lobby = useLobbyPresence(data.id);
  const [guestName, setGuestName] = useState('');

  return (
    <div className="relative isolate flex min-h-svh flex-col overflow-hidden">
      <PageBackdrop />
      <SiteHeader />

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-14 px-4 pt-6 pb-16 sm:px-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-16 lg:pt-0 xl:gap-20">
        <div className="mx-auto w-full max-w-md lg:max-w-none">
          <Badge variant="secondary" className="h-6 gap-1.5 px-2.5">
            <MailOpenIcon data-icon="inline-start" />
            You&apos;re invited to a retrospective
          </Badge>
          <h1 className="mt-4 font-heading text-4xl font-semibold tracking-tight text-balance wrap-break-word sm:text-5xl">
            {data.name}
          </h1>
          <p className="mt-3 text-pretty text-muted-foreground sm:text-lg">
            Pick a name and jump in. It takes a few seconds.
          </p>

          <WhoIsInside lobby={lobby} adminId={data.adminId} className="mt-6" />
          <JoinRetroForm data={data} onNameChange={setGuestName} className="mt-4" />
        </div>

        <div className="mx-auto grid w-full max-w-xl gap-12 lg:max-w-none">
          <BoardPreview
            name={data.name}
            sections={data.sections}
            onlineUsers={lobby.onlineUsers}
            adminId={data.adminId}
            guestName={guestName}
          />
          <HowItWorks />
        </div>
      </main>
    </div>
  );
}
