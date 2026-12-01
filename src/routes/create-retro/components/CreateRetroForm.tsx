import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { ErrorMessage } from '@hookform/error-message';
import { ArrowRightIcon, Loader2Icon } from 'lucide-react';
import { nanoid } from 'nanoid';
import { toast } from 'sonner';

import { useCreateRetroMutation } from '@/hooks/api/mutation/useRetroMutations';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { ROUTES } from '@/constants/routes';
import { generateSymmetricKey } from '@/lib/cryptoClient';
import { formatTimer } from '@/lib/retroUtils';
import { usePresenceStore } from '@/stores/usePresenceStore';

interface CreateRetroFormData {
  name: string;
  userName: string;
  timer: number | null;
  enableChat: boolean;
  enablePassword: boolean;
  secretWord: string | null;
  sectionsNumber: number;
}

const DEFAULT_TIMER_VALUE = 300;

const defaultFormValues: CreateRetroFormData = {
  name: '',
  userName: '',
  timer: DEFAULT_TIMER_VALUE,
  enableChat: true,
  enablePassword: false,
  secretWord: null,
  sectionsNumber: 3
};

function FieldError({ name, errors }: { name: string; errors: object }) {
  return (
    <ErrorMessage
      name={name}
      errors={errors}
      render={({ message }) => (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
    />
  );
}

interface SettingRowProps {
  id: string;
  label: string;
  description: string;
  control: React.ReactNode;
  children?: React.ReactNode;
}

function SettingRow({ id, label, description, control, children }: SettingRowProps) {
  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-6">
        <div className="grid gap-1">
          <Label htmlFor={id}>{label}</Label>
          <p id={`${id}-description`} className="text-sm text-muted-foreground">
            {description}
          </p>
        </div>
        {control}
      </div>
      {children}
    </div>
  );
}

export function CreateRetroForm() {
  const navigate = useNavigate();
  const setCurrentUser = usePresenceStore((state) => state.setCurrentUser);
  const enterRetrospective = usePresenceStore((state) => state.enterRetrospective);
  const setAdminId = usePresenceStore((state) => state.setAdminId);
  const setSymmetricKey = usePresenceStore((state) => state.setSymmetricKey);
  const createRetroMutation = useCreateRetroMutation();

  const form = useForm<CreateRetroFormData>({
    defaultValues: defaultFormValues,
    mode: 'onSubmit'
  });

  const {
    control,
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting }
  } = form;

  const enablePassword = watch('enablePassword');

  const onSubmit = async (data: CreateRetroFormData) => {
    try {
      const adminId = `user_${nanoid(10)}`;

      const retrospectiveId = await createRetroMutation.mutateAsync({
        name: data.name,
        adminId,
        settings: {
          timer: data.timer,
          enableChat: data.enableChat,
          enablePassword: data.enablePassword
        },
        secretWord: data.secretWord,
        sectionsNumber: data.sectionsNumber
      });

      // The host and the key below belong to the new retrospective.
      enterRetrospective(retrospectiveId);
      setAdminId(adminId);

      const newSymmetricKey = generateSymmetricKey();
      setSymmetricKey(newSymmetricKey);

      setCurrentUser({
        id: adminId,
        name: data.userName,
        avatarUrl: ''
      });

      navigate(`${ROUTES.RETRO}/${retrospectiveId}`);
    } catch (error) {
      console.error(error);
      toast.error('Error creating retrospective', { description: 'Please try again later.' });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Card>
        <CardContent className="grid gap-5">
          <div className="grid gap-2">
            <Label htmlFor="name">Retrospective Name</Label>
            <Input
              id="name"
              placeholder="e.g. Sprint 24 Retro"
              aria-invalid={!!errors.name}
              {...register('name', { required: 'Retrospective name is required' })}
            />
            <FieldError name="name" errors={errors} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="userName">Your Name</Label>
            <Input
              id="userName"
              placeholder="Enter your name"
              autoComplete="given-name"
              aria-invalid={!!errors.userName}
              {...register('userName', { required: 'Your name is required' })}
            />
            <FieldError name="userName" errors={errors} />
          </div>
        </CardContent>

        <CardContent className="border-t pt-(--card-spacing)">
          <h2 className="mb-4 text-sm font-semibold">Configure your retrospective meeting</h2>
          <div className="divide-y">
            <SettingRow
              id="enable-chat"
              label="Enable chat"
              description="Participants can message each other during the meeting."
              control={
                <Controller
                  control={control}
                  name="enableChat"
                  render={({ field }) => (
                    <Switch
                      id="enable-chat"
                      aria-describedby="enable-chat-description"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
              }
            />

            <Controller
              control={control}
              name="timer"
              render={({ field }) => {
                const timerValue = field.value;

                return (
                  <SettingRow
                    id="enable-timer"
                    label="Enable timer"
                    description="A countdown the host can start, pause and reset."
                    control={
                      <Switch
                        id="enable-timer"
                        aria-describedby="enable-timer-description"
                        checked={!!timerValue}
                        onCheckedChange={(checked) =>
                          field.onChange(checked ? DEFAULT_TIMER_VALUE : null)
                        }
                      />
                    }
                  >
                    {!!timerValue && (
                      <div className="mt-4 grid gap-3 rounded-lg bg-muted/60 p-4">
                        <div className="flex items-center justify-between">
                          <Label id="timer-duration-label">Duration</Label>
                          <Badge variant="secondary" className="tabular-nums">
                            {formatTimer(timerValue)} min
                          </Badge>
                        </div>
                        <Slider
                          aria-labelledby="timer-duration-label"
                          max={600}
                          min={60}
                          step={60}
                          value={[timerValue]}
                          onValueChange={(val) => field.onChange(val[0])}
                        />
                      </div>
                    )}
                  </SettingRow>
                );
              }}
            />

            <SettingRow
              id="enable-password"
              label="Protect with a secret word"
              description="Participants need it to join."
              control={
                <Controller
                  control={control}
                  name="enablePassword"
                  render={({ field }) => (
                    <Switch
                      id="enable-password"
                      aria-describedby="enable-password-description"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
              }
            >
              {enablePassword && (
                <div className="mt-4 grid gap-2">
                  <Label htmlFor="secretWord">Choose your secret word</Label>
                  <Input
                    id="secretWord"
                    autoComplete="off"
                    aria-invalid={!!errors.secretWord}
                    {...register('secretWord', {
                      required: 'Secret word is required when protection is enabled',
                      minLength: {
                        value: 3,
                        message: 'Secret word must be at least 3 characters'
                      }
                    })}
                  />
                  <FieldError name="secretWord" errors={errors} />
                </div>
              )}
            </SettingRow>
          </div>
        </CardContent>

        <CardFooter className="justify-end border-t">
          <Button type="submit" size="lg" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2Icon className="animate-spin" />
                Creating…
              </>
            ) : (
              <>
                Let&apos;s begin
                <ArrowRightIcon data-icon="inline-end" />
              </>
            )}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
