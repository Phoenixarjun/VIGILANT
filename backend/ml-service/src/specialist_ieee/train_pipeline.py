"""
IEEE Fraud Detection — Champion Training Pipeline
Implements the full pipeline from research/06_model_pipeline_ieee.ipynb.

Stages:
  1. Ingestion      — Polars lazy join of train_transaction + train_identity
  2. Heuristics     — UIDs, velocity, C/D/V features, browser fingerprinting
  3. Chronological  — Strict 80/20 time split (no shuffle)
  4. Graph Topology — Bipartite Card<->Email PageRank / degree centrality
  5. Target Encoding— Leak-free K-Fold Micci-Barreca on high-cardinality cats
  6. Matrix Build   — Drop raw identifiers, cast categoricals
  7. Training       — Champion XGBoost (Trial 11 Optuna params)
  8. Evaluation     — PR-AUC on out-of-time validation set
  9. ONNX Export    — Feature contract + ONNX model for inference service
"""

import gc
import json
import numpy as np
import pandas as pd
import polars as pl
import xgboost as xgb
import onnxmltools
from onnxmltools.convert.common.data_types import FloatTensorType
from sklearn.metrics import average_precision_score

from .config import RAW_DIR, ARTIFACT_DIR, CHAMPION_PARAMS
from .features_heuristic import HeuristicEngineer
from .features_graph import GraphEngineer
from .features_target_encoder import TargetEncoder


# Raw string / identifier columns that must never enter the model matrix
# (matches notebook Cell 17 drop_cols list exactly)
_DROP_COLS = [
    "TransactionID", "isFraud", "TransactionDT",
    "Client_UID", "uid", "uid_coarse",
    "card1", "card2", "card3", "card5",
    "card1_card2", "card1_addr1",
    "addr1", "P_emaildomain", "R_emaildomain",
    "OS_Base", "Browser_Base",
    "id_30", "id_31", "DeviceInfo",
]


