import { Link } from 'react-router';
import { SearchXIcon } from 'lucide-react';

import { StatusScreen } from '@/components/StatusScreen';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';

export function NotFoundPage() {
  return (
    <StatusScreen
      icon={<SearchXIcon />}
      title="We didn't find a retrospective meeting with this link"
      description="The link may have expired or the meeting might have been removed."
    >
      <Button variant="outline" size="lg" asChild>
        <Link to={ROUTES.HOME}>Back to main</Link>
      </Button>
      <Button size="lg" asChild>
        <Link to={ROUTES.CREATE_RETRO}>Create new retro</Link>
      </Button>
    </StatusScreen>
  );
}
