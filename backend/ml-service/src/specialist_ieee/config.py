from pathlib import Path

# Project Paths
PROJECT_ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = PROJECT_ROOT / "data" / "01_raw"
GLOBAL_S3_BUCKET = PROJECT_ROOT.parent.parent / "mock_s3_bucket"
ARTIFACT_DIR = GLOBAL_S3_BUCKET / "models" / "ieee"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

# Hyperparameters (From Trial 11)
CHAMPION_PARAMS = {
    'n_estimators': 1336, 'learning_rate': 0.049814, 'max_depth': 11, 
    'subsample': 0.9468, 'colsample_bytree': 0.6050, 'gamma': 1.1786, 
    'min_child_weight': 8, 'reg_alpha': 9.7202, 'reg_lambda': 1.7201, 
    'scale_pos_weight': 34.7642, 'tree_method': 'hist', 'device': 'cuda', 
    'enable_categorical': True, 'random_state': 42
}
