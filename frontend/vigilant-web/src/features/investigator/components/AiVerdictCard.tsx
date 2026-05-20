import React from "react";
import { ShieldAlert, AlertTriangle, ShieldCheck, HelpCircle } from "lucide-react";

export interface AiVerdict {
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  reasoning: string[];
  action: 'ALLOW' | 'REVIEW' | 'BLOCK';
}

interface AiVerdictCardProps {
  verdict: AiVerdict;
}

export const AiVerdictCard: React.FC<AiVerdictCardProps> = ({ verdict }) => {
  const { risk_level, reasoning, action } = verdict;

  // Semantic styles for high-fidelity micro-border glassmorphism
  const riskMap = {
    CRITICAL: {
      bg: "bg-red-500/5 border-red-500/20 text-red-200 shadow-red-950/10",
      badge: "bg-red-500/10 border-red-500/30 text-red-400 animate-pulse",
      icon: <ShieldAlert className="h-5 w-5 text-red-400 animate-pulse shrink-0" />,
    },
    HIGH: {
      bg: "bg-orange-500/5 border-orange-500/20 text-orange-200 shadow-orange-950/10",
      badge: "bg-orange-500/10 border-orange-500/30 text-orange-400",
      icon: <AlertTriangle className="h-5 w-5 text-orange-400 shrink-0" />,
    },
    MEDIUM: {
      bg: "bg-amber-500/5 border-amber-500/20 text-amber-200 shadow-amber-950/10",
      badge: "bg-amber-500/10 border-amber-500/30 text-amber-400",
      icon: <HelpCircle className="h-5 w-5 text-amber-400 shrink-0" />,
    },
    LOW: {
      bg: "bg-emerald-500/5 border-emerald-500/20 text-emerald-200 shadow-emerald-950/10",
      badge: "bg-emerald-500/10 border-emerald-500/30 text-emerald-400",
      icon: <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />,
    },
  };

  const actionMap = {
    ALLOW: "border-emerald-500/20 text-emerald-400 bg-emerald-500/10",
    REVIEW: "border-amber-500/20 text-amber-400 bg-amber-500/10",
    BLOCK: "border-red-500/20 text-red-400 bg-red-500/10",
  };

  const currentRisk = riskMap[risk_level] || riskMap.HIGH;
  const currentActionClass = actionMap[action] || actionMap.REVIEW;

  return (
    <div className={`rounded-[2rem] border p-8 space-y-6 shadow-2xl backdrop-blur-md transition-all duration-700 ease-out animate-in zoom-in-95 ${currentRisk.bg}`}>
      
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/40 pb-4">
        <div className="flex items-center gap-3">
          {currentRisk.icon}
          <div>
            <h4 className="text-[9px] font-black uppercase tracking-[0.3em] text-zinc-500">AI Risk Verdict</h4>
            <div className="flex items-center gap-2 mt-1">
              <span className={`text-[10px] font-black px-2.5 py-0.5 rounded border uppercase tracking-wider ${currentRisk.badge}`}>
                {risk_level}
              </span>
            </div>
          </div>
        </div>
        <div className="text-right">
          <span className="text-[9px] font-black uppercase tracking-[0.3em] text-zinc-500 block">Decision Rule</span>
          <div className="mt-1">
            <span className={`text-[9px] font-black px-3.5 py-1 rounded-full border uppercase tracking-widest ${currentActionClass}`}>
              {action}
            </span>
          </div>
        </div>
      </div>

      {/* Reasoning List */}
      <div className="space-y-4">
        <h5 className="text-[9px] font-black uppercase tracking-[0.3em] text-zinc-400">Analytical Explanations</h5>
        <ul className="space-y-3">
          {reasoning.map((item, idx) => (
            <li key={idx} className="flex gap-3 text-xs font-medium text-zinc-400 leading-relaxed">
              <span className="text-[#5B4BFF] mt-0.5 select-none font-bold">›</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
      
    </div>
  );
};
