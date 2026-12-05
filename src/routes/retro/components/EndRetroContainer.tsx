import ReactMarkdown from 'react-markdown';
import { CopyIcon, FileDownIcon, PartyPopperIcon } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { printWithTitle } from '@/lib/retroUtils';
import { useRetroSummaryStore } from '@/stores/useRetroSummaryStore';
import { useRetroContext } from './RetroContextProvider';

export function EndRetroContainer({ retroName }: { retroName: string }) {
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

  const handleExportPdf = () => printWithTitle(`${retroName} - Retrospective summary`);

  if (!hasRetroEnded) {
    return null;
  }

  return (
    <section className="w-full max-w-3xl py-6 print:max-w-none print:py-0">
      <div className="mb-8 flex flex-col items-center text-center print:hidden">
        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground">
          <PartyPopperIcon className="size-6" />
        </div>
        <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
          Congratulations!
        </h1>
        <p className="mt-2 text-lg text-muted-foreground">This Retrospective meeting is finished</p>
      </div>

      {/* On paper, only the summary is printed, titled with the retrospective's name. */}
      <h1 className="mb-6 hidden font-heading text-2xl font-semibold tracking-tight wrap-anywhere print:block">
        {retroName}
      </h1>

      <Card className="print:block print:overflow-visible print:rounded-none print:py-0 print:shadow-none print:ring-0">
        <CardHeader className="border-b print:hidden">
          <CardTitle>Summary</CardTitle>
          {displayedContent && (
            <CardAction className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" size="sm" onClick={handleCopyContentToClipboard}>
                <CopyIcon data-icon="inline-start" />
                Copy
              </Button>
              <Button variant="outline" size="sm" onClick={handleExportPdf}>
                <FileDownIcon data-icon="inline-start" />
                Export PDF
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="print:px-0">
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
