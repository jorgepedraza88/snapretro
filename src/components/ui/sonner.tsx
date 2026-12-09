import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon
} from 'lucide-react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

import { useThemeStore } from '@/stores/useThemeStore';

// shadcn's sonner component, reading the theme from our store instead of next-themes.
const Toaster = ({ ...props }: ToasterProps) => {
  const theme = useThemeStore((state) => state.resolvedTheme);

  return (
    <Sonner
      theme={theme}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)'
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: 'cn-toast font-sans',
          error: '[&_[data-icon]]:text-destructive',
          success: '[&_[data-icon]]:text-primary'
        }
      }}
      {...props}
    />
  );
};

export { Toaster };
