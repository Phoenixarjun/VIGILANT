"use client";

import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Users, Activity, ShieldCheck, Terminal, ArrowRight } from "lucide-react";
import Link from "next/link";

export default function AdminDashboardPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    if (user?.role !== "ADMIN") {
      router.push("/");
    }
  }, [isAuthenticated, user, router]);

  if (!isAuthenticated || user?.role !== "ADMIN") {
    return null;
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-col gap-1">
        <h1 className="text-4xl font-bold tracking-tight text-[var(--text-primary)] bg-gradient-to-r from-[var(--text-primary)] to-[var(--text-secondary)] bg-clip-text text-transparent">
          Admin Control Center
        </h1>
        <p className="text-[var(--text-secondary)] text-lg font-medium">
          Centralized system oversight and risk operations management.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* User Management Card */}
        <Link 
          href="/admin/users" 
          className="group relative p-8 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[2rem] hover:border-[var(--color-brand-accent)] transition-all duration-500 shadow-sm hover:shadow-2xl hover:shadow-[var(--color-brand-accent)]/10 overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 blur-3xl -mr-16 -mt-16 group-hover:bg-blue-500/10 transition-colors" />
          
          <div className="flex items-start justify-between relative z-10">
            <div className="p-4 bg-blue-500/10 rounded-2xl border border-blue-500/20 group-hover:scale-110 transition-transform duration-500">
              <Users className="w-8 h-8 text-blue-500" />
            </div>
            <ArrowRight className="w-5 h-5 text-[var(--text-tertiary)] opacity-0 -translate-x-4 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-500" />
          </div>
          
          <div className="mt-8 relative z-10">
            <h3 className="text-xl font-bold text-[var(--text-primary)] group-hover:text-[var(--color-brand-accent)] transition-colors">User Management</h3>
            <p className="text-[var(--text-secondary)] mt-3 leading-relaxed">
              Provision new employees, manage roles, and monitor account security statuses across the organization.
            </p>
          </div>
          
          <div className="mt-6 flex items-center gap-2 text-xs font-black uppercase tracking-widest text-blue-500/80 group-hover:text-blue-500 transition-colors">
            Manage Access Control
          </div>
        </Link>

        {/* Chaos Simulator Card */}
        <Link 
          href="/admin/simulator" 
          className="group relative p-8 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[2rem] hover:border-[var(--color-brand-accent)] transition-all duration-500 shadow-sm hover:shadow-2xl hover:shadow-[var(--color-brand-accent)]/10 overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/5 blur-3xl -mr-16 -mt-16 group-hover:bg-purple-500/10 transition-colors" />
          
          <div className="flex items-start justify-between relative z-10">
            <div className="p-4 bg-purple-500/10 rounded-2xl border border-purple-500/20 group-hover:scale-110 transition-transform duration-500">
              <Terminal className="w-8 h-8 text-purple-500" />
            </div>
            <ArrowRight className="w-5 h-5 text-[var(--text-tertiary)] opacity-0 -translate-x-4 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-500" />
          </div>
          
          <div className="mt-8 relative z-10">
            <h3 className="text-xl font-bold text-[var(--text-primary)] group-hover:text-[var(--color-brand-accent)] transition-colors">Chaos Simulator</h3>
            <p className="text-[var(--text-secondary)] mt-3 leading-relaxed">
              Inject synthetic transaction traffic to stress test risk orchestration logic and ML inference pipelines.
            </p>
          </div>
          
          <div className="mt-6 flex items-center gap-2 text-xs font-black uppercase tracking-widest text-purple-500/80 group-hover:text-purple-500 transition-colors">
            Run Stress Tests
          </div>
        </Link>

        {/* System Health (Disabled) */}
        <div className="group relative p-8 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[2rem] opacity-40 cursor-not-allowed overflow-hidden grayscale">
          <div className="flex items-start justify-between relative z-10">
            <div className="p-4 bg-emerald-500/10 rounded-2xl border border-emerald-500/20">
              <ShieldCheck className="w-8 h-8 text-emerald-500" />
            </div>
            <div className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-[0.2em] border border-zinc-700 text-zinc-500">Coming Soon</div>
          </div>
          
          <div className="mt-8 relative z-10">
            <h3 className="text-xl font-bold text-[var(--text-primary)]">System Health</h3>
            <p className="text-[var(--text-secondary)] mt-3 leading-relaxed">
              Monitor microservice health, gRPC connection states, and circuit breaker status in real-time.
            </p>
          </div>
        </div>
      </div>

      {/* Quick Stats Placeholder */}
      <div className="p-8 bg-zinc-950/50 border border-zinc-900 rounded-[2rem] border-dashed">
        <div className="flex items-center gap-4 text-[var(--text-tertiary)]">
          <Activity className="w-5 h-5 animate-pulse" />
          <span className="text-sm font-medium uppercase tracking-widest">Real-time system telemetry is being integrated...</span>
        </div>
      </div>
    </div>
  );
}
