'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { RefreshCw, Zap } from 'lucide-react';
import { triggerRulesHotReload } from '../actions/rules.actions';
import { toast } from 'sonner';

export function HotReloadButton() {
  const [loading, setLoading] = useState(false);

  const handleReload = async () => {
    setLoading(true);
    try {
      const success = await triggerRulesHotReload();
      if (success) {
        toast.success('Rules Engine Sync Successful', {
          description: 'The hot-reload signal was successfully published to Valkey.',
          icon: <Zap className="h-4 w-4 text-emerald-500" />,
        });
      } else {
        throw new Error('Failed to publish reload signal');
      }
    } catch (error) {
      toast.error('Hot-Reload Signal Failed', {
        description: error instanceof Error ? error.message : 'Check Redis connectivity.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      onClick={handleReload}
      disabled={loading}
      className="bg-[var(--color-brand-accent)] hover:bg-[var(--color-brand-accent)]/90 text-white font-bold px-6 py-3 rounded-xl shadow-xl shadow-[var(--color-brand-accent)]/20 border-none transition-all hover:scale-[1.02] active:scale-[0.98]"
    >
      <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
      {loading ? 'Syncing...' : 'Atomic Hot-Reload'}
    </Button>
  );
}
