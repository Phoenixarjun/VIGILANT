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

// IMPORTANT: Import structural and theme CSS
import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";

import Link from "next/link";
import { AuditResponseDTO } from "@/types/audit";
import { ShieldAlert, ExternalLink, Fingerprint, Calendar, Activity } from "lucide-react";
import { useTheme } from "next-themes";

// Register all community features
ModuleRegistry.registerModules([AllCommunityModule]);

interface ReviewQueueGridProps {
  data: AuditResponseDTO[];
  loading: boolean;
}

const DecisionBadge = (params: ICellRendererParams) => {
  const decision = params.value;
  const colors = {
    REVIEW: "bg-amber-500/10 text-amber-500 border-amber-500/20 shadow-sm",
    BLOCK: "bg-rose-500/10 text-rose-500 border-rose-500/20 shadow-sm",
    ALLOW: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20 shadow-sm",
  };

  return (
    <div className="flex items-center h-full">
      <span className={`px-3 py-0.5 rounded-full text-[9px] font-black tracking-widest border uppercase ${colors[decision as keyof typeof colors] || colors.REVIEW}`}>
        {decision}
      </span>
    </div>
  );
};

const ActionRenderer = (params: ICellRendererParams) => {
  return (
    <div className="flex items-center h-full px-2">
      <Link href={`/investigator/queue/${params.data.transactionId}`} className="w-full">
        <button className="w-full flex items-center justify-center gap-1.5 px-3 py-1 bg-zinc-900 hover:bg-[#5B4BFF] text-zinc-500 hover:text-white border border-zinc-800 hover:border-[#5B4BFF] rounded-md text-[8px] font-black uppercase tracking-widest transition-all duration-300 group">
          Analyze
          <ExternalLink size={10} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </button>
      </Link>
    </div>
  );
};

const HeaderWithIcon = (props: any) => {
  const { displayName, icon: Icon } = props;
  return (
    <div className="flex items-center gap-1.5">
      {Icon && <Icon size={12} className="text-zinc-500" />}
      <span className="text-[9px] font-black uppercase tracking-[0.15em] text-zinc-500">{displayName}</span>
    </div>
  );
};

const ReviewQueueGrid: React.FC<ReviewQueueGridProps> = ({ data, loading }) => {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const columnDefs = useMemo<ColDef<AuditResponseDTO>[]>(() => [
    { 
      field: "transactionId", 
      headerName: "Transaction ID",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Fingerprint },
      filter: "agTextColumnFilter",
      filterParams: { filterOptions: ["contains"] },
      minWidth: 280,
      flex: 2,
      cellClass: "font-mono text-zinc-400 text-[11px]"
    },
    { 
      field: "decision", 
      headerName: "Status",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: ShieldAlert },
      cellRenderer: DecisionBadge,
      filter: "agTextColumnFilter",
      width: 120
    },
    { 
      field: "riskScore", 
      headerName: "Risk",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Activity },
      filter: "agNumberColumnFilter",
      width: 90,
      cellClass: (params) => {
        const score = params.value || 0;
        let color = "text-emerald-500";
        if (score >= 70) color = "text-rose-500";
        else if (score >= 30) color = "text-amber-500";
        return `font-black text-xs ${color}`;
      }
    },
    { 
      field: "createdAt", 
      headerName: "Timestamp",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Calendar },
      sort: "desc",
      width: 200,
      cellClass: "text-zinc-500 text-[10px] font-medium font-mono",
      valueFormatter: (params: ValueFormatterParams) => {
        return new Date(params.value).toLocaleString('en-US', {
          month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit'
        });
      }
    },
    {
      headerName: "Ops",
      headerComponent: HeaderWithIcon,
      cellRenderer: ActionRenderer,
      sortable: false,
      filter: false,
      width: 120,
      pinned: "right",
      cellClass: "bg-black/10 backdrop-blur-sm border-l border-zinc-800/50"
    }
  ], []);

  const defaultColDef = useMemo<ColDef>(() => ({
    sortable: true,
    resizable: true,
    filter: true,
    floatingFilter: true,
    suppressMovable: true,
  }), []);

  return (
    <div className={`w-full h-[580px] rounded-[1.5rem] overflow-hidden border border-zinc-800 shadow-2xl relative ${isDark ? 'ag-theme-quartz-dark' : 'ag-theme-quartz'}`}>
      <style jsx global>{`
        /* Deep override for AG Grid Theme Variables */
        .ag-theme-quartz-dark {
          --ag-background-color: #020617 !important;
          --ag-header-background-color: #0f172a !important;
          --ag-header-foreground-color: #94a3b8 !important;
          --ag-foreground-color: #f8fafc !important;
          --ag-border-color: #1f2937 !important;
          --ag-row-hover-color: #1e293b !important;
          --ag-selected-row-background-color: #1e293b !important;
          --ag-odd-row-background-color: rgba(255, 255, 255, 0.01) !important;
          --ag-font-family: 'Inter', system-ui, sans-serif !important;
          --ag-font-size: 11px !important;
          --ag-grid-size: 4px !important;
          --ag-list-item-height: 32px !important;
        }

        .ag-theme-quartz-dark .ag-header-cell {
           border-right: 1px solid rgba(31, 41, 55, 0.5) !important;
        }

        .ag-theme-quartz-dark .ag-floating-filter-input {
          background-color: #09090b !important;
          border-color: #1f2937 !important;
          color: #f8fafc !important;
          border-radius: 6px !important;
        }

        /* Compact Scrollbars */
        ::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        ::-webkit-scrollbar-track {
          background: #020617;
        }
        ::-webkit-scrollbar-thumb {
          background: #334155;
          border-radius: 10px;
        }
        ::-webkit-scrollbar-thumb:hover {
          background: #5B4BFF;
        }
      `}</style>
      <AgGridReact
        rowData={data}
        columnDefs={columnDefs}
        defaultColDef={defaultColDef}
        loading={loading}
        animateRows={true}
        suppressCellFocus={true}
        rowHeight={42}
        headerHeight={40}
        floatingFiltersHeight={36}
        overlayLoadingTemplate='<div class="flex items-center gap-3 p-5 bg-[#0F172A] border border-[#1F2937] rounded-xl shadow-2xl"><div class="w-3 h-3 border-2 border-[#5B4BFF] border-t-transparent animate-spin rounded-full"></div><span class="text-[10px] font-black uppercase tracking-widest text-[#5B4BFF]">Syncing Node...</span></div>'
      />
    </div>
  );
};

export default ReviewQueueGrid;