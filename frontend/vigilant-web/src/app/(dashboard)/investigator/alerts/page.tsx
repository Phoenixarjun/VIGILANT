'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { AlertInbox } from '@/features/investigator/components/AlertInbox';
import { AlertDetailPanel } from '@/features/investigator/components/AlertDetailPanel';
import { alertService, useAlertWebSocket, Alert, AlertStatus } from '@/features/investigator/api/alert.service';

const MOCK_TENANT_ID = 'cc';
const MOCK_INVESTIGATOR_ID = 'VIG-INV-001';

export default function InvestigatorAlertsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);

  // Initial Fetch
  useEffect(() => {
    alertService.getPendingAlerts(MOCK_TENANT_ID)
      .then((data) => setAlerts(data))
      .catch((err) => console.error('Failed to fetch pending alerts:', err));
  }, []);

  // WebSocket Subscription
  const handleNewAlert = useCallback((newAlert: Alert) => {
    setAlerts((prev) => {
      // Prevent duplicates
      if (prev.some(a => a.id === newAlert.id)) return prev;
      return [newAlert, ...prev];
    });
  }, []);

  useAlertWebSocket(MOCK_TENANT_ID, handleNewAlert);

  const selectedAlert = alerts.find(a => a.id === selectedAlertId) || null;

  const handleLock = async (alertId: string) => {
    try {
      const updatedAlert = await alertService.lockAlert(alertId, MOCK_INVESTIGATOR_ID);
      setAlerts(prev => prev.map(a => a.id === alertId ? updatedAlert : a));
    } catch (err) {
      console.error('Lock failed', err);
      alert('Failed to lock case. It might have been taken by another investigator.');
    }
  };

  const handleResolve = async (alertId: string, status: AlertStatus) => {
    try {
      await alertService.resolveAlert(alertId, MOCK_INVESTIGATOR_ID, status);
      // Remove from pending list or update status
      setAlerts(prev => prev.filter(a => a.id !== alertId));
      if (selectedAlertId === alertId) setSelectedAlertId(null);
    } catch (err) {
      console.error('Resolve failed', err);
      alert('Failed to resolve case.');
    }
  };

  return (
    <div className="flex h-[calc(100vh-175px)] min-h-[500px] border border-[var(--border)] rounded-2xl bg-[var(--bg-surface)] overflow-hidden shadow-2xl">
      <div className="w-1/3 max-w-sm h-full flex-shrink-0">
        <AlertInbox 
          alerts={alerts} 
          onSelectAlert={(a) => setSelectedAlertId(a.id)} 
          selectedAlertId={selectedAlertId} 
        />
      </div>
      <div className="flex-1 h-full">
        <AlertDetailPanel 
          alert={selectedAlert}
          onLock={handleLock}
          onResolve={handleResolve}
          currentInvestigatorId={MOCK_INVESTIGATOR_ID}
        />
      </div>
    </div>
  );
}
