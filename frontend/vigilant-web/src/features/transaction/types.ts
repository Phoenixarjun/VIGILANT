export type TenantId = "cc" | "ieee" | "vigilant_ecommerce";

export type FieldType = "text" | "number" | "select" | "boolean";

export interface FieldOption {
  label: string;
  value: string;
}

export interface FieldValidation {
  min?: number;
  max?: number;
  pattern?: string;
  required?: boolean;
}

export interface TransactionField {
  name: string;
  label: string;
  type: FieldType;
  category: string;
  tenants: TenantId[];
  required?: boolean;
  placeholder?: string;
  options?: FieldOption[];
  validation?: FieldValidation;
  defaultValue?: string;
  hidden?: boolean;
}

export type Decision = "ALLOW" | "CHALLENGE" | "REVIEW" | "BLOCK";

export interface RuleTrigger {
  rule_id: string;
  rule_name: string;
  severity: string;
  reason: string;
}

export interface OrchestratorError {
  code: string;
  message: string;
}

export interface RiskResponse {
  transaction_id: string;
  decision: Decision;
  risk_score: number;
  triggered_rules?: RuleTrigger[];
  evaluated_at: string;
  errors?: OrchestratorError[];
}

export type FormValues = Record<string, string>;
export type TabMode = "form" | "json";
export type PresetType = "safe" | "fraud" | null;
