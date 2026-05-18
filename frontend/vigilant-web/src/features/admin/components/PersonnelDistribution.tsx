interface DistributionProps {
  investigators: number;
  mles: number;
  ops: number;
  total: number;
}

export function PersonnelDistribution({ investigators, mles, ops, total }: DistributionProps) {
  const getPercentage = (count: number) => (total > 0 ? (count / total) * 100 : 0);

  return (
    <div className="p-8 bg-[var(--bg-surface)] border border-[var(--border)] rounded-[2.5rem] shadow-sm flex flex-col h-full">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h3 className="text-xl font-bold text-[var(--text-primary)]">Personnel Distribution</h3>
          <p className="text-[var(--text-secondary)] text-sm">Deployment by specialized role</p>
        </div>
      </div>

      <div className="space-y-6 flex-grow flex flex-col justify-center">
        {/* Investigators */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="font-semibold text-blue-500">Fraud Investigators</span>
            <span className="text-[var(--text-secondary)]">{investigators}</span>
          </div>
          <div className="h-2 w-full bg-zinc-900 rounded-full overflow-hidden">
            <div 
              className="h-full bg-blue-500 rounded-full transition-all duration-1000"
              style={{ width: `${getPercentage(investigators)}%` }}
            />
          </div>
        </div>

        {/* MLEs */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="font-semibold text-purple-500">ML Engineers</span>
            <span className="text-[var(--text-secondary)]">{mles}</span>
          </div>
          <div className="h-2 w-full bg-zinc-900 rounded-full overflow-hidden">
            <div 
              className="h-full bg-purple-500 rounded-full transition-all duration-1000"
              style={{ width: `${getPercentage(mles)}%` }}
            />
          </div>
        </div>

        {/* Ops */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="font-semibold text-amber-500">Platform Ops</span>
            <span className="text-[var(--text-secondary)]">{ops}</span>
          </div>
          <div className="h-2 w-full bg-zinc-900 rounded-full overflow-hidden">
            <div 
              className="h-full bg-amber-500 rounded-full transition-all duration-1000"
              style={{ width: `${getPercentage(ops)}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-8 pt-6 border-t border-[var(--border)] flex items-center justify-between text-xs font-medium text-[var(--text-tertiary)]">
        <span>Verified System Access</span>
        <span>{total} Active Profiles</span>
      </div>
    </div>
  );
}
