import { Footer } from "@/components/common/Footer";
import { Navbar } from "@/components/common/Navbar";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />
      
      <div className="relative flex-1 flex bg-[var(--bg-main)]">
        {/* Left Panel - Brand / Story */}
        <div className="relative flex-1 hidden lg:flex flex-col justify-center bg-gradient-to-br from-[#0b1f3a] to-[#5b4bff] dark:from-[#0b1f3a] dark:to-[#171350] overflow-hidden">
          {/* Animated Background Geometric Effects & Data Particles (CSS driven) */}
          <div className="absolute inset-0 opacity-20 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGNpcmNsZSBjeD0iMiIgY3k9IjIiIHI9IjEiIGZpbGw9IiNmZmZiIi8+PC9zdmc+')] [mask-image:linear-gradient(to_bottom,white,transparent)]"></div>
          <div className="absolute top-0 left-0 w-full h-full">
            <div className="absolute top-1/4 left-10 w-[2px] h-32 bg-[var(--color-brand-highlight)]/50 blur-[1px] animate-pulse"></div>
            <div className="absolute bottom-1/3 left-1/4 w-[2px] h-24 bg-[var(--color-brand-highlight)]/40 blur-[1px] animate-pulse animation-delay-500"></div>
            <div className="absolute top-1/2 right-1/4 w-[2px] h-40 bg-[var(--color-brand-highlight)]/30 blur-[1px] animate-pulse animation-delay-1000"></div>
          </div>
          
          <div className="relative z-10 px-12 xl:px-24">
            <div className="mb-10 w-24 h-24 rounded-2xl bg-white/5 backdrop-blur-sm border border-white/10 flex items-center justify-center">
              <svg viewBox="0 0 24 24" fill="none" className="w-12 h-12 text-[#22d3ee]">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M12 8v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <circle cx="12" cy="16" r="1.5" fill="currentColor"/>
              </svg>
            </div>
            
            <h1 className="text-4xl xl:text-5xl font-semibold text-white tracking-tight mb-8">
              Stay ahead of the <span className="text-[#22d3ee]">fraud curve.</span>
            </h1>
            
            <ul className="space-y-6 text-slate-300">
              <li className="flex items-center gap-3">
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-[#22d3ee]/20 flex items-center justify-center">
                  <div className="w-2 h-2 rounded-full bg-[#22d3ee]"></div>
                </div>
                <span className="text-lg font-medium">Enterprise-grade Fault Tolerance.</span>
              </li>
              <li className="flex items-center gap-3">
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-[#22d3ee]/20 flex items-center justify-center">
                  <div className="w-2 h-2 rounded-full bg-[#22d3ee]"></div>
                </div>
                <span className="text-lg font-medium">Hybrid Saga-Driven Decisioning.</span>
              </li>
              <li className="flex items-center gap-3">
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-[#22d3ee]/20 flex items-center justify-center">
                  <div className="w-2 h-2 rounded-full bg-[#22d3ee]"></div>
                </div>
                <span className="text-lg font-medium">Zero Training-Serving Skew.</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Right Panel - Form Container */}
        <div className="relative flex-1 flex flex-col items-center">
          {/* Subtle dot texture background for right panel */}
          <div className="absolute inset-0 opacity-40 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGNpcmNsZSBjeD0iMiIgY3k9IjIiIHI9IjEiIGZpbGw9IiM2NDc0OGIiLz48L3N2Zz4=')] [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_70%)] pointer-events-none"></div>
          
          <div className="relative z-10 w-full max-w-md py-12 px-4 flex-1 flex flex-col justify-center">
            {children}
          </div>
        </div>
      </div>
      
      <Footer />
    </div>
  );
}
