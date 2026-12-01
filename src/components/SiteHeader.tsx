import { GitHubIcon } from '@/components/icons';
import { LogoSection } from '@/components/LogoSection';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/button';
import { LINKS } from '@/constants/links';

/** Header of the pages outside a retrospective (home, create, not found...). */
export function SiteHeader() {
  return (
    <header className="relative z-10 mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
      <LogoSection />
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-foreground"
          asChild
        >
          <a href={LINKS.GITHUB} target="_blank" rel="noopener noreferrer">
            <GitHubIcon className="size-4" />
            <span className="sr-only">SnapRetro on GitHub</span>
          </a>
        </Button>
        <ThemeToggle />
      </div>
    </header>
  );
}
