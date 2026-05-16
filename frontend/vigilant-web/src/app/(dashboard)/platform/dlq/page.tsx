'use client';

import React, { useEffect, useState } from 'react';
import { MailWarning, CheckCircle, ShieldCheck, DatabaseZap, Activity } from 'lucide-react';
import { fetchPendingDlq, DlqEvent } from '@/features/platform/actions/dlq.actions';
import { DlqTable } from '@/features/platform/components/DlqTable';
import { Badge } from '@/components/ui/badge';

export default function DlqManagerPage() {
  const [events, setEvents] = useState<DlqEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const data = await fetchPendingDlq();
      setEvents(data);
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return <div className="p-8 text-[var(--text-secondary)]">Loading DLQ...</div>;
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex justify-between items-start">
        <div className="max-w-2xl">
          <div className="flex items-center space-x-3 mb-2">
            <div className="p-2.5 rounded-xl bg-rose-500 shadow-lg shadow-rose-500/20">
              <MailWarning className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-3xl font-bold text-[var(--text-primary)] font-inter tracking-tight">
              Dead Letter Queue Manager
            </h1>
          </div>
          <p className="text-[var(--text-secondary)] font-inter text-lg leading-relaxed">
            Monitor and recover transactions that failed critical system checks. Review payloads and replay events to re-trigger orchestrator logic.
          </p>
        </div>
        <div className="flex items-center gap-2 bg-[var(--bg-surface)] border border-[var(--border)] px-4 py-2 rounded-xl">
          <div className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
          <span className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-widest">Orchestrator Online</span>
        </div>
      </div>

      {events.length > 0 ? (
        <DlqTable events={events} />
      ) : (
        <div className="flex flex-col items-center justify-center py-24 bg-[var(--bg-card)] border border-[var(--border)] rounded-3xl shadow-xl">
          <div className="relative mb-6">
            <div className="absolute inset-0 bg-emerald-500/20 blur-3xl rounded-full" />
            <div className="relative p-6 bg-emerald-500/10 rounded-full border border-emerald-500/20">
              <ShieldCheck className="h-16 w-16 text-emerald-500" />
            </div>
            <div className="absolute -bottom-2 -right-2 p-2 bg-emerald-500 rounded-lg shadow-lg">
              <CheckCircle className="h-5 w-5 text-white" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Zero Pending Failures</h2>
          <p className="text-[var(--text-secondary)] text-center max-w-md px-6">
            The Dead Letter Queue is currently empty. All incoming transactions are being processed or gracefully degraded across the cluster.
          </p>
          <div className="mt-8 flex gap-4">
            <Badge variant="outline" className="px-4 py-1.5 border-emerald-500/20 text-emerald-400 font-medium">
              <DatabaseZap className="h-3.5 w-3.5 mr-2" /> Saga Consistent
            </Badge>
            <Badge variant="outline" className="px-4 py-1.5 border-emerald-500/20 text-emerald-400 font-medium">
              <Activity className="h-3.5 w-3.5 mr-2" /> Pipeline Healthy
            </Badge>
          </div>
        </div>
      )}
    </div>
  );
}
