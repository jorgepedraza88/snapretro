import { Loader2Icon } from 'lucide-react';

import { useRetroSummaryStore } from '@/stores/useRetroSummaryStore';

export function MainContentWrapper({ children }: { children: React.ReactNode }) {
  const isLoadingFinalContent = useRetroSummaryStore((state) => state.isLoadingFinalContent);

  if (isLoadingFinalContent) {
    return (
      <main
        role="status"
        className="flex flex-1 flex-col items-center justify-center gap-4 pb-16 text-muted-foreground"
      >
        <Loader2Icon className="size-10 animate-spin text-primary" />
        <p>Loading final summary...</p>
      </main>
    );
  }

  return <main className="flex flex-1 flex-col print:block">{children}</main>;
}
