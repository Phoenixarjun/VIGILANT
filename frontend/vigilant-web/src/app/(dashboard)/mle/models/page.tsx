"use client";

import { useActiveModels } from "@/features/ml-engineer/hooks/useMLOps";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GitCompare, Activity, Search, RefreshCw, LayoutGrid, ShieldCheck, Zap, Server, Clock, Fingerprint } from "lucide-react";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { mlopsService } from "@/features/ml-engineer/api/mlops.service";
import { toast } from "sonner";

export default function ModelRoutingPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();
  const { data: discovery, loading, refresh } = useActiveModels();
  const [promotingId, setPromotingId] = useState<string | null>(null);

  const handlePromote = async (tenant: string, modelName: string) => {
    setPromotingId(tenant);
    try {
      await mlopsService.promoteModel(tenant, modelName);
      toast.success(`Model ${modelName} promoted to Champion successfully!`);
      refresh();
    } catch (err) {
      toast.error("Failed to promote model. Check service connectivity.");
      console.error(err);
    } finally {
      setPromotingId(null);
    }
  };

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
               <div className="p-4 bg-[#5B4BFF]/10 rounded-[2rem] border border-[#5B4BFF]/20 shadow-[0_0_30px_rgba(91,75,255,0.1)] transition-transform hover:scale-105 duration-500">
                  <GitCompare className="h-12 w-12 text-[#5B4BFF]" />
               </div>
               <div>
                 <h1 className="text-6xl font-black tracking-tighter uppercase italic leading-none">
                   Model <span className="text-[#5B4BFF]">Metrics</span> Hub
                 </h1>
                 <div className="flex items-center gap-4 mt-3">
                    <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">
                       <Server size={14} className="text-[#2ECC71] animate-pulse" />
                       Metric Source: Persistent Metadata
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--divider)]" />
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">
                       Sync Protocol: VIGILANT-OS-01
                    </span>
                 </div>
               </div>
            </div>
            <p className="text-[var(--text-secondary)] text-xl font-medium max-w-3xl border-l-4 border-[#5B4BFF] pl-8 py-2 leading-relaxed">
              Monitoring real-world model performance extracted from the automated training pipelines. 
              Analyzing PR-AUC scores and deployment timestamps for the current production Champions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
             <div className="relative group">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)] group-focus-within:text-[#5B4BFF] transition-colors" />
                <Input 
                  placeholder="SEARCH DISCOVERED MODELS..." 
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
              Re-Scan Engine
            </Button>
            
            <Button 
              className="bg-[#5B4BFF] hover:bg-[#7C6CF0] text-white h-16 px-10 rounded-[1.25rem] gap-3 font-black uppercase tracking-widest text-[11px] shadow-2xl"
            >
              <LayoutGrid className="h-4 w-4" />
              Service Mesh
            </Button>
          </div>
        </div>

        {/* Discovery Summary Stats */}
        <div className="grid gap-8 md:grid-cols-3">
            <Card className="relative overflow-hidden border-none bg-[var(--bg-surface)] shadow-2xl p-8">
                <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-[0.4em] mb-4">Metric Accuracy</p>
                <div className="flex items-center gap-4">
                    <ShieldCheck className="h-8 w-8 text-[#2ECC71]" />
                    <span className="text-3xl font-black italic tracking-tighter uppercase">VERIFIED</span>
                </div>
            </Card>
            <Card className="relative overflow-hidden border-none bg-[var(--bg-surface)] shadow-2xl p-8">
                <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-[0.4em] mb-4">Champion Models</p>
                <div className="flex items-center gap-4">
                    <Zap className="h-8 w-8 text-[#F4A261]" />
                    <span className="text-3xl font-black italic tracking-tighter uppercase">{discovery?.active_models?.length || 0} TRACKED</span>
                </div>
            </Card>
            <Card className="relative overflow-hidden border-none bg-[var(--bg-surface)] shadow-2xl p-8">
                <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-[0.4em] mb-4">Metadata Sync</p>
                <div className="flex items-center gap-4">
                    <Clock className="h-8 w-8 text-[#22D3EE]" />
                    <span className="text-lg font-black italic tracking-tighter uppercase tabular-nums">
                        {discovery?.discovery_timestamp ? new Date(discovery.discovery_timestamp).toLocaleTimeString() : "PENDING..."}
                    </span>
                </div>
            </Card>
        </div>

        {/* Discovered Models List */}
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-black italic uppercase tracking-tighter flex items-center gap-3">
              <Fingerprint className="text-[#5B4BFF]" />
              Live Inference <span className="text-[#5B4BFF]">Registry</span>
            </h2>
          </div>

          <div className="grid gap-6">
            {!discovery?.active_models || discovery.active_models.length === 0 ? (
                <div className="p-20 rounded-[2.5rem] bg-[var(--bg-surface)] border border-dashed border-[var(--border)] flex flex-col items-center justify-center text-center">
                    <Activity className="h-12 w-12 text-[var(--text-tertiary)] mb-4 animate-pulse" />
                    <p className="text-xl font-bold text-[var(--text-secondary)] uppercase tracking-widest">No Active Models Discovered</p>
                    <p className="text-sm text-[var(--text-tertiary)] mt-2">The inference service may be idle or starting up.</p>
                </div>
            ) : (
                discovery.active_models.map((model, idx) => (
                    <Card key={idx} className="bg-[var(--bg-surface)] border-[var(--border)] p-6 hover:border-[#5B4BFF]/50 transition-colors group">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-6">
                                <div className={`p-4 rounded-2xl border transition-all duration-500 ${model.is_champion ? 'bg-[#2ECC71]/10 border-[#2ECC71]/30 text-[#2ECC71] shadow-[0_0_20px_rgba(46,204,113,0.1)]' : 'bg-[var(--bg-main)] border-[var(--border)] text-[#5B4BFF] group-hover:scale-110'}`}>
                                    {model.is_champion ? <Zap className="h-8 w-8" /> : <ShieldCheck className="h-8 w-8" />}
                                </div>
                                <div>
                                    <div className="flex items-center gap-3 mb-1">
                                      <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-widest">Model Version Hash</p>
                                      {model.is_champion && (
                                        <span className="px-3 py-0.5 bg-[#2ECC71] text-black text-[8px] font-black uppercase tracking-widest rounded-full animate-pulse">
                                          CURRENT CHAMPION
                                        </span>
                                      )}
                                    </div>
                                    <h3 className="text-2xl font-black italic tracking-tighter uppercase font-mono">{model.name}</h3>
                                </div>
                            </div>
                            <div className="flex items-center gap-10 text-right">
                                <div>
                                    <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-widest mb-1">PR-AUC Score</p>
                                    <span className={`text-xl font-black italic tracking-tighter ${model.pr_auc && model.pr_auc > 0.7 ? 'text-[#2ECC71]' : 'text-[#F4A261]'}`}>
                                        {model.pr_auc !== null ? model.pr_auc.toFixed(4) : "N/A"}
                                    </span>
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-[var(--text-tertiary)] uppercase tracking-widest mb-1">Deployed At</p>
                                    <span className="text-[11px] font-black text-[var(--text-secondary)] uppercase tracking-widest">
                                        {model.deployed_at ? new Date(model.deployed_at).toLocaleDateString() : "UNKNOWN"}
                                    </span>
                                </div>
                                <Button 
                                    onClick={() => handlePromote(model.id, model.name)}
                                    disabled={promotingId === model.id || model.is_champion}
                                    className={`h-14 px-8 rounded-xl font-black uppercase tracking-widest text-[10px] shadow-lg flex items-center gap-2 transition-all duration-300 ${
                                      model.is_champion 
                                        ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700' 
                                        : 'bg-[#5B4BFF] hover:bg-[#7C6CF0] text-white'
                                    }`}
                                  >
                                    {promotingId === model.id ? (
                                      <RefreshCw className="h-4 w-4 animate-spin" />
                                    ) : model.is_champion ? (
                                      <ShieldCheck className="h-4 w-4" />
                                    ) : (
                                      <Zap className="h-4 w-4" />
                                    )}
                                    {promotingId === model.id ? "Promoting..." : model.is_champion ? "Champion Active" : "Promote Model"}
                                </Button>
                            </div>
                        </div>
                    </Card>
                ))
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
