import { useEffect } from 'react';
import { Controller, FormProvider, useForm, useWatch } from 'react-hook-form';
import { Columns3Icon, KeyRoundIcon, Settings2Icon, TimerIcon } from 'lucide-react';
import { useShallow } from 'zustand/shallow';

import { RetrospectiveData } from '@/types/Retro';
import { useUpdateSettingsMutation } from '@/hooks/api/mutation/useRetroMutations';
import { useRealtimeActions } from '@/hooks/useRealtimeActions';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger
} from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { type UpdateRetrospectiveSettingsParams } from '@/lib/retrospectiveApi';
import { formatTimer } from '@/lib/retroUtils';
import { useAdminStore } from '@/stores/useAdminStore';
import { usePresenceStore } from '@/stores/usePresenceStore';
import { DockButton } from './DockButton';
import { EndRetroDialog } from './EndRetroDialog';
import { useRetroContext } from './RetroContextProvider';
import { SortCardsPopover } from './SortCardsPopover';

interface AdminMenuData {
  timer: number;
  columns: number;
  password: string;
  allowMessages: boolean;
  allowVotes: boolean;
}

const COLUMN_OPTIONS = [2, 3, 4];

export function AdminMenu({ retrospectiveData }: { retrospectiveData: RetrospectiveData }) {
  const { hasRetroEnded } = useRetroContext();
  const isCurrentUserAdmin = usePresenceStore(
    (state) => state.adminId !== null && state.adminId === state.currentUser.id
  );

  if (!isCurrentUserAdmin || hasRetroEnded) {
    return null;
  }

  // Mounted only for the host, so the form starts from the current settings, also for a
  // participant who has just become the host.
  return <AdminMenuForm retrospectiveData={retrospectiveData} />;
}

