import { useEffect } from 'react';
import { PauseIcon, PlayIcon, RotateCcwIcon, TimerIcon } from 'lucide-react';
import { useShallow } from 'zustand/shallow';

import { useRealtimeActions } from '@/hooks/useRealtimeActions';
import { useRetrospectiveId } from '@/hooks/useRetrospectiveId';
import { cn } from '@/lib/utils';
import { useAdminStore } from '@/stores/useAdminStore';
import { usePresenceStore } from '@/stores/usePresenceStore';
import { Button } from './ui/button';

export function Timer({ defaultTime }: { defaultTime: number }) {
  const retrospectiveId = useRetrospectiveId();
  const { currentUser, adminId } = usePresenceStore(
    useShallow((state) => ({
      adminId: state.adminId,
      currentUser: state.currentUser
    }))
  );

  const { timerState, timeLeft, setTimerState, setTimeLeft } = useAdminStore();

  const { handleTimerBroadcast } = useRealtimeActions();

  const isCurrentUserAdmin = adminId === currentUser.id;

  // Execute once when the component mounts to set the initial state of the timer
  useEffect(() => {
    setTimeLeft(defaultTime);
  }, [defaultTime, setTimeLeft]);

  useEffect(() => {
    if (timeLeft <= 0) {
      setTimerState('finished');
      return;
    }

    if (timerState === 'on') {
      const timer = setInterval(() => {
        setTimeLeft(timeLeft - 1);
      }, 1000);

      return () => clearInterval(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, timerState]);

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const startTimer = async () => {
    setTimerState('on');

    handleTimerBroadcast(retrospectiveId, 'on');
  };

  const pauseTimer = async () => {
    setTimerState('off');

    handleTimerBroadcast(retrospectiveId, 'off');
  };

  const handleResetTimer = async () => {
    setTimerState('off');
    setTimeLeft(defaultTime);

    handleTimerBroadcast(retrospectiveId, 'reset', defaultTime);
  };

  const isRunning = timerState === 'on';
  const isFinished = timerState === 'finished';

  return (
    <div className="flex items-center gap-1 rounded-full border bg-card p-1 shadow-xs">
      {isCurrentUserAdmin && !isFinished && (
        <Button
          size="icon-sm"
          variant="ghost"
          className="rounded-full"
          onClick={isRunning ? pauseTimer : startTimer}
        >
          {isRunning ? <PauseIcon /> : <PlayIcon />}
          <span className="sr-only">{isRunning ? 'Pause timer' : 'Start timer'}</span>
        </Button>
      )}
      <div
        role="timer"
        className={cn(
          'flex h-8 items-center gap-2 rounded-full px-3 text-sm font-semibold tabular-nums transition-colors',
          isRunning && 'bg-primary/10 text-primary',
          isFinished && 'bg-destructive/10 text-destructive'
        )}
      >
        <TimerIcon className={cn('size-4', isRunning && 'animate-pulse')} />
        {formatTime(timeLeft)}
      </div>
      {isCurrentUserAdmin && (
        <Button size="icon-sm" variant="ghost" className="rounded-full" onClick={handleResetTimer}>
          <RotateCcwIcon />
          <span className="sr-only">Reset timer</span>
        </Button>
      )}
    </div>
  );
}
