from pathlib import Path

# Base Paths
PROJECT_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = PROJECT_ROOT / "data"

RAW_DIR = DATA_DIR / "01_raw"
INTERMEDIATE_DIR = DATA_DIR / "02_intermediate"

# Ensure directories exist
INTERMEDIATE_DIR.mkdir(parents=True, exist_ok=True)

# Unified Target Schema
TARGET_COL = "is_fraud"
UNIFIED_COLUMNS = [
    "transaction_id",
    "timestamp",
    "amount",
    TARGET_COL,
    "source"
]