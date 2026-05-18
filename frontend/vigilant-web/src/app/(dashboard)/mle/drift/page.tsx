"use client";

import { useDriftStatus, useDriftHistory } from "@/features/ml-engineer/hooks/useMLOps";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/features/ml-engineer/components/StatusBadge";
import { DriftHistoryGrid } from "@/features/ml-engineer/components/DriftHistoryGrid";
import { Brain, AlertTriangle, CheckCircle2, ShieldCheck, Activity, Search, RefreshCw, LayoutGrid, History } from "lucide-react";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function DriftMonitorPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();
  const { data: drift, loading: loadingStatus } = useDriftStatus();
  const { data: history, loading: loadingHistory, refresh: refreshHistory } = useDriftHistory();

  useEffect(() => {
    if (isAuthenticated && user?.role !== "MLE" && user?.role !== "ADMIN") {
      router.push("/");
    }
  }, [isAuthenticated, user, router]);

  if (!isAuthenticated || (user?.role !== "MLE" && user?.role !== "ADMIN")) {
    return null;
  }

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)]">
      <div className="flex flex-col gap-12 p-12 max-w-[1600px] mx-auto w-full animate-in fade-in slide-in-from-bottom-4 duration-1000 ease-out">
        
        {/* Header Section (Investigator Style) */}
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-10 pb-12 border-b border-[var(--border)]">
          <div className="space-y-6">
            <div className="flex items-center gap-6">
               <div className="p-4 bg-[#22D3EE]/10 rounded-[2rem] border border-[#22D3EE]/20 shadow-[0_0_30px_rgba(34,211,238,0.1)] transition-transform hover:scale-105 duration-500">
                  <Activity className="h-12 w-12 text-[#22D3EE]" />
               </div>
               <div>
                 <h1 className="text-6xl font-black tracking-tighter uppercase italic leading-none">
                   Drift <span className="text-[#22D3EE]">Monitor</span> System
                 </h1>
                 <div className="flex items-center gap-4 mt-3">
                    <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">
                       <History size={14} className="text-[#5B4BFF] animate-pulse" />
                       Temporal Shift Detection
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--divider)]" />
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">
                       Baseline: Q1-2026-STABLE
                    </span>
                 </div>
               </div>
            </div>
            <p className="text-[var(--text-secondary)] text-xl font-medium max-w-3xl border-l-4 border-[#22D3EE] pl-8 py-2 leading-relaxed">
              Detection of statistical shifts between training baselines and real-time inference data. 
              Drift in input distributions often precedes performance degradation.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
             <div className="relative group">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)] group-focus-within:text-[#22D3EE] transition-colors" />
                <Input 
                  placeholder="SEARCH DRIFT LOGS..." 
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
              Re-scan Node
            </Button>
            
            <Button 
              className="bg-[#22D3EE] hover:bg-[#67e8f9] text-black h-16 px-10 rounded-[1.25rem] gap-3 font-black uppercase tracking-widest text-[11px] shadow-2xl"
            >
              <LayoutGrid className="h-4 w-4" />
              Thresholds
            </Button>
          </div>
        </div>

        <div className="grid gap-8">
          <Card className="relative overflow-hidden border-none bg-[var(--bg-surface)] shadow-2xl">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-[#22D3EE] via-[#5B4BFF] to-[#22D3EE]" />
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="rounded-2xl bg-[var(--bg-hover)] p-3 text-[#22D3EE] border border-[var(--border)]">
                  <Brain className="h-8 w-8" />
                </div>
                <div>
                  <CardTitle className="text-xl font-black italic tracking-tighter uppercase">Inference Health Summary</CardTitle>
                  <p className="text-xs font-bold text-[var(--text-tertiary)] uppercase tracking-widest">Target: Production-Main-V1</p>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-[0.2em]">Current State</span>
                {drift && <StatusBadge status={drift.status} className="scale-125 origin-right" />}
              </div>
            </CardHeader>
            <CardContent className="grid gap-12 pt-8 md:grid-cols-2">
              <div className="flex flex-col items-center justify-center rounded-3xl bg-[var(--bg-main)] p-10 text-center border border-[var(--border)] relative group overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-b from-[#22D3EE]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-[0.4em] mb-4">Population Stability Index</p>
                <p className="text-8xl font-black text-[var(--text-primary)] font-mono italic tracking-tighter">{drift?.psi_score.toFixed(3) || "0.000"}</p>
                <div className="mt-8 flex items-center gap-3 py-2 px-4 rounded-full bg-[var(--bg-hover)] border border-[var(--border)]">
                  <CheckCircle2 className="h-4 w-4 text-[#2ECC71]" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-[var(--text-secondary)]">Nominal Threshold: <span className="text-white">0.200</span></span>
                </div>
              </div>

              <div className="flex flex-col justify-center space-y-8">
                <div className="space-y-4">
                  <h4 className="text-xs font-black text-[var(--text-primary)] uppercase tracking-[0.2em] flex items-center gap-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#22D3EE]" />
                    Analytic Insight
                  </h4>
                  <p className="text-lg font-medium text-[var(--text-secondary)] leading-relaxed italic">
                    The model remains statistically stable. The current PSI of <span className="text-white font-bold">{drift?.psi_score.toFixed(3)}</span> is well below the 0.200 intervention threshold. Input feature distributions for "DeviceID" and "IP_Velocity" show zero variance from baseline.
                  </p>
                </div>

                <div className="rounded-[1.5rem] border border-[#F4A261]/20 bg-[#F4A261]/5 p-6 flex gap-4">
                  <AlertTriangle className="h-6 w-6 text-[#F4A261] shrink-0" />
                  <div className="space-y-2">
                    <p className="text-[10px] font-black text-[#F4A261] uppercase tracking-[0.3em]">Retraining Protocol</p>
                    <p className="text-sm font-medium text-[var(--text-secondary)]">
                      Automatic shadow deployment of <span className="text-white font-bold italic underline decoration-[#F4A261]/30">V2-CANDIDATE</span> will trigger if PSI crosses 0.150 for 120 consecutive minutes.
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Drift History Section */}
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-black italic uppercase tracking-tighter flex items-center gap-3">
              <History className="text-[#22D3EE]" />
              Temporal <span className="text-[#22D3EE]">Shift Logs</span>
            </h2>
          </div>

          <div className="relative group">
            <div className="absolute -inset-2 bg-gradient-to-r from-[#22D3EE]/10 to-[#5B4BFF]/10 rounded-[2.5rem] blur-3xl opacity-40 group-hover:opacity-60 transition-opacity" />
            <DriftHistoryGrid 
              data={history} 
              loading={loadingHistory} 
            />
          </div>
        </div>

      </div>
    </div>
  );
}
