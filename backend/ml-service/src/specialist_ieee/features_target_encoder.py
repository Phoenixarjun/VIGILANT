import numpy as np
import pandas as pd
from sklearn.model_selection import KFold


class TargetEncoder:
    """
    Micci-Barreca Smoothed K-Fold Target Encoding — the exact implementation from
    research notebook Cell 15.

    Key design decisions:
    - KFold with shuffle=False → strict chronological fold boundaries (no leakage)
    - Smoothing (default 20.0) pulls low-count categories toward the global mean
    - Full training stats are used for val/inference mapping
    - Unknown categories (seen in val but not train) default to global_mean
    """

    # Columns identified in notebook Cell 15 as high-signal for target encoding
    # Deliberately excludes card3 / card5 (noise dilution)
    DEFAULT_COLS = [
        "card1", "card2", "card1_card2", "card1_addr1",
        "addr1", "P_emaildomain", "R_emaildomain",
        "OS_Base", "Browser_Base", "DeviceInfo",
    ]

    def __init__(self, cols: list | None = None, smoothing: float = 20.0, n_folds: int = 5):
        self.cols       = cols if cols is not None else self.DEFAULT_COLS
        self.smoothing  = smoothing
        self.n_folds    = n_folds
        self.global_mean: float = 0.0
        self.full_stats: dict   = {}  # Saved for val/inference

    def fit_transform(self, train_df: pd.DataFrame, target: str = "isFraud") -> pd.DataFrame:
        """
        Apply leak-free K-fold target encoding to the training set.
        Also saves full-training-set stats for later use in transform().
        Returns the modified training DataFrame with *_target_enc columns added.
        """
        self.global_mean = float(train_df[target].mean())
        kf = KFold(n_splits=self.n_folds, shuffle=False)

        for col in self.cols:
            if col not in train_df.columns:
                continue

            enc_col = f"{col}_target_enc"
            train_encoded = np.full(len(train_df), self.global_mean, dtype=np.float32)

            for fold_train_idx, fold_val_idx in kf.split(train_df):
                fold_train = train_df.iloc[fold_train_idx]
                stats = (
                    fold_train.groupby(col)[target]
                    .agg(["sum", "count"])
                    .rename(columns={"sum": "fraud_sum", "count": "n"})
                )
                stats["category_mean"] = stats["fraud_sum"] / stats["n"]
                stats["smoothed_enc"] = (
                    (stats["n"] * stats["category_mean"] + self.smoothing * self.global_mean)
                    / (stats["n"] + self.smoothing)
                )
                mapped = train_df.iloc[fold_val_idx][col].map(stats["smoothed_enc"])
                train_encoded[fold_val_idx] = mapped.fillna(self.global_mean).values.astype(np.float32)

            train_df[enc_col] = train_encoded

            # Build full-dataset stats for val / inference use
            full_stats = (
                train_df.groupby(col)[target]
                .agg(["sum", "count"])
                .rename(columns={"sum": "fraud_sum", "count": "n"})
            )
            full_stats["category_mean"] = full_stats["fraud_sum"] / full_stats["n"]
            full_stats["smoothed_enc"] = (
                (full_stats["n"] * full_stats["category_mean"] + self.smoothing * self.global_mean)
                / (full_stats["n"] + self.smoothing)
            )
            self.full_stats[col] = full_stats["smoothed_enc"]

        return train_df

    def transform(self, df: pd.DataFrame) -> pd.DataFrame:
        """
        Apply saved stats to a validation or test DataFrame.
        Unknown categories fall back to global_mean.
        """
        df = df.copy()
        for col in self.cols:
            if col not in df.columns or col not in self.full_stats:
                continue
            enc_col = f"{col}_target_enc"
            df[enc_col] = (
                df[col]
                .map(self.full_stats[col])
                .fillna(self.global_mean)
                .astype(np.float32)
            )
        return df
