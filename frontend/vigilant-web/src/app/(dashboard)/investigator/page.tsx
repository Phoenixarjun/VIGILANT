"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert, Activity, ArrowRight, Clock, ShieldCheck, RefreshCw, BarChart3, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInvestigatorStats } from "@/features/investigator/hooks/useInvestigatorStats";
import MetricCard from "@/features/investigator/components/MetricCard";

export default function InvestigatorDashboard() {
  const { data, loading, error, refresh } = useInvestigatorStats();

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)] transition-colors duration-500">
      <div className="flex flex-col gap-12 p-12 max-w-[1600px] mx-auto w-full animate-in fade-in slide-in-from-bottom-4 duration-1000 ease-out">
        {/* Header Section */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-10 border-b border-[var(--border)] pb-12">
          <div className="space-y-4">
            <div className="flex items-center gap-6">
               <div className="p-4 bg-[#2ECC71]/10 rounded-3xl border border-[#2ECC71]/20 shadow-[0_0_30px_rgba(46,204,113,0.1)] transition-transform hover:rotate-6 duration-500">
                  <ShieldCheck className="h-10 w-10 text-[#2ECC71]" />
               </div>
               <div>
                 <h1 className="text-6xl font-black tracking-tighter uppercase italic leading-none">
                   Investigator <span className="text-[#5B4BFF]">Command</span> Center
                 </h1>
                 <div className="flex items-center gap-4 mt-3">
                    <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">
                       <Radio size={14} className="text-[#5B4BFF] animate-pulse" />
                       Live Intelligence Feed
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--divider)]" />
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-[var(--text-tertiary)]">
                       Region: Global-Alpha
                    </span>
                 </div>
               </div>
            </div>
            <p className="text-[var(--text-secondary)] text-xl font-medium max-w-3xl border-l-4 border-[#5B4BFF] pl-8 py-2 leading-relaxed">
              Real-time fraud surveillance and decision management. Monitor system integrity, analyze threat vectors, and process high-risk reviews.
            </p>
          </div>
          
          <div className="flex items-center gap-5">
            <Button 
              variant="outline" 
              size="icon" 
              onClick={() => refresh()}
              className="border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[#5B4BFF] hover:bg-[var(--bg-hover)] h-16 w-16 rounded-[1.5rem] transition-all active:scale-90 shadow-xl"
              disabled={loading}
            >
              <RefreshCw className={`h-6 w-6 ${loading ? 'animate-spin' : ''}`} />
            </Button>

            <Link href="/investigator/queue">
              <Button size="lg" className="bg-[#5B4BFF] hover:bg-[#7C6CF0] text-white font-black uppercase tracking-widest text-[11px] gap-4 shadow-2xl shadow-[#5B4BFF]/20 px-10 h-16 rounded-[1.5rem] transition-all hover:scale-[1.05] active:scale-95 group">
                Access Review Queue
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-2" />
              </Button>
            </Link>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-3">
          <MetricCard
            title="Active Reviews Pending"
            value={loading ? "..." : data?.pendingReviews ?? 0}
            icon={Clock}
            color="yellow"
            trend={{ value: 12, isPositive: false }}
          />
          
          <MetricCard
            title="Threats Neutralized (Today)"
            value={loading ? "..." : data?.blocksToday ?? 0}
            icon={ShieldAlert}
            color="red"
            trend={{ value: 5, isPositive: true }}
          />

          <MetricCard
            title="System Pulse"
            value="Optimal"
            icon={Activity}
            color="green"
          />
        </div>

        {/* Intelligence Briefing Section */}
        <div className="grid gap-10 lg:grid-cols-3 mt-4">
          <div className="lg:col-span-2 rounded-[2.5rem] bg-[var(--bg-surface)] border border-[var(--border)] p-12 flex flex-col gap-8 relative overflow-hidden shadow-2xl group transition-all duration-700 hover:border-[#5B4BFF]/30">
            {/* Background pattern */}
            <div className="absolute top-0 right-0 p-20 opacity-[0.02] pointer-events-none transition-transform duration-1000 group-hover:scale-110 group-hover:rotate-12">
               <ShieldCheck className="h-[400px] w-[400px] text-[#5B4BFF]" />
            </div>
            
            {error && (
              <div className="bg-[#D7263D]/10 border border-[#D7263D]/20 text-[#D7263D] px-8 py-5 rounded-2xl text-[10px] font-black uppercase tracking-[0.3em] flex items-center gap-4 animate-pulse">
                <ShieldAlert className="h-6 w-6" />
                <span>Sync Delta Failure: {error}</span>
              </div>
            )}

            <div className="space-y-6 relative z-10">
              <h2 className="text-4xl font-black tracking-tighter uppercase italic">Strategic Security Briefing</h2>
              <p className="text-[var(--text-secondary)] text-xl leading-relaxed max-w-2xl font-medium">
                VIGILANT intelligence indicates a <span className="text-[#F4A261] font-black">24% spike</span> in automated credential stuffing attempts targeting the APAC gateway. 
                All manual overrides for scores <span className="text-[#2ECC71] font-black font-mono">85+</span> are now under high-velocity protocol.
              </p>
            </div>

            <div className="flex flex-wrap gap-4 relative z-10 pt-6">
               {[
                 { label: "Surveillance Active", color: "text-[#5B4BFF]", bg: "bg-[#5B4BFF]/10" },
                 { label: "Low Latency Stream", color: "text-[#2ECC71]", bg: "bg-[#2ECC71]/10" },
                 { label: "Secure Kernel 1.15", color: "text-[var(--text-tertiary)]", bg: "bg-[var(--bg-card)]" }
               ].map((tag, i) => (
                 <span key={i} className={`px-5 py-2.5 rounded-full border border-current/10 ${tag.bg} ${tag.color} text-[10px] font-black uppercase tracking-[0.2em]`}>
                   {tag.label}
                 </span>
               ))}
            </div>
          </div>

          <div className="rounded-[2.5rem] border border-[var(--border)] bg-[var(--bg-surface)] p-10 flex flex-col gap-8 shadow-xl">
            <h3 className="text-2xl font-black uppercase italic tracking-tighter flex items-center gap-3">
              <BarChart3 className="h-6 w-6 text-[#5B4BFF]" />
              Network Pulse
            </h3>
            <div className="space-y-5">
              {[
                { label: "High Risk Thresholds", status: "ENABLED", color: "text-[#2ECC71]" },
                { label: "Global Velocity Sync", status: "SYNCED", color: "#2ECC71" },
                { label: "ML Score Calibration", status: "ONLINE", color: "#2ECC71" },
                { label: "Postgres Cluster (01)", status: "HEALTHY", color: "#2ECC71" },
              ].map((task, i) => (
                <div key={i} className="flex items-center justify-between p-5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border)] transition-all hover:translate-x-2 group duration-300">
                  <span className="text-xs font-black uppercase tracking-widest text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">{task.label}</span>
                  <span className={`text-[10px] font-black tracking-tighter ${task.color} group-hover:animate-pulse`}>{task.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
