"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationControlsProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

const PaginationControls: React.FC<PaginationControlsProps> = ({
  currentPage,
  totalPages,
  onPageChange,
}) => {
  const total = totalPages || 1;
  const isFirst = currentPage === 0;
  const isLast = currentPage >= total - 1;

  return (
    <div className="inline-flex items-center gap-2 p-1.5 bg-zinc-950/60 border border-zinc-800/60 rounded-2xl backdrop-blur-md shadow-2xl">
      {/* Prev Button */}
      <button
        onClick={() => onPageChange(currentPage - 1)}
        disabled={isFirst}
        aria-label="Previous page"
        className="
          flex h-9 w-9 items-center justify-center rounded-xl
          bg-zinc-900/50 border border-zinc-800/50
          text-zinc-500 hover:text-white
          hover:bg-zinc-800/60 hover:border-zinc-700/60
          disabled:opacity-20 disabled:cursor-not-allowed disabled:hover:bg-zinc-900/50 disabled:hover:border-zinc-800/50 disabled:hover:text-zinc-500
          transition-all duration-150 active:scale-90
        "
      >
        <ChevronLeft size={16} strokeWidth={2.5} />
      </button>

      {/* Page Indicator */}
      <div className="flex items-center gap-2 px-4 h-9 min-w-[96px] justify-center bg-zinc-900/30 border border-zinc-800/40 rounded-xl">
        <span className="text-[13px] font-black text-white tabular-nums leading-none">
          {currentPage + 1}
        </span>
        <span className="text-[9px] font-black text-zinc-600 uppercase tracking-[0.2em] leading-none">
          of
        </span>
        <span className="text-[13px] font-black text-zinc-500 tabular-nums leading-none">
          {total}
        </span>
      </div>

      {/* Next Button */}
      <button
        onClick={() => onPageChange(currentPage + 1)}
        disabled={isLast}
        aria-label="Next page"
        className="
          flex h-9 w-9 items-center justify-center rounded-xl
          bg-zinc-900/50 border border-zinc-800/50
          text-zinc-500 hover:text-white
          hover:bg-zinc-800/60 hover:border-zinc-700/60
          disabled:opacity-20 disabled:cursor-not-allowed disabled:hover:bg-zinc-900/50 disabled:hover:border-zinc-800/50 disabled:hover:text-zinc-500
          transition-all duration-150 active:scale-90
        "
      >
        <ChevronRight size={16} strokeWidth={2.5} />
      </button>
    </div>
  );
};

export default PaginationControls;