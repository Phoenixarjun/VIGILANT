'use client';

import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ShieldAlert, Shield, CheckCircle, Tag, Database, Ban } from 'lucide-react';
import { Rule } from '../actions/rules.actions';

interface RulesTableProps {
  rules: Rule[];
  onEdit: (rule: Rule) => void;
}

export function RulesTable({ rules, onEdit }: RulesTableProps) {
  // If a rule's action is 3, badge it as "BLOCK". If 2, badge it as "REVIEW". If 1, badge it as "CHALLENGE".
  const getActionBadge = (action: number) => {
    switch (action) {
      case 3:
        return (
          <Badge className="bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 shadow-none border border-rose-500/20 px-2.5 py-1 flex items-center w-fit font-bold tracking-wider">
            <Ban className="w-3.5 h-3.5 mr-1.5" /> BLOCK
          </Badge>
        );
      case 2:
        return (
          <Badge className="bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 shadow-none border border-indigo-500/20 px-2.5 py-1 flex items-center w-fit font-bold tracking-wider">
            <Shield className="w-3.5 h-3.5 mr-1.5" /> REVIEW
          </Badge>
        );
      case 1:
        return (
          <Badge className="bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 shadow-none border border-amber-500/20 px-2.5 py-1 flex items-center w-fit font-bold tracking-wider">
            <ShieldAlert className="w-3.5 h-3.5 mr-1.5" /> CHALLENGE
          </Badge>
        );
      default:
        return (
          <Badge className="bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 shadow-none border border-emerald-500/20 px-2.5 py-1 flex items-center w-fit font-bold tracking-wider">
            <CheckCircle className="w-3.5 h-3.5 mr-1.5" /> ALLOW
          </Badge>
        );
    }
  };

  return (
    <Card className="bg-[var(--bg-card)] border border-[var(--border)] shadow-2xl rounded-2xl overflow-hidden p-0">
      <div className="p-6 border-b border-[var(--border)] flex items-center justify-between bg-[var(--bg-surface)]/50">
        <div className="flex items-center space-x-3">
          <div className="p-2 rounded-lg bg-[var(--color-brand-accent)]/10 text-[var(--color-brand-accent)]">
            <Database size={20} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-[var(--text-primary)] font-inter">Active Rule Manifest</h3>
            <p className="text-sm text-[var(--text-secondary)]">Direct synchronization with Postgres rules_db</p>
          </div>
        </div>
        <Badge variant="outline" className="rounded-full px-3 py-0.5 border-[var(--color-brand-accent)]/30 text-[var(--color-brand-accent)]">
          {rules.length} Rules Defined
        </Badge>
      </div>
      
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-[var(--bg-surface)]/30 border-b border-[var(--border)]">
            <tr>
              <th className="text-[var(--text-secondary)] font-mono text-[11px] uppercase tracking-wider px-6 py-4 font-semibold">ID</th>
              <th className="text-[var(--text-secondary)] font-inter text-[11px] uppercase tracking-wider px-6 py-4 font-semibold">Tenant</th>
              <th className="text-[var(--text-secondary)] font-inter text-[11px] uppercase tracking-wider px-6 py-4 font-semibold">Name</th>
              <th className="text-[var(--text-secondary)] font-inter text-[11px] uppercase tracking-wider px-6 py-4 font-semibold">Category</th>
              <th className="text-[var(--text-secondary)] font-inter text-[11px] uppercase tracking-wider px-6 py-4 text-center font-semibold">Score Mod</th>
              <th className="text-[var(--text-secondary)] font-inter text-[11px] uppercase tracking-wider px-6 py-4 font-semibold">Action</th>
              <th className="text-[var(--text-secondary)] font-inter text-[11px] uppercase tracking-wider px-6 py-4 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {rules.map((rule: Rule) => (
              <tr 
                key={rule.id} 
                onClick={() => onEdit(rule)}
                className="transition-colors hover:bg-[var(--bg-hover)]/30 group cursor-pointer"
              >
                <td className="px-6 py-4">
                  <span className="font-mono text-xs text-[var(--color-brand-highlight)] bg-[var(--color-brand-highlight)]/5 px-2 py-1 rounded inline-block">
                    {rule.id}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center space-x-2">
                    <Tag className="w-4 h-4 text-slate-400" />
                    <span className="text-[var(--text-secondary)] font-medium capitalize">{rule.tenant_id}</span>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex flex-col">
                    <span className="font-semibold text-[var(--text-primary)] font-inter group-hover:text-[var(--color-brand-accent)] transition-colors">
                      {rule.name}
                    </span>
                    <span className="text-xs text-[var(--text-tertiary)] max-w-xs truncate">
                      {rule.description || 'No metadata provided'}
                    </span>
                  </div>
                </td>
                <td className="px-6 py-4 text-[var(--text-secondary)] font-medium">
                  {rule.category}
                </td>
                <td className="px-6 py-4 text-center">
                  <span className={`font-bold inline-block min-w-[40px] text-center px-2.5 py-1 rounded-md text-xs ${rule.score_modifier > 50 ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20' : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'}`}>
                    +{rule.score_modifier}
                  </span>
                </td>
                <td className="px-6 py-4">
                  {getActionBadge(rule.action)}
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center space-x-2">
                    <div className={`h-2.5 w-2.5 rounded-full ${rule.is_active !== false ? 'bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.6)]' : 'bg-slate-500'}`} />
                    <span className={`text-xs font-bold tracking-wide ${rule.is_active !== false ? 'text-emerald-400' : 'text-slate-500'}`}>
                      {rule.is_active !== false ? 'ENABLED' : 'DISABLED'}
                    </span>
                  </div>
                </td>
              </tr>
            ))}
            {rules.length === 0 && (
              <tr>
                <td colSpan={7} className="px-6 py-8 text-center text-[var(--text-secondary)]">
                  No active rules found in the database.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
