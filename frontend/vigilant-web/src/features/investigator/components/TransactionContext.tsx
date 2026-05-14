"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldAlert, Info, Database } from "lucide-react";
import { AuditResponseDTO } from "@/types/audit";

interface TransactionContextProps {
  data: AuditResponseDTO;
}

export const TransactionContext: React.FC<TransactionContextProps> = ({ data }) => {
  let transactionData: any = {};
  let parseError = false;

  try {
    if (data.fullPayload) {
      const parsedDebezium = JSON.parse(data.fullPayload);
      const innerPayloadStr = parsedDebezium?.after?.payload;
      if (innerPayloadStr) {
        transactionData = JSON.parse(innerPayloadStr);
      } else {
        transactionData = parsedDebezium;
      }
    }
  } catch (err) {
    console.error("Failed to unwrap transaction payload:", err);
    parseError = true;
  }

  const renderField = (label: string, value: any) => (
    <div className="flex flex-col gap-2 min-w-0">
      <span className="text-[9px] font-black uppercase tracking-[0.2em] text-zinc-500 leading-none">
        {label}
      </span>
      <span className="text-[13px] font-bold text-white font-mono break-all leading-snug">
        {value !== undefined && value !== null && value !== "" ? value.toString() : (
          <span className="text-zinc-600">N/A</span>
        )}
      </span>
    </div>
  );

  const formatAmount = (amt: any, curr: string = "USD") => {
    if (amt === undefined || amt === null) return "N/A";
    const num = parseFloat(amt);
    if (isNaN(num)) return amt.toString();
    return new Intl.NumberFormat("en-US", { style: "currency", currency: curr }).format(num);
  };

  return (
    <Card className="bg-zinc-950/40 border-zinc-800/60 backdrop-blur-xl rounded-2xl overflow-hidden shadow-2xl">
      {/* Header */}
      <CardHeader className="border-b border-zinc-800/50 bg-zinc-900/30 px-6 py-5">
        <CardTitle className="flex items-center gap-2.5 text-base font-black uppercase tracking-tight italic leading-none">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#5B4BFF]/10 border border-[#5B4BFF]/20">
            <Database className="h-4 w-4 text-[#5B4BFF]" />
          </span>
          Transaction <span className="text-[#5B4BFF]">Context</span>
        </CardTitle>
      </CardHeader>

      <CardContent className="p-0">
        {/* Parse Error Banner */}
        {parseError && (
          <div className="mx-6 mt-6 flex items-center gap-3 rounded-xl bg-rose-500/10 border border-rose-500/20 px-4 py-3">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-500" />
            <span className="text-[9px] font-black uppercase tracking-widest text-rose-500 leading-none">
              Warning: Failed to unwrap double-nested Fat Event buffer
            </span>
          </div>
        )}

        {/* Primary Grid */}
        <div className="px-6 pt-6 pb-5">
          <div className="grid grid-cols-2 gap-x-8 gap-y-6">
            {renderField("Transaction ID", data.transactionId)}
            {renderField("Decision", data.decision)}
            {renderField("Risk Score", `${data.riskScore} / 100`)}
            {renderField("System User ID", data.userId || "GUEST")}
          </div>
        </div>

        {/* Divider */}
        <div className="h-px mx-6 bg-zinc-800/50" />

        {/* Fat Event Section */}
        <div className="px-6 pt-5 pb-5">
          <div className="flex items-center gap-2 mb-5">
            <Info size={12} className="text-[#22D3EE]" />
            <span className="text-[9px] font-black uppercase tracking-[0.25em] text-[#22D3EE] leading-none">
              Fat Event Features (Carry-Forward)
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-8 gap-y-6">
            {renderField("Amount", formatAmount(transactionData.amount, transactionData.currency))}
            {renderField("IP Address", transactionData.ip_address)}
            {renderField("Device ID", transactionData.device_id)}
            {renderField("Source User ID", transactionData.user_id)}
          </div>
        </div>

        {/* Divider */}
        <div className="h-px mx-6 bg-zinc-800/50" />

        {/* Raw Buffer */}
        <div className="px-6 pt-5 pb-6">
          <span className="text-[9px] font-black uppercase tracking-[0.25em] text-zinc-600 leading-none block mb-3">
            Raw Buffer Analysis
          </span>
          <div className="rounded-xl bg-black/50 border border-zinc-800/50 p-4 overflow-hidden">
            <pre className="text-[10px] font-mono leading-relaxed text-emerald-500/80 overflow-x-auto whitespace-pre-wrap max-h-40">
              {parseError
                ? data.fullPayload
                : JSON.stringify(transactionData, null, 2)}
            </pre>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};