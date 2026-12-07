import { useForm } from 'react-hook-form';
import { ArrowRightIcon, KeyRoundIcon, LockIcon } from 'lucide-react';
import { nanoid } from 'nanoid';

import { type RetrospectiveData } from '@/types/Retro';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePresenceStore } from '@/stores/usePresenceStore';

type JoinFormData = {
  userName: string;
  password: string;
};

interface JoinRetroFormProps {
  data: RetrospectiveData;
  /** Called while the guest types their name (the board preview shows it). */
  onNameChange?: (name: string) => void;
  className?: string;
}

/** Name (and secret word, if the retrospective has one). Submitting it joins the retrospective. */
export function JoinRetroForm({ data, onNameChange, className }: JoinRetroFormProps) {
  const setCurrentUser = usePresenceStore((state) => state.setCurrentUser);
  const shouldDisplayPassword = data.enablePassword;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors }
  } = useForm<JoinFormData>({
    defaultValues: {
      userName: '',
      password: ''
    }
  });

  function handleJoin({ userName, password }: JoinFormData) {
    if (shouldDisplayPassword && !password) {
      setError('password', { message: 'The secret word is required' });
      return;
    }
    if (shouldDisplayPassword && password !== data.password) {
      setError('password', { message: 'The secret word is incorrect' });
      return;
    }

    setCurrentUser({
      id: `user_${nanoid()}`,
      name: userName.trim(),
      avatarUrl: ''
    });
  }

  return (
    <div className={className}>
      <form onSubmit={handleSubmit(handleJoin)} noValidate>
        <Card className="shadow-sm">
          <CardContent className="grid gap-5">
            <div className="grid gap-2">
              <Label htmlFor="join-name">Your name</Label>
              <Input
                id="join-name"
                className="h-11 bg-background/60"
                placeholder="How should the team call you?"
                autoComplete="given-name"
                autoFocus
                aria-invalid={!!errors.userName}
                aria-describedby={errors.userName ? 'join-name-error' : undefined}
                {...register('userName', {
                  onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
                    onNameChange?.(event.target.value),
                  validate: (value) =>
                    value.trim().length >= 3 || 'Your name must be at least 3 characters'
                })}
              />
              {errors.userName && (
                <p id="join-name-error" role="alert" className="text-sm text-destructive">
                  {errors.userName.message}
                </p>
              )}
            </div>

            {shouldDisplayPassword && (
              <div className="grid gap-2">
                <Label htmlFor="join-secret-word">
                  <KeyRoundIcon className="size-3.5 text-muted-foreground" />
                  Secret word
                </Label>
                <Input
                  id="join-secret-word"
                  className="h-11 bg-background/60"
                  autoComplete="off"
                  aria-invalid={!!errors.password}
                  aria-describedby={
                    errors.password ? 'join-secret-word-error' : 'join-secret-word-hint'
                  }
                  {...register('password')}
                />
                {errors.password ? (
                  <p id="join-secret-word-error" role="alert" className="text-sm text-destructive">
                    {errors.password.message}
                  </p>
                ) : (
                  <p id="join-secret-word-hint" className="text-sm text-muted-foreground">
                    This retrospective is protected. Ask the host for the word.
                  </p>
                )}
              </div>
            )}

            <Button type="submit" size="lg" className="h-11 w-full text-base">
              Join retrospective
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </CardContent>
        </Card>
      </form>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <LockIcon aria-hidden className="size-3.5 shrink-0" />
        No sign-up needed. Your cards are end-to-end encrypted.
      </p>
    </div>
  );
}
