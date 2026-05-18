import React from 'react';
import { Card, Text, Metric, Flex, Badge, Icon } from '@tremor/react';
import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  title: string;
  metric: string | number;
  icon: LucideIcon;
  subtext?: string;
  status?: 'success' | 'warning' | 'error' | 'neutral';
  trend?: string;
}

const statusColors = {
  success: 'emerald',
  warning: 'amber',
  error: 'rose',
  neutral: 'indigo',
} as const;

export function MetricCard({ 
  title, 
  metric, 
  icon, 
  subtext, 
  status = 'neutral',
  trend 
}: MetricCardProps) {
  return (
    <Card className="max-w-xs mx-auto border-none shadow-2xl bg-[var(--bg-card)] ring-1 ring-[var(--border)] rounded-2xl transition-all duration-300 hover:translate-y-[-4px] hover:ring-[var(--color-brand-accent)]/40 h-full flex flex-col justify-between p-5">
      <div>
        <Flex alignItems="start">
          <div className="flex items-center space-x-3">
            <div className={`p-2.5 rounded-xl bg-opacity-10 bg-${statusColors[status]}-500 border border-${statusColors[status]}-500/20`}>
              <Icon 
                icon={icon} 
                variant="simple" 
                size="sm" 
                color={statusColors[status]}
              />
            </div>
            <Text className="text-[var(--text-secondary)] font-semibold font-inter tracking-tight text-sm uppercase">{title}</Text>
          </div>
          {trend && (
            <Badge color={statusColors[status]} className="rounded-full px-2 py-0">
              {trend}
            </Badge>
          )}
        </Flex>
        
        <div className="mt-6">
          <Metric className="text-[var(--text-primary)] font-bold tracking-tight font-inter text-3xl">{metric}</Metric>
          {subtext && (
            <div className="mt-1 flex items-center space-x-1">
              <div className={`h-1 w-1 rounded-full bg-${statusColors[status]}-500`} />
              <Text className="text-[var(--text-tertiary)] text-[10px] font-mono tracking-widest uppercase">{subtext}</Text>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
