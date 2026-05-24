'use client';

import React, { useState } from 'react';
import { 
  AlertTriangle, 
  Clock, 
  Eye, 
  Terminal, 
  Activity,
  ChevronRight,
  ChevronDown,
  Cpu
} from 'lucide-react';
import { DlqEvent } from '../actions/dlq.actions';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ReplayButton } from './ReplayButton';
import { DlqAiAnalysisButton } from './DlqAiAnalysis';
import { useAuthStore } from '@/features/auth/store/useAuthStore';

interface DlqTableProps {
  events: DlqEvent[];
}

export function DlqTable({ events }: DlqTableProps) {
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [selectedPayload, setSelectedPayload] = useState<string | null>(null);
  const [aiAnalyzeEvent, setAiAnalyzeEvent] = useState<string | null>(null);
  const user = useAuthStore((s) => s.user);
  const opsId = user?.id || '';

  const toggleRow = (id: string) => {
    setExpandedRows(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const formatPayload = (payload: string) => {
    try {
      return JSON.stringify(JSON.parse(payload), null, 2);
    } catch (e) {
      return payload;
    }
  };

  return (
    <>
      <Card className="bg-[var(--bg-card)] border border-[var(--border)] shadow-2xl rounded-2xl overflow-hidden p-0">
        <div className="p-6 border-b border-[var(--border)] flex items-center justify-between bg-[var(--bg-surface)]/50">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-rose-500/10 text-rose-500">
              <AlertTriangle size={20} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[var(--text-primary)] font-inter">Failed Processing Events</h3>
              <p className="text-sm text-[var(--text-secondary)]">Quarantined transactions awaiting manual intervention</p>
            </div>
          </div>
          <Badge variant="outline" className="rounded-full px-3 py-0.5 border-rose-500/30 text-rose-500 animate-pulse">
            {events.length} Critical Failures
          </Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-[var(--bg-surface)]/30 border-b border-[var(--border)]">
              <tr>
                <th className="w-10 px-6 py-4"></th>
                <th className="text-[var(--text-secondary)] font-mono text-[11px] uppercase tracking-wider px-6 py-4 font-semibold">ID</th>
                <th className="text-[var(--text-secondary)] font-inter text-[11px] uppercase tracking-wider px-6 py-4 font-semibold">Error Reason</th>
                <th className="text-[var(--text-secondary)] font-inter text-[11px] uppercase tracking-wider px-6 py-4 font-semibold">Logged At</th>
                <th className="text-[var(--text-secondary)] font-inter text-[11px] uppercase tracking-wider px-6 py-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {events.map((event) => (
                <React.Fragment key={event.id}>
                  <tr className="transition-colors hover:bg-[var(--bg-hover)]/30 group">
                    <td className="px-6 py-4">
                      <button 
                        onClick={() => toggleRow(event.id)}
                        className="p-1 hover:bg-[var(--border)] rounded-md transition-colors text-[var(--text-tertiary)]"
                      >
                        {expandedRows[event.id] ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-mono text-xs text-[var(--color-brand-highlight)] bg-[var(--color-brand-highlight)]/5 px-2 py-1 rounded inline-block">
                        {event.id.split('-')[0]}...
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center space-x-2">
                        <Terminal className="w-3.5 h-3.5 text-rose-400" />
                        <span className="font-medium text-rose-400 max-w-xs truncate">
                          {event.error_reason}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center space-x-2 text-[var(--text-secondary)]">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{new Date(event.created_at).toLocaleString()}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => setSelectedPayload(event.raw_payload)}
                        className="hover:bg-[var(--bg-hover)] text-[var(--text-primary)]"
                      >
                        <Eye className="w-3.5 h-3.5 mr-2" /> View Payload
                      </Button>
                      <ReplayButton id={event.id} />
                    </td>
                  </tr>
                  {expandedRows[event.id] && (
                    <tr className="bg-[var(--bg-surface)]/20">
                      <td colSpan={5} className="px-12 py-4 space-y-4 whitespace-normal">
                        <div>
                          <div className="text-xs text-[var(--text-tertiary)] font-inter mb-2 uppercase tracking-widest font-bold">Error Trace Context</div>
                          <div className="bg-rose-500/5 border border-rose-500/10 rounded-lg p-3 text-rose-300 font-mono text-xs italic">
                            &gt; {event.error_reason}
                          </div>
                        </div>
                        {aiAnalyzeEvent === event.id ? (
                          <div className="max-w-4xl">
                            <DlqAiAnalysisButton
                              eventId={event.id}
                              rawPayload={event.raw_payload}
                              errorReason={event.error_reason}
                              opsId={opsId}
                            />
                          </div>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setAiAnalyzeEvent(event.id)}
                            className="text-[var(--color-brand-highlight)] hover:text-[var(--color-brand-accent)] hover:bg-[var(--color-brand-highlight)]/5 text-[9px] font-black uppercase tracking-widest gap-2"
                          >
                            <Cpu className="h-3.5 w-3.5" />
                            Analyze with AI
                          </Button>
                        )}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog 
        open={selectedPayload !== null} 
        onOpenChange={(open) => !open && setSelectedPayload(null)}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              <div className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-[var(--color-brand-accent)]" />
                Raw Event Payload
              </div>
            </DialogTitle>
          </DialogHeader>
          <div className="mt-4 bg-black/40 rounded-xl p-6 border border-[var(--border)] overflow-auto max-h-[60vh]">
            <pre className="font-mono text-xs text-emerald-400 leading-relaxed">
              <code>{selectedPayload ? formatPayload(selectedPayload) : ''}</code>
            </pre>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
