import { Outlet } from 'react-router';

export function RetroLayout() {
  return (
    <div className="flex min-h-svh flex-col">
      <Outlet />
    </div>
  );
}
