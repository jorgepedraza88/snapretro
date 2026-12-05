import { Link } from 'react-router';
import { PlusIcon } from 'lucide-react';

import { Illustration } from '@/components/Illustration';
import { JoinRetroButton } from '@/components/JoinRetroButton';
import { SiteHeader } from '@/components/SiteHeader';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';

export function HomePage() {
  return (
    <div className="relative isolate flex min-h-svh flex-col overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_-5%,color-mix(in_oklch,var(--primary)_16%,transparent),transparent)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--grid-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--grid-line)_1px,transparent_1px)] mask-[radial-gradient(ellipse_75%_60%_at_50%_0%,black,transparent)] bg-size-[56px_56px] opacity-70" />
      </div>

      <SiteHeader />

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-4 pt-10 pb-16 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:pt-0">
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <h1 className="font-heading text-5xl font-semibold tracking-tighter text-balance sm:text-6xl lg:text-7xl">
            Create, share, and <span className="text-primary">grow</span>
          </h1>
          <h2 className="mt-6 text-xl font-medium tracking-tight text-pretty sm:text-2xl">
            The easiest way to run retrospectives
          </h2>
          <p className="mt-2 text-base text-muted-foreground sm:text-lg">
            Quick, secure, and no sign-up required.
          </p>
          <div className="mt-10 flex w-full max-w-sm flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center lg:justify-start">
            <Button size="lg" className="h-11 px-5" asChild>
              <Link to={ROUTES.CREATE_RETRO}>
                <PlusIcon />
                Start a new retrospective
              </Link>
            </Button>
            <JoinRetroButton />
          </div>
        </div>

        <Illustration name="scrum" className="mx-auto w-full max-w-xs sm:max-w-md lg:max-w-none" />
      </main>
    </div>
  );
}
