import { startTransition, useOptimistic } from 'react';
import { type DragEndEvent } from '@dnd-kit/dom';
import { DragDropProvider } from '@dnd-kit/react';
import { isSortable } from '@dnd-kit/react/sortable';
import { toast } from 'sonner';

import { RetrospectiveData, RetrospectiveSection } from '@/types/Retro';
import { useReorderSectionsMutation } from '@/hooks/api/mutation/useSectionMutations';
import { useRealtimeActions } from '@/hooks/useRealtimeActions';
import { cn } from '@/lib/utils';
import { usePresenceStore } from '@/stores/usePresenceStore';
import { KeepFocusOnReorder } from './KeepFocusOnReorder';
import { RetroCard } from './RetroCard';
import { COLUMN_DND_PLUGINS, SortableColumn } from './SortableColumn';

const GRID_COLUMNS: Record<number, string> = {
  2: 'md:grid-cols-2',
  3: 'md:grid-cols-2 lg:grid-cols-3',
  4: 'md:grid-cols-2 xl:grid-cols-4'
};

/** Puts the sections in the given order. Any section missing from it (added meanwhile) goes last. */
function orderSections(sections: RetrospectiveSection[], sectionIds: string[]) {
  const positions = new Map(sectionIds.map((id, index) => [id, index]));
  const positionOf = (section: RetrospectiveSection) =>
    positions.get(section.id) ?? sectionIds.length;

  return [...sections].sort((a, b) => positionOf(a) - positionOf(b));
}

function moveItem<T>(items: T[], from: number, to: number) {
  const moved = [...items];
  moved.splice(to, 0, ...moved.splice(from, 1));
  return moved;
}

export function RetroCardGroup({ retrospectiveData }: { retrospectiveData: RetrospectiveData }) {
  const { id: retrospectiveId, allowMessages, allowVotes } = retrospectiveData;
  const canReorder = usePresenceStore(
    (state) => state.adminId !== null && state.adminId === state.currentUser.id
  );

  const reorderSectionsMutation = useReorderSectionsMutation();
  const { revalidatePageBroadcast } = useRealtimeActions();

  // While a new order is being saved it is applied on top of the latest data, so refetches
  // (someone posted) do not bring the old order back.
  const [sections, showOrder] = useOptimistic(retrospectiveData.sections, orderSections);

  const handleDragEnd = (event: DragEndEvent) => {
    const { source } = event.operation;

    if (event.canceled || !isSortable(source) || source.initialIndex === source.index) {
      return;
    }

    const sectionIds = moveItem(
      sections.map((section) => section.id),
      source.initialIndex,
      source.index
    );

    // dnd-kit has already moved the column in the DOM; React must render that order right away.
    startTransition(async () => {
      showOrder(sectionIds);

      try {
        await reorderSectionsMutation.mutateAsync({ retrospectiveId, sectionIds });
        revalidatePageBroadcast(retrospectiveId);
      } catch (error) {
        // The optimistic order goes away and the saved one comes back.
        console.error('Error reordering columns:', error);
        toast.error('Could not reorder the columns');
      }
    });
  };

  return (
    // Always mounted, also for participants, so a host change does not remount the columns
    // (and lose what someone is typing).
    <DragDropProvider plugins={COLUMN_DND_PLUGINS} onDragEnd={handleDragEnd}>
      <KeepFocusOnReorder orderKey={sections.map((section) => section.id).join()}>
        <div className={cn('grid w-full grid-cols-1 gap-4', GRID_COLUMNS[sections.length])}>
          {sections.map((section, index) => (
            <SortableColumn
              key={section.id}
              id={section.id}
              index={index}
              title={section.title}
              total={sections.length}
              canReorder={canReorder}
            >
              <RetroCard section={section} allowMessages={allowMessages} allowVotes={allowVotes} />
            </SortableColumn>
          ))}
        </div>
      </KeepFocusOnReorder>
    </DragDropProvider>
  );
}
