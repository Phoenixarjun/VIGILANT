"use client";

import React, { useState, useEffect } from "react";
import { Cpu, RotateCw, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { triggerAiAnalysis, AiVerdict } from "../actions/ai-analysis.actions";
import { AiVerdictCard } from "./AiVerdictCard";

interface AnalyzeAiButtonProps {
  transactionId: string;
  investigatorId: string;
}

export const AnalyzeAiButton: React.FC<AnalyzeAiButtonProps> = ({
  transactionId,
  investigatorId,
}) => {
  const [loading, setLoading] = useState(false);
  const [verdict, setVerdict] = useState<AiVerdict | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState("🔍 Fanning out queries to Core Clusters...");

  // Multi-stage sequential loading text animation matching backend agent progression
  useEffect(() => {
    if (!loading) return;

    setLoadingText("🔍 Fanning out queries to Core Clusters...");

    const stage1 = setTimeout(() => {
      setLoadingText("⚡ Parsing Velocity Service Aggregates...");
    }, 2000);

    const stage2 = setTimeout(() => {
      setLoadingText("⛓️ Executing Rules Engine Alignment...");
    }, 4000);

    const stage3 = setTimeout(() => {
      setLoadingText("🧠 Synthesizing final fraud verdict...");
    }, 6000);

    return () => {
      clearTimeout(stage1);
      clearTimeout(stage2);
      clearTimeout(stage3);
    };
  }, [loading]);

  const handleAnalyze = async () => {
    setLoading(true);
    setError(null);
    setVerdict(null);

    try {
      const res = await triggerAiAnalysis(transactionId, investigatorId);

      if ("error" in res) {
        setError(res.detail || "An unexpected error occurred during AI analysis.");
      } else {
        setVerdict(res);
      }
    } catch (err: any) {
      setError(err.message || "Failed to trigger automated AI Analysis.");
    } finally {
      setLoading(false);
    }
  };

  if (verdict) {
    return (
      <div className="space-y-4 animate-in fade-in duration-500">
        <AiVerdictCard verdict={verdict} />
        <Button
          variant="ghost"
          onClick={handleAnalyze}
          className="text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/10 text-[9px] font-black uppercase tracking-widest gap-2 mx-auto flex h-10 px-4 rounded-xl transition-all active:scale-95"
        >
          <RotateCw size={12} className="animate-hover" />
          Re-Analyze Transaction
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4 w-full">
      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-[1.5rem] flex items-start gap-3 animate-in slide-in-from-top-4 duration-300">
          <AlertTriangle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h5 className="text-[9px] font-black uppercase tracking-[0.2em] text-red-500">Analysis Failed</h5>
            <p className="text-[11px] text-zinc-400 leading-relaxed font-medium">{error}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-[2rem] border border-[#5B4BFF]/20 bg-gradient-to-br from-[#5B4BFF]/5 to-[#22D3EE]/5 p-8 flex flex-col items-center justify-center text-center gap-6 shadow-xl backdrop-blur-sm">
          <div className="relative">
            {/* Spinning Loader */}
            <div className="w-16 h-16 border-2 border-[#5B4BFF] border-t-transparent animate-spin rounded-full" />
            <Cpu className="absolute inset-0 m-auto h-5 w-5 text-[#22D3EE] animate-pulse" />
          </div>
          <div className="space-y-2">
            <h4 className="text-[9px] font-black uppercase tracking-[0.3em] text-[#22D3EE]">VIGILANT Core Analyzer</h4>
            <p className="text-[10px] font-bold tracking-wider text-zinc-400 h-6 leading-none">
              {loadingText}
            </p>
          </div>
        </div>
      ) : (
        <Button
          onClick={handleAnalyze}
          className="w-full bg-gradient-to-r from-[#5B4BFF] to-[#22D3EE] hover:from-[#7C6CF0] hover:to-[#55E6FC] text-white h-16 rounded-[1.5rem] gap-3 font-black uppercase tracking-widest text-[10px] shadow-2xl shadow-[#5B4BFF]/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          <Cpu className="h-4 w-4 text-white" />
          Run Fraud AI Analysis
        </Button>
      )}
    </div>
  );
};
