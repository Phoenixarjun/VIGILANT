import polars as pl
import numpy as np

class HeuristicEngineer:
    """Handles deterministic Time Kinematics, Amount Topography, and Proxy UIDs."""
    
    @staticmethod
    def engineer_features(df: pl.DataFrame) -> pl.DataFrame:
        SECONDS_IN_DAY = 86400
        df = df.sort("Time")
        
        # 1. Time Kinematics
        df = df.with_columns([
            (np.pi * 2 * (pl.col("Time") % SECONDS_IN_DAY) / SECONDS_IN_DAY).alias("time_phase")
        ]).with_columns([
            pl.col("time_phase").sin().cast(pl.Float32).alias("Time_Sin"),
            pl.col("time_phase").cos().cast(pl.Float32).alias("Time_Cos")
        ]).drop("time_phase")
        
        # 2. Amount Topography
        df = df.with_columns([
            pl.col("Amount").log1p().cast(pl.Float32).alias("Amount_Log1p"),
            (pl.col("Amount") - pl.col("Amount").floor()).round(2).cast(pl.Float32).alias("Amount_Cents")
        ]).with_columns([
            pl.col("Amount_Cents").is_in([0.99, 0.95, 0.50, 0.00]).cast(pl.Int8).alias("Is_Psychological_Price")
        ])
        
        # 3. Kaggle Magic Interactions
        df = df.with_columns([
            (pl.col("V14") * pl.col("V12")).cast(pl.Float32).alias("V14_x_V12"),
            (pl.col("V14") * pl.col("V10")).cast(pl.Float32).alias("V14_x_V10"),
            (pl.col("V12") * pl.col("V10")).cast(pl.Float32).alias("V12_x_V10"),
            (pl.col("V14")**2 + pl.col("V12")**2).cast(pl.Float32).alias("V14_sq_plus_V12_sq"),
            (pl.col("V4") * pl.col("V14")).cast(pl.Float32).alias("V4_x_V14")
        ])
        
        # 4. Proxy UID Velocity (Using updated group_by syntax)
        df = df.with_columns([
            pl.concat_str([
                pl.col("Amount_Cents").cast(pl.Utf8), pl.col("V1").round(2).cast(pl.Utf8),
                pl.col("V2").round(2).cast(pl.Utf8), pl.col("V3").round(2).cast(pl.Utf8)
            ], separator="_").alias("Proxy_UID"),
            (pl.datetime(2013, 9, 1) + pl.duration(seconds=pl.col("Time").cast(pl.Int64))).alias("Timestamp"),
            pl.lit(1).alias("_dummy_count")
        ])
        
        density_5m = (
            df.group_by_dynamic("Timestamp", every="5m", group_by="Proxy_UID", closed="right")
            .agg(pl.col("_dummy_count").sum().cast(pl.Float32).alias("Proxy_Velocity_5m"))
        )
        
        df = df.join(density_5m, on=["Proxy_UID", "Timestamp"], how="left")
        df = df.drop(["Timestamp", "_dummy_count", "Proxy_UID"])
        df = df.with_columns(pl.col("Proxy_Velocity_5m").fill_null(1.0))
        
        return df
