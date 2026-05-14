import React from "react";
import { ShieldAlert, CheckCircle, Info, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTransactionActions, FeedbackStatus } from "../hooks/useTransactionActions";

interface ActionPanelProps {
  transactionId: string;
  resolutionStatus?: string;
  onActionSuccess?: () => void;
}

export const ActionPanel: React.FC<ActionPanelProps> = ({ 
  transactionId, 
  resolutionStatus,
  onActionSuccess 
}) => {
  const { submitFeedback, isSubmitting } = useTransactionActions(transactionId);
  const [isSuccess, setIsSuccess] = React.useState(false);

  const handleAction = async (status: FeedbackStatus) => {
    const success = await submitFeedback(status);
    if (success) {
      setIsSuccess(true);
      if (onActionSuccess) {
        onActionSuccess();
      }
    }
  };

  const isResolved = !!resolutionStatus || isSuccess;

  if (isResolved) {
    return (
      <div className="bg-zinc-900/40 border border-emerald-500/30 rounded-[2rem] p-8 space-y-6 shadow-2xl backdrop-blur-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-6 opacity-10">
          <CheckCircle className="h-24 w-24 text-emerald-500" />
        </div>
        
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-500/20 flex items-center justify-center border border-emerald-500/30">
            <CheckCircle className="h-6 w-6 text-emerald-500" />
          </div>
          <div>
            <h3 className="text-xl font-black uppercase tracking-tighter italic">
              Case <span className="text-emerald-500">Resolved</span>
            </h3>
            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">
              Resolution Status: {resolutionStatus}
            </p>
          </div>
        </div>

        <p className="text-sm text-zinc-400 leading-relaxed font-medium">
          This transaction has been permanently resolved and the feedback loop has been updated. 
          No further actions are required for this case.
        </p>

        <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/10">
          <p className="text-[10px] font-bold text-emerald-500/80 uppercase tracking-widest leading-relaxed">
            Success: ML models are currently processing this decision for global risk weights adjustment.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-zinc-900/20 border border-zinc-800/40 rounded-[2rem] p-8 space-y-8 shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-black uppercase tracking-tighter italic flex items-center gap-3">
          <ShieldAlert className="h-6 w-6 text-[#5B4BFF]" />
          Resolution <span className="text-[#5B4BFF]">Center</span>
        </h3>
        <span className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.2em] text-zinc-500 bg-zinc-950/50 px-4 py-1.5 rounded-full border border-zinc-800/50">
          <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          ML Feedback Active
        </span>
      </div>

      <p className="text-sm text-zinc-400 leading-relaxed font-medium">
        Committing a decision will update the permanent audit log and inject a training signal into the 
        <span className="text-white font-bold mx-1">VIGILANT Feedback Loop</span> 
        for immediate model adaptation.
      </p>

      <div className="flex flex-col gap-4">
        <Button
          onClick={() => handleAction("CONFIRM_FRAUD")}
          disabled={isSubmitting || isSuccess}
          className="w-full h-16 bg-rose-500 hover:bg-rose-600 text-white rounded-2xl gap-3 font-black uppercase tracking-widest text-[11px] shadow-2xl shadow-rose-500/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          {isSubmitting ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <ShieldAlert className="h-5 w-5" />
          )}
          Confirm Fraudulent Activity
        </Button>

        <Button
          onClick={() => handleAction("MARK_SAFE")}
          disabled={isSubmitting || isSuccess}
          variant="outline"
          className="w-full h-16 border-zinc-800 bg-zinc-900/50 hover:bg-zinc-800 text-zinc-400 hover:text-emerald-400 hover:border-emerald-500/50 rounded-2xl gap-3 font-black uppercase tracking-widest text-[11px] transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          {isSubmitting ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <CheckCircle className="h-5 w-5" />
          )}
          Mark Transaction as Safe
        </Button>
      </div>

      <div className="flex items-start gap-4 p-4 rounded-2xl bg-zinc-950/40 border border-zinc-800/30">
        <Info className="h-5 w-5 text-zinc-500 shrink-0 mt-0.5" />
        <p className="text-[10px] font-bold text-zinc-500 leading-relaxed uppercase tracking-wider">
          Warning: Decisions are immutable and will affect the risk scoring of all associated entities (IP, Device, User) globally.
        </p>
      </div>
    </div>
  );
};
