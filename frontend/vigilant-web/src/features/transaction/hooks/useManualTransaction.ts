"use client";

import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import type {
  FormValues,
  RiskResponse,
  TabMode,
  PresetType,
  TenantId,
} from "../types";
import { transactionService } from "../api/transaction.service";
import {
  SAFE_PRESET,
  FRAUD_PRESET,
  applyPresetToCCValues,
  applyPresetToIEEEValues,
} from "../constants/presets";
import allFields from "../constants/features.json";

export function useManualTransaction() {
  const [selectedTenant, setSelectedTenant] = useState<TenantId>("vigilant_ecommerce");
  const [activeTab, setActiveTab] = useState<TabMode>("form");
  const [formValues, setFormValues] = useState<FormValues>({});
  const [jsonBuffer, setJsonBuffer] = useState<string>("{}");
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [result, setResult] = useState<RiskResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFormUpdate = useRef(false);
  const lastEmittedJson = useRef<string>("{}");

  const currentFields = useMemo(
    () => allFields.filter((f) => f.tenants.includes(selectedTenant) && !f.hidden),
    [selectedTenant],
  );

  useEffect(() => {
    const next = JSON.stringify(
      Object.fromEntries(
        Object.entries(formValues).filter(([k]) =>
          allFields.some((f) => f.name === k && f.tenants.includes(selectedTenant)),
        ),
      ),
      null,
      2,
    );
    if (lastEmittedJson.current !== next) {
      lastEmittedJson.current = next;
      isFormUpdate.current = true;
      setJsonBuffer(next);
    }
  }, [formValues, selectedTenant]);

  const setFormValue = useCallback((name: string, value: string) => {
    setFormValues((prev) => ({ ...prev, [name]: value }));
  }, []);

  const handleJsonChange = useCallback((next: string) => {
    setJsonBuffer(next);
    if (isFormUpdate.current) {
      isFormUpdate.current = false;
      setJsonError(null);
      return;
    }
    try {
      const parsed = JSON.parse(next);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        setJsonError("Root value must be a JSON object");
        return;
      }
      const flat: FormValues = {};
      for (const [key, val] of Object.entries(parsed)) {
        flat[key] = String(val ?? "");
      }
      setJsonError(null);
      setFormValues(flat);
    } catch (e) {
      setJsonError(e instanceof SyntaxError ? e.message : "Invalid JSON");
    }
  }, []);

  const loadPreset = useCallback(
    (preset: PresetType) => {
      if (!preset) return;
      const base = preset === "safe" ? { ...SAFE_PRESET } : { ...FRAUD_PRESET };
      const prefix = preset === "safe" ? "safe" : "fraud";
      applyPresetToCCValues(base, prefix);
      applyPresetToIEEEValues(base, prefix);
      const filtered: FormValues = {};
      for (const f of allFields) {
        if (f.tenants.includes(selectedTenant) && base[f.name] !== undefined) {
          filtered[f.name] = base[f.name];
        }
      }
      setFormValues(filtered);
      setResult(null);
      setError(null);
    },
    [selectedTenant],
  );

  const normFloat64 = useCallback(() => {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }, []);

  const fillMLFeatures = useCallback(
    (payload: Record<string, string>): Record<string, string> => {
      const filled = { ...payload };

      if (selectedTenant === "ieee") {
        for (let i = 1; i <= 339; i++) {
          const key = "V" + i;
          if (!(key in filled)) {
            filled[key] = String(normFloat64() * 2.0);
          }
        }
      }

      if (selectedTenant === "cc") {
        const ccVFeatures = [
          "V1","V2","V3","V4","V5","V6","V7","V8","V9","V10",
          "V11","V12","V13","V14","V15","V16","V17","V18","V19","V20",
          "V21","V22","V23","V24","V25","V26","V27","V28",
        ];
        for (const key of ccVFeatures) {
          if (!(key in filled)) {
            filled[key] = String(normFloat64());
          }
        }
      }

      return filled;
    },
    [selectedTenant, normFloat64],
  );

  const submitTransaction = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      const payload: Record<string, string> = {};
      for (const f of currentFields) {
        const val = formValues[f.name];
        if (val !== undefined && val !== "") {
          payload[f.name] = val;
        }
      }

      const fullPayload = fillMLFeatures(payload);

      const response = await transactionService.submitTransaction(
        selectedTenant,
        fullPayload,
      );
      setResult(response);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Transaction submission failed";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [currentFields, formValues, selectedTenant, fillMLFeatures]);

  const isValidJson = useMemo(() => {
    if (jsonError) return false;
    try {
      const parsed = JSON.parse(jsonBuffer);
      return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed);
    } catch {
      return false;
    }
  }, [jsonBuffer, jsonError]);

  const clearResult = useCallback(() => {
    setResult(null);
    setError(null);
  }, []);

  return {
    selectedTenant,
    setSelectedTenant: (t: string) => {
      setSelectedTenant(t as TenantId);
      setResult(null);
      setError(null);
    },
    activeTab,
    setActiveTab,
    formValues,
    setFormValue,
    jsonBuffer,
    jsonError,
    handleJsonChange,
    loadPreset,
    submitTransaction,
    result,
    isLoading,
    error,
    isValidJson,
    clearResult,
    currentFields,
  };
}
