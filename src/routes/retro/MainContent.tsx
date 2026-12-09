import { type RetrospectiveData } from '@/types/Retro';
import { RetroCardGroup } from '@/components/RetroCardGroup';
import { Timer } from '@/components/Timer';
import { AdminMenu } from './components/AdminMenu';
import { EndRetroContainer } from './components/EndRetroContainer';

export function MainContent({ data }: { data: RetrospectiveData }) {
  const { timer, status } = data;

  const shouldDisplayTimer = !!timer && status === 'active';
  const shouldDiplayRetroCards = status === 'active';

  return (
    // Bottom padding keeps the last posts clear of the host controls bar.
    <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-6 px-4 pt-6 pb-36 sm:px-6 print:block print:p-0">
      {shouldDisplayTimer && <Timer defaultTime={timer} />}
      {shouldDiplayRetroCards && <RetroCardGroup retrospectiveData={data} />}
      <EndRetroContainer retroName={data.name} />
      <AdminMenu retrospectiveData={data} />
    </div>
  );
}
