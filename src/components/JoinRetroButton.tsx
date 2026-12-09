import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowRightIcon, Loader2Icon, LogInIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function JoinRetroButton() {
  const navigate = useNavigate();
  const [retroId, setRetroId] = useState('');
  const [isAddingId, setIsAddingId] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const onSubmitRetroId = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    // TODO: Check if valid ID and then redirect
    navigate(`/retro/${retroId.trim()}`);
  };

  const onBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    if (e.target.value.trim() === '') {
      setIsAddingId(false);
    }
  };

  if (isAddingId) {
    return (
      <form onSubmit={onSubmitRetroId} className="flex w-full gap-2 sm:w-auto">
        <Input
          className="h-11 w-full bg-card sm:w-64"
          placeholder="Enter a #Retro ID"
          aria-label="Retrospective ID"
          onChange={(e) => setRetroId(e.target.value)}
          onBlur={onBlur}
          required
          autoFocus
        />
        <Button type="submit" size="icon-lg" className="size-11" disabled={isLoading}>
          {isLoading ? <Loader2Icon className="animate-spin" /> : <ArrowRightIcon />}
          <span className="sr-only">Join</span>
        </Button>
      </form>
    );
  }

  return (
    <Button variant="outline" size="lg" className="h-11 px-5" onClick={() => setIsAddingId(true)}>
      <LogInIcon />
      Join into a retrospective
    </Button>
  );
}
