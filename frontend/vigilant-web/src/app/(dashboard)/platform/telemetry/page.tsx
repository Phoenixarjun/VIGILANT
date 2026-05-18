'use client';

import React, { useEffect, useState } from 'react';
import { RefreshCw, LayoutDashboard } from 'lucide-react';
import { Title, Text, Button, Flex } from '@tremor/react';
import { fetchLiveSystemMetrics, SystemMetrics, DlqStats } from '@/features/platform/actions/system.actions';
import { SystemHealthGrid } from '@/features/platform/components/SystemHealthGrid';

export default function PlatformDashboardPage() {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [dlq, setDlq] = useState<DlqStats | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const data = await fetchLiveSystemMetrics();
      setMetrics(data.metrics);
      setDlq(data.dlq);
    } catch (error) {
      console.error('Failed to fetch platform telemetry:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <Flex justifyContent="between" alignItems="end">
        <div>
          <div className="flex items-center space-x-4 mb-3">
            <div className="p-3 rounded-2xl bg-[var(--color-brand-accent)] shadow-2xl shadow-[var(--color-brand-accent)]/30 ring-1 ring-white/10">
              <LayoutDashboard className="h-7 w-7 text-white" />
            </div>
            <div>
              <Title className="text-4xl font-extrabold text-[var(--text-primary)] font-inter tracking-tighter">
                Platform Operations
              </Title>
              <Text className="text-[var(--text-secondary)] font-inter font-medium">
                Real-time system telemetry and infrastructure health monitoring.
              </Text>
            </div>
          </div>
        </div>
        <Button
          icon={RefreshCw}
          variant="secondary"
          onClick={fetchData}
          loading={loading}
          className="bg-[var(--bg-card)] border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] rounded-xl px-5 py-2.5 shadow-lg"
        >
          Refresh Telemetry
        </Button>
      </Flex>

      {loading && !metrics ? (
        <div className="h-[60vh] flex flex-col items-center justify-center space-y-4">
          <RefreshCw className="h-10 w-10 animate-spin text-[var(--color-brand-accent)]" />
          <Text className="text-[var(--text-secondary)] animate-pulse font-mono">Syncing with Kafka Cluster...</Text>
        </div>
      ) : metrics && dlq ? (
        <SystemHealthGrid metrics={metrics} dlq={dlq} />
      ) : (
        <div className="h-[60vh] flex flex-col items-center justify-center">
          <Text className="text-[var(--color-status-error)]">Disconnected from Telemetry Stream</Text>
          <Button variant="light" onClick={fetchData} className="mt-2">Try Reconnecting</Button>
        </div>
      )}
    </div>
  );
}
