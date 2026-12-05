import { Loader2Icon } from 'lucide-react';

export function FullPageSpinner() {
  return (
    <div role="status" className="flex min-h-svh items-center justify-center">
      <Loader2Icon className="size-8 animate-spin text-primary" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
