"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { AddProviderForm } from "@/features/admin/components/ai-control/AddProviderForm";
import { ProviderList } from "@/features/admin/components/ai-control/ProviderList";
import { fetchAiProviders, type AIProvider } from "@/features/admin/actions/ai-config.actions";
import { Cpu, ShieldCheck, Database, HelpCircle, Loader2 } from "lucide-react";

export default function AIControlRoomPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();
  const [providers, setProviders] = useState<AIProvider[]>([]);
  const [loading, setLoading] = useState(true);

  const loadProviders = async () => {
    try {
      const data = await fetchAiProviders();
      setProviders(data);
    } catch (err) {
      console.error("Failed to load providers:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    if (user?.role !== "ADMIN") {
      router.push("/");
      return;
    }
    loadProviders();
  }, [user, isAuthenticated, router]);

  if (!isAuthenticated || user?.role !== "ADMIN") {
    return null;
  }

  const activeCount = providers.filter((p) => p.is_active).length;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Page Header */}
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
          AI Control Room
        </h1>
        <p className="text-[var(--text-secondary)] mt-1">
          Manage secure LLM API credentials and audit token metrics for automated sagas.
        </p>
      </div>

      {/* Statistics Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 1: Active Providers */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[var(--color-brand-accent)]/10 text-[var(--color-brand-accent)]">
            <Cpu className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              Active LLM Cores
            </p>
            <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">
              {loading ? "..." : activeCount}
            </p>
          </div>
        </div>

        {/* Card 2: Security Enclave */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[var(--color-status-success)]/10 text-[var(--color-status-success)]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              API Vault Security
            </p>
            <p className="text-sm font-medium text-[var(--color-status-success)] mt-2 flex items-center gap-1.5 font-mono">
              <span className="h-2 w-2 rounded-full bg-[var(--color-status-success)] animate-pulse" />
              AES-256-GCM ACTIVE
            </p>
          </div>
        </div>

        {/* Card 3: Total AI Tokens */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-5 shadow-sm flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-400">
            <Database className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              Total AI Tokens Used
            </p>
            <p className="text-2xl font-bold text-[var(--text-primary)] mt-1 font-mono">
              0
            </p>
          </div>
        </div>
      </div>

      {/* Main Control Panel Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Form: Add Credentials */}
        <div className="lg:col-span-1">
          <AddProviderForm onSuccess={loadProviders} />
        </div>

        {/* Right Table: Active Configs */}
        <div className="lg:col-span-2">
          <ProviderList
            providers={providers}
            loading={loading}
            onRefresh={loadProviders}
          />
        </div>
      </div>
    </div>
  );
}
