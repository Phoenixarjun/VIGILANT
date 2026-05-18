'use client';

import React, { useState } from 'react';
import { Sliders, Plus } from 'lucide-react';
import { RulesTable } from './RulesTable';
import { HotReloadButton } from './HotReloadButton';
import { RuleEditorModal } from './RuleEditorModal';
import { Rule } from '../actions/rules.actions';
import { Button } from '@/components/ui/button';

interface RulesControlPlaneProps {
  initialRules: Rule[];
}

export function RulesControlPlane({ initialRules }: RulesControlPlaneProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedRule, setSelectedRule] = useState<Rule | null>(null);

  const handleEdit = (rule: Rule) => {
    setSelectedRule(rule);
    setIsModalOpen(true);
  };

  const handleAdd = () => {
    setSelectedRule(null);
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex justify-between items-start">
        <div className="max-w-2xl">
          <div className="flex items-center space-x-3 mb-2">
            <div className="p-2.5 rounded-xl bg-[var(--color-brand-accent)] shadow-lg shadow-[var(--color-brand-accent)]/20">
              <Sliders className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-3xl font-bold text-[var(--text-primary)] font-inter tracking-tight">
              Rules Engine Control Plane
            </h1>
          </div>
          <p className="text-[var(--text-secondary)] font-inter text-lg leading-relaxed">
            Manage granular risk scoring logic and additive thresholds. Deploy changes across the global cluster with zero-downtime hot-reloading.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button 
            onClick={handleAdd}
            className="bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] font-bold px-6 py-3 rounded-xl shadow-xl transition-all hover:scale-[1.02]"
          >
            <Plus className="mr-2 h-4 w-4" /> Add New Rule
          </Button>
          <HotReloadButton />
        </div>
      </div>

      <RulesTable rules={initialRules} onEdit={handleEdit} />

      <RuleEditorModal 
        open={isModalOpen} 
        onOpenChange={setIsModalOpen} 
        rule={selectedRule} 
      />
    </div>
  );
}
