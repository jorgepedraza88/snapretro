import { Link } from 'react-router';
import { KanbanIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

export function LogoSection({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      className={cn(
        'flex shrink-0 items-center gap-2 rounded-md font-heading text-base font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        className
      )}
    >
      <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
        <KanbanIcon className="size-4" />
      </span>
      SnapRetro
    </Link>
  );
}
