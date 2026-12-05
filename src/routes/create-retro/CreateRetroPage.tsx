import { Link } from 'react-router';

import { Illustration } from '@/components/Illustration';
import { SiteHeader } from '@/components/SiteHeader';
import { ROUTES } from '@/constants/routes';
import { CreateRetroForm } from './components/CreateRetroForm';

export function CreateRetroPage() {
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-16 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,32rem)_1fr]">
        <div className="mx-auto w-full max-w-lg">
          <div className="mb-8">
            <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
              Create your Retrospective
            </h1>
            <p className="mt-2 text-muted-foreground">
              Set it up in a few seconds, then share the link with your team.
            </p>
          </div>
          <CreateRetroForm />
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Don&apos;t want to create a retrospective?{' '}
            <Link
              to={ROUTES.HOME}
              className="rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Back to main
            </Link>
          </p>
        </div>
        <Illustration
          name="team-up"
          className="hidden w-full max-w-md justify-self-center lg:block"
        />
      </main>
    </div>
  );
}
