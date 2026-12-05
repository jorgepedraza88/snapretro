import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface DockButtonProps extends React.ComponentProps<typeof Button> {
  icon: React.ReactNode;
  label: string;
}

/** Icon-over-label button of the host controls bar. Works as a Radix trigger (`asChild`). */
export function DockButton({ icon, label, className, ...props }: DockButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      className={cn(
        // Same arbitrary variant as in buttonVariants, so tailwind-merge replaces its size-4.
        "h-auto min-w-16 flex-col gap-1 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground aria-expanded:text-foreground [&_svg:not([class*='size-'])]:size-5",
        className
      )}
      {...props}
    >
      {icon}
      {label}
    </Button>
  );
}
