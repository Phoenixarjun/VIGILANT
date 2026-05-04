import numpy as np
import pandas as pd
from sklearn.model_selection import KFold

class TargetEncoder:
    """Micci-Barreca Smoothed K-Fold Target Encoding."""
    
    def __init__(self, cols: list, smoothing: float = 20.0):
        self.cols = cols
        self.smoothing = smoothing
        self.full_stats = {}
        self.global_mean = 0.0
        
    def fit_transform(self, train_df: pd.DataFrame, target: str = "isFraud") -> pd.DataFrame:
        self.global_mean = float(train_df[target].mean())
        kf = KFold(n_splits=5, shuffle=False)
        
        for col in self.cols:
            if col not in train_df.columns: continue
            train_encoded = np.full(len(train_df), self.global_mean, dtype=np.float32)
            
            for train_idx, val_idx in kf.split(train_df):
                fold_train = train_df.iloc[train_idx]
                stats = fold_train.groupby(col)[target].agg(["sum", "count"])
                cat_mean = stats["sum"] / stats["count"]
                smoothed = ((stats["count"] * cat_mean + self.smoothing * self.global_mean) / 
                            (stats["count"] + self.smoothing))
                
                mapped = train_df.iloc[val_idx][col].map(smoothed)
                train_encoded[val_idx] = mapped.fillna(self.global_mean).values.astype(np.float32)
                
            train_df[f"{col}_target_enc"] = train_encoded
            
            # Save full stats for inference
            full_stats = train_df.groupby(col)[target].agg(["sum", "count"])
            full_cat_mean = full_stats["sum"] / full_stats["count"]
            self.full_stats[col] = ((full_stats["count"] * full_cat_mean + self.smoothing * self.global_mean) / 
                                    (full_stats["count"] + self.smoothing))
            
        return train_df