def run_pipeline():
    # ── 1. Ingestion ─────────────────────────────────────────────────────────
    print("Stage 1: Ingesting Data...")
    lf_tx = pl.scan_csv(RAW_DIR / "train_transaction.csv", infer_schema_length=10000)
    lf_id = pl.scan_csv(RAW_DIR / "train_identity.csv",    infer_schema_length=10000)

    df = lf_tx.join(lf_id, on="TransactionID", how="left").collect()

    # Downcast float64 → float32 to save RAM (notebook Cell 3)
    float_cols = df.select(pl.col(pl.Float64)).columns
    if float_cols:
        df = df.with_columns([pl.col(c).cast(pl.Float32) for c in float_cols])

    print(f"   Loaded: {df.shape[0]:,} rows x {df.shape[1]} columns")

    # ── 2. Heuristic Feature Engineering ─────────────────────────────────────
    print("Stage 2: Engineering Heuristic Features (UIDs, velocity, D/C/V cols)...")
    df = HeuristicEngineer.engineer_features(df)

    # ── 3. Chronological Split ────────────────────────────────────────────────
    print("Stage 3: Strict Chronological 80/20 Split...")
    df = df.sort("TransactionDT")
    split_idx = int(len(df) * 0.8)
    train_df = df.slice(0, split_idx).to_pandas()
    val_df   = df.slice(split_idx, len(df) - split_idx).to_pandas()

    del df
    gc.collect()
    print(f"   Train: {train_df.shape}, Val: {val_df.shape}")

    # ── 4. Graph Topology ─────────────────────────────────────────────────────
    print("Stage 4: Building Bipartite Card<->Email Graph (train only)...")
    graph_eng = GraphEngineer()
    graph_eng.fit(train_df)
    train_df = graph_eng.transform(train_df)
    val_df   = graph_eng.transform(val_df)

    del graph_eng
    gc.collect()
    print("   Graph features added: card1_pagerank, card1_degree, email_pagerank, email_degree")

    # ── 5. Target Encoding ────────────────────────────────────────────────────
    print("Stage 5: Applying Leak-Free Smoothed K-Fold Target Encoding...")
    te = TargetEncoder()
    train_df = te.fit_transform(train_df, target="isFraud")
    val_df   = te.transform(val_df)
    print(f"   Encoded {len(te.cols)} columns")

    # ── 6. Matrix Build ───────────────────────────────────────────────────────
    print("Stage 6: Building Final Feature Matrix...")
    drop_cols = [c for c in _DROP_COLS if c in train_df.columns]
    features  = [c for c in train_df.columns if c not in drop_cols]

    X_train = train_df[features].copy()
    y_train = train_df["isFraud"].copy()
    X_val   = val_df[features].copy() if all(f in val_df.columns for f in features) else val_df[[f for f in features if f in val_df.columns]].copy()
    y_val   = val_df["isFraud"].copy()

    del train_df, val_df
    gc.collect()

    # Cast object/string columns to pandas Categorical so XGBoost enable_categorical works
    for col in X_train.select_dtypes(include=["object", "string"]).columns:
        X_train[col] = X_train[col].astype("category")
        if col in X_val.columns:
            X_val[col] = X_val[col].astype("category")

    # Memory cleanup

    print(f"   Final matrix: {X_train.shape[0]:,} rows x {X_train.shape[1]} features")

    # ── 7. Champion Model Training ────────────────────────────────────────────
    print("Stage 7: Training Champion XGBoost (Trial 11 Optuna params)...")

    # Fall back to CPU if CUDA is unavailable
    params = CHAMPION_PARAMS.copy()
    try:
        import subprocess
        subprocess.check_output(["nvidia-smi"], stderr=subprocess.DEVNULL)
    except Exception:
        print("   WARNING: CUDA not detected — training on CPU (slower).")
        params["device"] = "cpu"

    model = xgb.XGBClassifier(**params)
    model.fit(
        X_train, y_train,
        eval_set=[(X_val, y_val)],
        verbose=100,  # Print progress every 100 trees
    )

    # ── 8. Evaluation ─────────────────────────────────────────────────────────
    print("Evaluating Final Champion Model...")
    # Silence device mismatch warning by predicting on CPU (data is on CPU)
    model.get_booster().set_param({"device": "cpu"}) 
    y_scores_champ = model.predict_proba(X_val)[:, 1]
    final_pr_auc   = average_precision_score(y_val, y_scores_champ)

    print("=" * 50)
    print(f" FINAL CHAMPION PR-AUC: {final_pr_auc:.5f}")
    print("=" * 50)

    with open(ARTIFACT_DIR / "vigilantIEEE_metrics.json", "w") as f:
        json.dump({"pr_auc": round(final_pr_auc, 4)}, f)

    # ── 9. Artifact Export ────────────────────────────────────────────────────
    print("Stage 9: Exporting Artifacts...")
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

    # Native XGBoost JSON (for XGBoost re-loading)
    model.save_model(ARTIFACT_DIR / "vigilantIEEE.json")

    # Feature contract — exact order matters for ONNX inference
    feature_names = list(X_train.columns)
    with open(ARTIFACT_DIR / "vigilantIEEE_features.json", "w") as f:
        json.dump({"expected_features": feature_names}, f, indent=2)
    print(f"   Feature contract: {len(feature_names)} features")

    # ONNX export for runtime inference service
    booster = model.get_booster()
    booster.feature_names = None  # strip names so ONNX uses positional indices
    initial_types = [("float_input", FloatTensorType([None, len(feature_names)]))]
    onnx_model = onnxmltools.convert_xgboost(
        booster, initial_types=initial_types, target_opset=15
    )
    onnxmltools.utils.save_model(onnx_model, ARTIFACT_DIR / "vigilantIEEE.onnx")

    print(f"  IEEE Pipeline Complete. Artifacts at: {ARTIFACT_DIR}/")
    print(f"   -> vigilantIEEE.onnx")
    print(f"   -> vigilantIEEE.json")
    print(f"   -> vigilantIEEE_features.json")


if __name__ == "__main__":
    run_pipeline()
