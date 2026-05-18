"use client";

import React, { useMemo } from "react";
import { AgGridReact } from "ag-grid-react";
import {
  ColDef,
  ValueFormatterParams,
  ICellRendererParams,
  ModuleRegistry,
  AllCommunityModule,
} from "ag-grid-community";

import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";

import { TrainingData } from "@/types/mlops";
import { Fingerprint, Calendar, User, Tag, Inbox } from "lucide-react";

ModuleRegistry.registerModules([AllCommunityModule]);

interface FeedbackHistoryGridProps {
  data: TrainingData[];
  loading: boolean;
}

const LabelBadge = (params: ICellRendererParams) => {
  const label = params.value as string;
  const isFraud = label === "CONFIRM_FRAUD";
  return (
    <div className="flex items-center justify-center h-full w-full">
      <span className={`px-4 py-1 rounded-lg border text-[9px] font-black tracking-[0.2em] uppercase transition-all duration-300 ${
        isFraud 
          ? "bg-rose-500/10 text-rose-400 border-rose-500/30 shadow-[0_0_15px_rgba(244,63,94,0.1)]" 
          : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30 shadow-[0_0_15px_rgba(16,185,129,0.1)]"
      }`}>
        {label.replace("_", " ")}
      </span>
    </div>
  );
};

const HeaderWithIcon = (props: any) => {
  const { displayName, icon: Icon, column, progressSort } = props;
  const [sort, setSort] = React.useState<string | null>(column.getSort());

  React.useEffect(() => {
    const onSortChanged = () => setSort(column.getSort());
    column.addEventListener("sortChanged", onSortChanged);
    return () => column.removeEventListener("sortChanged", onSortChanged);
  }, [column]);

  return (
    <div 
      className="flex items-center justify-center gap-3 h-full px-6 cursor-pointer group w-full" 
      onClick={(e) => progressSort(e.shiftKey)}
    >
      <div className={`p-1.5 rounded-lg transition-all duration-300 ${sort ? 'bg-[#5B4BFF]/20 shadow-[0_0_10px_rgba(91,75,255,0.2)]' : 'bg-zinc-800/30 group-hover:bg-zinc-800'}`}>
        {Icon && <Icon size={12} className={`shrink-0 transition-colors ${sort ? 'text-[#5B4BFF]' : 'text-zinc-500 group-hover:text-zinc-300'}`} />}
      </div>
      <span className={`text-[9px] font-black uppercase tracking-[0.3em] transition-colors leading-none ${sort ? 'text-white' : 'text-zinc-500 group-hover:text-zinc-300'}`}>
        {displayName}
      </span>
      {sort && (
        <div className="ml-2 flex items-center justify-center w-4 h-4 rounded bg-[#5B4BFF] text-white text-[10px] font-black animate-in fade-in zoom-in duration-300">
          {sort === "asc" ? "↑" : "↓"}
        </div>
      )}
    </div>
  );
};

const NoRowsOverlay = () => (
  <div className="flex flex-col items-center justify-center gap-6 p-12 animate-in fade-in duration-700">
    <div className="p-8 rounded-[2rem] bg-zinc-900/50 border border-zinc-800/50 shadow-2xl relative group">
      <div className="absolute inset-0 bg-[#5B4BFF]/5 rounded-[2rem] blur-xl opacity-0 group-hover:opacity-100 transition-opacity" />
      <Inbox size={48} className="text-zinc-700 relative z-10" />
    </div>
    <div className="text-center space-y-2">
      <p className="text-sm font-black uppercase tracking-[0.4em] text-zinc-400">Ground Truth Empty</p>
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-600 max-w-[240px] mx-auto leading-relaxed">
        Monitoring ingress stream for incoming investigator labels.
      </p>
    </div>
  </div>
);

