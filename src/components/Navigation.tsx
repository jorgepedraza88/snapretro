import { CoffeeIcon } from 'lucide-react';

import { GitHubIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { LINKS } from '@/constants/links';
import { OnlineUsers } from '@/routes/retro/components/OnlineUsers';
import { ChatButton } from './ChatButton';
import { LogoSection } from './LogoSection';
import { ShareButton } from './ShareButton';
import { ThemeToggle } from './ThemeToggle';

interface NavigationProps {
  /** The retrospective's name. */
  title: string;
  /** The retrospective's "Enable chat" setting. */
  showChat: boolean;
}

export function Navigation({ title, showChat }: NavigationProps) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md print:hidden">
      <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <LogoSection />
          {title && (
            <>
              <Separator
                orientation="vertical"
                className="hidden h-5 sm:block data-vertical:self-center"
              />
              <span className="hidden truncate text-sm font-medium text-muted-foreground sm:block">
                {title}
              </span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <OnlineUsers />
          <ShareButton />
          {showChat && <ChatButton />}

          <Separator
            orientation="vertical"
            className="mx-1 hidden h-5 sm:block data-vertical:self-center"
          />

          <div className="flex items-center">
            <ThemeToggle />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden text-muted-foreground hover:text-foreground sm:inline-flex"
                  asChild
                >
                  <a href={LINKS.BUY_ME_A_COFFEE} target="_blank" rel="noopener noreferrer">
                    <CoffeeIcon />
                    <span className="sr-only">Buy me a coffee</span>
                  </a>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Buy me a Coffee!</TooltipContent>
            </Tooltip>
            <Button
              variant="ghost"
              size="icon"
              className="hidden text-muted-foreground hover:text-foreground sm:inline-flex"
              asChild
            >
              <a href={LINKS.GITHUB} target="_blank" rel="noopener noreferrer">
                <GitHubIcon className="size-4" />
                <span className="sr-only">SnapRetro on GitHub</span>
              </a>
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
