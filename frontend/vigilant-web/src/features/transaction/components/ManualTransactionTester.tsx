"use client";

import { useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  FileJson,
  FileSpreadsheet,
  Zap,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Shield,
  AlertOctagon,
  ClipboardList,
  Flame,
} from "lucide-react";
import type { Decision, RuleTrigger, RiskResponse } from "../types";
import { useManualTransaction } from "../hooks/useManualTransaction";

const categoryLabels: Record<string, string> = {
  base: "Base Contract",
  order_info: "Order Info",
  card_info: "Card Details",
  merchant_info: "Merchant",
  customer_info: "Customer",
  device_info: "Device & Network",
  behavioral: "Behavioral Signals",
  location: "Location",
  ml_cc: "ML Features (Credit Card)",
  ml_ieee: "ML Features (IEEE)",
  internal: "Internal",
};

const categoryIcons: Record<string, string> = {
  base: "⚙",
  order_info: "📦",
  card_info: "💳",
  merchant_info: "🏪",
  customer_info: "👤",
  device_info: "📱",
  behavioral: "📊",
  location: "📍",
  ml_cc: "🧠",
  ml_ieee: "🔬",
};

function DecisionBadge({ decision }: { decision: Decision }) {
  const config = {
    ALLOW: {
      label: "ALLOW",
      bg: "bg-[var(--color-status-success)]/15",
      text: "text-[var(--color-status-success)]",
      border: "border-[var(--color-status-success)]/30",
      icon: CheckCircle2,
    },
    CHALLENGE: {
      label: "CHALLENGE",
      bg: "bg-[var(--color-status-warning)]/15",
      text: "text-[var(--color-status-warning)]",
      border: "border-[var(--color-status-warning)]/30",
      icon: AlertTriangle,
    },
    REVIEW: {
      label: "REVIEW",
      bg: "bg-[var(--color-status-warning)]/15",
      text: "text-[var(--color-status-warning)]",
      border: "border-[var(--color-status-warning)]/30",
      icon: AlertOctagon,
    },
    BLOCK: {
      label: "BLOCK",
      bg: "bg-[var(--color-status-error)]/15",
      text: "text-[var(--color-status-error)]",
      border: "border-[var(--color-status-error)]/30",
      icon: XCircle,
    },
  };
  const c = config[decision] ?? {
    label: decision ?? "UNKNOWN",
    bg: "bg-[var(--text-disabled)]/15",
    text: "text-[var(--text-disabled)]",
    border: "border-[var(--text-disabled)]/30",
    icon: AlertOctagon,
  };
  const Icon = c.icon;
  return (
    <div
      className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border ${c.bg} ${c.border} ${c.text}`}
    >
      <Icon className="h-5 w-5" />
      <span className="font-black text-lg tracking-wider">{c.label}</span>
    </div>
  );
}

function RuleTriggerRow({ rule }: { rule: RuleTrigger }) {
  const severityColor =
    rule.severity === "CRITICAL"
      ? "text-[var(--color-status-error)]"
      : rule.severity === "HIGH"
        ? "text-[var(--color-status-warning)]"
        : "text-[var(--text-tertiary)]";
  return (
    <div className="flex items-start gap-3 p-3 rounded-lg bg-[var(--bg-card)]/50 border border-[var(--border)]">
      <Shield className={`h-4 w-4 mt-0.5 shrink-0 ${severityColor}`} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-mono text-[var(--text-tertiary)]">
            {rule.rule_id}
          </span>
          <Badge
            variant="outline"
            className={`text-[10px] px-1.5 py-0 font-mono border-current ${severityColor}`}
          >
            {rule.severity}
          </Badge>
        </div>
        <p className="text-sm font-semibold text-[var(--text-primary)] mt-0.5">
          {rule.rule_name}
        </p>
        <p className="text-xs text-[var(--text-tertiary)] mt-0.5 leading-relaxed">
          {rule.reason}
        </p>
      </div>
    </div>
  );
}

function isAcceptedResponse(
  r: Record<string, unknown>,
): r is { transaction_id: string; status: string } {
  return "status" in r && typeof r.status === "string" && !("decision" in r);
}

function ReceiptCard({ result }: { result: RiskResponse }) {
  const raw = result as unknown as Record<string, unknown>;

  if (isAcceptedResponse(raw)) {
    return (
      <Card className="overflow-hidden border-[var(--border)] bg-[var(--bg-surface)] shadow-xl animate-in zoom-in-95 fade-in duration-300">
        <div className="h-1.5 w-full bg-[var(--color-brand-highlight)]" />
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold uppercase tracking-widest text-[var(--text-secondary)] flex items-center gap-2">
            <Zap className="h-4 w-4 text-[var(--color-brand-highlight)]" />
            Transaction Submitted
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 rounded-xl bg-[var(--color-brand-accent)]/5 border border-[var(--color-brand-accent)]/20">
            <p className="text-xs font-mono text-[var(--text-primary)] break-all">
              {raw.transaction_id}
            </p>
          </div>
          <div className="flex items-start gap-3 p-3 rounded-lg bg-[var(--bg-card)]/40 border border-[var(--border)]">
            <Zap className="h-4 w-4 text-[var(--color-brand-highlight)] mt-0.5 shrink-0" />
            <div className="text-xs text-[var(--text-tertiary)] leading-relaxed">
              Transaction ingested and published to pipeline. The risk orchestrator processes this asynchronously via Kafka. The
              full assessment (<span className="font-mono text-[var(--text-primary)]">aggregate_id</span> = transaction_id) will appear in the outbox once the pipeline completes.
            </div>
          </div>
          <div className="text-[10px] font-mono text-[var(--text-disabled)]">
            Status: <span className="text-[var(--color-brand-highlight)] font-bold uppercase">{raw.status}</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  const decision = result.decision ?? "UNKNOWN";
  const riskScore = result.risk_score ?? 0;
  const txId = result.transaction_id ?? "—";
  const evaluatedAt = result.evaluated_at
    ? new Date(result.evaluated_at)
    : null;

  const headerColor =
    decision === "ALLOW"
      ? "bg-[var(--color-status-success)]"
      : decision === "BLOCK"
        ? "bg-[var(--color-status-error)]"
        : "bg-[var(--color-status-warning)]";

  return (
    <Card className="overflow-hidden border-[var(--border)] bg-[var(--bg-surface)] shadow-xl animate-in zoom-in-95 fade-in duration-300">
      <div className={`h-1.5 w-full ${headerColor}`} />
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-bold uppercase tracking-widest text-[var(--text-secondary)] flex items-center gap-2">
            <ClipboardList className="h-4 w-4" />
            Risk Assessment Receipt
          </CardTitle>
          {evaluatedAt && (
            <span className="text-[10px] font-mono text-[var(--text-tertiary)]">
              {evaluatedAt.toLocaleTimeString()}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-tertiary)]">
              Decision
            </p>
            <DecisionBadge decision={decision as Decision} />
          </div>
          <div className="text-right space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-tertiary)]">
              Risk Score
            </p>
            <div
              className={`text-4xl font-black font-mono tracking-tighter ${
                riskScore >= 80
                  ? "text-[var(--color-status-error)]"
                  : riskScore >= 40
                    ? "text-[var(--color-status-warning)]"
                    : "text-[var(--color-status-success)]"
              }`}
            >
              {riskScore}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 p-3 rounded-lg bg-[var(--bg-card)]/40 border border-[var(--border)]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-tertiary)]">
              Transaction ID
            </p>
            <p className="text-xs font-mono text-[var(--text-primary)] mt-0.5 truncate">
              {txId}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-tertiary)]">
              Evaluated At
            </p>
            <p className="text-xs font-mono text-[var(--text-primary)] mt-0.5">
              {evaluatedAt?.toLocaleString() ?? "—"}
            </p>
          </div>
        </div>

        {result.triggered_rules && result.triggered_rules.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-[var(--text-tertiary)] flex items-center gap-2">
              <AlertOctagon className="h-3.5 w-3.5 text-[var(--color-status-warning)]" />
              Triggered Rules ({result.triggered_rules.length})
            </p>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {result.triggered_rules.map((rule, i) => (
                <RuleTriggerRow key={rule.rule_id || i} rule={rule} />
              ))}
            </div>
          </div>
        )}

        {result.errors && result.errors.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-status-error)]">
              Errors
            </p>
            {result.errors.map((e, i) => (
              <p key={i} className="text-xs text-[var(--color-status-error)] font-mono">
                [{e.code}] {e.message}
              </p>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ManualTransactionTester() {
  const {
    selectedTenant,
    setSelectedTenant,
    activeTab,
    setActiveTab,
    formValues,
    setFormValue,
    jsonBuffer,
    jsonError,
    handleJsonChange,
    loadPreset,
    submitTransaction,
    result,
    isLoading,
    error,
    isValidJson,
    currentFields,
  } = useManualTransaction();

  const groupedFields = useMemo(() => {
    const groups: Record<string, typeof currentFields> = {};
    for (const f of currentFields) {
      if (!groups[f.category]) groups[f.category] = [];
      groups[f.category].push(f);
    }
    return groups;
  }, [currentFields]);

  return (
    <div className="w-full space-y-5 animate-in fade-in duration-500">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <div className="relative">
            <select
              value={selectedTenant}
              onChange={(e) => setSelectedTenant(e.target.value)}
              className="h-10 pl-4 pr-10 bg-[var(--bg-card)]/50 border border-[var(--border)] rounded-xl text-sm font-bold text-[var(--text-secondary)] focus:outline-none focus:border-[var(--color-brand-accent)] focus:ring-1 focus:ring-[var(--color-brand-accent)] transition-all appearance-none cursor-pointer"
            >
              <option value="ieee">E-Commerce (IEEE)</option>
              <option value="cc">Credit Card (PCA)</option>
              <option value="vigilant_ecommerce">Cold-Start (Vigilant Generic)</option>
            </select>
          </div>
          <div className="flex gap-1 p-1 rounded-xl bg-[var(--bg-card)]/50 border border-[var(--border)]">
            <button
              onClick={() => setActiveTab("form")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                activeTab === "form"
                  ? "bg-[var(--color-brand-accent)] text-white shadow-lg"
                  : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              }`}
            >
              <FileSpreadsheet className="h-4 w-4" />
              Form View
            </button>
            <button
              onClick={() => setActiveTab("json")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                activeTab === "json"
                  ? "bg-[var(--color-brand-accent)] text-white shadow-lg"
                  : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              }`}
            >
              <FileJson className="h-4 w-4" />
              JSON View
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => loadPreset("safe")}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border border-[var(--color-status-success)]/30 text-[var(--color-status-success)] hover:bg-[var(--color-status-success)]/5 transition-all"
          >
            <CheckCircle2 className="h-4 w-4" />
            Safe
          </button>
          <button
            onClick={() => loadPreset("fraud")}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border border-[var(--color-status-error)]/30 text-[var(--color-status-error)] hover:bg-[var(--color-status-error)]/5 transition-all"
          >
            <Flame className="h-4 w-4" />
            Fraud
          </button>
        </div>
      </div>

      {activeTab === "form" ? (
        <div className="space-y-6">
          {Object.entries(groupedFields).map(([category, fields]) => (
            <div key={category}>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-sm">
                  {categoryIcons[category] || "📋"}
                </span>
                <h3 className="text-xs font-bold uppercase tracking-widest text-[var(--text-secondary)]">
                  {categoryLabels[category] || category}
                </h3>
                <div className="h-px flex-1 bg-[var(--border)]" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {fields.map((field) => {
                  const val = formValues[field.name] ?? field.defaultValue ?? "";
                  const isRequired = field.required;
                  return (
                    <div key={field.name} className="space-y-1.5">
                      <label className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                        {field.label}
                        {isRequired && (
                          <span className="text-[var(--color-status-error)]">*</span>
                        )}
                      </label>
                      {field.type === "select" ? (
                        <select
                          value={val}
                          onChange={(e) => setFormValue(field.name, e.target.value)}
                          className="w-full h-10 px-3 bg-[var(--bg-card)]/50 border border-[var(--border)] rounded-lg text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--color-brand-accent)] focus:ring-1 focus:ring-[var(--color-brand-accent)] transition-all appearance-none cursor-pointer"
                        >
                          {field.options?.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      ) : field.type === "boolean" ? (
                        <div className="flex items-center gap-3 h-10 px-3 bg-[var(--bg-card)]/50 border border-[var(--border)] rounded-lg">
                          <button
                            type="button"
                            onClick={() =>
                              setFormValue(
                                field.name,
                                val === "true" ? "false" : "true",
                              )
                            }
                            className={`relative w-10 h-5 rounded-full transition-colors ${
                              val === "true"
                                ? "bg-[var(--color-brand-accent)]"
                                : "bg-[var(--bg-hover)]"
                            }`}
                          >
                            <span
                              className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                                val === "true"
                                  ? "translate-x-5"
                                  : "translate-x-0"
                              }`}
                            />
                          </button>
                          <span className="text-xs font-mono text-[var(--text-secondary)]">
                            {val === "true" ? "True" : "False"}
                          </span>
                        </div>
                      ) : (
                        <Input
                          type={field.type === "number" ? "number" : "text"}
                          placeholder={field.placeholder}
                          value={val}
                          onChange={(e) =>
                            setFormValue(field.name, e.target.value)
                          }
                          className="h-10 bg-[var(--bg-card)]/50 border-[var(--border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] focus:border-[var(--color-brand-accent)] focus:ring-1 focus:ring-[var(--color-brand-accent)]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          <div
            className={`rounded-xl border-2 overflow-hidden transition-colors ${
              jsonError
                ? "border-[var(--color-status-error)]"
                : "border-[var(--border)] focus-within:border-[var(--color-brand-accent)]"
            }`}
          >
            <textarea
              value={jsonBuffer}
              onChange={(e) => handleJsonChange(e.target.value)}
              className="w-full min-h-[400px] p-4 bg-[var(--bg-card)]/30 text-sm font-mono text-[var(--text-primary)] focus:outline-none resize-y leading-relaxed"
              spellCheck={false}
              placeholder='{"amount": "100.00", ...}'
            />
          </div>
          {jsonError && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-[var(--color-status-error)]/5 border border-[var(--color-status-error)]/20">
              <XCircle className="h-4 w-4 text-[var(--color-status-error)] mt-0.5 shrink-0" />
              <p className="text-xs font-medium text-[var(--color-status-error)]">
                {jsonError}
              </p>
            </div>
          )}
        </div>
      )}

      <Button
        onClick={submitTransaction}
        disabled={!isValidJson || isLoading}
        size="lg"
        className="w-full relative overflow-hidden font-bold h-14 text-sm uppercase tracking-[0.2em] transition-all duration-300 shadow-xl hover:shadow-2xl active:scale-[0.98] bg-[var(--color-brand-accent)] hover:bg-[var(--btn-primary-hover)] text-white"
      >
        {isLoading ? (
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Firing Transaction...</span>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Zap className="h-5 w-5 fill-current" />
            <span>Fire Transaction</span>
          </div>
        )}
      </Button>

      {error && (
        <div className="p-4 rounded-xl border border-[var(--color-status-error)] bg-[var(--color-status-error)]/5 backdrop-blur-sm animate-in zoom-in-95 duration-300">
          <div className="flex items-center gap-3">
            <XCircle className="h-5 w-5 text-[var(--color-status-error)] shrink-0" />
            <p className="text-sm font-medium text-[var(--color-status-error)]">
              {error}
            </p>
          </div>
        </div>
      )}

      {result && <ReceiptCard result={result} />}
    </div>
  );
}
