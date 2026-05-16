import { Users, Building2, Activity, ShieldCheck, AlertTriangle } from "lucide-react";

interface KpiGridProps {
  totalUsers: number;
  activeTenants: number;
  status: 'healthy' | 'warning' | 'critical';
}

export function PlatformKpiGrid({ totalUsers, activeTenants, status }: KpiGridProps) {
  const statusColors = {
    healthy: "text-emerald-500 bg-emerald-500/10 border-emerald-500/20",
    warning: "text-amber-500 bg-amber-500/10 border-amber-500/20",
    critical: "text-rose-500 bg-rose-500/10 border-rose-500/20",
  };

  const statusLabels = {
    healthy: "Optimal",
    warning: "Degraded",
    critical: "Emergency",
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div className="p-6 bg-[var(--bg-surface)] border border-[var(--border)] rounded-3xl shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[var(--text-tertiary)] text-xs font-black uppercase tracking-[0.2em]">Total Personnel</p>
            <h3 className="text-3xl font-bold text-[var(--text-primary)] mt-1">{totalUsers}</h3>
          </div>
          <div className="p-3 bg-blue-500/10 rounded-2xl border border-blue-500/20">
            <Users className="w-6 h-6 text-blue-500" />
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-emerald-500 font-medium">
          <ShieldCheck className="w-3 h-3" />
          <span>All accounts verified</span>
        </div>
      </div>

      <div className="p-6 bg-[var(--bg-surface)] border border-[var(--border)] rounded-3xl shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[var(--text-tertiary)] text-xs font-black uppercase tracking-[0.2em]">Active Tenants</p>
            <h3 className="text-3xl font-bold text-[var(--text-primary)] mt-1">{activeTenants}</h3>
          </div>
          <div className="p-3 bg-purple-500/10 rounded-2xl border border-purple-500/20">
            <Building2 className="w-6 h-6 text-purple-500" />
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-[var(--text-secondary)] font-medium">
          <Activity className="w-3 h-3" />
          <span>Distributed across global clusters</span>
        </div>
      </div>

      <div className="p-6 bg-[var(--bg-surface)] border border-[var(--border)] rounded-3xl shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[var(--text-tertiary)] text-xs font-black uppercase tracking-[0.2em]">System State</p>
            <h3 className="text-3xl font-bold text-[var(--text-primary)] mt-1">{statusLabels[status]}</h3>
          </div>
          <div className={`p-3 rounded-2xl border ${statusColors[status]}`}>
            {status === 'healthy' ? <ShieldCheck className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs font-medium opacity-80">
          <div className={`w-2 h-2 rounded-full animate-pulse ${status === 'healthy' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          <span className="text-[var(--text-secondary)]">Telemetry Heartbeat Active</span>
        </div>
      </div>
    </div>
  );
}
