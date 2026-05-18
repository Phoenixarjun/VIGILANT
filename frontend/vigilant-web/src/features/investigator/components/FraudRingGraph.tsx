"use client";

import React, { useRef, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useFraudGraph } from "../hooks/useFraudGraph";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Share2, RefreshCw, AlertCircle, Maximize2 } from "lucide-react";

// Handle SSR-incompatible library with dynamic import at top level
const ForceGraph2D = dynamic(
  () => import("react-force-graph-2d").then((mod) => mod.default),
  { 
    ssr: false,
    loading: () => (
      <div className="h-full w-full flex items-center justify-center bg-zinc-950/20 rounded-2xl animate-pulse text-zinc-500 text-[10px] font-black uppercase tracking-widest">
        Initializing Canvas...
      </div>
    )
  }
);

interface FraudRingGraphProps {
  userId?: string;
}

export const FraudRingGraph: React.FC<FraudRingGraphProps> = ({ userId }) => {
  const { data, loading, error } = useFraudGraph(userId);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });

  // Handle auto-resize based on parent container using ResizeObserver
  useEffect(() => {
    if (!containerRef.current) return;

    const resizeObserver = new ResizeObserver((entries) => {
      for (let entry of entries) {
        if (entry.target === containerRef.current) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0) {
            setDimensions({ width, height });
          }
        }
      }
    });

    resizeObserver.observe(containerRef.current);
    
    // Initial dimensions check
    if (containerRef.current.offsetWidth > 0) {
      setDimensions({
        width: containerRef.current.offsetWidth,
        height: containerRef.current.offsetHeight || 600
      });
    }

    return () => resizeObserver.disconnect();
  }, []);

  const fgRef = useRef<any>(null);

  // Center graph when data changes or dimensions change
  useEffect(() => {
    if (fgRef.current && data && data.nodes.length > 0) {
       // Small delay to ensure engine has started
       const timeout = setTimeout(() => {
         fgRef.current.zoomToFit(400, 100);
       }, 300);
       return () => clearTimeout(timeout);
    }
  }, [data, dimensions]);

  const getNodeColor = (node: any) => {
    switch (node.group?.toUpperCase()) {
      case "USER": return "#5B4BFF"; // VIGILANT Purple
      case "IP": return "#22D3EE";   // Cyan
      case "DEVICE": return "#F4A261"; // Orange
      case "TRANSACTION": return "#FF4B4B"; // Red for Transactions
      default: return "#94a3b8";
    }
  };

  return (
    <Card className="bg-zinc-950/40 border-zinc-800/60 backdrop-blur-xl rounded-[2rem] overflow-hidden shadow-2xl w-full flex flex-col min-h-[600px] max-w-full">
      <CardHeader className="border-b border-zinc-800/50 bg-zinc-900/20 px-8 py-6 shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-3 text-xl font-black uppercase tracking-tighter italic">
            <Share2 className="h-5 w-5 text-[#22D3EE]" />
            Fraud Ring <span className="text-[#22D3EE]">Network</span>
          </CardTitle>
          <div className="flex items-center gap-3">
             <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-zinc-500 bg-zinc-900/50 px-3 py-1 rounded-full border border-zinc-800/50">
               <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
               Live Link Analysis
             </span>
             <button className="p-2 hover:bg-zinc-800 rounded-lg transition-colors text-zinc-500 hover:text-white">
                <Maximize2 size={16} />
             </button>
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="flex-grow p-0 relative overflow-hidden w-full h-full" ref={containerRef}>
        {loading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-zinc-950/40 backdrop-blur-sm">
            <div className="w-8 h-8 border-4 border-[#22D3EE] border-t-transparent animate-spin rounded-full" />
            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Mapping Entity Connections...</span>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-zinc-950/60">
            <AlertCircle className="h-10 w-10 text-rose-500" />
            <div className="text-center">
              <p className="text-[10px] font-black uppercase tracking-widest text-white mb-2">Service Offline</p>
              <p className="text-xs text-zinc-500 max-w-xs">{error}</p>
            </div>
            <button className="mt-4 px-6 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-zinc-800 transition-colors">
              Retry Protocol
            </button>
          </div>
        )}

        {!loading && !error && (!data || data.nodes.length === 0) && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-zinc-950/20">
             <Share2 className="h-10 w-10 text-zinc-800" />
             <p className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500">No Connected Entities Found</p>
          </div>
        )}

        {!loading && !error && data && data.nodes.length > 0 && (
          <ForceGraph2D
            ref={fgRef}
            graphData={data}
            width={dimensions.width}
            height={dimensions.height}
            backgroundColor="rgba(0,0,0,0)"
            nodeLabel="label"
            nodeColor={getNodeColor}
            nodeRelSize={7}
            linkColor={() => "rgba(34, 211, 238, 0.2)"}
            linkWidth={1.5}
            linkDirectionalParticles={4}
            linkDirectionalParticleSpeed={0.005}
            d3AlphaDecay={0.02}
            d3VelocityDecay={0.3}
            onEngineStop={() => {
              if (fgRef.current) {
                fgRef.current.zoomToFit(400, 100);
              }
            }}
            nodeCanvasObject={(node: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
              const label = node.label;
              const fontSize = 12 / globalScale;
              ctx.font = `${fontSize}px Inter`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              
              // Draw node circle
              ctx.beginPath();
              ctx.arc(node.x, node.y, 4, 0, 2 * Math.PI, false);
              ctx.fillStyle = getNodeColor(node);
              ctx.fill();
              
              // Draw text label below
              if (globalScale > 1.5) {
                ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
                ctx.fillText(label, node.x, node.y + 8);
              }
            }}
          />
        )}

        {/* Legend */}
        <div className="absolute bottom-6 left-8 flex flex-col gap-3 p-4 bg-zinc-900/60 border border-zinc-800/50 backdrop-blur-md rounded-2xl">
           <div className="flex items-center gap-3">
              <div className="h-2 w-2 rounded-full bg-[#5B4BFF]" />
              <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400">User Identity</span>
           </div>
           <div className="flex items-center gap-3">
              <div className="h-2 w-2 rounded-full bg-[#22D3EE]" />
              <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Network IP</span>
           </div>
           <div className="flex items-center gap-3">
              <div className="h-2 w-2 rounded-full bg-[#F4A261]" />
              <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400">Device Hash</span>
           </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default FraudRingGraph;
