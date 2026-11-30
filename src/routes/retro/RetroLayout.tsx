import { Outlet } from 'react-router';

export function RetroLayout() {
  return (
    <main className="size-full h-screen bg-neutral-50 dark:bg-neutral-800">
      <Outlet />
    </main>
  );
}
