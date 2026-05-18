"use client";

import React from "react";
import Link from "next/link";
import { ChevronLeft, ShieldAlert, RefreshCw, Activity, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTransactionDetail } from "@/features/investigator/hooks/useTransactionDetail";
import { TransactionContext } from "@/features/investigator/components/TransactionContext";
import { FraudRingGraph } from "@/features/investigator/components/FraudRingGraph";
import { ActionPanel } from "@/features/investigator/components/ActionPanel";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function TransactionDetailPage({ params }: PageProps) {
  // Safe unwrap of params in Next.js 15
  const resolvedParams = React.use(params);
  const id = resolvedParams.id;

  const { data, loading, error, refetch } = useTransactionDetail(id);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="w-12 h-12 border-4 border-[#5B4BFF] border-t-transparent animate-spin rounded-full" />
        <span className="text-[10px] font-black uppercase tracking-[0.4em] text-[#5B4BFF]">Synchronizing Intelligence...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 p-12">
        <div className="p-6 bg-rose-500/10 border border-rose-500/20 rounded-full">
           <ShieldAlert className="h-12 w-12 text-rose-500" />
        </div>
        <div className="text-center space-y-2">
           <h2 className="text-2xl font-black uppercase tracking-tighter italic text-white">Critical Data Breach</h2>
           <p className="text-zinc-500 font-medium">{error || "Transaction ID not found in current buffer."}</p>
        </div>
        <Link href="/investigator/queue">
          <Button variant="outline" className="border-zinc-800 bg-zinc-900 rounded-xl px-8 h-14 font-black uppercase tracking-widest text-[10px]">
            Return to Queue
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)]">
      <div className="flex flex-col gap-10 p-12 max-w-[1400px] mx-auto w-full animate-in fade-in duration-1000 ease-out">
        
        {/* Navigation Bar */}
        <div className="flex items-center justify-between border-b border-zinc-800/40 pb-10">
          <div className="flex items-center gap-6">
            <Link href="/investigator/queue">
              <Button variant="outline" size="icon" className="border-zinc-800 bg-zinc-900/50 hover:bg-zinc-800 h-14 w-14 rounded-2xl transition-all active:scale-90">
                <ChevronLeft className="h-6 w-6 text-zinc-400" />
              </Button>
            </Link>
            <div>
               <h1 className="text-4xl font-black text-white tracking-tighter uppercase italic leading-none">
                 Investigation <span className="text-[#5B4BFF]">Workspace</span>
               </h1>
               <div className="flex items-center gap-3 mt-2">
                  <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#22D3EE]">
                     TXN: {id}
                  </span>
               </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
             <Button variant="outline" className="border-zinc-800 bg-zinc-900/50 h-14 px-8 rounded-2xl gap-3 font-black uppercase tracking-widest text-[10px]">
                <Search size={16} className="text-zinc-500" />
                Cross-Reference
             </Button>
             <Button className="bg-[#5B4BFF] hover:bg-[#7C6CF0] text-white h-14 px-10 rounded-2xl gap-3 font-black uppercase tracking-widest text-[10px] shadow-2xl shadow-[#5B4BFF]/20 transition-all hover:scale-[1.05] active:scale-95">
                Commit Decision
             </Button>
          </div>
        </div>

        {/* Workspace Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-10">
          {/* Main Context Panel */}
          <div className="xl:col-span-2 space-y-10">
             <TransactionContext data={data} />
             <FraudRingGraph userId={data.userId || "GUEST"} />
          </div>

          {/* Side Intelligence Panel */}
          <div className="space-y-10">
             <ActionPanel 
                transactionId={id} 
                resolutionStatus={data.resolutionStatus}
                onActionSuccess={refetch}
             />

             <div className="bg-zinc-900/20 border border-zinc-800/40 rounded-[2rem] p-8 space-y-6">
                <h3 className="text-lg font-black uppercase tracking-tighter italic flex items-center gap-3">
                   <Activity className="h-5 w-5 text-[#2ECC71]" />
                   Risk Vector Analysis
                </h3>
                <div className="space-y-4">
                   {[
                     { label: "IP Velocity", status: "Critical", color: "text-rose-500" },
                     { label: "Device Fingerprint", status: "Matching", color: "text-emerald-500" },
                     { label: "Geographical Jump", status: "High", color: "text-amber-500" },
                     { label: "Amount Deviation", status: "Extreme", color: "text-rose-500" },
                   ].map((vector, i) => (
                     <div key={i} className="flex items-center justify-between p-4 rounded-2xl bg-black/20 border border-zinc-800/30">
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">{vector.label}</span>
                        <span className={`text-[10px] font-black uppercase tracking-widest ${vector.color}`}>{vector.status}</span>
                     </div>
                   ))}
                </div>
             </div>

             <div className="rounded-[2rem] bg-gradient-to-br from-[#5B4BFF]/10 to-[#22D3EE]/10 border border-[#5B4BFF]/20 p-8 space-y-4">
                <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-white">AI Verdict</h4>
                <p className="text-sm font-medium text-zinc-400 leading-relaxed">
                   Machine Learning model <span className="text-[#5B4BFF] font-bold italic">VIGILANT-MLE-01</span> has calculated a <span className="text-white font-bold">{data.riskScore}%</span> probability of account takeover.
                </p>
             </div>
          </div>
        </div>
      </div>
    </div>
  );
}
