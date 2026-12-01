import { cn } from '@/lib/utils';

interface IllustrationProps {
  /** File in /public. `{name}-dark.svg` is the dark-mode version (light fills turned dark). */
  name: 'scrum' | 'team-up';
  className?: string;
}

/** Decorative undraw illustration that follows the color theme. */
export function Illustration({ name, className }: IllustrationProps) {
  return (
    <div aria-hidden className={cn('select-none', className)}>
      <img src={`/${name}.svg`} alt="" draggable={false} className="w-full dark:hidden" />
      <img
        src={`/${name}-dark.svg`}
        alt=""
        draggable={false}
        className="hidden w-full dark:block"
      />
    </div>
  );
}