function AdminMenuForm({ retrospectiveData }: { retrospectiveData: RetrospectiveData }) {
  const { setTimeLeft, timeLeft } = useAdminStore(
    useShallow((state) => ({
      timeLeft: state.timeLeft,
      setTimeLeft: state.setTimeLeft
    }))
  );

  const { revalidatePageBroadcast } = useRealtimeActions();
  const updateSettingsMutation = useUpdateSettingsMutation();

  const currentPassword = retrospectiveData.password || '';

  const form = useForm<AdminMenuData>({
    defaultValues: {
      columns: retrospectiveData.sections.length,
      password: currentPassword || '',
      allowMessages: retrospectiveData.allowMessages,
      allowVotes: retrospectiveData.allowVotes
    }
  });

  const onSubmit = async (data: AdminMenuData) => {
    if (form.formState.isSubmitting) return;

    const { columns, password: newPassword, ...restData } = data;

    const settingsPayload: UpdateRetrospectiveSettingsParams = {
      retrospectiveId: retrospectiveData.id
    };

    if (columns !== retrospectiveData.sections.length) {
      settingsPayload.sectionsNumber = columns;
    }

    if (newPassword !== currentPassword) {
      // The database also turns the join prompt on (non-empty) or off (empty).
      settingsPayload.secretWord = newPassword;
    }

    if (
      retrospectiveData.allowMessages !== restData.allowMessages ||
      retrospectiveData.allowVotes !== restData.allowVotes
    ) {
      settingsPayload.settings = restData;
    }

    const hasChanges =
      settingsPayload.sectionsNumber !== undefined ||
      settingsPayload.secretWord !== undefined ||
      settingsPayload.settings !== undefined;

    // Also runs on mount (see the effect below), when there is nothing to save or announce.
    if (!hasChanges) {
      return;
    }

    await updateSettingsMutation.mutateAsync(settingsPayload);
    revalidatePageBroadcast(retrospectiveData.id);
  };

  const formValues = useWatch({
    control: form.control
  }) as AdminMenuData;

  // TODO: Optimize settings change - make independent calls, maybe not use react hook forms
  useEffect(() => {
    onSubmit(formValues);
  }, [formValues]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-4">
      <FormProvider {...form}>
        <form
          aria-label="Host controls"
          className="pointer-events-auto flex items-center gap-0.5 rounded-2xl border bg-popover/90 p-1.5 text-popover-foreground shadow-lg backdrop-blur-md"
          onSubmit={form.handleSubmit(onSubmit)}
        >
          <Popover>
            <PopoverTrigger asChild>
              <DockButton icon={<TimerIcon />} label="Timer" />
            </PopoverTrigger>
            <PopoverContent side="top" sideOffset={10} className="w-64">
              <PopoverHeader>
                <div className="flex items-center justify-between">
                  <PopoverTitle id="timer-duration-title">Timer</PopoverTitle>
                  <Badge variant="secondary" className="tabular-nums">
                    {formatTimer(timeLeft)} min
                  </Badge>
                </div>
                <PopoverDescription>Countdown length.</PopoverDescription>
              </PopoverHeader>
              <Slider
                aria-labelledby="timer-duration-title"
                max={600}
                min={60}
                step={60}
                value={[timeLeft]}
                onValueChange={(val) => setTimeLeft(val[0])}
              />
            </PopoverContent>
          </Popover>

          <Controller
            name="columns"
            control={form.control}
            render={({ field }) => (
              <Popover>
                <PopoverTrigger asChild>
                  <DockButton icon={<Columns3Icon />} label="Columns" />
                </PopoverTrigger>
                <PopoverContent side="top" sideOffset={10} className="w-fit">
                  <PopoverHeader>
                    <PopoverTitle id="columns-title">Columns</PopoverTitle>
                  </PopoverHeader>
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    spacing={0}
                    aria-labelledby="columns-title"
                    value={String(field.value)}
                    onValueChange={(value) => value && field.onChange(Number(value))}
                  >
                    {COLUMN_OPTIONS.map((option) => (
                      <ToggleGroupItem
                        key={option}
                        value={String(option)}
                        className="w-11 tabular-nums data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/90"
                      >
                        {option}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </PopoverContent>
              </Popover>
            )}
          />

          <Popover>
            <PopoverTrigger asChild>
              <DockButton icon={<KeyRoundIcon />} label="Secret" />
            </PopoverTrigger>
            <PopoverContent side="top" sideOffset={10} className="w-72">
              <div className="grid gap-2">
                <Label htmlFor="admin-secret-word">Secret word</Label>
                <Input
                  id="admin-secret-word"
                  placeholder="Add a secret word"
                  autoComplete="off"
                  aria-describedby="admin-secret-word-description"
                  {...form.register('password')}
                />
                <p id="admin-secret-word-description" className="text-sm text-muted-foreground">
                  Leave it empty to let anyone with the link join.
                </p>
              </div>
            </PopoverContent>
          </Popover>

          <Popover>
            <PopoverTrigger asChild>
              <DockButton icon={<Settings2Icon />} label="Settings" />
            </PopoverTrigger>
            <PopoverContent side="top" sideOffset={10} className="w-72">
              <div className="grid gap-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="grid gap-1">
                    <Label htmlFor="admin-allow-messages">Messages</Label>
                    <p className="text-sm text-muted-foreground">Participants can add posts.</p>
                  </div>
                  <Controller
                    name="allowMessages"
                    control={form.control}
                    render={({ field }) => (
                      <Switch
                        id="admin-allow-messages"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    )}
                  />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <div className="grid gap-1">
                    <Label htmlFor="admin-allow-votes">Voting</Label>
                    <p className="text-sm text-muted-foreground">Participants can vote on posts.</p>
                  </div>
                  <Controller
                    name="allowVotes"
                    control={form.control}
                    render={({ field }) => (
                      <Switch
                        id="admin-allow-votes"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    )}
                  />
                </div>
              </div>
            </PopoverContent>
          </Popover>

          <SortCardsPopover retrospectiveData={retrospectiveData} />

          <div aria-hidden className="mx-1 h-8 w-px bg-border" />

          <EndRetroDialog />
        </form>
      </FormProvider>
    </div>
  );
}
