import { RetrospectiveData } from '@/types/Retro';
import { cn } from '@/lib/utils';
import { RetroCard } from './RetroCard';

const GRID_COLUMNS: Record<number, string> = {
  2: 'md:grid-cols-2',
  3: 'md:grid-cols-2 lg:grid-cols-3',
  4: 'md:grid-cols-2 xl:grid-cols-4'
};

export function RetroCardGroup({ retrospectiveData }: { retrospectiveData: RetrospectiveData }) {
  const sectionsNumber = retrospectiveData.sections.length;

  return (
    <div className={cn('grid w-full grid-cols-1 gap-4', GRID_COLUMNS[sectionsNumber])}>
      {retrospectiveData.sections.map((section) => (
        <RetroCard
          key={section.id}
          title={section.title}
          section={section}
          retrospectiveData={retrospectiveData}
        />
      ))}
    </div>
  );
}
