import polars as pl
from pathlib import Path


class FeatureGenerator:
    """
    Applies behavioral and temporal feature engineering to transaction data.
    Uses Polars eager execution to safely compute window aggregations without optimizer collisions.
    """

    def __init__(self):
        pass

    def generate_features(self, df: pl.DataFrame) -> pl.DataFrame:
        """
        Ingests a raw unified dataframe, computes global velocity and frequency metrics,
        and returns the enriched feature matrix.
        """
        print("Calculating Time Deltas...")
        # Step 1: Calculate Velocity (Eager Execution to break lazy graph)
        df_features = (
            df.sort(["source", "timestamp"])
            .with_columns(
                [
                    (pl.col("timestamp") - pl.col("timestamp").shift(1))
                    .over("source")
                    .alias("time_since_last_tx")
                ]
            )
            .with_columns(pl.col("time_since_last_tx").fill_null(0.0))
        )

        print("Calculating Rolling System Load...")
        # Step 2: Prepare for Rolling Window
        df_features = df_features.with_columns(
            pl.col("timestamp").cast(pl.Datetime("ms")).alias("datetime_obj")
        ).sort(["source", "datetime_obj"])  # FIXED: Sorted by source

        # Step 3: Execute Rolling Aggregations
        df_engineered = df_features.rolling(
            index_column="datetime_obj", period="1h", group_by="source"
        ).agg(
            [
                pl.col("amount").count().alias("tx_count_1h"),
                pl.col("amount").sum().alias("amount_sum_1h"),
                # Preserve original columns
                pl.col("transaction_id").last(),
                pl.col("timestamp").last(),
                pl.col("amount").last(),
                pl.col("is_fraud").last(),
                pl.col("time_since_last_tx").last(),
            ]
        )

        # Cleanup
        df_engineered = df_engineered.drop("datetime_obj")

        return df_engineered

    def process_and_save_splits(self, input_dir: Path, output_dir: Path):
        """
        Reads the Train, Val, and Test parquets, applies feature engineering,
        and saves the finalized feature matrices.
        """
        output_dir.mkdir(parents=True, exist_ok=True)

        splits = ["train.parquet", "val.parquet", "test.parquet"]

        for split in splits:
            in_path = input_dir / split
            out_path = output_dir / split

            if not in_path.exists():
                print(f"Warning: {split} not found in {input_dir}. Skipping.")
                continue

            print(f"\nProcessing {split}...")
            df_raw = pl.read_parquet(in_path)

            df_final = self.generate_features(df_raw)

            df_final.write_parquet(out_path)
            print(f"Saved {split} features to {out_path}.")
