import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';

import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import QueryProvider from '@/providers/QueryProvider';
import { router } from '@/router';

import '@/stores/useThemeStore';
import './globals.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Missing #root element in index.html');
}

// No <StrictMode>, matching the previous Next.js config (`reactStrictMode: false`).
// Enable it only after checking the realtime subscriptions tolerate effects running twice.
createRoot(rootElement).render(
  <QueryProvider>
    <TooltipProvider delayDuration={300}>
      <RouterProvider router={router} />
    </TooltipProvider>
    <Toaster position="bottom-left" />
  </QueryProvider>
);
