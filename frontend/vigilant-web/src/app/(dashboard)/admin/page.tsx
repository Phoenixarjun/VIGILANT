import { fetchGlobalStats } from "@/features/admin/actions/dashboard.actions";
import { PlatformKpiGrid } from "@/features/admin/components/PlatformKpiGrid";
import { PersonnelDistribution } from "@/features/admin/components/PersonnelDistribution";
import { QuickLaunchPanel } from "@/features/admin/components/QuickLaunchPanel";
import { LayoutDashboard } from "lucide-react";

export default async function AdminDashboardPage() {
  const stats = await fetchGlobalStats();

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-1000">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-3 text-violet-500 mb-2">
            <LayoutDashboard className="w-5 h-5" />
            <span className="text-xs font-black uppercase tracking-[0.3em]">Command Center</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[var(--text-primary)]">
            Admin Overview
          </h1>
          <p className="text-[var(--text-secondary)] text-lg">
            High-fidelity monitoring and organizational management portal.
          </p>
        </div>
        
        <div className="flex items-center gap-4 px-4 py-2 bg-zinc-900/50 border border-zinc-800 rounded-2xl">
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Platform Sync</span>
            <span className="text-xs font-medium text-emerald-500">Live Telemetry</span>
          </div>
          <div className="w-1 h-8 bg-zinc-800" />
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          </div>
        </div>
      </div>

      {/* KPI Grid */}
      <PlatformKpiGrid 
        totalUsers={stats.totalUsers}
        activeTenants={stats.activeTenants}
        status={stats.systemStatus}
      />

      {/* Middle Section: Distribution and Quick Launch */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <PersonnelDistribution 
          investigators={stats.investigatorCount}
          mles={stats.mleCount}
          ops={stats.opsCount}
          total={stats.totalUsers}
        />
        
        <QuickLaunchPanel 
          isChaosRunning={stats.isChaosSimulationRunning}
        />
      </div>

      {/* Footer Info */}
      <div className="flex items-center justify-between px-8 py-4 bg-zinc-950/40 border border-zinc-900 rounded-2xl border-dashed">
        <div className="flex items-center gap-3">
          <span className="w-1.5 h-1.5 rounded-full bg-zinc-700" />
          <span className="text-xs text-zinc-600 font-medium">All platform transactions are being recorded in the audit trail.</span>
        </div>
        <span className="text-[10px] text-zinc-700 font-bold uppercase tracking-widest">Secured by VIGILANT Guard</span>
      </div>
    </div>
  );
}

