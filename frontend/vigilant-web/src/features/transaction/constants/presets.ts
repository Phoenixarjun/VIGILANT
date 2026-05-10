import type { FormValues } from "../types";

export const SAFE_PRESET: FormValues = {
  transaction_id: "txn-safe-" + Date.now(),
  user_id: "user_safe_7843",
  device_id: "device-0012",
  ip_address: "192.168.1.45",
  timestamp_ms: String(Date.now()),
  amount: "42.50",
  currency: "USD",

  transaction_amount: "42.50",
  merchant_category_code: "5411",
  billing_country: "US",
  shipping_country: "US",
  shipping_address_match: "true",
  distance_from_home_km: "5.2",
  account_age_days: "853",
  failed_logins_24h: "0",
  is_guest_checkout: "false",
  is_new_account: "false",
  vpn_or_proxy_detected: "false",
  device_type: "desktop",
  browser_language: "en-US",
  session_time_ms: "245000",
  cart_item_count: "3",
  cart_total_items_value: "45.00",
  payment_method_type: "CREDIT_CARD",
  card_bin: "412345",
  email_domain: "gmail.com",
  _sim_scenario: "safe",

  Time: String(Math.floor(Date.now() / 1000)),
  Time_Sin: "0.234",
  Time_Cos: "0.972",
  Amount_Log1p: "3.77",
  Amount_Cents: "42.50",
  Is_Psychological_Price: "0",
  Proxy_Velocity_5m: "1.2",
  Mahalanobis_Distance: "0.8",
  AE_Reconstruction_Error: "0.12",
  iForest_Anomaly_Score: "-0.15",

  TransactionAmt: "42.50",
  ProductCD: "W",
  card4: "visa",
  card6: "credit",
  addr2: "35.0",
  dist1: "1.2",
  dist2: "0.8",
  P_emaildomain: "gmail.com",
};

export const CC_FRAUD_FEATURES: Record<string, string> = {
  Time: "406",
  V1: "-2.312227",
  V2: "1.951992",
  V3: "-1.609851",
  V4: "3.997906",
  V5: "-0.522188",
  V6: "-1.426545",
  V7: "-2.537387",
  V8: "1.391657",
  V9: "-2.770089",
  V10: "-2.772272",
  V11: "3.202033",
  V12: "-2.899907",
  V13: "-0.595222",
  V14: "-4.289254",
  V15: "0.389724",
  V16: "-1.140747",
  V17: "-2.830056",
  V18: "-0.016822",
  V19: "0.416956",
  V20: "0.126911",
  V21: "0.517232",
  V22: "-0.035049",
  V23: "-0.465211",
  V24: "0.320198",
  V25: "0.044519",
  V26: "0.17784",
  V27: "0.261145",
  V28: "-0.143276",
  Time_Sin: "0.0295",
  Time_Cos: "0.9995",
  Amount_Log1p: "4.61502",
  Amount_Cents: "9999",
  Is_Psychological_Price: "1",
  V14_x_V12: "12.43844",
  V14_x_V10: "11.89088",
  V12_x_V10: "8.03934",
  V14_sq_plus_V12_sq: "26.80713",
  V4_x_V14: "-17.14804",
  Proxy_Velocity_5m: "5",
  Mahalanobis_Distance: "18.5",
  AE_Reconstruction_Error: "12.4",
  iForest_Anomaly_Score: "0.65",
};

export const FRAUD_PRESET: FormValues = {
  ...CC_FRAUD_FEATURES,

  transaction_id: "txn-fraud-" + Date.now(),
  user_id: "user_fraud_0091",
  device_id: "device-target-001",
  ip_address: "185.220.101.34",
  timestamp_ms: String(Date.now()),
  amount: "15000.00",
  currency: "USD",

  transaction_amount: "15000.00",
  merchant_category_code: "5944",
  billing_country: "US",
  shipping_country: "RU",
  shipping_address_match: "false",
  distance_from_home_km: "8420.0",
  account_age_days: "0",
  failed_logins_24h: "8",
  is_guest_checkout: "true",
  is_new_account: "true",
  vpn_or_proxy_detected: "true",
  device_type: "mobile",
  browser_language: "ru-RU",
  session_time_ms: "2800",
  cart_item_count: "1",
  cart_total_items_value: "12750.00",
  payment_method_type: "GOOGLE_PAY",
  card_bin: "499999",
  email_domain: "protonmail.com",
  _sim_scenario: "fraud",

  TransactionAmt: "15000.00",
  ProductCD: "C",
  card4: "amex",
  card6: "credit",
  addr2: "99.0",
  dist1: "45.0",
  dist2: "32.0",
  P_emaildomain: "tempmail.org",
};

export function applyPresetToCCValues(
  values: FormValues,
  prefix: string,
): void {
  if (prefix === "fraud") {
    for (const [k, v] of Object.entries(CC_FRAUD_FEATURES)) {
      values[k] = v;
    }
  } else {
    const ccVals = [
      "V1","V2","V3","V4","V5","V6","V7","V8","V9","V10",
      "V11","V12","V13","V14","V15","V16","V17","V18","V19","V20",
      "V21","V22","V23","V24","V25","V26","V27","V28",
    ];
    for (const v of ccVals) {
      values[v] = String(Math.random() * 2 - 1);
    }
    values["V14_x_V12"] = String(Math.random() * 0.5);
    values["V14_x_V10"] = String(Math.random() * 0.5);
    values["V12_x_V10"] = String(Math.random() * 0.5);
    values["V14_sq_plus_V12_sq"] = String(Math.random() * 0.5);
    values["V4_x_V14"] = String(Math.random() * 0.5);
  }
}

export function applyPresetToIEEEValues(
  values: FormValues,
  prefix: string,
): void {
  const cVals = ["C1","C2","C3","C4","C5","C6","C7","C8","C9","C10","C11","C12","C13","C14"];
  const dVals = ["D1","D2","D3","D4","D5","D6","D7","D8","D9","D10","D11","D12","D13","D14","D15"];
  for (const c of cVals) values[c] = prefix === "safe" ? String(Math.random() * 2) : String(Math.random() * 50);
  for (const d of dVals) values[d] = prefix === "safe" ? String(Math.random() * 100) : String(Math.random() * 5);
  if (prefix === "safe") {
    values.M1 = "M0"; values.M2 = "M0"; values.M3 = "M0";
    values.M4 = "M0"; values.M5 = "M0"; values.M6 = "M0";
    values.M7 = "M0"; values.M8 = "M0"; values.M9 = "M0";
  } else {
    values.M1 = "M5"; values.M2 = "M7"; values.M3 = "M8";
    values.M4 = "M9"; values.M5 = "M6"; values.M6 = "M4";
    values.M7 = "M8"; values.M8 = "M9"; values.M9 = "M7";
  }
}
