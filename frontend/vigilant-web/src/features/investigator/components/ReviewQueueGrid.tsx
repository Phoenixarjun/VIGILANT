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

import Link from "next/link";
import { AuditResponseDTO } from "@/types/audit";
import { ShieldAlert, ExternalLink, Fingerprint, Calendar, Activity } from "lucide-react";

ModuleRegistry.registerModules([AllCommunityModule]);

interface ReviewQueueGridProps {
  data: AuditResponseDTO[];
  loading: boolean;
}

/* ─── Cell Renderers ─────────────────────────────────────────────────────── */

const DecisionBadge = (params: ICellRendererParams) => {
  const decision = params.value as string;
  const styles: Record<string, string> = {
    REVIEW: "bg-amber-500/10 text-amber-400 border-amber-500/25",
    BLOCK:  "bg-rose-500/10  text-rose-400  border-rose-500/25",
    ALLOW:  "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  };
  const cls = styles[decision] ?? styles.REVIEW;
  return (
    <div className="flex items-center h-full pl-1">
      <span
        className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[8px] font-black tracking-[0.18em] uppercase ${cls}`}
      >
        {decision}
      </span>
    </div>
  );
};

const RiskScore = (params: ICellRendererParams) => {
  const score: number = params.value ?? 0;
  let colorClass = "text-emerald-400";
  if (score >= 70) colorClass = "text-rose-400";
  else if (score >= 30) colorClass = "text-amber-400";
  return (
    <div className="flex items-center h-full pl-1">
      <span className={`text-xs font-black tabular-nums ${colorClass}`}>
        {score}
        <span className="text-[9px] text-zinc-600 font-medium ml-0.5">/100</span>
      </span>
    </div>
  );
};

const OpsActions = (params: ICellRendererParams) => (
  <div className="flex items-center justify-center h-full w-full px-3">
    <Link
      href={`/investigator/queue/${params.data.transactionId}`}
      className="w-full"
    >
      <button className="w-full h-9 flex items-center justify-center gap-1.5 rounded-lg bg-zinc-900/60 hover:bg-[#5B4BFF] border border-zinc-800/60 hover:border-[#5B4BFF] text-zinc-500 hover:text-white text-[8px] font-black uppercase tracking-[0.18em] transition-all duration-200 group">
        <Activity size={11} className="group-hover:animate-pulse" />
        Analyze
      </button>
    </Link>
  </div>
);

/* ─── Column Header ──────────────────────────────────────────────────────── */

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
      className="flex items-center gap-2 h-full py-2 cursor-pointer group w-full" 
      onClick={(e) => progressSort(e.shiftKey)}
    >
      {Icon && <Icon size={11} className={`shrink-0 transition-colors ${sort ? 'text-[#5B4BFF]' : 'text-zinc-600'}`} />}
      <span className={`text-[8.5px] font-black uppercase tracking-[0.2em] transition-colors leading-none ${sort ? 'text-white' : 'text-zinc-500'}`}>
        {displayName}
      </span>
      {sort && (
        <span className="text-[#5B4BFF] text-[10px] font-bold animate-in fade-in zoom-in duration-300">
          {sort === "asc" ? "↑" : "↓"}
        </span>
      )}
    </div>
  );
};

/* ─── Grid ───────────────────────────────────────────────────────────────── */

const ReviewQueueGrid: React.FC<ReviewQueueGridProps> = ({ data, loading }) => {
  const columnDefs = useMemo<ColDef<AuditResponseDTO>[]>(() => [
    {
      field: "transactionId",
      headerName: "Transaction ID",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Fingerprint },
      filter: "agTextColumnFilter",
      filterParams: { filterOptions: ["contains"] },
      flex: 2,
      minWidth: 260,
      cellStyle: { paddingLeft: "24px", paddingRight: "16px" },
      cellClass: "font-mono text-zinc-400 text-[11px] flex items-center",
    },
    {
      field: "decision",
      headerName: "Status",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: ShieldAlert },
      cellRenderer: DecisionBadge,
      filter: "agTextColumnFilter",
      width: 140,
      cellStyle: { paddingLeft: "16px", paddingRight: "16px" },
    },
    {
      field: "riskScore",
      headerName: "Risk Score",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Activity },
      cellRenderer: RiskScore,
      filter: "agNumberColumnFilter",
      width: 120,
      cellStyle: { paddingLeft: "16px", paddingRight: "16px" },
    },
    {
      field: "createdAt",
      headerName: "Timestamp",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Calendar },
      sort: "desc",
      flex: 1,
      minWidth: 180,
      cellStyle: { paddingLeft: "16px", paddingRight: "16px" },
      cellClass: "text-zinc-500 text-[10px] font-medium font-mono flex items-center",
      comparator: (valueA: string, valueB: string) => {
        const dateA = new Date(valueA).getTime();
        const dateB = new Date(valueB).getTime();
        return dateA - dateB;
      },
      valueFormatter: (params: ValueFormatterParams) =>
        new Date(params.value).toLocaleString("en-US", {
          month: "short",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        }),
    },
    {
      headerName: "OPS",
      field: "transactionId",
      headerComponent: HeaderWithIcon,
      cellRenderer: OpsActions,
      width: 140,
      pinned: "right",
      sortable: false,
      filter: false,
      cellStyle: { paddingLeft: "0px", paddingRight: "0px" },
      cellClass: "border-l border-zinc-800/50 bg-zinc-950/30",
    },
  ], []);

  const defaultColDef = useMemo<ColDef>(() => ({
    sortable: true,
    resizable: false,
    filter: true,
    floatingFilter: true,
    suppressMovable: true,
  }), []);

  return (
    <div className="w-full rounded-2xl overflow-hidden border border-zinc-800/60 shadow-2xl bg-zinc-950/40">
      <style jsx global>{`
        /* ── Base Reset ─────────────────────────── */
        .rqg-grid .ag-root-wrapper,
        .rqg-grid .ag-root,
        .rqg-grid .ag-body-viewport,
        .rqg-grid .ag-row,
        .rqg-grid .ag-cell {
          background-color: transparent !important;
          background: transparent !important;
        }

        /* ── Header ─────────────────────────────── */
        .rqg-grid .ag-header {
          background-color: rgb(9 9 11 / 0.6) !important;
          border-bottom: 1px solid rgb(39 39 42 / 0.6) !important;
        }
        .rqg-grid .ag-header-cell {
          border-right: 1px solid rgb(39 39 42 / 0.4) !important;
          padding-left: 16px !important;
          padding-right: 16px !important;
        }
        .rqg-grid .ag-header-cell:first-child {
          padding-left: 24px !important;
        }

        /* ── Floating Filters ───────────────────── */
        .rqg-grid .ag-floating-filter-body {
          padding: 0 8px !important;
        }
        .rqg-grid .ag-floating-filter-input {
          background-color: rgb(9 9 11 / 0.8) !important;
          border: 1px solid rgba(255, 255, 255, 0.3) !important;
          border-radius: 8px !important;
          padding: 0 10px !important;
          transition: border-color 0.2s ease !important;
        }
        .rqg-grid .ag-floating-filter-input:focus-within {
          border-color: rgba(255, 255, 255, 0.6) !important;
        }
        .rqg-grid .ag-floating-filter-input input {
          color: #f8fafc !important;
          background: transparent !important;
          font-size: 10px !important;
          font-weight: 700 !important;
          text-transform: uppercase !important;
          letter-spacing: 0.06em !important;
        }
        .rqg-grid .ag-floating-filter-button {
          display: none !important;
        }
        .rqg-grid .ag-floating-filter {
          background-color: rgb(9 9 11 / 0.4) !important;
          border-bottom: 1px solid rgb(39 39 42 / 0.4) !important;
        }

        /* ── Rows ───────────────────────────────── */
        .rqg-grid .ag-row {
          border-bottom: 1px solid rgb(39 39 42 / 0.3) !important;
          transition: background-color 0.15s ease !important;
        }
        .rqg-grid .ag-row:hover {
          background-color: rgb(91 75 255 / 0.05) !important;
        }
        .rqg-grid .ag-row-selected {
          background-color: rgb(91 75 255 / 0.08) !important;
        }

        /* ── Scrollbars ─────────────────────────── */
        .rqg-grid .ag-body-viewport {
          overflow-y: auto !important;
        }
        .rqg-grid .ag-body-viewport::-webkit-scrollbar {
          width: 4px;
          height: 4px;
        }
        .rqg-grid .ag-body-viewport::-webkit-scrollbar-track {
          background: transparent;
        }
        .rqg-grid .ag-body-viewport::-webkit-scrollbar-thumb {
          background: #27272a;
          border-radius: 9999px;
        }
        .rqg-grid .ag-body-viewport::-webkit-scrollbar-thumb:hover {
          background: #5B4BFF;
        }

        /* ── Misc ───────────────────────────────── */
        .rqg-grid .ag-cell-focus {
          border: none !important;
          outline: none !important;
        }
        .rqg-grid .ag-theme-quartz-dark {
          --ag-background-color: transparent !important;
          --ag-odd-row-background-color: transparent !important;
          --ag-border-color: rgb(39 39 42 / 0.6) !important;
          --ag-foreground-color: #f8fafc !important;
          --ag-header-background-color: transparent !important;
        }
      `}</style>

      <AgGridReact
        className="rqg-grid"
        theme="legacy"
        domLayout="autoHeight"
        rowData={data}
        columnDefs={columnDefs}
        defaultColDef={defaultColDef}
        loading={loading}
        animateRows
        suppressCellFocus
        rowHeight={52}
        headerHeight={46}
        floatingFiltersHeight={40}
        overlayLoadingTemplate={`
          <div style="display:flex;align-items:center;gap:10px;padding:14px 20px;background:#0F172A;border:1px solid #1F2937;border-radius:12px;box-shadow:0 20px 60px #000">
            <div style="width:12px;height:12px;border:2px solid #5B4BFF;border-top-color:transparent;border-radius:50%;animation:spin 0.7s linear infinite;"></div>
            <span style="font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:0.18em;color:#5B4BFF;">Syncing Node...</span>
          </div>
        `}
      />
    </div>
  );
};

export default ReviewQueueGrid;