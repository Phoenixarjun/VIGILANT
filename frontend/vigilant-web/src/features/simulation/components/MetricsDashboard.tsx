"use client";

import type { SimulationResponse } from "../types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle2, XCircle, Zap } from "lucide-react";

interface MetricsDashboardProps {
  results: SimulationResponse | null;
  isLoading: boolean;
}

export function MetricsDashboard({ results, isLoading }: MetricsDashboardProps) {
  const formatLatency = (val: string | undefined) => {
    if (!val) return "--";
    // Extract number from string like "2.303813531s"
    const match = val.match(/([\d.]+)/);
    if (!match) return val;
    const num = parseFloat(match[1]);
    if (isNaN(num)) return val;
    return `${num.toFixed(3)}s`;
  };

  const successRate = results
    ? ((results.total_success / results.total_volume) * 100).toFixed(1)
    : "0.0";
  const blockRate = results
    ? ((results.total_blocked / results.total_volume) * 100).toFixed(1)
    : "0.0";

  const MetricCard = ({ 
    title, 
    value, 
    subValue, 
    icon: Icon, 
    colorClass,
    isLoading: cardLoading
  }: { 
    title: string; 
    value: string; 
    subValue: string; 
    icon: any; 
    colorClass: string;
    isLoading?: boolean;
  }) => (
    <Card className="relative overflow-hidden bg-[var(--bg-card)]/40 backdrop-blur-md border-[var(--border)] shadow-xl transition-all hover:shadow-2xl hover:-translate-y-1">
      <div className={`absolute top-0 left-0 w-1 h-full ${colorClass}`} />
      <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          {title}
        </CardTitle>
        <Icon className={`h-4 w-4 ${colorClass.replace('bg-', 'text-')}`} />
      </CardHeader>
      <CardContent>
        {cardLoading ? (
          <div className="h-9 w-24 bg-[var(--bg-hover)] animate-pulse rounded" />
        ) : (
          <div className={`text-2xl font-black font-mono tracking-tighter ${colorClass.replace('bg-', 'text-')}`}>
            {value}
          </div>
        )}
        <p className="text-[10px] font-medium text-[var(--text-tertiary)] mt-1.5 uppercase tracking-tight">
          {subValue}
        </p>
      </CardContent>
    </Card>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <MetricCard
        title="Success Rate"
        value={results ? `${successRate}%` : "--"}
        subValue={results ? `${results.total_success.toLocaleString()} successful` : "Awaiting simulation"}
        icon={CheckCircle2}
        colorClass="bg-[var(--color-status-success)]"
        isLoading={isLoading}
      />
      <MetricCard
        title="Block Rate"
        value={results ? `${blockRate}%` : "--"}
        subValue={results ? `${results.total_blocked.toLocaleString()} blocked` : "Awaiting simulation"}
        icon={XCircle}
        colorClass="bg-[var(--color-status-error)]"
        isLoading={isLoading}
      />
      <MetricCard
        title="P95 Latency"
        value={results ? formatLatency(results.p95_latency) : "--"}
        subValue={results ? `P99: ${formatLatency(results.p99_latency)}` : "Awaiting simulation"}
        icon={Zap}
        colorClass="bg-[var(--color-brand-highlight)]"
        isLoading={isLoading}
      />
    </div>
  );
}