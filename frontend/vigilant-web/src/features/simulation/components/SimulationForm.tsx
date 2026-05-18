"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { SimulationRequest, SimulationResponse } from "../types";
import { Loader2, Zap, Target, Hash, Database } from "lucide-react";

interface SimulationFormProps {
  onSubmit: (request: SimulationRequest) => Promise<void>;
  isLoading: boolean;
}

export function SimulationForm({ onSubmit, isLoading }: SimulationFormProps) {
  const [profile, setProfile] = useState<"ieee" | "cc" | "vigilant_ecommerce" | "mixed">("mixed");
  const [mode, setMode] = useState<"random" | "targeted">("random");
  const [volume, setVolume] = useState<number>(1000);
  const [targetUserId, setTargetUserId] = useState<string>("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const request: SimulationRequest = {
      profile,
      mode,
      volume,
      ...(mode === "targeted" && { target_user_id: targetUserId }),
    };
    await onSubmit(request);
  };

  const isValid = mode === "random" || (mode === "targeted" && targetUserId.trim().length > 0);

  return (
    <div className="p-8 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-2xl relative overflow-hidden group">
      <div className="absolute inset-0 bg-gradient-to-br from-[var(--color-brand-accent)]/5 to-transparent opacity-50 pointer-events-none" />
      
      <form onSubmit={handleSubmit} className="space-y-8 relative z-10">
        <div className="space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-4 w-1 bg-[var(--color-brand-accent)] rounded-full" />
            <label className="text-sm font-bold uppercase tracking-widest text-[var(--text-secondary)]">Data Profile Selection</label>
          </div>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Database className="h-4 w-4 text-[var(--text-tertiary)]" />
            </div>
            <select
              value={profile}
              onChange={(e) => setProfile(e.target.value as "ieee" | "cc" | "vigilant_ecommerce" | "mixed")}
              disabled={isLoading}
              className="w-full h-12 pl-10 pr-4 bg-[var(--bg-card)]/50 border border-[var(--border)] rounded-xl text-[var(--text-secondary)] text-sm font-bold focus:outline-none focus:border-[var(--color-brand-accent)] focus:ring-1 focus:ring-[var(--color-brand-accent)] transition-all appearance-none cursor-pointer"
            >
              <option value="ieee">E-Commerce (IEEE)</option>
              <option value="cc">Credit Card (PCA)</option>
              <option value="vigilant_ecommerce">Cold-Start (Vigilant Generic)</option>
              <option value="mixed">Mixed Traffic</option>
            </select>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <div className="h-4 w-1 bg-[var(--color-brand-accent)] rounded-full" />
            <label className="text-sm font-bold uppercase tracking-widest text-[var(--text-secondary)]">Simulation Mode</label>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setMode("random")}
              className={`group/btn flex flex-col items-center justify-center gap-3 p-5 rounded-xl border-2 transition-all duration-300 ${
                mode === "random"
                  ? "border-[var(--color-brand-accent)] bg-[var(--color-brand-accent)]/5 text-[var(--color-brand-accent)] shadow-[0_0_20px_rgba(91,75,255,0.1)]"
                  : "border-[var(--border)] bg-[var(--bg-card)]/50 text-[var(--text-secondary)] hover:border-[var(--text-disabled)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <div className={`p-3 rounded-full transition-colors ${mode === 'random' ? 'bg-[var(--color-brand-accent)] text-white' : 'bg-[var(--bg-hover)] text-[var(--text-tertiary)]'}`}>
                <Hash className="h-5 w-5" />
              </div>
              <div className="text-center">
                <span className="block text-sm font-bold">Random Traffic</span>
                <span className="text-[10px] opacity-60 font-medium uppercase tracking-tight">Normal Operations</span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMode("targeted")}
              className={`group/btn flex flex-col items-center justify-center gap-3 p-5 rounded-xl border-2 transition-all duration-300 ${
                mode === "targeted"
                  ? "border-[var(--color-status-error)] bg-[var(--color-status-error)]/5 text-[var(--color-status-error)] shadow-[0_0_20px_rgba(215,38,61,0.1)]"
                  : "border-[var(--border)] bg-[var(--bg-card)]/50 text-[var(--text-secondary)] hover:border-[var(--text-disabled)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <div className={`p-3 rounded-full transition-colors ${mode === 'targeted' ? 'bg-[var(--color-status-error)] text-white' : 'bg-[var(--bg-hover)] text-[var(--text-tertiary)]'}`}>
                <Target className="h-5 w-5" />
              </div>
              <div className="text-center">
                <span className="block text-sm font-bold">Targeted Attack</span>
                <span className="text-[10px] opacity-60 font-medium uppercase tracking-tight">High Velocity Burst</span>
              </div>
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="h-4 w-1 bg-[var(--color-brand-highlight)] rounded-full" />
              <label className="text-sm font-bold uppercase tracking-widest text-[var(--text-secondary)]">Transaction Volume</label>
            </div>
            <span className="px-3 py-1 bg-[var(--bg-card)] rounded-md text-[var(--color-brand-highlight)] font-mono text-sm font-bold border border-[var(--border)]">
              {volume.toLocaleString()}
            </span>
          </div>
          
          <div className="relative pt-6 pb-2">
            <input
              type="range"
              min="1"
              max="10000"
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              disabled={isLoading}
              className="w-full h-1.5 bg-[var(--bg-hover)] rounded-lg appearance-none cursor-pointer accent-[var(--color-brand-accent)] hover:accent-[var(--btn-primary-hover)] transition-all"
            />
            <div className="absolute top-0 left-0 w-full flex justify-between px-1 text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-tighter">
              <span>Low</span>
              <span>Medium</span>
              <span>Maximum</span>
            </div>
          </div>
        </div>

        {mode === "targeted" && (
          <div className="space-y-4 p-4 rounded-xl bg-[var(--color-status-error)]/5 border border-[var(--color-status-error)]/20 animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold uppercase tracking-widest text-[var(--color-status-error)]">Target Identity</label>
            </div>
            <Input
              placeholder="e.g. user_9921_x"
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              disabled={isLoading}
              className="bg-transparent border-[var(--color-status-error)]/30 focus:border-[var(--color-status-error)] font-mono"
            />
            <div className="flex items-start gap-2">
              <div className="mt-0.5 h-1.5 w-1.5 rounded-full bg-[var(--color-status-error)] shrink-0" />
              <p className="text-[10px] font-medium text-[var(--color-status-error)] leading-tight uppercase tracking-tight">
                Warning: This mode bypasses random distribution and simulates a single entity flood attack.
              </p>
            </div>
          </div>
        )}

        <Button
          type="submit"
          disabled={!isValid || isLoading}
          size="lg"
          className={`w-full relative overflow-hidden font-bold h-14 text-sm uppercase tracking-[0.2em] transition-all duration-300 shadow-xl hover:shadow-2xl active:scale-[0.98] ${
            mode === 'targeted' 
              ? 'bg-[var(--color-status-error)] hover:bg-[#b01e32]' 
              : 'bg-[var(--color-brand-accent)] hover:bg-[var(--btn-primary-hover)]'
          } text-white`}
        >
          {isLoading ? (
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Initializing Chaos...</span>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Zap className="h-5 w-5 fill-current" />
              <span>Launch Simulation</span>
            </div>
          )}
        </Button>
      </form>
    </div>
  );
}