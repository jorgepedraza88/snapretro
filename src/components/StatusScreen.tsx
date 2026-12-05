import { SiteHeader } from '@/components/SiteHeader';

interface StatusScreenProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  /** Actions (buttons/links) under the text. */
  children?: React.ReactNode;
}

/** Full page message with a way out, e.g. "not found" or "you were removed". */
export function StatusScreen({ icon, title, description, children }: StatusScreenProps) {
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="flex flex-1 items-center justify-center px-6 pb-16">
        <div className="flex max-w-md flex-col items-center text-center">
          <div className="mb-6 flex size-14 items-center justify-center rounded-2xl bg-secondary text-secondary-foreground [&_svg]:size-6">
            {icon}
          </div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance">
            {title}
          </h1>
          {description && <p className="mt-2 text-pretty text-muted-foreground">{description}</p>}
          {children && <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>}
        </div>
      </main>
    </div>
  );
}
