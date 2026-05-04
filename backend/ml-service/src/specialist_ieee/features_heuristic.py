import polars as pl

class HeuristicEngineer:
    """Handles deterministic UID creation, velocity, and detrending."""
    
    @staticmethod
    def engineer_features(df: pl.DataFrame) -> pl.DataFrame:
        df = df.sort("TransactionDT")
        
        # UIDs
        df = df.with_columns([
            pl.concat_str([
                pl.col("card1").cast(pl.Utf8).fill_null("na"),
                pl.col("card2").cast(pl.Utf8).fill_null("na"),
                pl.col("addr1").cast(pl.Utf8).fill_null("na"),
                pl.col("P_emaildomain").fill_null("na"),
            ], separator="_").alias("uid")
        ])
        
        # Velocity & Detrending
        df = df.with_columns([
            pl.col("uid").count().over("uid").cast(pl.Float32).alias("uid_tx_count"),
            (pl.col("TransactionDT") - pl.col("TransactionDT").shift(1).over("uid"))
            .cast(pl.Float32).alias("uid_time_since_last_tx"),
            (pl.col("TransactionDT") / 86400.0).cast(pl.Float32).alias("tx_day")
        ])
        
        if "D1" in df.columns and "D15" in df.columns:
            df = df.with_columns([
                ((pl.col("D15") - pl.col("D1")) / (pl.col("D1") + 1e-5))
                .cast(pl.Float32).alias("D15_D1_ratio_advanced")
            ])
            
        return df
