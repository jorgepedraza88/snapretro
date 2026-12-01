import ReactMarkdown from 'react-markdown';
import { CopyIcon, PartyPopperIcon } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useRetroSummaryStore } from '@/stores/useRetroSummaryStore';
import { useRetroContext } from './RetroContextProvider';

export function EndRetroContainer() {
  const { hasRetroEnded } = useRetroContext();
  const displayedContent = useRetroSummaryStore((state) => state.displayedContent);

  const handleCopyContentToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(displayedContent);
      toast.success('Retrospective data copied to the clipboard');
    } catch (error) {
      console.log(error);
      toast.error('Error copying to the clipboard');
    }
  };

  if (!hasRetroEnded) {
    return null;
  }

  return (
    <section className="w-full max-w-3xl py-6">
      <div className="mb-8 flex flex-col items-center text-center">
        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
          <PartyPopperIcon className="size-6" />
        </div>
        <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
          Congratulations!
        </h1>
        <p className="mt-2 text-lg text-muted-foreground">This Retrospective meeting is finished</p>
      </div>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Summary</CardTitle>
          {displayedContent && (
            <CardAction>
              <Button variant="outline" size="sm" onClick={handleCopyContentToClipboard}>
                <CopyIcon data-icon="inline-start" />
                Copy
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          {displayedContent ? (
            <div className="markdown">
              <ReactMarkdown>{displayedContent}</ReactMarkdown>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              The summary is shown to the people who were here when the retro ended.
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
