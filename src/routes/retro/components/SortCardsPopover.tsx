import { useState } from 'react';
import { Loader2Icon, UngroupIcon, WandSparklesIcon } from 'lucide-react';
import { toast } from 'sonner';

import { RetrospectiveData } from '@/types/Retro';
import { useSortCards } from '@/hooks/useSortCards';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger
} from '@/components/ui/popover';
import { DockButton } from './DockButton';

/** Host control: AI groups each column's cards by topic and stacks the duplicates. */
export function SortCardsPopover({ retrospectiveData }: { retrospectiveData: RetrospectiveData }) {
  const [open, setOpen] = useState(false);
  const { sortCards, ungroupCards, isSorting, isUngrouping } = useSortCards(retrospectiveData);

  const hasPosts = retrospectiveData.sections.some((section) => section.posts.length > 0);
  const isSorted = retrospectiveData.sections.some((section) => section.categories.length > 0);
  const isBusy = isSorting || isUngrouping;

  const handleSort = async () => {
    try {
      await sortCards();
      setOpen(false);
      toast.success('Cards sorted');
    } catch (error) {
      console.error('Error sorting the cards:', error);
      toast.error('Could not sort the cards');
    }
  };

  const handleUngroup = async () => {
    try {
      await ungroupCards();
      setOpen(false);
    } catch (error) {
      console.error('Error ungrouping the cards:', error);
      toast.error('Could not ungroup the cards');
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <DockButton
          icon={isSorting ? <Loader2Icon className="animate-spin" /> : <WandSparklesIcon />}
          label="Sort"
        />
      </PopoverTrigger>
      <PopoverContent side="top" sideOffset={10} className="w-72">
        <PopoverHeader>
          <PopoverTitle>Sort cards</PopoverTitle>
          <PopoverDescription>
            AI stacks repeated cards and groups each column by topic. Cards stay in their column.
          </PopoverDescription>
        </PopoverHeader>
        <div className="grid gap-2">
          <Button type="button" disabled={!hasPosts || isBusy} onClick={handleSort}>
            {isSorting ? (
              <Loader2Icon data-icon="inline-start" className="animate-spin" />
            ) : (
              <WandSparklesIcon data-icon="inline-start" />
            )}
            {isSorting ? 'Sorting...' : isSorted ? 'Sort again' : 'Sort cards'}
          </Button>
          {isSorted && (
            <Button type="button" variant="outline" disabled={isBusy} onClick={handleUngroup}>
              <UngroupIcon data-icon="inline-start" />
              Ungroup
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          The text of the cards is sent to the AI provider.
        </p>
      </PopoverContent>
    </Popover>
  );
}
