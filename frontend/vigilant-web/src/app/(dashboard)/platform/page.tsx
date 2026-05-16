import React from 'react';
import Link from 'next/link';
import { 
  ShieldCheck, 
  Activity, 
  Database, 
  MailWarning, 
  Zap, 
  ArrowRight,
  Target,
  Clock,
  AlertTriangle,
  History
} from 'lucide-react';
import { fetchActiveRules } from '@/features/platform/actions/rules.actions';
import { fetchPendingDlq } from '@/features/platform/actions/dlq.actions';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

export default async function PlatformOpsDashboard() {
  const [rules, dlq] = await Promise.all([
    fetchActiveRules(),
    fetchPendingDlq()
  ]);

  const slas = [
    { label: 'P99 Latency', value: '< 10ms', icon: Clock, color: 'text-emerald-500' },
    { label: 'MTTR', value: '< 4m', icon: History, color: 'text-cyan-500' },
    { label: 'DLQ Rate', value: '< 0.001%', icon: Target, color: 'text-amber-500' },
    { label: 'Rule Integrity', value: '100%', icon: ShieldCheck, color: 'text-indigo-500' },
  ];

  return (
    <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header */}
      <div>
        <div className="flex items-center space-x-3 mb-2">
          <div className="p-3 rounded-2xl bg-[var(--color-brand-accent)] shadow-2xl shadow-[var(--color-brand-accent)]/20">
            <ShieldCheck className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-4xl font-extrabold text-[var(--text-primary)] font-inter tracking-tight">
            Platform Ops Command Center
          </h1>
        </div>
        <p className="text-xl text-[var(--text-secondary)] font-inter font-medium max-w-3xl leading-relaxed">
          Operational control plane for VIGILANT infrastructure. Manage risk rules, monitor cluster health, and resolve quarantined transactions.
        </p>
      </div>

      {/* Section 1: SLAs */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {slas.map((sla) => (
          <Card key={sla.label} className="bg-[var(--bg-card)] border border-[var(--border)] p-6 shadow-xl relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
              <sla.icon size={64} />
            </div>
            <div className="flex items-center space-x-3 mb-4">
              <div className={`p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border)] ${sla.color}`}>
                <sla.icon size={20} />
              </div>
              <span className="text-sm font-bold text-[var(--text-secondary)] uppercase tracking-wider font-mono">
                {sla.label}
              </span>
            </div>
            <div className="text-3xl font-black text-[var(--text-primary)] font-inter tracking-tighter">
              {sla.value}
            </div>
            <div className="mt-2 text-xs font-semibold text-[var(--text-tertiary)] uppercase tracking-widest">
              Global Target SLA
            </div>
          </Card>
        ))}
      </div>

      {/* Section 2: System Modules */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-[var(--text-primary)] font-inter flex items-center gap-2">
            <Zap className="h-6 w-6 text-amber-500" />
            System Modules
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* System Health */}
          <Link href="/platform/telemetry" className="group">
            <Card className="h-full bg-[var(--bg-card)] border border-[var(--border)] p-8 shadow-2xl hover:border-[var(--color-brand-accent)]/50 transition-all cursor-pointer relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-[var(--color-brand-accent)]/5 blur-3xl -mr-16 -mt-16 group-hover:bg-[var(--color-brand-accent)]/10 transition-all" />
              
              <div className="p-4 rounded-2xl bg-cyan-500/10 text-cyan-500 w-fit mb-6 ring-1 ring-cyan-500/20 group-hover:scale-110 transition-transform">
                <Activity size={32} />
              </div>
              
              <h3 className="text-2xl font-bold text-[var(--text-primary)] mb-3 font-inter">System Health</h3>
              <p className="text-[var(--text-secondary)] font-inter mb-8 leading-relaxed">
                Real-time telemetry, Kafka consumer performance, and Redis-driven latency monitoring.
              </p>
              
              <div className="flex items-center justify-between mt-auto">
                <Badge variant="outline" className="rounded-full px-3 py-1 bg-emerald-500/5 text-emerald-500 border-emerald-500/20 font-bold">
                  LIVE STREAM
                </Badge>
                <div className="text-[var(--color-brand-accent)] group-hover:translate-x-2 transition-transform">
                  <ArrowRight size={24} />
                </div>
              </div>
            </Card>
          </Link>

          {/* Rules Engine */}
          <Link href="/platform/rules" className="group">
            <Card className="h-full bg-[var(--bg-card)] border border-[var(--border)] p-8 shadow-2xl hover:border-[var(--color-brand-accent)]/50 transition-all cursor-pointer relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 blur-3xl -mr-16 -mt-16 group-hover:bg-indigo-500/10 transition-all" />
              
              <div className="p-4 rounded-2xl bg-indigo-500/10 text-indigo-500 w-fit mb-6 ring-1 ring-indigo-500/20 group-hover:scale-110 transition-transform">
                <Database size={32} />
              </div>
              
              <h3 className="text-2xl font-bold text-[var(--text-primary)] mb-3 font-inter">Rules Engine</h3>
              <p className="text-[var(--text-secondary)] font-inter mb-8 leading-relaxed">
                Hot-reloadable risk rules management. Define and update tenant-specific logic in real-time.
              </p>
              
              <div className="flex items-center justify-between mt-auto">
                <Badge variant="outline" className="rounded-full px-3 py-1 bg-indigo-500/5 text-indigo-500 border-indigo-500/20 font-bold">
                  {rules.length} Active Rules
                </Badge>
                <div className="text-[var(--color-brand-accent)] group-hover:translate-x-2 transition-transform">
                  <ArrowRight size={24} />
                </div>
              </div>
            </Card>
          </Link>

          {/* DLQ Manager */}
          <Link href="/platform/dlq" className="group">
            <Card className="h-full bg-[var(--bg-card)] border border-[var(--border)] p-8 shadow-2xl hover:border-rose-500/50 transition-all cursor-pointer relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-rose-500/5 blur-3xl -mr-16 -mt-16 group-hover:bg-rose-500/10 transition-all" />
              
              <div className="p-4 rounded-2xl bg-rose-500/10 text-rose-500 w-fit mb-6 ring-1 ring-rose-500/20 group-hover:scale-110 transition-transform">
                <MailWarning size={32} />
              </div>
              
              <h3 className="text-2xl font-bold text-[var(--text-primary)] mb-3 font-inter">DLQ Manager</h3>
              <p className="text-[var(--text-secondary)] font-inter mb-8 leading-relaxed">
                Monitor and replay quarantined events that failed critical system checks.
              </p>
              
              <div className="flex items-center justify-between mt-auto">
                <Badge 
                  variant="outline" 
                  className={`rounded-full px-3 py-1 font-bold ${
                    dlq.length > 0 
                      ? 'bg-rose-500/10 text-rose-500 border-rose-500/20 animate-pulse' 
                      : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                  }`}
                >
                  {dlq.length} Pending Events
                </Badge>
                <div className="text-[var(--color-brand-accent)] group-hover:translate-x-2 transition-transform">
                  <ArrowRight size={24} />
                </div>
              </div>
            </Card>
          </Link>
        </div>
      </div>
    </div>
  );
}
