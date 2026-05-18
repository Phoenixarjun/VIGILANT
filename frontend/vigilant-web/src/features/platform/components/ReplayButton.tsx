'use client';

import React, { useState } from 'react';
import { RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { replayDlqEvent } from '../actions/dlq.actions';
import { toast } from 'sonner';

interface ReplayButtonProps {
  id: string;
}

export function ReplayButton({ id }: ReplayButtonProps) {
  const [isLoading, setIsLoading] = useState(false);

  const handleReplay = async () => {
    setIsLoading(true);
    try {
      const result = await replayDlqEvent(id);
      if (result.success) {
        toast.success('Event replayed successfully', {
          icon: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
        });
      } else {
        toast.error(result.message || 'Failed to replay event', {
          icon: <AlertCircle className="h-4 w-4 text-rose-500" />,
        });
      }
    } catch (error) {
      toast.error('An unexpected error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleReplay}
      disabled={isLoading}
      className="bg-emerald-500/5 hover:bg-emerald-500/10 text-emerald-500 border-emerald-500/20 font-bold transition-all"
    >
      {isLoading ? (
        <RefreshCw className="h-3.5 w-3.5 animate-spin mr-2" />
      ) : (
        <RefreshCw className="h-3.5 w-3.5 mr-2" />
      )}
      Replay
    </Button>
  );
}
