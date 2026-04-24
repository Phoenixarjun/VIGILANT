"use client";

import { useState } from "react";
import type { SimulationRequest, SimulationResponse } from "../types";
import { simulationService } from "../api/simulation.service";
import { SimulationForm } from "./SimulationForm";
import { MetricsDashboard } from "./MetricsDashboard";
import { Zap, XCircle } from "lucide-react";

export function SimulatorLayoutView() {
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<SimulationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (request: SimulationRequest) => {
    setIsLoading(true);
    setError(null);
    setResults(null);

    try {
      const response = await simulationService.runSimulation(request);
      setResults(response);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Simulation failed";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full space-y-10 pb-16 animate-in fade-in duration-500">
      <div className="relative p-8 rounded-3xl bg-gradient-to-r from-[var(--color-brand-primary)] to-[#1a365d] overflow-hidden shadow-2xl border border-white/5">
        <div className="absolute top-0 right-0 p-8 opacity-10">
          <Zap className="h-32 w-32 text-white rotate-12" />
        </div>
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/10 text-white/80 text-[10px] font-bold uppercase tracking-widest mb-4">
            <div className="h-1.5 w-1.5 rounded-full bg-[var(--color-brand-highlight)] animate-pulse" />
            VIGILANT System Environment
          </div>
          <h1 className="text-4xl font-black tracking-tight text-white mb-2">
            Chaos Simulator
          </h1>
          <p className="text-white/60 max-w-xl text-lg font-medium leading-relaxed">
            Generate synthetic transaction traffic at scale to stress-test your risk scoring models and velocity rules.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        <div className="lg:col-span-5 xl:col-span-4 w-full">
          <SimulationForm onSubmit={handleSubmit} isLoading={isLoading} />
        </div>

        <div className="lg:col-span-7 xl:col-span-8 space-y-8 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
              <div className="h-6 w-1 bg-[var(--color-brand-highlight)] rounded-full" />
              Live Performance Metrics
            </h2>
            {results && (
              <span className="text-[10px] font-bold text-[var(--text-tertiary)] uppercase tracking-widest">
                Last updated: {new Date().toLocaleTimeString()}
              </span>
            )}
          </div>
          
          <MetricsDashboard results={results} isLoading={isLoading} />
          
          {error && (
            <div className="p-6 rounded-2xl border border-[var(--color-status-error)] bg-[var(--color-status-error)]/5 backdrop-blur-sm animate-in zoom-in-95 duration-300">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-full bg-[var(--color-status-error)]/20">
                  <XCircle className="h-5 w-5 text-[var(--color-status-error)]" />
                </div>
                <div>
                  <h3 className="font-bold text-[var(--color-status-error)]">Simulation Error</h3>
                  <p className="text-sm text-[var(--color-status-error)] opacity-80">{error}</p>
                </div>
              </div>
            </div>
          )}

          {!results && !isLoading && (
            <div className="w-full h-full min-h-[400px] flex flex-col items-center justify-center p-8 lg:p-12 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--bg-card)]/30 box-border overflow-hidden">
              <div className="p-4 rounded-full bg-[var(--bg-hover)] text-[var(--text-disabled)] mb-4">
                <Zap className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-bold text-[var(--text-secondary)] mb-2 text-center">Ready for Deployment</h3>
              <p className="text-sm text-[var(--text-tertiary)] text-center max-w-xs">
                Configure your simulation parameters on the left and click launch to begin traffic generation.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}