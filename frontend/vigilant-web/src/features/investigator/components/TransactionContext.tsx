"use client";

import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldAlert, Info, Database, Fingerprint } from "lucide-react";
import { AuditResponseDTO } from "@/types/audit";

interface TransactionContextProps {
  data: AuditResponseDTO;
}

export const TransactionContext: React.FC<TransactionContextProps> = ({ data }) => {
  let parsedPayload: any = {};
  let parseError = false;

  try {
    if (data.fullPayload) {
      parsedPayload = JSON.parse(data.fullPayload);
    }
  } catch (err) {
    console.error("Failed to parse transaction payload:", err);
    parseError = true;
  }

  const renderField = (label: string, value: any) => (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500">{label}</span>
      <span className="text-sm font-bold text-white font-mono break-all">
        {value?.toString() || "N/A"}
      </span>
    </div>
  );

  return (
    <Card className="bg-zinc-950/40 border-zinc-800/60 backdrop-blur-xl rounded-[2rem] overflow-hidden shadow-2xl">
      <CardHeader className="border-b border-zinc-800/50 bg-zinc-900/20 px-8 py-6">
        <CardTitle className="flex items-center gap-3 text-xl font-black uppercase tracking-tighter italic">
          <Database className="h-5 w-5 text-[#5B4BFF]" />
          Transaction <span className="text-[#5B4BFF]">Context</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="p-8 space-y-8">
        {parseError && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-500 px-6 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center gap-3">
            <ShieldAlert className="h-4 w-4" />
            Warning: Could not parse raw payload buffer
          </div>
        )}

        {/* Primary Intelligence Grid */}
        <div className="grid grid-cols-2 gap-8">
          {renderField("Transaction ID", data.transactionId)}
          {renderField("User ID", data.userId || "GUEST")}
          {renderField("Risk Score", `${data.riskScore}/100`)}
          {renderField("Decision", data.decision)}
        </div>

        <div className="h-px bg-zinc-800/50" />

        {/* Extracted Payload Data */}
        <div className="space-y-6">
          <h4 className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.3em] text-[#22D3EE]">
            <Info size={14} />
            Extracted Signal Data
          </h4>
          <div className="grid grid-cols-2 gap-8">
            {renderField("Amount", parsedPayload.amount ? `$${parsedPayload.amount}` : "N/A")}
            {renderField("IP Address", parsedPayload.ip_address || parsedPayload.ip || "N/A")}
            {renderField("Device ID", parsedPayload.device_id || parsedPayload.deviceId || "N/A")}
            {renderField("Timestamp", parsedPayload.timestamp || data.createdAt)}
          </div>
        </div>

        {/* Raw Payload Debugger */}
        <div className="space-y-4 pt-4">
           <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500">Raw Buffer Analysis</h4>
           <div className="bg-black/40 rounded-2xl p-6 border border-zinc-800/50 overflow-hidden">
              <pre className="text-[10px] font-mono text-emerald-500/80 overflow-x-auto whitespace-pre-wrap max-h-40">
                {parseError ? data.fullPayload : JSON.stringify(parsedPayload, null, 2)}
              </pre>
           </div>
        </div>
      </CardContent>
    </Card>
  );
};
