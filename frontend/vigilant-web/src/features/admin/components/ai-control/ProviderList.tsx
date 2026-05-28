"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AIProvider, toggleAiProvider, deleteAiProvider } from "../../actions/ai-config.actions";
import { Trash2, AlertTriangle, ShieldCheck, ShieldAlert, Loader2 } from "lucide-react";

interface ProviderListProps {
  providers: AIProvider[];
  loading: boolean;
  onRefresh: () => void;
}

export function ProviderList({ providers, loading, onRefresh }: ProviderListProps) {
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleToggle = async (provider: AIProvider) => {
    setTogglingId(provider.id);
    try {
      await toggleAiProvider(provider.id, !provider.is_active);
      onRefresh();
    } catch (error) {
      console.error("Failed to toggle provider:", error);
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm("Are you absolutely sure you want to permanently delete this LLM provider and its encrypted key? This action is irreversible.")) {
      return;
    }
    setDeletingId(id);
    try {
      await deleteAiProvider(id);
      onRefresh();
    } catch (error) {
      console.error("Failed to delete provider:", error);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] overflow-hidden shadow-sm">
      <div className="border-b border-[var(--border)] bg-[var(--bg-hover)] px-6 py-4">
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">Active AI Credentials</h2>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Review LLM providers configured in the system. API keys are completely write-only.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--bg-hover)]/30">
              <th className="px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                LLM Provider
              </th>
              <th className="px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Security Enclave
              </th>
              <th className="px-6 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Status
              </th>
              <th className="px-6 py-3.5 text-right text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)] bg-[var(--bg-surface)]">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-6 py-12 text-center">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Loader2 className="h-6 w-6 animate-spin text-[var(--color-brand-accent)]" />
                    <span className="text-sm text-[var(--text-secondary)]">Retrieving AI configuration...</span>
                  </div>
                </td>
              </tr>
            ) : providers.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-6 py-12 text-center text-[var(--text-secondary)]">
                  <div className="flex flex-col items-center justify-center gap-3">
                    <AlertTriangle className="h-8 w-8 text-[var(--color-status-warning)]/60" />
                    <div>
                      <p className="text-sm font-medium text-[var(--text-primary)]">No Providers Configured</p>
                      <p className="text-xs text-[var(--text-tertiary)] mt-1">Configure an NVIDIA or OpenRouter key to enable AI agents.</p>
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              providers.map((p) => {
                const isNvidia = p.provider_name.toLowerCase().includes("nvidia");
                return (
                  <tr key={p.id} className="hover:bg-[var(--bg-hover)]/20 transition-colors">
                    <td className="px-6 py-4 text-sm font-medium text-[var(--text-primary)]">
                      <div className="flex items-center gap-3">
                        <span
                          className={`inline-flex items-center justify-center h-8 w-8 rounded-lg text-xs font-bold font-mono ${
                            isNvidia
                              ? "bg-green-500/10 text-green-400 border border-green-500/20"
                              : "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
                          }`}
                        >
                          {isNvidia ? "NV" : "OR"}
                        </span>
                        <div className="flex flex-col">
                          <span className="capitalize">{p.provider_name}</span>
                          <span className="text-[10px] text-[var(--text-tertiary)] font-mono">
                            {p.model_name || (isNvidia ? "NVIDIA NIM Endpoint" : "OpenRouter API Wrapper")}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-[var(--text-secondary)]">
                      <div className="flex items-center gap-2">
                        {p.is_active ? (
                          <ShieldCheck className="h-4 w-4 text-[var(--color-status-success)] shrink-0" />
                        ) : (
                          <ShieldAlert className="h-4 w-4 text-[var(--text-tertiary)] shrink-0" />
                        )}
                        <span className="text-xs font-mono text-[var(--text-tertiary)]">
                          AES_256_GCM_ENCRYPTED
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleToggle(p)}
                          disabled={togglingId === p.id}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-accent)] focus:ring-offset-2 focus:ring-offset-[var(--bg-surface)] ${
                            p.is_active ? "bg-[var(--color-brand-accent)]" : "bg-[var(--bg-hover)]"
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                              p.is_active ? "translate-x-5" : "translate-x-0"
                            }`}
                          />
                        </button>
                        <span
                          className={`text-xs font-bold tracking-wider uppercase ${
                            p.is_active ? "text-[var(--color-status-success)]" : "text-[var(--text-tertiary)]"
                          }`}
                        >
                          {p.is_active ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDelete(p.id)}
                        disabled={deletingId === p.id}
                        className="h-8 border-[var(--color-status-error)]/30 hover:bg-[var(--color-status-error)]/10 hover:text-[var(--color-status-error)] text-[var(--text-secondary)] transition-all"
                      >
                        {deletingId === p.id ? (
                          <Loader2 className="h-4 w-4 animate-spin mr-1" />
                        ) : (
                          <Trash2 className="h-4 w-4 mr-1.5 text-[var(--color-status-error)]" />
                        )}
                        <span>Delete</span>
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
