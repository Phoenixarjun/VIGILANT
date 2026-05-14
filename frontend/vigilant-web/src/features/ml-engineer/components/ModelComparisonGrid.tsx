"use client";

import React, { useMemo } from "react";
import { AgGridReact } from "ag-grid-react";
import {
  ColDef,
  ModuleRegistry,
  AllCommunityModule,
} from "ag-grid-community";

import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";

import { Activity, BarChart3, TrendingUp } from "lucide-react";

ModuleRegistry.registerModules([AllCommunityModule]);

interface ModelComparisonRow {
  metric: string;
  champion: string | number;
  challenger: string | number;
  delta: string | number;
  isPositive: boolean;
}

const DeltaRenderer = (params: any) => {
  const { value, data } = params;
  const colorClass = data.isPositive ? "text-emerald-400" : "text-rose-400";
  return (
    <div className="flex items-center h-full pl-1">
      <span className={`text-xs font-black tabular-nums ${colorClass}`}>
        {value}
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
    <div className="flex items-center gap-2 h-full py-2 cursor-pointer group w-full" onClick={(e) => progressSort(e.shiftKey)}>
      {Icon && <Icon size={11} className={`shrink-0 transition-colors ${sort ? 'text-[#5B4BFF]' : 'text-zinc-600'}`} />}
      <span className={`text-[8.5px] font-black uppercase tracking-[0.2em] transition-colors leading-none ${sort ? 'text-white' : 'text-zinc-500'}`}>
        {displayName}
      </span>
      {sort && <span className="text-[#5B4BFF] text-[10px] font-bold">{sort === "asc" ? "↑" : "↓"}</span>}
    </div>
  );
};

export const ModelComparisonGrid: React.FC<{ data: ModelComparisonRow[], loading?: boolean }> = ({ data, loading }) => {
  const columnDefs = useMemo<ColDef<ModelComparisonRow>[]>(() => [
    {
      field: "metric",
      headerName: "Metric",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: Activity },
      flex: 1,
      cellClass: "font-bold text-[var(--text-primary)] flex items-center",
    },
    {
      field: "champion",
      headerName: "Champion",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: BarChart3 },
      flex: 1,
      cellClass: "text-zinc-400 font-mono text-[11px] flex items-center",
    },
    {
      field: "challenger",
      headerName: "Challenger",
      headerComponent: HeaderWithIcon,
      headerComponentParams: { icon: TrendingUp },
      flex: 1,
      cellClass: "text-white font-mono text-[11px] flex items-center",
    },
    {
      field: "delta",
      headerName: "Delta",
      headerComponent: HeaderWithIcon,
      cellRenderer: DeltaRenderer,
      flex: 1,
    },
  ], []);

  return (
    <div className="w-full rounded-2xl overflow-hidden border border-zinc-800/60 shadow-2xl bg-zinc-950/40">
      <style jsx global>{`
        .comparison-grid .ag-root-wrapper, .comparison-grid .ag-root, .comparison-grid .ag-body-viewport, .comparison-grid .ag-row, .comparison-grid .ag-cell {
          background-color: transparent !important;
        }
        .comparison-grid .ag-header {
          background-color: rgb(9 9 11 / 0.6) !important;
          border-bottom: 1px solid rgb(39 39 42 / 0.6) !important;
        }
        .comparison-grid .ag-row {
          border-bottom: 1px solid rgb(39 39 42 / 0.3) !important;
        }
        .comparison-grid .ag-row:hover {
          background-color: rgb(91 75 255 / 0.05) !important;
        }
      `}</style>
      <AgGridReact
        className="comparison-grid"
        theme="legacy"
        domLayout="autoHeight"
        rowData={data}
        columnDefs={columnDefs}
        loading={loading}
        rowHeight={52}
        headerHeight={46}
      />
    </div>
  );
};
