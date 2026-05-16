# Phase 13: ML Service — Specialist Model Training

## Overview

The **ML Service** is a Python-based command-line interface (CLI) for training, evaluating, and exporting specialist fraud detection models. It implements a **plug-and-play multi-model architecture** where each tenant (data source) gets a dedicated specialist XGBoost model with custom feature engineering pipelines.

### Current Specialist Models

| Model | Tenant ID | Dataset | Status |
|-------|-----------|---------|--------|
| Credit Card (CC) | `cc` | ULB Credit Card Fraud (PCA-reduced, 30 cols) | ✅ Production |
| IEEE-CIS (E-Commerce) | `ieee` | IEEE-CIS Fraud Detection (400+ cols) | ✅ Production |
| VIGILANT E-Commerce | `vigilant_ecommerce` | First-party velocity data | ⏳ Future (needs 20k-50k samples) |

### Architecture Philosophy

The service follows a **pluggable specialist model** pattern:

```
ml-service/
├── main.py                              # CLI entry point  --pipeline {cc, ieee}
├── src/
│   ├── specialist_cc/                   # Credit Card specialist
│   │   ├── config.py                    # Hyperparams & paths
│   │   ├── features_heuristic.py        # Time kinematics, amount topography
│   │   ├── features_spatial.py          # Mahalanobis distance, Isolation Forest
│   │   ├── features_latent.py           # Autoencoder reconstruction error
│   │   └── train_pipeline.py            # Full training pipeline
│   ├── specialist_ieee/                 # IEEE-CIS e-commerce specialist
│   │   ├── config.py                    # Optuna-tuned hyperparams
│   │   ├── features_heuristic.py        # UIDs, velocity, browser fingerprinting
│   │   ├── features_graph.py            # Bipartite Card<->Email graph topology
│   │   ├── features_target_encoder.py   # K-fold target encoding (Micci-Barreca)
│   │   └── train_pipeline.py            # Full training pipeline
│   └── evaluation/
│       └── eda_dashboard.py             # EDA and visualization tools
├── data/                                # DVC-tracked raw datasets
├── research/                            # Jupyter notebooks
└── model_artifacts_cc/                  # Local CC model artifacts
```

### Adding a New Model (Plug-and-Play)

To add a new specialist model:

1. Create a new package under `src/specialist_<tenant>/`
2. Implement `config.py` with champion hyperparameters
3. Implement feature engineering classes (heuristic, spatial, graph, etc.)
4. Implement `train_pipeline.py` with the standard 9-stage pipeline
5. Register the pipeline in `main.py` with a new `--pipeline` choice
6. Export ONNX artifacts to `mock_s3_bucket/models/<tenant>/`

The VIGILANT E-Commerce model (`vigilant_ecommerce`) is on the roadmap — once 20k-50k labeled samples are collected via the feedback loop, a new specialist pipeline will be added following this exact pattern.

---

## Credit Card Specialist (CC)

### Pipeline Stages

1. **Ingestion**: Reads `creditcard.csv` (PCA-reduced 30 features) via Polars
2. **Heuristic Engineering** (`features_heuristic.py`):
   - Time kinematics (sin/cos encoding of transaction time)
   - Amount topography (log1p, cents extraction, psychological pricing)
   - PCA magic interactions (V14×V12, V14²+V12², etc.)
   - Proxy UID velocity (5-minute sliding window on hashed feature clusters)
3. **Chronological Split**: 80/20 time-ordered split (no shuffle)
4. **Spatial Engineering** (`features_spatial.py`):
   - Orthogonal Mahalanobis distance from legitimate transaction centroid
   - Isolation Forest anomaly scoring (200 trees, max_samples=256)
5. **Latent Engineering** (`features_latent.py`):
   - Autoencoder (16→8→16) trained on legitimate transactions only
   - MSE reconstruction error as an anomaly signal
6. **Matrix Build**: Drop `isFraud`, keep all engineered + original features
7. **Champion Training**: XGBoost with Optuna-tuned hyperparameters (Trial 2)
8. **Evaluation**: PR-AUC on out-of-time validation set
9. **Export**: XGBoost JSON + ONNX + feature contract JSON

### Champion Hyperparameters (Trial 2)

| Parameter | Value |
|-----------|-------|
| n_estimators | 913 |
| learning_rate | 0.02314 |
| max_depth | 12 |
| subsample | 0.787 |
| colsample_bytree | 0.548 |
| scale_pos_weight | 456 |
| tree_method | hist |
| device | cuda (fallback: cpu) |

### Artifacts

| File | Description |
|------|-------------|
| `vigilantCC.json` | Native XGBoost model (reloadable) |
| `vigilantCC.onnx` | ONNX runtime model |
| `vigilantCC_features.json` | Feature contract (ordered feature names) |
| `vigilantCC_metrics.json` | Validation PR-AUC |

---

## IEEE-CIS E-Commerce Specialist

### Pipeline Stages

1. **Ingestion**: Polars lazy join of `train_transaction` + `train_identity` on `TransactionID`
2. **Heuristic Engineering** (`features_heuristic.py`):
   - UID construction (card1+card2+addr1+email, card1+addr1)
   - UID behavioral velocity (tx count, amount mean/std, z-score, time since last tx)
   - C-column ratios (C1/C2, C13/C14)
   - Browser fingerprinting (Safari/Chrome/Edge detection, screen dimensions)
   - OS/Device base category extraction
   - High-value V-column selection (V258, V257, V201, etc.)
   - D-column temporal forensics (account age, same-day detection, null flags)
