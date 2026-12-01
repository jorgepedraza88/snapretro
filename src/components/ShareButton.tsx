import { useState } from 'react';
import { useLocation } from 'react-router';
import { Share2Icon } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from './ui/button';

export function ShareButton() {
  const { pathname } = useLocation();
  const [isSharing, setIsSharing] = useState(false);

  const handleShare = async () => {
    if (isSharing) return;

    setIsSharing(true);
    const currentUrl = `${window.location.origin}${pathname}`;

    try {
      // Check if Web Share API is available
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: 'SnapRetro - Join my Retrospective',
          text: 'Join my retrospective meeting on SnapRetro!',
          url: currentUrl
        });
        toast.success('Shared successfully!');
      } else {
        // Fallback to clipboard
        await navigator.clipboard.writeText(currentUrl);
        toast.success('URL copied to clipboard!');
      }
    } catch (error) {
      console.error('Error sharing:', error);
      // Fallback to clipboard if sharing fails
      try {
        await navigator.clipboard.writeText(currentUrl);
        toast.success('URL copied to clipboard!');
      } catch (clipboardError) {
        console.error('Error copying to clipboard:', clipboardError);
        toast.error('Unable to share. Please copy the URL manually.');
      }
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <Button variant="secondary" size="sm" onClick={handleShare} disabled={isSharing}>
      <Share2Icon data-icon="inline-start" />
      Share
    </Button>
  );
}
