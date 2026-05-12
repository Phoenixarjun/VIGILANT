"use client";

import React from "react";
import { ChevronLeft, ChevronRight, Hash } from "lucide-react";
import { Button } from "@/components/ui/button";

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
  return (
    <div className="flex items-center gap-4 p-2 bg-[#0F172A]/40 border border-[#1F2937]/60 rounded-2xl backdrop-blur-md shadow-2xl">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 0}
        className="h-10 w-10 text-[#9CA3AF] hover:text-[#2ECC71] hover:bg-[#2ECC71]/10 disabled:opacity-20 rounded-xl transition-all active:scale-90"
      >
        <ChevronLeft size={20} />
      </Button>

      <div className="flex items-center gap-3 px-4 py-1.5 bg-[#020617]/40 rounded-xl border border-[#1F2937]/40 min-w-[120px] justify-center">
        <Hash size={12} className="text-[#4B5563]" />
        <div className="flex items-baseline gap-1.5">
           <span className="text-sm font-black text-[#F8FAFC]">{currentPage + 1}</span>
           <span className="text-[10px] font-black text-[#4B5563] uppercase tracking-widest">of</span>
           <span className="text-sm font-black text-[#6B7280]">{totalPages || 1}</span>
        </div>
      </div>

      <Button
        variant="ghost"
        size="icon"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage >= (totalPages || 1) - 1}
        className="h-10 w-10 text-[#9CA3AF] hover:text-[#2ECC71] hover:bg-[#2ECC71]/10 disabled:opacity-20 rounded-xl transition-all active:scale-90"
      >
        <ChevronRight size={20} />
      </Button>
    </div>
  );
};

export default PaginationControls;