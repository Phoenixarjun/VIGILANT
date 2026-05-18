"use client";

import React from "react";
import { ShieldAlert, RefreshCw, ListFilter, Activity, Search, LayoutGrid } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useReviewQueue } from "@/features/investigator/hooks/useReviewQueue";
import ReviewQueueGrid from "@/features/investigator/components/ReviewQueueGrid";
import PaginationControls from "@/features/investigator/components/PaginationControls";
import { Input } from "@/components/ui/input";

export default function ReviewQueuePage() {
  const { data, loading, error, page, setPage, refresh } = useReviewQueue();

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)] transition-colors duration-500">
      <div className="flex flex-col gap-10 p-12 max-w-[1600px] mx-auto w-full animate-in fade-in slide-in-from-bottom-4 duration-1000 ease-out">
        {/* Header Section */}
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-10 pb-12 border-b border-[var(--border)]">
          <div className="space-y-6">
            <div className="flex items-center gap-6">
               <div className="p-4 bg-[#F4A261]/10 rounded-[2rem] border border-[#F4A261]/20 shadow-[0_0_30px_rgba(244,162,97,0.1)] transition-transform hover:scale-105 duration-500">
                  <ShieldAlert className="h-12 w-12 text-[#F4A261]" />
               </div>
               <div>
                 <h1 className="text-6xl font-black tracking-tighter uppercase italic leading-none">
                   Security <span className="text-[#F4A261]">Review</span> Hub
                 </h1>
                 <div className="flex items-center gap-4 mt-3">
                    <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">
                       <Activity size={14} className="text-[#2ECC71] animate-pulse" />
                       Active Surveillance Protocol
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--divider)]" />
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">
                       Node: APAC-SILICON-01
                    </span>
                 </div>
               </div>
            </div>
            <p className="text-[var(--text-secondary)] text-xl font-medium max-w-3xl border-l-4 border-[#F4A261] pl-8 py-2 leading-relaxed">
              VIGILANT intelligence engine has flagged these transactions for manual verification. 
              Review decision logs and risk vectors before committing final overrides.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
             <div className="relative group">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)] group-focus-within:text-[#5B4BFF] transition-colors" />
                <Input 
                  placeholder="QUICK SEARCH ID..." 
                  className="w-80 h-16 pl-14 bg-[var(--bg-surface)] border-[var(--border)] focus:border-[#5B4BFF]/50 focus:ring-[#5B4BFF]/20 rounded-[1.25rem] text-[10px] font-black uppercase tracking-widest transition-all shadow-xl"
                />
             </div>
             
             <Button 
              variant="outline" 
              onClick={() => refresh()}
              className="border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] h-16 px-8 rounded-[1.25rem] gap-3 font-black uppercase tracking-widest text-[11px] transition-all active:scale-95 shadow-xl"
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Sync Buffer
            </Button>
            
            <Button 
              className="bg-[#5B4BFF] hover:bg-[#7C6CF0] text-white h-16 px-10 rounded-[1.25rem] gap-3 font-black uppercase tracking-widest text-[11px] shadow-2xl shadow-[#5B4BFF]/20 transition-all hover:scale-[1.05] active:scale-95"
            >
              <LayoutGrid className="h-4 w-4" />
              Advanced Filters
            </Button>
          </div>
        </div>

        {/* Main Data View */}
        <div className="flex flex-col gap-8">
          {error && (
            <div className="bg-[#D7263D]/10 border border-[#D7263D]/20 text-[#D7263D] px-10 py-6 rounded-[2rem] text-xs font-black uppercase tracking-[0.3em] mb-4 flex items-center justify-between animate-in slide-in-from-top-2">
              <div className="flex items-center gap-5">
                <ShieldAlert className="h-7 w-7" />
                <span>Critical Sync Failure: {error}</span>
              </div>
              <Button size="sm" variant="ghost" className="hover:bg-[#D7263D]/20 text-[10px] font-black" onClick={() => refresh()}>
                Re-establish Link
              </Button>
            </div>
          )}

          <div className="relative group">
             <div className="absolute -inset-2 bg-gradient-to-r from-[#F4A261]/20 via-[#5B4BFF]/20 to-[#22D3EE]/20 rounded-[3.5rem] blur-3xl opacity-0 group-hover:opacity-40 transition-opacity duration-1000 pointer-events-none" />
             <ReviewQueueGrid 
               data={data?.content ?? []} 
               loading={loading} 
             />
          </div>

          <div className="flex flex-col lg:flex-row items-center justify-between gap-10 mt-6">
            <div className="flex items-center gap-10">
               <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">Buffer Capacity</span>
                  <div className="h-2 w-48 bg-[var(--bg-card)] rounded-full mt-2 overflow-hidden border border-[var(--border)]">
                     <div className="h-full bg-[#2ECC71] w-[64%] shadow-[0_0_10px_rgba(46,204,113,0.5)]" />
                  </div>
               </div>
               <div className="w-px h-10 bg-[var(--divider)] opacity-50" />
               <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">Total Log Entries</span>
                  <span className="text-[var(--text-primary)] font-black text-3xl leading-none mt-2 italic tracking-tighter">{data?.totalElements ?? 0}</span>
               </div>
            </div>

            <PaginationControls 
              currentPage={page}
              totalPages={data?.totalPages ?? 0}
              onPageChange={setPage}
            />
          </div>
        </div>

        {/* System Footer */}
        <div className="mt-16 pt-10 border-t border-[var(--divider)] opacity-30 flex flex-wrap items-center justify-between gap-8">
           <div className="flex items-center gap-12">
              <span className="text-[10px] font-black uppercase tracking-[0.4em]">Protocol: VIGILANT-X.2</span>
              <span className="text-[10px] font-black uppercase tracking-[0.4em]">Enc: SHA-512-AES</span>
              <span className="text-[10px] font-black uppercase tracking-[0.4em]">Kernel: 1.15.0-vgt</span>
           </div>
           <div className="text-[10px] font-black uppercase tracking-[0.4em]">
              © 2026 VIGILANT Surveillance Division.
           </div>
        </div>
      </div>
    </div>
  );
}