export const FeedbackHistoryGrid: React.FC<FeedbackHistoryGridProps> = ({ data, loading }) => {
  const columnDefs = useMemo<ColDef<TrainingData>[]>(() => [
    {
      field: "transaction_id",
      headerName: "Transaction ID",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Fingerprint },
      flex: 2,
      minWidth: 320,
      cellClass: "font-mono text-zinc-400 text-[11px] px-8 flex items-center justify-center border-r border-zinc-900/30",
    },
    {
      field: "human_label",
      headerName: "Human Label",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Tag },
      cellRenderer: LabelBadge,
      width: 240,
      cellClass: "flex items-center justify-center border-r border-zinc-900/30",
    },
    {
      field: "investigator_id",
      headerName: "Investigator",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: User },
      flex: 1,
      cellClass: "text-zinc-500 text-[11px] font-black uppercase tracking-[0.2em] px-8 flex items-center justify-center border-r border-zinc-900/30",
    },
    {
      field: "created_at",
      headerName: "Collected At",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Calendar },
      sort: "desc",
      flex: 1,
      cellClass: "text-zinc-500 text-[11px] font-medium font-mono px-8 flex items-center justify-center",
      valueFormatter: (params: ValueFormatterParams) => {
        if (!params.value) return "---";
        const date = new Date(params.value);
        if (isNaN(date.getTime())) return "INVALID DATE";
        return date.toLocaleString("en-US", {
          month: "short",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        }).toUpperCase();
      },
    },
  ], []);

  const defaultColDef = useMemo<ColDef>(() => ({
    sortable: true,
    resizable: true,
    filter: true,
    floatingFilter: true,
    suppressMovable: true,
  }), []);

  const noRowsOverlayComponent = useMemo(() => NoRowsOverlay, []);

  return (
    <div className="w-full rounded-[2.5rem] overflow-hidden border border-zinc-800/40 shadow-[0_30px_60px_rgba(0,0,0,0.6)] bg-zinc-950/40 backdrop-blur-2xl transition-all duration-500 hover:border-[#5B4BFF]/30">
      <style jsx global>{`
        .mlops-grid {
          --ag-background-color: transparent !important;
          --ag-header-background-color: rgba(9, 9, 11, 0.6) !important;
          --ag-row-hover-color: rgba(91, 75, 255, 0.06) !important;
          --ag-border-color: rgba(39, 39, 42, 0.2) !important;
          --ag-header-column-separator-display: none !important;
          --ag-font-size: 11px !important;
          --ag-header-height: 80px !important;
          --ag-row-height: 72px !important;
        }
        .mlops-grid .ag-root-wrapper {
          border: none !important;
          background-color: transparent !important;
        }
        .mlops-grid .ag-header {
          border-bottom: 2px solid rgba(39, 39, 42, 0.4) !important;
        }
        .mlops-grid .ag-header-cell::after {
          display: none !important;
        }
        .mlops-grid .ag-row {
          border-bottom: 1px solid rgba(39, 39, 42, 0.1) !important;
          transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .mlops-grid .ag-row:hover {
          box-shadow: inset 6px 0 0 #5B4BFF;
          background-color: rgba(91, 75, 255, 0.03) !important;
        }
        .mlops-grid .ag-cell {
          border: none !important;
          line-height: normal !important;
          display: flex !important;
          align-items: center !important;
        }
        .mlops-grid .ag-floating-filter {
          background: rgba(9, 9, 11, 0.4) !important;
          border-top: 1px solid rgba(39, 39, 42, 0.3) !important;
          height: 50px !important;
        }
        .mlops-grid .ag-floating-filter-input input {
          color: #a1a1aa !important;
          background: rgba(24, 24, 27, 0.5) !important;
          border: 1px solid rgba(39, 39, 42, 0.5) !important;
          border-radius: 10px !important;
          font-size: 9px !important;
          font-weight: 900 !important;
          text-transform: uppercase !important;
          letter-spacing: 0.15em !important;
          padding: 6px 12px !important;
          transition: all 0.3s ease !important;
        }
        .mlops-grid .ag-floating-filter-input input:focus {
          border-color: #5B4BFF !important;
          background: rgba(91, 75, 255, 0.05) !important;
          box-shadow: 0 0 15px rgba(91, 75, 255, 0.1) !important;
        }
        .mlops-grid .ag-overlay-loading-wrapper {
          background-color: rgba(9, 9, 11, 0.7) !important;
          backdrop-filter: blur(8px);
        }
      `}</style>
      <AgGridReact
        className="mlops-grid ag-theme-quartz-dark"
        domLayout="autoHeight"
        rowData={data}
        columnDefs={columnDefs}
        defaultColDef={defaultColDef}
        loading={loading}
        rowHeight={72}
        headerHeight={80}
        noRowsOverlayComponent={noRowsOverlayComponent}
      />
    </div>
  );
};
