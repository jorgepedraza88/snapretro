import { Link } from 'react-router';
import { UserXIcon } from 'lucide-react';

import { StatusScreen } from '@/components/StatusScreen';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/constants/routes';

export function DisconnectedPage() {
  return (
    <StatusScreen icon={<UserXIcon />} title="You have been kicked from the retrospective meeting">
      <Button size="lg" asChild>
        <Link to={ROUTES.HOME}>Back to main page</Link>
      </Button>
    </StatusScreen>
  );
}
