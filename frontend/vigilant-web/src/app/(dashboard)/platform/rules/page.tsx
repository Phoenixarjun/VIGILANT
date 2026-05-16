import React from 'react';
import { fetchActiveRules } from '@/features/platform/actions/rules.actions';
import { RulesControlPlane } from '@/features/platform/components/RulesControlPlane';

export default async function RulesEnginePage() {
  const rules = await fetchActiveRules();

  return <RulesControlPlane initialRules={rules} />;
}
