import React from 'react';
import { Card, Title, Text, AreaChart, Flex, Badge } from '@tremor/react';
import { SystemMetrics, DlqStats } from '../actions/system.actions';
import { Activity, ShieldAlert, Cpu, Server } from 'lucide-react';
import { MetricCard } from './MetricCard';

interface SystemHealthGridProps {
  metrics: SystemMetrics;
  dlq: DlqStats;
}

export function SystemHealthGrid({ metrics, dlq }: SystemHealthGridProps) {
  // Mock history data for charts
  const chartData = [
    { time: '20:00', latency: 7.8, errors: 0.0001 },
    { time: '21:00', latency: 8.4, errors: 0.00012 },
    { time: '22:00', latency: 8.1, errors: 0.00009 },
    { time: '23:00', latency: 8.2, errors: 0.0001 },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="h-full">
          <MetricCard
            title="P99 Latency"
            metric={`${metrics.latencyP99}ms`}
            icon={Activity}
            status="success"
            trend="-0.4ms"
            subtext="TARGET: <15ms"
          />
        </div>
        <div className="h-full">
          <MetricCard
            title="System Uptime"
            metric={`${metrics.uptime}%`}
            icon={Server}
            status="success"
            subtext="SLA: 99.99%"
          />
        </div>
        <div className="h-full">
          <MetricCard
            title="Active Consumers"
            metric={metrics.activeKafkaConsumers}
            icon={Cpu}
            status="neutral"
            subtext="KAFKA CLUSTER"
          />
        </div>
        <div className="h-full">
          <MetricCard
            title="DLQ Volume"
            metric={dlq.volume}
            icon={ShieldAlert}
            status={dlq.volume > 10 ? 'warning' : 'success'}
            subtext="PENDING EVENTS"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card className="bg-[var(--bg-card)] border-none ring-1 ring-[var(--border)] shadow-2xl rounded-2xl p-6 transition-all hover:ring-[var(--color-brand-accent)]/30">
          <div className="mb-6">
            <Title className="text-[var(--text-primary)] font-inter font-bold text-xl">Latency Trend (P99)</Title>
            <Text className="text-[var(--text-secondary)] font-inter text-sm">Core scoring engine latency over the last 4 hours</Text>
          </div>
          <AreaChart
            className="h-72 mt-4"
            data={chartData}
            index="time"
            categories={["latency"]}
            colors={["cyan"]}
            showLegend={false}
            showYAxis={true}
            yAxisWidth={30}
            curveType="monotone"
            showAnimation={true}
          />
        </Card>

        <Card className="bg-[var(--bg-card)] border-none ring-1 ring-[var(--border)] shadow-2xl rounded-2xl p-6 transition-all hover:ring-[var(--color-status-error)]/30">
          <Flex justifyContent="between" alignItems="start" className="mb-6">
            <div>
              <Title className="text-[var(--text-primary)] font-inter font-bold text-xl">DLQ Health</Title>
              <Text className="text-[var(--text-secondary)] font-inter text-sm">Error rate and DLQ ingestion status</Text>
            </div>
            <Badge color="rose" size="xl" className="font-mono px-4 py-1 rounded-full bg-rose-500/10 border-rose-500/20 text-rose-500">
              Error Rate: {(dlq.errorRate * 100).toFixed(4)}%
            </Badge>
          </Flex>
          <AreaChart
            className="h-72 mt-4"
            data={chartData}
            index="time"
            categories={["errors"]}
            colors={["rose"]}
            showLegend={false}
            showYAxis={true}
            yAxisWidth={60}
            curveType="monotone"
            showAnimation={true}
          />
        </Card>
      </div>
    </div>
  );
}
