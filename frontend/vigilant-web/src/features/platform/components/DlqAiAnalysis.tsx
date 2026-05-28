"use client";

import React, { useState } from "react";
import { Cpu, RotateCw, AlertTriangle, ShieldAlert, ShieldCheck, HelpCircle, Lightbulb, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { analyzeDlqEvent, DlqAiAnalysis } from "../actions/dlq-ai.actions";

interface DlqAiAnalysisProps {
  eventId: string;
  rawPayload: string;
  errorReason: string;
  opsId: string;
}

export const DlqAiAnalysisButton: React.FC<DlqAiAnalysisProps> = ({
  eventId,
  rawPayload,
  errorReason,
  opsId,
}) => {
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<DlqAiAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async () => {
    setLoading(true);
    setError(null);
    setAnalysis(null);

    try {
      const res = await analyzeDlqEvent(eventId, rawPayload, errorReason, opsId);
      if ("error" in res) {
        setError(res.detail || "An unexpected error occurred during AI analysis.");
      } else {
        setAnalysis(res);
      }
    } catch (err: any) {
      setError(err.message || "Failed to trigger AI analysis.");
    } finally {
      setLoading(false);
    }
  };

  if (analysis) {
    return (
      <div className="space-y-4 animate-in fade-in duration-500">
        <div className={`rounded-2xl border p-6 space-y-4 shadow-xl backdrop-blur-md ${
          analysis.severity === "HIGH"
            ? "bg-red-500/5 border-red-500/20"
            : analysis.severity === "MEDIUM"
            ? "bg-amber-500/5 border-amber-500/20"
            : "bg-emerald-500/5 border-emerald-500/20"
        }`}>
          <div className="flex items-center justify-between border-b border-zinc-800/40 pb-4">
            <div className="flex items-center gap-3">
              {analysis.severity === "HIGH" ? (
                <ShieldAlert className="h-5 w-5 text-red-400 shrink-0" />
              ) : analysis.severity === "MEDIUM" ? (
                <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
              ) : (
                <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
              )}
              <div>
                <h4 className="text-[9px] font-black uppercase tracking-[0.3em] text-zinc-500">AI DLQ Analysis</h4>
                <span className={`text-[10px] font-black px-2.5 py-0.5 rounded border uppercase tracking-wider mt-1 inline-block ${
                  analysis.severity === "HIGH"
                    ? "bg-red-500/10 border-red-500/30 text-red-400"
                    : analysis.severity === "MEDIUM"
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                    : "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                }`}>
                  {analysis.severity} Severity
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h5 className="text-[9px] font-black uppercase tracking-[0.2em] text-rose-400 mb-1">Root Cause</h5>
                <p className="text-xs font-medium text-zinc-300 leading-relaxed">{analysis.root_cause}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Lightbulb className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h5 className="text-[9px] font-black uppercase tracking-[0.2em] text-amber-400 mb-1">Recommendation</h5>
                <p className="text-xs font-medium text-zinc-300 leading-relaxed">{analysis.recommendation}</p>
              </div>
            </div>

            {analysis.explanation.length > 0 && (
              <div className="pt-2 border-t border-zinc-800/40">
                <h5 className="text-[9px] font-black uppercase tracking-[0.2em] text-zinc-400 mb-2">Analysis Details</h5>
                <ul className="space-y-1.5">
                  {analysis.explanation.map((item, idx) => (
                    <li key={idx} className="flex gap-2 text-xs font-medium text-zinc-400 leading-relaxed">
                      <span className="text-[#5B4BFF] mt-0.5 select-none font-bold">›</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        <Button
          variant="ghost"
          onClick={handleAnalyze}
          className="text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/10 text-[9px] font-black uppercase tracking-widest gap-2 mx-auto flex h-10 px-4 rounded-xl transition-all active:scale-95"
        >
          <RotateCw size={12} />
          Re-Analyze Event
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
            <div className="w-16 h-16 border-2 border-[#5B4BFF] border-t-transparent animate-spin rounded-full" />
            <Cpu className="absolute inset-0 m-auto h-5 w-5 text-[#22D3EE] animate-pulse" />
          </div>
          <div className="space-y-2">
            <h4 className="text-[9px] font-black uppercase tracking-[0.3em] text-[#22D3EE]">VIGILANT DLQ Analyzer</h4>
            <p className="text-[10px] font-bold tracking-wider text-zinc-400">Analyzing failure context...</p>
          </div>
        </div>
      ) : (
        <Button
          onClick={handleAnalyze}
          className="w-full bg-gradient-to-r from-[#5B4BFF] to-[#22D3EE] hover:from-[#7C6CF0] hover:to-[#55E6FC] text-white h-14 rounded-[1.5rem] gap-3 font-black uppercase tracking-widest text-[10px] shadow-2xl shadow-[#5B4BFF]/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          <Cpu className="h-4 w-4 text-white" />
          Analyze with AI
        </Button>
      )}
    </div>
  );
};
