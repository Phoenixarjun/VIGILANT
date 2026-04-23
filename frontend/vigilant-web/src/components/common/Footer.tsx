"use client";

export default function Footer() {
  return (
    <footer className="w-full border-t border-[var(--border)] bg-[var(--bg-main)] py-8 px-8">
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 max-w-[1600px] mx-auto">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 bg-[var(--color-brand-accent)] rounded flex items-center justify-center text-[10px] font-bold text-white tracking-tighter">V</div>
          <span className="text-xs font-bold uppercase tracking-widest text-[var(--text-secondary)]">VIGILANT System</span>
        </div>
        
        <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[var(--text-tertiary)]">
          © 2026 VIGILANT. FAANG-Grade Fraud Intelligence.
        </p>
        
        <div className="flex items-center gap-6">
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-tertiary)] hover:text-[var(--color-brand-accent)] cursor-pointer transition-colors">Documentation</span>
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--text-tertiary)] hover:text-[var(--color-brand-accent)] cursor-pointer transition-colors">API Status</span>
        </div>
      </div>
    </footer>
  );
}