3. **Chronological Split**: Strict 80/20 time split sorted by `TransactionDT`
4. **Graph Topology** (`features_graph.py`):
   - Bipartite Card↔Email domain graph built from training data only
   - PageRank and degree centrality for each card1 and email domain
   - Leak-free: unknown nodes in validation get score 0.0
5. **Target Encoding** (`features_target_encoder.py`):
   - Micci-Barreca smoothed K-fold target encoding (5 folds, shuffle=False)
   - Applied to high-cardinality categoricals (card1, card2, email, device, etc.)
   - Smoothing factor: 20.0, unknown categories fall back to global mean
6. **Matrix Build**: Drop raw identifiers, cast categoricals for XGBoost
7. **Champion Training**: XGBoost with Optuna-tuned hyperparameters (Trial 11)
8. **Evaluation**: PR-AUC on out-of-time validation set
9. **Export**: XGBoost JSON + ONNX + feature contract JSON

### Champion Hyperparameters (Trial 11)

| Parameter | Value |
|-----------|-------|
| n_estimators | 1336 |
| learning_rate | 0.04981 |
| max_depth | 11 |
| subsample | 0.947 |
| colsample_bytree | 0.605 |
| scale_pos_weight | 34.76 |
| reg_alpha | 9.72 |
| reg_lambda | 1.72 |
| enable_categorical | true |
| tree_method | hist |
| device | cuda (fallback: cpu) |

### Artifacts

| File | Description |
|------|-------------|
| `vigilantIEEE.json` | Native XGBoost model |
| `vigilantIEEE.onnx` | ONNX runtime model |
| `vigilantIEEE_features.json` | Feature contract (400+ ordered features) |
| `vigilantIEEE_metrics.json` | Validation PR-AUC |

---

## Artifact Storage Convention

All trained model artifacts are stored in `mock_s3_bucket/models/<tenant>/`:

```
mock_s3_bucket/models/
├── cc/
│   ├── vigilantCC.json
│   ├── vigilantCC.onnx
│   ├── vigilantCC_features.json
│   └── vigilantCC_metrics.json
└── ieee/
    ├── vigilantIEEE.json
    ├── vigilantIEEE.onnx
    ├── vigilantIEEE_features.json
    └── vigilantIEEE_metrics.json
```

This directory structure is directly consumed by the **ML Inference Service** (Phase 14) and the **MLOps Service** (Phase 16).

---

## CLI Usage

```bash
# Train the Credit Card specialist model
python main.py --pipeline cc

# Train the IEEE-CIS e-commerce specialist model
python main.py --pipeline ieee

# Future: Train the VIGILANT E-Commerce model
# python main.py --pipeline vigilant_ecommerce
```

Each pipeline downloads dependencies (DVC-tracked datasets), runs the full 9-stage pipeline, and exports artifacts to the models directory.

---

## Future: VIGILANT E-Commerce Model

The `vigilant_ecommerce` tenant represents first-party velocity data flowing through VIGILANT's own ingestion pipeline. Unlike CC (PCA credit card data) and IEEE (third-party e-commerce), this model will be trained on VIGILANT's proprietary transaction data accumulated via the feedback loop.

**Prerequisites for training:**
- 20,000–50,000 labeled samples collected via Fraud Investigator feedback
- Feature engineering tailored to VIGILANT's schema structure
- ONNX export following the same convention as CC and IEEE

Once sufficient ground truth data is collected, a new `src/specialist_vigilant_ecommerce/` package will be created and registered in `main.py` — no changes needed to the inference or MLOps services beyond placing artifacts in the expected directory.

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| **Polars over Pandas** | Memory-efficient lazy evaluation for large datasets (IEEE: 590k rows × 400+ cols) |
| **Chronological split** | Prevents temporal leakage — fraud patterns drift over time |
| **Leak-free graph features** | Bipartite graph built on training ONLY, unknown nodes score 0 |
| **K-fold target encoding** | Micci-Barreca smoothing prevents overfitting on rare categories |
| **Autoencoder on legit only** | Reconstruction error acts as unsupervised anomaly signal |
| **ONNX export** | Enables hardware-agnostic inference without Python/XGBoost dependency |
| **Feature contract JSON** | Ensures inference receives features in the exact training order |

---

## Directory Structure

```
backend/ml-service/
├── main.py                              # CLI entry point
├── pyproject.toml                       # Python dependencies
├── uv.lock                              # Lock file
├── data/
│   └── 01_raw/
│       ├── creditcard.csv               # CC dataset (DVC-tracked)
│       ├── train_transaction.csv        # IEEE transaction table (DVC-tracked)
│       └── train_identity.csv           # IEEE identity table (DVC-tracked)
├── research/
│   └── 06_model_pipeline_ieee.ipynb     # IEEE research notebook
├── src/
│   ├── specialist_cc/
│   │   ├── config.py
│   │   ├── features_heuristic.py
│   │   ├── features_spatial.py
│   │   ├── features_latent.py
│   │   └── train_pipeline.py
│   ├── specialist_ieee/
│   │   ├── config.py
│   │   ├── features_heuristic.py
│   │   ├── features_graph.py
│   │   ├── features_target_encoder.py
│   │   └── train_pipeline.py
│   └── evaluation/
│       └── eda_dashboard.py
├── mlflow.db                            # MLflow experiment tracking
└── model_artifacts_cc/                  # Local CC artifacts
```
