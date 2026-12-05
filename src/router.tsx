import { createBrowserRouter } from 'react-router';

import { FullPageSpinner } from '@/components/FullPageSpinner';
import { ROUTES } from '@/constants/routes';
import { HomePage } from '@/routes/HomePage';
import { NotFoundPage } from '@/routes/NotFoundPage';
import { RetroLayout } from '@/routes/retro/RetroLayout';

// Heavier pages are loaded on demand so the landing page ships a small bundle.
export const router = createBrowserRouter([
  {
    // Shown while a lazy route loads on the first page load.
    HydrateFallback: FullPageSpinner,
    children: [
      { path: ROUTES.HOME, Component: HomePage },
      {
        path: ROUTES.CREATE_RETRO,
        lazy: () =>
          import('@/routes/create-retro/CreateRetroPage').then((m) => ({
            Component: m.CreateRetroPage
          }))
      },
      {
        Component: RetroLayout,
        children: [
          {
            path: `${ROUTES.RETRO}/:id`,
            lazy: () => import('@/routes/retro/RetroPage').then((m) => ({ Component: m.RetroPage }))
          }
        ]
      },
      {
        path: ROUTES.DISCONNECTED,
        lazy: () =>
          import('@/routes/DisconnectedPage').then((m) => ({ Component: m.DisconnectedPage }))
      },
      { path: ROUTES.NOT_FOUND, Component: NotFoundPage },
      { path: '*', Component: NotFoundPage }
    ]
  }
]);
