import { createContext, useContext, useMemo, type ReactNode } from 'react';
import {
  Accessibility,
  type DragDropManagerInput,
  type DragEndEvent,
  type Draggable,
  type DragOverEvent,
  type DragStartEvent
} from '@dnd-kit/dom';
import { isSortable, useSortable } from '@dnd-kit/react/sortable';
import { GripVerticalIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button } from './ui/button';

/** What the screen reader announcements know about a column. */
interface ColumnData {
  title: string;
  total: number;
}

function columnName(source: Draggable) {
  return `Column "${(source.data as ColumnData).title}"`;
}

function columnPosition(source: Draggable, index: number) {
  return `position ${index + 1} of ${(source.data as ColumnData).total}`;
}

// dnd-kit's default announcements name items by id, which here is a UUID.
const announcements = {
  dragstart({ operation: { source } }: DragStartEvent) {
    if (!isSortable(source)) return undefined;
    return `Picked up ${columnName(source).toLowerCase()} in ${columnPosition(source, source.index)}.`;
  },
  dragover({ operation: { source, target } }: DragOverEvent) {
    if (!isSortable(source) || !isSortable(target)) return undefined;
    return `${columnName(source)} moved to ${columnPosition(source, target.index)}.`;
  },
  dragend({ operation: { source }, canceled }: DragEndEvent) {
    if (!isSortable(source)) return undefined;
    if (canceled) {
      return `Reorder cancelled. ${columnName(source)} is back in ${columnPosition(source, source.initialIndex)}.`;
    }
    return `${columnName(source)} dropped in ${columnPosition(source, source.index)}.`;
  }
};

const screenReaderInstructions = {
  draggable:
    'To move this column, press space or enter. Use the arrow keys to change its position, then press space or enter to drop it, or escape to cancel.'
};

/** dnd-kit's default plugins, with announcements that name columns by their title. */
export const COLUMN_DND_PLUGINS: DragDropManagerInput['plugins'] = (defaults) =>
  defaults.map((plugin) =>
    plugin === Accessibility
      ? Accessibility.configure({ announcements, screenReaderInstructions })
      : plugin
  );

/**
 * For the card inside a SortableColumn. While dragging, dnd-kit marks the column with
 * `data-dnd-dragging` and leaves a clone with `data-dnd-placeholder` and `visibility: hidden`
 * in the slot where it will land. The dragged card lifts, and only the clone's ::before stays
 * visible, showing that slot.
 */
export const SORTABLE_CARD_CLASSES = [
  'relative',
  'in-data-[dnd-dragging]:shadow-xl in-data-[dnd-dragging]:ring-2 in-data-[dnd-dragging]:ring-ring/50',
  'in-data-[dnd-placeholder]:before:visible in-data-[dnd-placeholder]:before:absolute in-data-[dnd-placeholder]:before:inset-0 in-data-[dnd-placeholder]:before:rounded-xl in-data-[dnd-placeholder]:before:border-2 in-data-[dnd-placeholder]:before:border-dashed in-data-[dnd-placeholder]:before:border-primary/40 in-data-[dnd-placeholder]:before:bg-primary/10'
].join(' ');

const DragHandleRefContext = createContext<((element: Element | null) => void) | null>(null);

interface SortableColumnProps {
  id: string;
  index: number;
  title: string;
  total: number;
  /** Only the host reorders columns. */
  canReorder: boolean;
  children: ReactNode;
}

/**
 * A column of the board that the host can drag to another position. dnd-kit moves it in the
 * DOM while dragging, so React renders nothing until the drop.
 */
export function SortableColumn({
  id,
  index,
  title,
  total,
  canReorder,
  children
}: SortableColumnProps) {
  const data = useMemo<ColumnData>(() => ({ title, total }), [title, total]);
  const { ref, handleRef } = useSortable({ id, index, data, disabled: !canReorder });

  return (
    // Participants' columns are not attached: dnd-kit's accessibility plugin would turn every
    // attached column (or its handle) into a focusable "draggable", even when disabled.
    <div ref={canReorder ? ref : undefined} className="flex flex-col">
      <DragHandleRefContext value={canReorder ? handleRef : null}>{children}</DragHandleRefContext>
    </div>
  );
}

/** The grip the host drags a column by. Renders nothing for participants. */
export function ColumnDragHandle({ title, className }: { title: string; className?: string }) {
  const handleRef = useContext(DragHandleRefContext);

  if (!handleRef) {
    return null;
  }

  return (
    <Button
      ref={handleRef}
      type="button"
      size="icon-sm"
      variant="ghost"
      aria-label={`Reorder column ${title}`}
      // touch-none: on touch screens the long press on the grip starts a drag instead of a scroll.
      className={cn('cursor-grab touch-none', className)}
    >
      <GripVerticalIcon />
    </Button>
  );
}
