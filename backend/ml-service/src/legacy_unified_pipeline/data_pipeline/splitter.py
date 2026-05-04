import polars as pl
from src.data_pipeline.config import INTERMEDIATE_DIR

class TemporalSplitter:
    """
    Splits the unified dataset chronologically to prevent Data Leakage.
    Fraud patterns change over time; random splitting causes models to predict the past.
    """
    
    def __init__(self):
        self.data_path = INTERMEDIATE_DIR / "unified_transactions.parquet"
        self.out_dir = INTERMEDIATE_DIR
        
    def split_data(self, train_ratio=0.8, val_ratio=0.1):
        """
        Splits data chronologically.
        Default: 80% Train (Past), 10% Validation (Recent), 10% Test (Future).
        """
        print("Loading harmonized data for temporal splitting...")
        df = pl.read_parquet(self.data_path)
        
        # Ensure data is strictly sorted by time
        df = df.sort("timestamp")
        
        total_rows = len(df)
        train_cutoff = int(total_rows * train_ratio)
        val_cutoff = int(total_rows * (train_ratio + val_ratio))
        
        # Slice the dataframe
        df_train = df.slice(0, train_cutoff)
        df_val = df.slice(train_cutoff, val_cutoff - train_cutoff)
        df_test = df.slice(val_cutoff, total_rows - val_cutoff)
        
        # Verify sizes
        print(f"Total rows: {total_rows}")
        print(f"Train set: {len(df_train)} rows ({train_ratio*100}%)")
        print(f"Validation set: {len(df_val)} rows ({val_ratio*100}%)")
        print(f"Test set: {len(df_test)} rows ({(1 - train_ratio - val_ratio)*100:.1f}%)")
        
        # Save splits
        df_train.write_parquet(self.out_dir / "train.parquet")
        df_val.write_parquet(self.out_dir / "val.parquet")
        df_test.write_parquet(self.out_dir / "test.parquet")
        
        print(" Temporal split complete. Train, Val, and Test parquets saved.")
        return df_train, df_val, df_test