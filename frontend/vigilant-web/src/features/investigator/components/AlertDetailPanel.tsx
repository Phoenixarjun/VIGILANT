'use client';

import React from 'react';
import { Alert, AlertStatus } from '../api/alert.service';
import { Shield, Lock, CheckCircle2, XCircle, Clock, AlertTriangle, Cpu } from 'lucide-react';

interface AlertDetailPanelProps {
  alert: Alert | null;
  onLock: (alertId: string) => void;
  onResolve: (alertId: string, status: AlertStatus) => void;
  currentInvestigatorId: string;
}

export function AlertDetailPanel({ alert, onLock, onResolve, currentInvestigatorId }: AlertDetailPanelProps) {
  if (!alert) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[var(--bg-main)] h-full p-8">
        <div className="w-16 h-16 rounded-full bg-[var(--bg-surface)] border border-[var(--border)] flex items-center justify-center text-[var(--text-secondary)]/40 mb-4 animate-pulse">
          <Shield size={32} />
        </div>
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">No Case Selected</h3>
        <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-[240px] text-center">
          Select an alert from the queue to start investigating and resolving risk alerts.
        </p>
      </div>
    );
  }

  const isLockedByMe = alert.status === 'LOCKED' && alert.assignedInvestigatorId === currentInvestigatorId;
  const isLockedByOther = alert.status === 'LOCKED' && alert.assignedInvestigatorId !== currentInvestigatorId;
  
  let formattedContext = '';
  try {
    const parsed = JSON.parse(alert.rawContext);
    formattedContext = JSON.stringify(parsed, null, 2);
  } catch (e) {
    formattedContext = alert.rawContext;
  }

  return (
    <div className="flex-1 flex flex-col bg-[var(--bg-main)] h-full overflow-hidden">
      {/* Header */}
      <div className="p-6 border-b border-[var(--border)] bg-[var(--bg-surface)] flex justify-between items-center gap-6 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono font-bold text-[var(--color-brand-accent)] uppercase tracking-wider px-2 py-0.5 bg-[var(--color-brand-accent)]/10 rounded">
              Active Investigation
            </span>
            {alert.riskScore > 85 && (
              <span className="flex items-center gap-1 text-[10px] font-bold text-red-500 uppercase tracking-widest px-2 py-0.5 bg-red-500/10 rounded border border-red-500/20">
                <AlertTriangle size={10} /> Critical
              </span>
            )}
          </div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] tracking-tight mt-2 truncate">
            Transaction: {alert.transactionId}
          </h2>
          <div className="flex items-center gap-4 text-xs text-[var(--text-secondary)] mt-1 font-mono">
            <span className="flex items-center gap-1"><Clock size={12} /> {new Date(alert.createdAt).toLocaleString()}</span>
            <span>•</span>
            <span>Tenant: {alert.tenantId}</span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex gap-2 shrink-0">
          {alert.status === 'OPEN' && (
            <button
              onClick={() => onLock(alert.id)}
              className="flex items-center gap-2 px-4 py-2 bg-[var(--color-brand-accent)] hover:bg-[var(--color-brand-accent)]/90 text-white text-xs font-semibold rounded-lg shadow transition-colors"
            >
              <Lock size={14} /> Lock Case
            </button>
          )}
          {isLockedByOther && (
            <div className="flex items-center gap-2 px-4 py-2 bg-[var(--bg-hover)] border border-[var(--border)] text-[var(--text-secondary)] text-xs font-semibold rounded-lg">
              <Lock size={14} /> Locked by {alert.assignedInvestigatorId}
            </div>
          )}
          {isLockedByMe && (
            <>
              <button
                onClick={() => onResolve(alert.id, 'RESOLVED_SAFE')}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow transition-colors"
              >
                <CheckCircle2 size={14} /> Mark Safe
              </button>
              <button
                onClick={() => onResolve(alert.id, 'RESOLVED_FRAUD')}
                className="flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg shadow transition-colors"
              >
                <XCircle size={14} /> Mark Fraud
              </button>
            </>
          )}
        </div>
      </div>
      
      {/* Content */}
      <div className="flex-1 p-6 overflow-y-auto space-y-6">
        <div className="grid grid-cols-3 gap-4">
          <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl flex flex-col gap-1">
            <span className="text-[10px] uppercase font-bold text-[var(--text-secondary)] tracking-wider">Risk Score</span>
            <span className={`text-2xl font-extrabold ${alert.riskScore > 85 ? 'text-red-500' : 'text-amber-500'}`}>
              {alert.riskScore}%
            </span>
          </div>
          <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl flex flex-col gap-1">
            <span className="text-[10px] uppercase font-bold text-[var(--text-secondary)] tracking-wider">Queue Status</span>
            <span className="text-base font-semibold text-[var(--text-primary)]">
              {alert.status}
            </span>
          </div>
          <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl flex flex-col gap-1">
            <span className="text-[10px] uppercase font-bold text-[var(--text-secondary)] tracking-wider">Assignee</span>
            <span className="text-sm font-semibold text-[var(--text-primary)] truncate font-mono">
              {alert.assignedInvestigatorId || 'Unassigned'}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-[var(--text-primary)] font-semibold text-sm">
            <Cpu size={16} className="text-[var(--color-brand-accent)]" />
            <span>Fraud Scored Context Metadata</span>
          </div>
          <div className="bg-[var(--bg-surface)] rounded-xl p-4 border border-[var(--border)] overflow-x-auto">
            <pre className="text-xs font-mono text-emerald-400/95 whitespace-pre leading-relaxed">
              {formattedContext}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
