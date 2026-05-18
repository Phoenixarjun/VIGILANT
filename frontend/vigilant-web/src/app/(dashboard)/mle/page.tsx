"use client";

import { useFeedbackStats, useActiveModels, useDriftStatus, useFeedbackHistory } from "@/features/ml-engineer/hooks/useMLOps";
import { MetricCard } from "@/features/ml-engineer/components/MetricCard";
import { StatusBadge } from "@/features/ml-engineer/components/StatusBadge";
import { FeedbackHistoryGrid } from "@/features/ml-engineer/components/FeedbackHistoryGrid";
import { Activity, Brain, Database, ShieldCheck, RefreshCw, Search, LayoutGrid, Fingerprint } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function MLOpsCommandCenter() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();
  const { data: stats, loading: loadingStats } = useFeedbackStats();
  const { data: models, loading: loadingModels } = useActiveModels();
  const { data: drift, loading: loadingDrift } = useDriftStatus();
  const { data: history, loading: loadingHistory, refresh: refreshHistory } = useFeedbackHistory();

  useEffect(() => {
    if (isAuthenticated && user?.role !== "MLE" && user?.role !== "ADMIN") {
      router.push("/");
    }
  }, [isAuthenticated, user, router]);

  if (!isAuthenticated || (user?.role !== "MLE" && user?.role !== "ADMIN")) {
    return null;
  }

  const totalFeedback = stats 
    ? Object.values(stats).reduce((acc, val) => acc + val, 0) 
    : 0;

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)]">
      <div className="flex flex-col gap-12 p-12 max-w-[1600px] mx-auto w-full animate-in fade-in slide-in-from-bottom-4 duration-1000 ease-out">
        
        {/* Header Section (Investigator Style) */}
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-10 pb-12 border-b border-[var(--border)]">
          <div className="space-y-6">
            <div className="flex items-center gap-6">
               <div className="p-4 bg-[#5B4BFF]/10 rounded-[2rem] border border-[#5B4BFF]/20 shadow-[0_0_30px_rgba(91,75,255,0.1)] transition-transform hover:scale-105 duration-500">
                  <Brain className="h-12 w-12 text-[#5B4BFF]" />
               </div>
               <div>
                 <h1 className="text-6xl font-black tracking-tighter uppercase italic leading-none">
                   MLOps <span className="text-[#5B4BFF]">Command</span> Center
                 </h1>
                 <div className="flex items-center gap-4 mt-3">
                    <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">
                       <Activity size={14} className="text-[#2ECC71] animate-pulse" />
                       Model Integrity Protocol
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--divider)]" />
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">
                       Ground Truth Buffer: Active
                    </span>
                 </div>
               </div>
            </div>
            <p className="text-[var(--text-secondary)] text-xl font-medium max-w-3xl border-l-4 border-[#5B4BFF] pl-8 py-2 leading-relaxed">
              Global surveillance of model health, data drift, and ground truth collection. 
              Monitor Challenger performance before promoting to production traffic.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
             <div className="relative group">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)] group-focus-within:text-[#5B4BFF] transition-colors" />
                <Input 
                  placeholder="SEARCH RETRAINING SET..." 
                  className="w-80 h-16 pl-14 bg-[var(--bg-surface)] border-[var(--border)] rounded-[1.25rem] text-[10px] font-black uppercase tracking-widest transition-all shadow-xl"
                />
             </div>
             
             <Button 
              variant="outline" 
              onClick={() => refreshHistory()}
              className="border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] h-16 px-8 rounded-[1.25rem] gap-3 font-black uppercase tracking-widest text-[11px] shadow-xl"
              disabled={loadingHistory}
            >
              <RefreshCw className={`h-4 w-4 ${loadingHistory ? 'animate-spin' : ''}`} />
              Flush Cache
            </Button>
            
            <Button 
              className="bg-[#5B4BFF] hover:bg-[#7C6CF0] text-white h-16 px-10 rounded-[1.25rem] gap-3 font-black uppercase tracking-widest text-[11px] shadow-2xl"
            >
              <LayoutGrid className="h-4 w-4" />
              Dataset Config
            </Button>
          </div>
        </div>

        {/* Top Metrics Row */}
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
          <Card className="relative overflow-hidden group border-none bg-[var(--bg-surface)] shadow-2xl">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#22D3EE]/5 blur-3xl -mr-16 -mt-16" />
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-[10px] font-black uppercase tracking-[0.2em] text-[var(--text-tertiary)]">Drift Index (PSI)</CardTitle>
              <Activity className="h-4 w-4 text-[#22D3EE]" />
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4">
                <div className="text-4xl font-black italic tracking-tighter">{drift?.psi_score.toFixed(3) || "0.000"}</div>
                <StatusBadge status={drift?.status || "STABLE"} />
              </div>
              <div className="mt-4 flex items-center justify-between">
                <p className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-widest">Stability Baseline: <span className="text-[#2ECC71]">0.200</span></p>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-black text-[#22D3EE]">{drift?.feature_store_latency_ms || "0"}ms</span>
                  <span className="text-[9px] font-bold text-[var(--text-tertiary)] uppercase tracking-widest">Latency</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden group border-none bg-[var(--bg-surface)] shadow-2xl">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#5B4BFF]/5 blur-3xl -mr-16 -mt-16" />
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-[10px] font-black uppercase tracking-[0.2em] text-[var(--text-tertiary)]">Model Discovery</CardTitle>
              <ShieldCheck className="h-4 w-4 text-[#5B4BFF]" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-black italic tracking-tight font-mono">{models?.active_models?.length || "0"} Active Models</div>
              <div className="mt-4 flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-[var(--text-tertiary)]">Last Discovery:</span>
                <span className="text-[11px] font-black text-[#5B4BFF] font-mono">
                  {models?.discovery_timestamp ? new Date(models.discovery_timestamp).toLocaleTimeString() : "..."}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="relative overflow-hidden group border-none bg-[var(--bg-surface)] shadow-2xl">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#F4A261]/5 blur-3xl -mr-16 -mt-16" />
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-[10px] font-black uppercase tracking-[0.2em] text-[var(--text-tertiary)]">Retraining Set</CardTitle>
              <Database className="h-4 w-4 text-[#F4A261]" />
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-black italic tracking-tighter">{totalFeedback.toLocaleString()}</div>
              <p className="text-[10px] font-bold text-[var(--text-tertiary)] mt-4 uppercase tracking-widest">Ground Truth Labels Ingress</p>
            </CardContent>
          </Card>
        </div>

        {/* Ag Grid Section (Investigator Style) */}
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-black italic uppercase tracking-tighter flex items-center gap-3">
              <Fingerprint className="text-[#5B4BFF]" />
              Ground Truth <span className="text-[#5B4BFF]">Ingress Stream</span>
            </h2>
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-[#2ECC71] animate-pulse" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[var(--text-tertiary)]">Stream Healthy</span>
              </div>
            </div>
          </div>

          <div className="relative group">
            <div className="absolute -inset-2 bg-gradient-to-r from-[#5B4BFF]/10 to-[#22D3EE]/10 rounded-[2.5rem] blur-3xl opacity-40 group-hover:opacity-60 transition-opacity" />
            <FeedbackHistoryGrid 
              data={history} 
              loading={loadingHistory} 
            />
          </div>
        </div>

      </div>
    </div>
  );
}
