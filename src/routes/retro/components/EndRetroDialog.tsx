import { FlagIcon, SparklesIcon } from 'lucide-react';
import { useShallow } from 'zustand/shallow';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger
} from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAdminStore } from '@/stores/useAdminStore';
import { usePresenceStore } from '@/stores/usePresenceStore';
import { DockButton } from './DockButton';
import { useRetroContext } from './RetroContextProvider';

export function EndRetroDialog() {
  const { handleEndRetro, hasRetroEnded } = useRetroContext();
  const { currentUser, adminId } = usePresenceStore(
    useShallow((state) => ({
      adminId: state.adminId,
      currentUser: state.currentUser
    }))
  );
  const { useSummaryAI, setUseSummaryAI } = useAdminStore(
    useShallow((state) => ({
      useSummaryAI: state.useSummaryAI,
      setUseSummaryAI: state.setUseSummaryAI
    }))
  );

  if (currentUser.id !== adminId || hasRetroEnded) return null;

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <DockButton
          icon={<FlagIcon />}
          label="End"
          className="hover:bg-destructive/10 hover:text-destructive aria-expanded:bg-destructive/10 aria-expanded:text-destructive dark:hover:bg-destructive/10"
        />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive">
            <FlagIcon />
          </AlertDialogMedia>
          <AlertDialogTitle>End this retrospective meeting</AlertDialogTitle>
          <AlertDialogDescription>
            You will end this retro for all participants. This action is not reversible.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="flex items-start justify-between gap-4 rounded-lg border bg-muted/50 p-4">
          <div className="grid gap-1">
            <Label htmlFor="summary-ai" className="gap-1.5">
              <SparklesIcon className="size-4 text-primary" />
              Generate Summary with AI
            </Label>
            <p className="text-sm text-muted-foreground">
              Google Gemini summarizes the posts, starting with the most voted.
            </p>
          </div>
          <Switch id="summary-ai" checked={useSummaryAI} onCheckedChange={setUseSummaryAI} />
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={handleEndRetro}>
            End Retro
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
