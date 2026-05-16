'use client';

import React, { useState } from 'react';
import { useForm, SubmitHandler, Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogFooter,
  DialogDescription 
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Rule, createRule, updateRule, deleteRule } from '../actions/rules.actions';
import { toast } from 'sonner';
import { AlertCircle, Trash2, X } from 'lucide-react';

const ruleSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  tenant_id: z.string().min(1, 'Tenant is required'),
  category: z.string().min(1, 'Category is required'),
  action: z.coerce.number().min(0).max(3),
  score_modifier: z.coerce.number(),
  condition_json: z.string().refine((val) => {
    try {
      JSON.parse(val);
      return true;
    } catch (e) {
      return false;
    }
  }, 'Invalid JSON format'),
  description: z.string().optional(),
  is_active: z.boolean().default(true),
});

type RuleFormData = z.infer<typeof ruleSchema>;

interface RuleEditorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rule?: Rule | null;
}

export function RuleEditorModal({ open, onOpenChange, rule }: RuleEditorModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isEditing = !!rule;

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<RuleFormData>({
    resolver: zodResolver(ruleSchema) as Resolver<RuleFormData>,
    defaultValues: {
      name: '',
      tenant_id: 'global',
      category: 'velocity',
      action: 0,
      score_modifier: 0,
      condition_json: '{}',
      description: '',
      is_active: true,
    },
  });

  React.useEffect(() => {
    if (open) {
      if (rule) {
        reset({
          name: rule.name,
          tenant_id: rule.tenant_id,
          category: rule.category,
          action: rule.action,
          score_modifier: rule.score_modifier,
          condition_json: rule.condition_json,
          description: rule.description || '',
          is_active: rule.is_active,
        });
      } else {
        reset({
          name: '',
          tenant_id: 'global',
          category: 'velocity',
          action: 0,
          score_modifier: 0,
          condition_json: '{}',
          description: '',
          is_active: true,
        });
      }
    }
  }, [open, rule, reset]);

  const onSubmit: SubmitHandler<RuleFormData> = async (data) => {
    setIsSubmitting(true);
    try {
      let success = false;
      if (isEditing && rule) {
        success = await updateRule(rule.id, data as Partial<Rule>);
      } else {
        success = await createRule(data as Partial<Rule>);
      }

      if (success) {
        toast.success(isEditing ? 'Rule updated' : 'Rule created');
        onOpenChange(false);
      } else {
        toast.error('Operation failed');
      }
    } catch (error) {
      toast.error('An error occurred');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!rule || !confirm('Are you sure you want to delete this rule?')) return;
    
    setIsSubmitting(true);
    try {
      const success = await deleteRule(rule.id);
      if (success) {
        toast.success('Rule deleted');
        onOpenChange(false);
      } else {
        toast.error('Delete failed');
      }
    } catch (error) {
      toast.error('An error occurred');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-[var(--bg-surface)] border-[var(--border)]">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div>
              <DialogTitle>
                {isEditing ? 'Edit Rule' : 'Create New Rule'}
              </DialogTitle>
              <DialogDescription>
                Configure the logic and action for this rules engine manifest.
              </DialogDescription>
            </div>
            <button 
              type="button"
              onClick={() => onOpenChange(false)}
              className="p-2 hover:bg-[var(--bg-hover)] rounded-lg transition-colors"
            >
              <X className="h-5 w-5 text-[var(--text-tertiary)]" />
            </button>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name" className="text-xs font-bold uppercase text-[var(--text-tertiary)]">Rule Name</Label>
              <Input id="name" {...register('name')} placeholder="e.g. High Value Transaction" className="bg-[var(--bg-card)]" />
              {errors.name && <p className="text-xs text-rose-500">{errors.name.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="tenant_id" className="text-xs font-bold uppercase text-[var(--text-tertiary)]">Tenant</Label>
              <select 
                id="tenant_id" 
                {...register('tenant_id')}
                className="flex h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-accent)]"
              >
                <option value="global">Global</option>
                <option value="cc">CC (Credit Cards)</option>
                <option value="ieee">IEEE</option>
                <option value="vigilant_ecommerce">Vigilant E-commerce</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="category" className="text-xs font-bold uppercase text-[var(--text-tertiary)]">Category</Label>
              <Input id="category" {...register('category')} placeholder="e.g. velocity, risk" className="bg-[var(--bg-card)]" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="action" className="text-xs font-bold uppercase text-[var(--text-tertiary)]">Action</Label>
              <select 
                id="action" 
                {...register('action')}
                className="flex h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-accent)]"
              >
                <option value={0}>ALLOW (0)</option>
                <option value={1}>CHALLENGE (1)</option>
                <option value={2}>REVIEW (2)</option>
                <option value={3}>BLOCK (3)</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="score_modifier" className="text-xs font-bold uppercase text-[var(--text-tertiary)]">Score Modifier</Label>
              <Input id="score_modifier" type="number" {...register('score_modifier')} className="bg-[var(--bg-card)]" />
            </div>

            <div className="space-y-2 flex items-center pt-8">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input type="checkbox" {...register('is_active')} className="rounded border-[var(--border)] bg-[var(--bg-card)] text-[var(--color-brand-accent)] w-4 h-4" />
                <span className="text-sm font-medium text-[var(--text-primary)]">Active Rule</span>
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="condition_json" className="text-xs font-bold uppercase text-[var(--text-tertiary)]">Condition JSON</Label>
            <textarea 
              id="condition_json" 
              {...register('condition_json')}
              className="flex min-h-[120px] w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2 text-sm font-mono text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-accent)]"
              placeholder='{"field":"amount","operator":"gt","value":10000}'
            />
            {errors.condition_json && (
              <div className="flex items-center gap-1 text-xs text-rose-500">
                <AlertCircle className="h-3 w-3" />
                <span>{errors.condition_json.message}</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="description" className="text-xs font-bold uppercase text-[var(--text-tertiary)]">Description</Label>
            <Input id="description" {...register('description')} placeholder="Optional description of the rule impact" className="bg-[var(--bg-card)]" />
          </div>

          <DialogFooter>
            <div className="flex w-full items-center justify-between border-t border-[var(--border)] pt-6">
              {isEditing && (
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={handleDelete}
                  disabled={isSubmitting}
                  className="text-rose-500 border-rose-500/20 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-4 w-4 mr-2" /> Delete
                </Button>
              )}
              <div className="flex items-center gap-2 ml-auto">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => onOpenChange(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button 
                  type="submit" 
                  disabled={isSubmitting}
                  className="bg-[var(--color-brand-accent)] hover:bg-[var(--color-brand-accent)]/90 text-white font-bold"
                >
                  {isSubmitting ? 'Saving...' : 'Save Rule'}
                </Button>
              </div>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
