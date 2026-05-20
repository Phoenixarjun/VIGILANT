"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertCircle, CheckCircle2, Cpu, Eye, EyeOff, Loader2 } from "lucide-react";
import { saveAiProvider } from "../../actions/ai-config.actions";

interface AddProviderFormProps {
  onSuccess: () => void;
}

export function AddProviderForm({ onSuccess }: AddProviderFormProps) {
  const [providerName, setProviderName] = useState("nvidia");
  const [modelName, setModelName] = useState("nvidia/llama-3.1-nemotron-70b-instruct");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleProviderChange = (val: string) => {
    setProviderName(val);
    if (val === "nvidia") {
      setModelName("nvidia/llama-3.1-nemotron-70b-instruct");
    } else {
      setModelName("meta-llama/llama-3.3-70b-instruct");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modelName.trim()) {
      setError("Model Name is required");
      return;
    }
    if (!apiKey.trim()) {
      setError("API Key is required");
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      await saveAiProvider(providerName, modelName.trim(), apiKey.trim());
      setApiKey("");
      setSuccess(true);
      onSuccess();
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save provider config");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 shadow-md transition-all">
      <div className="flex items-center gap-3 mb-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-brand-accent)]/10 text-[var(--color-brand-accent)]">
          <Cpu className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-xl font-semibold text-[var(--text-primary)]">Configure LLM Provider</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Register and encrypt API keys for AI agents.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-center gap-3 rounded-lg border border-[var(--color-status-error)]/20 bg-[var(--color-status-error)]/10 p-3 text-xs text-[var(--color-status-error)]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="font-medium">{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-3 rounded-lg border border-[var(--color-status-success)]/20 bg-[var(--color-status-success)]/10 p-3 text-xs text-[var(--color-status-success)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="font-medium">LLM credentials successfully encrypted and saved!</span>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="provider" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
            Provider Name
          </Label>
          <select
            id="provider"
            value={providerName}
            onChange={(e) => handleProviderChange(e.target.value)}
            className="w-full h-11 rounded-lg border border-[var(--border)] bg-[var(--bg-main)] px-3 text-sm text-[var(--text-primary)] focus-visible:outline-none focus:ring-2 focus:ring-[var(--color-brand-accent)] transition-all"
          >
            <option value="nvidia">NVIDIA Inference Microservice</option>
            <option value="openrouter">OpenRouter Serverless</option>
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="modelName" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
            Model Name / Identifier
          </Label>
          <Input
            id="modelName"
            type="text"
            placeholder={providerName === "nvidia" ? "nvidia/llama-3.1-nemotron-70b-instruct" : "meta-llama/llama-3.3-70b-instruct"}
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            className="h-11 bg-[var(--bg-main)] border-[var(--border)] focus-visible:ring-[var(--color-brand-accent)] text-sm"
            disabled={loading}
          />
          <p className="text-[10px] text-[var(--text-tertiary)]">
            {providerName === "nvidia" 
              ? "e.g., nvidia/llama-3.1-nemotron-70b-instruct or mistralai/mistral-nemotron"
              : "e.g., meta-llama/llama-3.3-70b-instruct or openrouter/auto"}
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="apiKey" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
            Secure API Key
          </Label>
          <div className="relative">
            <Input
              id="apiKey"
              type={showKey ? "text" : "password"}
              placeholder="••••••••••••••••••••••••••••••••"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="h-11 bg-[var(--bg-main)] border-[var(--border)] focus-visible:ring-[var(--color-brand-accent)] pr-10 font-mono text-sm"
              disabled={loading}
            />
            <button
              type="button"
              onClick={() => setShowKey(!showKey)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors"
              aria-label={showKey ? "Hide api key" : "Show api key"}
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          className="w-full h-11 bg-[var(--color-brand-accent)] hover:bg-[var(--color-brand-accent)]/90 text-white font-medium text-sm rounded-lg flex items-center justify-center gap-2 transition-all shadow-sm"
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Encrypting & Saving...
            </>
          ) : (
            "Save LLM Credentials"
          )}
        </Button>
      </form>
    </div>
  );
}
