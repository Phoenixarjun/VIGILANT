"use client";

import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { LucideIcon } from "lucide-react";

interface MetricCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  color?: "blue" | "green" | "red" | "yellow" | "purple" | "slate";
}

const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  icon: Icon,
  trend,
  color = "slate",
}) => {
  const colorMap = {
    blue: "text-[#5B4BFF] bg-[#5B4BFF]/10 border-[#5B4BFF]/20 shadow-[0_0_15px_rgba(91,75,255,0.05)]",
    green: "text-[#2ECC71] bg-[#2ECC71]/10 border-[#2ECC71]/20 shadow-[0_0_15px_rgba(46,204,113,0.05)]",
    red: "text-[#D7263D] bg-[#D7263D]/10 border-[#D7263D]/20 shadow-[0_0_15px_rgba(215,38,61,0.05)]",
    yellow: "text-[#F4A261] bg-[#F4A261]/10 border-[#F4A261]/20 shadow-[0_0_15px_rgba(244,162,97,0.05)]",
    purple: "text-[#8B5CF6] bg-[#8B5CF6]/10 border-[#8B5CF6]/20 shadow-[0_0_15px_rgba(139,92,246,0.05)]",
    slate: "text-[#9CA3AF] bg-[#9CA3AF]/10 border-[#9CA3AF]/20 shadow-[0_0_15px_rgba(156,163,175,0.05)]",
  };

  return (
    <Card className="bg-[#0F172A] border-[#1F2937] hover:border-[#5B4BFF] transition-all duration-500 shadow-2xl group overflow-hidden relative">
      {/* Decorative background glow */}
      <div className={`absolute -right-4 -top-4 w-32 h-32 rounded-full opacity-[0.03] transition-all duration-700 group-hover:scale-150 blur-2xl ${colorMap[color]}`} />
      
      <CardContent className="p-8">
        <div className="flex items-center justify-between space-y-0 pb-8">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#9CA3AF]">{title}</p>
          <div className={`p-3.5 rounded-[1.25rem] border transition-all duration-500 group-hover:rotate-6 group-hover:scale-110 ${colorMap[color]}`}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
        <div className="space-y-3">
          <div className="text-5xl font-black text-[#F8FAFC] tracking-tighter italic leading-none font-['Inter']">
            {typeof value === "number" ? value.toLocaleString() : value}
          </div>
          {trend ? (
            <div className={`text-[10px] font-black uppercase tracking-widest flex items-center gap-3 mt-4 ${
              trend.isPositive ? "text-[#2ECC71]" : "text-[#D7263D]"
            }`}>
              <span className={`px-2.5 py-1 rounded-xl bg-current/10 border border-current/20 flex items-center gap-1`}>
                {trend.isPositive ? "↑" : "↓"} {Math.abs(trend.value)}%
              </span>
              <span className="text-[#6B7280]">vs last period</span>
            </div>
          ) : (
             <div className="h-6" />
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default MetricCard;