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

import { DriftHistory } from "@/types/mlops";
import { Calendar, Activity, ShieldAlert, Inbox } from "lucide-react";

ModuleRegistry.registerModules([AllCommunityModule]);

const StatusBadge = (params: ICellRendererParams) => {
  const status = params.value as string;
  const styles: Record<string, string> = {
    STABLE: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30 shadow-[0_0_15px_rgba(16,185,129,0.1)]",
    WARNING: "bg-amber-500/10 text-amber-400 border-amber-500/30 shadow-[0_0_15px_rgba(245,158,11,0.1)]",
    CRITICAL: "bg-rose-500/10 text-rose-400 border-rose-500/30 shadow-[0_0_15px_rgba(244,63,94,0.1)]",
  };
  const cls = styles[status] ?? "bg-zinc-500/10 text-zinc-400 border-zinc-500/30";
  return (
    <div className="flex items-center justify-center h-full w-full">
      <span className={`inline-flex items-center px-4 py-1.5 rounded-lg border text-[9px] font-black tracking-[0.2em] uppercase transition-all duration-300 ${cls}`}>
        {status}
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
      <div className={`p-1.5 rounded-lg transition-all duration-300 ${sort ? 'bg-[#22D3EE]/20 shadow-[0_0_10px_rgba(34,211,238,0.2)]' : 'bg-zinc-800/30 group-hover:bg-zinc-800'}`}>
        {Icon && <Icon size={12} className={`shrink-0 transition-colors ${sort ? 'text-[#22D3EE]' : 'text-zinc-500 group-hover:text-zinc-300'}`} />}
      </div>
      <span className={`text-[9px] font-black uppercase tracking-[0.3em] transition-colors leading-none ${sort ? 'text-white' : 'text-zinc-500 group-hover:text-zinc-300'}`}>
        {displayName}
      </span>
      {sort && (
        <div className="ml-2 flex items-center justify-center w-4 h-4 rounded bg-[#22D3EE] text-black text-[10px] font-black animate-in fade-in zoom-in duration-300">
          {sort === "asc" ? "↑" : "↓"}
        </div>
      )}
    </div>
  );
};

const NoRowsOverlay = () => (
  <div className="flex flex-col items-center justify-center gap-6 p-12 animate-in fade-in duration-700">
    <div className="p-8 rounded-[2rem] bg-zinc-900/50 border border-zinc-800/50 shadow-2xl relative group">
      <div className="absolute inset-0 bg-[#22D3EE]/5 rounded-[2rem] blur-xl opacity-0 group-hover:opacity-100 transition-opacity" />
      <Inbox size={48} className="text-zinc-700 relative z-10" />
    </div>
    <div className="text-center space-y-2">
      <p className="text-sm font-black uppercase tracking-[0.4em] text-zinc-400">No Drift Logs</p>
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-600 max-w-[240px] mx-auto leading-relaxed">
        Stability scanner is active. Waiting for temporal shift data.
      </p>
    </div>
  </div>
);

export const DriftHistoryGrid: React.FC<{ data: DriftHistory[], loading?: boolean }> = ({ data, loading }) => {
  const columnDefs = useMemo<ColDef<DriftHistory>[]>(() => [
    {
      field: "timestamp",
      headerName: "Check Timestamp",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Calendar },
      sort: "desc",
      flex: 1.5,
      cellClass: "font-mono text-zinc-400 text-[11px] px-8 flex items-center justify-center border-r border-zinc-900/30",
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
    {
      field: "psi_score",
      headerName: "PSI Score",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Activity },
      flex: 1,
      cellClass: "font-mono text-white text-[13px] font-black flex items-center justify-center border-r border-zinc-900/30",
      valueFormatter: (params: ValueFormatterParams) => params.value ? params.value.toFixed(3) : "0.000",
    },
    {
      field: "ks_score",
      headerName: "KS Score",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Activity },
      flex: 1,
      cellClass: "font-mono text-[#22D3EE] text-[13px] font-black flex items-center justify-center border-r border-zinc-900/30",
      valueFormatter: (params: ValueFormatterParams) => params.value ? params.value.toFixed(3) : "0.000",
    },
    {
      field: "status",
      headerName: "System Status",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: ShieldAlert },
      cellRenderer: StatusBadge,
      width: 200,
      cellClass: "flex items-center justify-center",
    },
  ], []);

  const defaultColDef = useMemo<ColDef>(() => ({
    sortable: true,
    resizable: true,
    filter: true,
    floatingFilter: true,
    suppressMovable: true,
  }), []);

  return (
    <div className="w-full rounded-[2.5rem] overflow-hidden border border-zinc-800/40 shadow-[0_30px_60px_rgba(0,0,0,0.6)] bg-zinc-950/40 backdrop-blur-2xl transition-all duration-500 hover:border-[#22D3EE]/30">
      <style jsx global>{`
        .drift-grid {
          --ag-background-color: transparent !important;
          --ag-header-background-color: rgba(9, 9, 11, 0.6) !important;
          --ag-row-hover-color: rgba(34, 211, 238, 0.06) !important;
          --ag-border-color: rgba(39, 39, 42, 0.2) !important;
          --ag-header-column-separator-display: none !important;
          --ag-font-size: 11px !important;
          --ag-header-height: 80px !important;
          --ag-row-height: 72px !important;
        }
        .drift-grid .ag-root-wrapper {
          border: none !important;
          background-color: transparent !important;
        }
        .drift-grid .ag-header {
          border-bottom: 2px solid rgba(39, 39, 42, 0.4) !important;
        }
        .drift-grid .ag-header-cell::after {
          display: none !important;
        }
        .drift-grid .ag-row {
          border-bottom: 1px solid rgba(39, 39, 42, 0.1) !important;
          transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .drift-grid .ag-row:hover {
          box-shadow: inset 6px 0 0 #22D3EE;
          background-color: rgba(34, 211, 238, 0.03) !important;
        }
        .drift-grid .ag-cell {
          border: none !important;
          line-height: normal !important;
          display: flex !important;
          align-items: center !important;
        }
        .drift-grid .ag-floating-filter {
          background: rgba(9, 9, 11, 0.4) !important;
          border-top: 1px solid rgba(39, 39, 42, 0.3) !important;
          height: 50px !important;
        }
        .drift-grid .ag-floating-filter-input input {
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
        .drift-grid .ag-floating-filter-input input:focus {
          border-color: #22D3EE !important;
          background: rgba(34, 211, 238, 0.05) !important;
          box-shadow: 0 0 15px rgba(34, 211, 238, 0.1) !important;
        }
        .drift-grid .ag-overlay-loading-wrapper {
          background-color: rgba(9, 9, 11, 0.7) !important;
          backdrop-filter: blur(8px);
        }
      `}</style>
      <AgGridReact
        className="drift-grid ag-theme-quartz-dark"
        domLayout="autoHeight"
        rowData={data}
        columnDefs={columnDefs}
        defaultColDef={defaultColDef}
        loading={loading}
        rowHeight={72}
        headerHeight={80}
        noRowsOverlayComponent={NoRowsOverlay}
      />
    </div>
  );
};
