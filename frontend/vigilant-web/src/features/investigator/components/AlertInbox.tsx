'use client';

import React from 'react';
import { Alert } from '../api/alert.service';

interface AlertInboxProps {
  alerts: Alert[];
  onSelectAlert: (alert: Alert) => void;
  selectedAlertId: string | null;
}

export function AlertInbox({ alerts, onSelectAlert, selectedAlertId }: AlertInboxProps) {
  return (
    <div className="flex flex-col bg-[var(--bg-surface)] border-r border-[var(--border)] h-full overflow-y-auto">
      <div className="p-5 border-b border-[var(--border)] sticky top-0 bg-[var(--bg-surface)]/90 backdrop-blur-md z-10">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">Alerts Queue</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">{alerts.length} Pending Review</p>
          </div>
          <span className="px-2 py-0.5 text-[10px] font-bold tracking-widest rounded bg-[var(--color-brand-accent)]/10 text-[var(--color-brand-accent)] uppercase animate-pulse">
            Live
          </span>
        </div>
      </div>
      <div className="flex-1 divide-y divide-[var(--border)]/50">
        {alerts.map((alert) => {
          const isSelected = selectedAlertId === alert.id;
          const isCritical = alert.riskScore > 85;
          return (
            <div
              key={alert.id}
              onClick={() => onSelectAlert(alert)}
              className={`p-5 cursor-pointer transition-all duration-200 hover:bg-[var(--bg-hover)] relative flex flex-col gap-2 ${
                isSelected ? 'bg-[var(--bg-hover)] border-l-4 border-l-[var(--color-brand-accent)]' : 'border-l-4 border-l-transparent'
              }`}
            >
              <div className="flex justify-between items-start gap-4">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-sm font-mono font-semibold text-[var(--text-primary)] truncate">
                    {alert.transactionId}
                  </span>
                  <span className="text-[10px] text-[var(--text-secondary)] font-mono uppercase tracking-wider">
                    ID: {alert.id.substring(0, 8)}...
                  </span>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span
                    className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${
                      isCritical
                        ? 'bg-red-500/10 text-red-500 border border-red-500/20'
                        : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                    }`}
                  >
                    {alert.riskScore}%
                  </span>
                </div>
              </div>
              
              <div className="flex justify-between items-center text-xs mt-1">
                <span className="text-[var(--text-secondary)] text-[11px]">
                  {new Date(alert.createdAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold tracking-wider rounded uppercase ${
                    alert.status === 'LOCKED'
                      ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                      : 'bg-[var(--bg-main)] text-[var(--text-secondary)] border border-[var(--border)]'
                  }`}
                >
                  {alert.status}
                </span>
              </div>
            </div>
          );
        })}
        {alerts.length === 0 && (
          <div className="flex flex-col items-center justify-center p-12 text-center h-64">
            <span className="text-[var(--text-secondary)] text-sm font-semibold">Clear Queue</span>
            <p className="text-xs text-[var(--text-secondary)]/60 mt-1 max-w-[200px]">
              No pending risk alerts require your review. Great job!
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
