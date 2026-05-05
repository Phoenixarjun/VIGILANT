from pathlib import Path
import torch

# Project Paths
PROJECT_ROOT = Path(__file__).resolve().parents[2]
RAW_DATA_PATH = PROJECT_ROOT / "data" / "01_raw" / "creditcard.csv"
GLOBAL_S3_BUCKET = PROJECT_ROOT.parent.parent / "mock_s3_bucket"
ARTIFACT_DIR = GLOBAL_S3_BUCKET / "models" / "cc"
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

# Hardware
DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")

# Hyperparameters (From Trial 2)
CHAMPION_PARAMS = {
    'n_estimators': 913, 'learning_rate': 0.0231398, 'max_depth': 12, 
    'subsample': 0.7870, 'colsample_bytree': 0.5481, 'gamma': 1.6253, 
    'min_child_weight': 9, 'scale_pos_weight': 456, 'max_delta_step': 10,
    'tree_method': 'hist', 'device': 'cuda' if torch.cuda.is_available() else 'cpu',
    'random_state': 42, 'eval_metric': 'aucpr'
}
