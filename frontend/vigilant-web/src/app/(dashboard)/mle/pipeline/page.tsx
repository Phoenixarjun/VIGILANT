"use client";

import { usePipelineStats } from "@/features/ml-engineer/hooks/useMLOps";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Database, Clock, Calendar, CheckCircle2, Search, RefreshCw, LayoutGrid, Activity } from "lucide-react";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function PipelinePage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();
  const { data: stats, loading, refresh } = usePipelineStats();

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
               <div className="p-4 bg-[#F4A261]/10 rounded-[2rem] border border-[#F4A261]/20 shadow-[0_0_30px_rgba(244,162,97,0.1)] transition-transform hover:scale-105 duration-500">
                  <Database className="h-12 w-12 text-[#F4A261]" />
               </div>
               <div>
                 <h1 className="text-6xl font-black tracking-tighter uppercase italic leading-none">
                   Ingestion <span className="text-[#F4A261]">Pipeline</span>
                 </h1>
                 <div className="flex items-center gap-4 mt-3">
                    <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">
                       <Activity size={14} className="text-[#2ECC71] animate-pulse" />
                       DAG Status: Healthy
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--divider)]" />
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">
                       Airflow Node: VIGILANT-DAG-01
                    </span>
                 </div>
               </div>
            </div>
            <p className="text-[var(--text-secondary)] text-xl font-medium max-w-3xl border-l-4 border-[#F4A261] pl-8 py-2 leading-relaxed">
              Monitoring the asynchronous feedback loop. Tracking human labels from Fraud Investigators 
              into the retraining dataset for the next model iteration.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
             <div className="relative group">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)] group-focus-within:text-[#F4A261] transition-colors" />
                <Input 
                  placeholder="SEARCH DAG LOGS..." 
                  className="w-80 h-16 pl-14 bg-[var(--bg-surface)] border-[var(--border)] rounded-[1.25rem] text-[10px] font-black uppercase tracking-widest transition-all shadow-xl"
                />
             </div>
             
             <Button 
              variant="outline" 
              onClick={() => refresh()}
              className="border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] h-16 px-8 rounded-[1.25rem] gap-3 font-black uppercase tracking-widest text-[11px] shadow-xl"
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Poll Airflow
            </Button>
            
            <Button 
              className="bg-[#F4A261] hover:bg-[#ffb37b] text-black h-16 px-10 rounded-[1.25rem] gap-3 font-black uppercase tracking-widest text-[11px] shadow-2xl"
            >
              <LayoutGrid className="h-4 w-4" />
              Trigger DAG
            </Button>
          </div>
        </div>

        <div className="grid gap-8 md:grid-cols-2">
          <Card className="relative overflow-hidden border-none bg-[var(--bg-surface)] shadow-2xl p-8">
            <div className="flex items-center gap-6 mb-8">
              <div className="p-4 bg-[#F4A261]/10 rounded-2xl text-[#F4A261]">
                <Clock className="h-10 w-10" />
              </div>
              <div>
                <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-[0.4em]">Next Scheduled Retraining</p>
                <p className="text-3xl font-black italic tracking-tighter">
                  {stats?.next_run && stats.next_run !== "UNKNOWN" 
                    ? new Date(stats.next_run).toLocaleString("en-US", { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }).toUpperCase()
                    : "STALLED"}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-6 rounded-2xl bg-[var(--bg-main)] border border-[var(--border)]">
                <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-widest mb-1">DAG ID</p>
                <p className="font-mono text-sm font-black text-[#F4A261]">{stats?.dag_id || "..."}</p>
              </div>
              <div className="p-6 rounded-2xl bg-[var(--bg-main)] border border-[var(--border)]">
                <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-widest mb-1">Last Run</p>
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full animate-pulse ${stats?.last_run_status === 'ERROR' ? 'bg-rose-500' : 'bg-[#2ECC71]'}`} />
                  <span className={`font-black text-sm uppercase ${stats?.last_run_status === 'ERROR' ? 'text-rose-500' : 'text-[#2ECC71]'}`}>
                    {stats?.last_run_status || "IDLE"}
                  </span>
                </div>
              </div>
            </div>
          </Card>

          <Card className="relative overflow-hidden border-none bg-[var(--bg-surface)] shadow-2xl p-8 flex flex-col justify-center items-center text-center">
            <div className="p-6 bg-[#2ECC71]/10 rounded-full mb-6">
              <CheckCircle2 className="h-16 w-16 text-[#2ECC71]" />
            </div>
            <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-[0.5em] mb-2">Ingress Velocity</p>
            <p className="text-7xl font-black italic tracking-tighter mb-4">{stats?.labels_processed_today || "0"}</p>
            <p className="text-sm font-medium text-[var(--text-secondary)] uppercase tracking-widest">Labels Processed in Last 24h</p>
          </Card>
        </div>

      </div>
    </div>
  );
}
