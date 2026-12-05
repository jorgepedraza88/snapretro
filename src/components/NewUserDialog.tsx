import { useForm } from 'react-hook-form';
import { LogInIcon } from 'lucide-react';
import { nanoid } from 'nanoid';

import { type RetrospectiveData } from '@/types/Retro';
import { usePresenceStore } from '@/stores/usePresenceStore';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle
} from './ui/alert-dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';

type UserFormData = {
  userName: string;
  password: string;
};

export function NewUserDialog({ data }: Readonly<{ data: RetrospectiveData }>) {
  const setCurrentUser = usePresenceStore((state) => state.setCurrentUser);
  const shouldDisplayPassword = data.enablePassword;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors }
  } = useForm<UserFormData>({
    defaultValues: {
      userName: '',
      password: ''
    }
  });

  function handleSubmitNewUser(formData: UserFormData) {
    const { userName, password } = formData;
    if (shouldDisplayPassword && !password) {
      setError('password', { message: 'The secret word is required' });
      return;
    }
    if (shouldDisplayPassword && password !== data.password) {
      setError('password', { message: 'The secret word is incorrect' });
      return;
    }

    const newUser = {
      id: `user_${nanoid()}`,
      name: userName.trim(),
      avatarUrl: ''
    };

    setCurrentUser(newUser);
  }

  return (
    <AlertDialog open>
      <AlertDialogContent onOpenAutoFocus={(e) => e.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle>Welcome!</AlertDialogTitle>
          <AlertDialogDescription>
            Introduce a user name to join{' '}
            {data.name ? (
              <span className="font-medium text-foreground">{data.name}</span>
            ) : (
              'the session'
            )}
            .
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form onSubmit={handleSubmit(handleSubmitNewUser)} noValidate className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="join-name">Name</Label>
            <Input
              id="join-name"
              autoComplete="given-name"
              autoFocus
              aria-invalid={!!errors.userName}
              {...register('userName', {
                validate: (value) =>
                  value.trim().length >= 3 || 'Your name must be at least 3 characters'
              })}
            />
            {errors.userName && (
              <p role="alert" className="text-sm text-destructive">
                {errors.userName.message}
              </p>
            )}
          </div>
          {shouldDisplayPassword && (
            <div className="grid gap-2">
              <Label htmlFor="join-secret-word">Secret word</Label>
              <Input
                id="join-secret-word"
                autoComplete="off"
                aria-invalid={!!errors.password}
                {...register('password')}
              />
              {errors.password && (
                <p role="alert" className="text-sm text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>
          )}
          <div className="mt-2 flex justify-end">
            <Button type="submit">
              <LogInIcon data-icon="inline-start" />
              Join session
            </Button>
          </div>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
