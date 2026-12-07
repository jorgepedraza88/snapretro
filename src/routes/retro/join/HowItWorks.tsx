import { PenLineIcon, SparklesIcon, ThumbsUpIcon } from 'lucide-react';

const STEPS = [
  { icon: PenLineIcon, title: 'Write', description: 'Add your thoughts to each column.' },
  { icon: ThumbsUpIcon, title: 'Vote', description: 'Upvote the cards that matter most.' },
  { icon: SparklesIcon, title: 'Wrap up', description: 'Leave with a summary of the key points.' }
];

/** The three steps of a retrospective, joined by a dashed line. */
export function HowItWorks({ className }: { className?: string }) {
  return (
    <section aria-labelledby="how-it-works-title" className={className}>
      <h2
        id="how-it-works-title"
        className="text-xs font-semibold tracking-wider text-muted-foreground uppercase"
      >
        How it works
      </h2>
      <ol className="mt-4 grid grid-cols-3 gap-3 sm:gap-5">
        {STEPS.map(({ icon: Icon, title, description }, index) => (
          <li key={title} className="relative flex flex-col gap-3">
            {index < STEPS.length - 1 && (
              <span
                aria-hidden
                className="absolute top-5 right-0 left-13 border-t border-dashed border-foreground/20 sm:-right-2"
              />
            )}
            <span className="relative flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon aria-hidden className="size-5" />
            </span>
            <div className="grid gap-0.5">
              <p className="text-sm font-medium">
                <span className="sr-only">Step {index + 1}: </span>
                {title}
              </p>
              <p className="text-xs text-pretty text-muted-foreground sm:text-sm">{description}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
