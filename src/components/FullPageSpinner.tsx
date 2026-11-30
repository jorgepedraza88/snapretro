import { ImSpinner as SpinnerIcon } from 'react-icons/im';

export function FullPageSpinner() {
  return (
    <div className="flex h-screen items-center justify-center">
      <SpinnerIcon className="animate-spin text-4xl text-violet-700" />
    </div>
  );
}
