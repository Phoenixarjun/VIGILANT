from pathlib import Path

# ── Project Paths ────────────────────────────────────────────────────────────
PROJECT_ROOT    = Path(__file__).resolve().parents[2]
RAW_DIR         = PROJECT_ROOT / "data" / "01_raw"
GLOBAL_S3_BUCKET = PROJECT_ROOT.parent.parent / "mock_s3_bucket"
ARTIFACT_DIR    = GLOBAL_S3_BUCKET / "models" / "ieee"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

# ── Champion Hyperparameters (Optuna Trial 11) ───────────────────────────────
# Sourced from research/06_model_pipeline_ieee.ipynb, Cell 23.
# device is set to "cpu" here as a safe default; the pipeline overrides to
# "cuda" automatically if nvidia-smi is available.
CHAMPION_PARAMS = {
    "n_estimators":      1336,
    "learning_rate":     0.04981493106717761,
    "max_depth":         11,
    "subsample":         0.9468074738479629,
    "colsample_bytree":  0.6050184228596849,
    "gamma":             1.1786229258859438,
    "min_child_weight":  8,
    "reg_alpha":         9.72024515850036,
    "reg_lambda":        1.720117632605,
    "scale_pos_weight":  34.76424307852381,
    "tree_method":       "hist",
    "device":            "cuda",
    "enable_categorical": True,
    "random_state":      42,
    "eval_metric":       "aucpr",
    "early_stopping_rounds": 50,
}
