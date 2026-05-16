import { Users, Zap, Terminal, ExternalLink, Activity } from "lucide-react";
import Link from "next/link";

interface QuickLaunchProps {
  isChaosRunning: boolean;
}

export function QuickLaunchPanel({ isChaosRunning }: QuickLaunchProps) {
  return (
    <div className="p-8 bg-zinc-950 border border-zinc-900 rounded-[2.5rem] shadow-2xl flex flex-col h-full relative overflow-hidden">
      <div className="absolute top-0 right-0 w-64 h-64 bg-violet-600/5 blur-[100px] -mr-32 -mt-32 pointer-events-none" />
      
      <div className="relative z-10 mb-8">
        <h3 className="text-xl font-bold text-white">Quick Launch</h3>
        <p className="text-zinc-500 text-sm">Direct portal access for administrators</p>
      </div>

      <div className="space-y-4 relative z-10 flex-grow">
        <Link 
          href="/admin/users"
          className="group flex items-center justify-between p-5 bg-zinc-900/50 border border-zinc-800 rounded-2xl hover:border-zinc-700 hover:bg-zinc-900 transition-all"
        >
          <div className="flex items-center gap-4">
            <div className="p-2 bg-blue-500/10 rounded-lg">
              <Users className="w-5 h-5 text-blue-500" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">User Management</p>
              <p className="text-xs text-zinc-500">IAM & Access Control</p>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-zinc-600 group-hover:text-zinc-400 transition-colors" />
        </Link>

        <Link 
          href="/admin/simulator"
          className={`group flex items-center justify-between p-5 border rounded-2xl transition-all ${
            isChaosRunning 
            ? "bg-rose-500/10 border-rose-500/50 hover:bg-rose-500/20" 
            : "bg-violet-500/10 border-violet-500/30 hover:border-violet-500/60 hover:bg-violet-500/20"
          }`}
        >
          <div className="flex items-center gap-4">
            <div className={`p-2 rounded-lg ${isChaosRunning ? "bg-rose-500/20" : "bg-violet-500/20"}`}>
              {isChaosRunning ? (
                <Zap className="w-5 h-5 text-rose-500 animate-pulse" />
              ) : (
                <Terminal className="w-5 h-5 text-violet-500" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold text-white">Chaos Simulator</p>
                {isChaosRunning && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-[8px] font-black uppercase text-white animate-pulse">
                    Live
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500">Synthetic Traffic Generation</p>
            </div>
          </div>
          <Terminal className={`w-4 h-4 transition-colors ${isChaosRunning ? "text-rose-600 group-hover:text-rose-400" : "text-violet-600 group-hover:text-violet-400"}`} />
        </Link>
      </div>

      <div className="mt-8 relative z-10 flex items-center gap-3 p-4 bg-zinc-900/30 rounded-xl border border-zinc-800/50">
        <Activity className="w-4 h-4 text-zinc-600" />
        <p className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">
          {isChaosRunning ? "Warning: Active Simulation Detected" : "System Status: Standby"}
        </p>
      </div>
    </div>
  );
}
