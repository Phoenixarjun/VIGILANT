"use client";

import React, { useState } from "react";
import { Brain, Sparkles, RefreshCw, AlertTriangle, AlertCircle, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { explainMlDrift, DriftExplanation } from "../actions/ml-drift.actions";

interface DriftExplanationPanelProps {
  psiScore: number;
  ksScore: number;
  driftingFeatures: string[];
  modelName: string;
  mleId: string;
}

export const DriftExplanationPanel: React.FC<DriftExplanationPanelProps> = ({
  psiScore,
  ksScore,
  driftingFeatures,
  modelName,
  mleId,
}) => {
  const [loading, setLoading] = useState(false);
  const [explanation, setExplanation] = useState<DriftExplanation | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleTranslate = async () => {
    setLoading(true);
    setError(null);
    setExplanation(null);

    try {
      const res = await explainMlDrift(psiScore, ksScore, driftingFeatures, modelName, mleId);

      if ("error" in res) {
        setError(res.detail || "An unexpected error occurred during drift translation.");
      } else {
        setExplanation(res);
      }
    } catch (err: any) {
      setError(err.message || "Failed to trigger automated drift explanation.");
    } finally {
      setLoading(false);
    }
  };

  const getSeverityStyles = (severity: string) => {
    switch (severity.toUpperCase()) {
      case "HIGH":
        return {
          bg: "bg-red-500/5 border-red-500/20 text-red-200 shadow-red-950/10",
          badge: "bg-red-500/10 border-red-500/30 text-red-400 animate-pulse",
          icon: <AlertTriangle className="h-5 w-5 text-red-400 shrink-0" />,
        };
      case "MEDIUM":
        return {
          bg: "bg-amber-500/5 border-amber-500/20 text-amber-200 shadow-amber-950/10",
          badge: "bg-amber-500/10 border-amber-500/30 text-amber-400",
          icon: <AlertCircle className="h-5 w-5 text-amber-400 shrink-0" />,
        };
      default:
        return {
          bg: "bg-emerald-500/5 border-emerald-500/20 text-emerald-200 shadow-emerald-950/10",
          badge: "bg-emerald-500/10 border-emerald-500/30 text-emerald-400",
          icon: <CheckCircle className="h-5 w-5 text-emerald-400 shrink-0" />,
        };
    }
  };

  if (explanation) {
    const sev = getSeverityStyles(explanation.severity);
    return (
      <div className={`rounded-[2rem] border p-8 space-y-6 shadow-2xl backdrop-blur-md transition-all duration-700 ease-out animate-in zoom-in-95 ${sev.bg}`}>
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800/40 pb-4">
          <div className="flex items-center gap-3">
            {sev.icon}
            <div>
              <h4 className="text-[9px] font-black uppercase tracking-[0.3em] text-zinc-500">Drift Translation</h4>
              <div className="flex items-center gap-2 mt-1">
                <span className={`text-[10px] font-black px-2.5 py-0.5 rounded border uppercase tracking-wider ${sev.badge}`}>
                  {explanation.severity} DRIFT
                </span>
              </div>
            </div>
          </div>
          <div className="text-right">
            <Button
              variant="ghost"
              onClick={handleTranslate}
              className="text-zinc-500 hover:text-zinc-300 text-[9px] font-black uppercase tracking-widest gap-2 h-8 px-3 rounded-lg transition-all active:scale-95"
            >
              <RefreshCw size={10} />
              Re-Scan
            </Button>
          </div>
        </div>

        {/* Cognitive Explanation */}
        <div className="space-y-4">
          <h5 className="text-[9px] font-black uppercase tracking-[0.3em] text-zinc-400">Drift Diagnostics</h5>
          <p className="text-xs font-medium text-zinc-300 leading-relaxed">
            {explanation.explanation}
          </p>
        </div>

        {/* Retraining Recommendations */}
        <div className="space-y-4 pt-2 border-t border-zinc-800/20">
          <h5 className="text-[9px] font-black uppercase tracking-[0.3em] text-[#22D3EE]">Retraining Recommendation</h5>
          <p className="text-xs font-medium text-zinc-400 leading-relaxed">
            {explanation.recommendation}
          </p>
        </div>

      </div>
    );
  }

  return (
    <div className="space-y-4 w-full">
      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-[1.5rem] flex items-start gap-3 animate-in slide-in-from-top-4 duration-300">
          <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h5 className="text-[9px] font-black uppercase tracking-[0.2em] text-red-500">Diagnostics Failed</h5>
            <p className="text-[11px] text-zinc-400 leading-relaxed font-medium">{error}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-[2rem] border border-[#22D3EE]/20 bg-gradient-to-br from-[#22D3EE]/5 to-[#5B4BFF]/5 p-8 flex flex-col items-center justify-center text-center gap-6 shadow-xl backdrop-blur-sm animate-pulse">
          <div className="relative">
            <div className="w-16 h-16 border-2 border-[#22D3EE] border-t-transparent animate-spin rounded-full" />
            <Brain className="absolute inset-0 m-auto h-5 w-5 text-[#5B4BFF] animate-pulse" />
          </div>
          <div className="space-y-2">
            <h4 className="text-[9px] font-black uppercase tracking-[0.3em] text-[#22D3EE]">VIGILANT Drift Translator</h4>
            <p className="text-[10px] font-bold tracking-wider text-zinc-400 h-6 leading-none">
              🧠 Translating statistical distribution shifts...
            </p>
          </div>
        </div>
      ) : (
        <Button
          onClick={handleTranslate}
          className="w-full bg-gradient-to-r from-[#22D3EE] to-[#5B4BFF] hover:from-[#67e8f9] hover:to-[#7C6CF0] text-black hover:text-white h-16 rounded-[1.5rem] gap-3 font-black uppercase tracking-widest text-[10px] shadow-2xl shadow-[#22D3EE]/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          <Sparkles className="h-4 w-4 text-inherit" />
          Translate Mathematical Drift
        </Button>
      )}
    </div>
  );
};
