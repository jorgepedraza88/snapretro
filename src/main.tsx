import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';

import { Toaster } from '@/components/ui/toaster';
import QueryProvider from '@/providers/QueryProvider';
import { router } from '@/router';

import './globals.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Missing #root element in index.html');
}

// No <StrictMode>, matching the previous Next.js config (`reactStrictMode: false`).
// Enable it only after checking the realtime subscriptions tolerate effects running twice.
createRoot(rootElement).render(
  <QueryProvider>
    <RouterProvider router={router} />
    <Toaster />
  </QueryProvider>
);
