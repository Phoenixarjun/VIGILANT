import polars as pl
from src.data_pipeline.config import RAW_DIR, INTERMEDIATE_DIR, UNIFIED_COLUMNS


class DataHarmonizer:
    """
    Ingests various raw fraud datasets, handles missing values (imputation),
    removes duplicates, and maps them to a unified mathematical schema.
    """

    def __init__(self):
        self.raw_dir = RAW_DIR
        self.out_dir = INTERMEDIATE_DIR

    def process_ulb_data(self):
        """Processes the highly imbalanced Kaggle Credit Card dataset."""
        file_path = self.raw_dir / "creditcard.csv"

        lf = pl.scan_csv(file_path, schema_overrides={"Time": pl.Float64})

        lf = (
            lf.select(
                [
                    pl.lit("ulb_").alias("prefix"),
                    pl.col("Time").cast(pl.Utf8).alias("transaction_id"),
                    pl.col("Time").cast(pl.Float64).alias("timestamp"),
                    pl.col("Amount").cast(pl.Float64).alias("amount"),
                    pl.col("Class").cast(pl.Int32).alias("is_fraud"),
                    pl.lit("ULB_KAGGLE").alias("source"),
                ]
            )
            .with_columns(
                (pl.col("prefix") + pl.col("transaction_id")).alias("transaction_id")
            )
            .drop("prefix")
        )

        return lf.unique()

    def process_ieee_data(self):
        """Processes the IEEE-CIS Fraud dataset by joining transactions and identities."""
        tx_path = self.raw_dir / "train_transaction.csv"
        id_path = self.raw_dir / "train_identity.csv"

        lf_tx = pl.scan_csv(tx_path, infer_schema_length=10000)

        if id_path.exists():
            lf_id = pl.scan_csv(id_path, infer_schema_length=10000)
            lf_tx = lf_tx.join(lf_id, on="TransactionID", how="left")

        lf_tx = lf_tx.select(
            [
                pl.col("TransactionID").cast(pl.Utf8).alias("transaction_id"),
                pl.col("TransactionDT").cast(pl.Float64).alias("timestamp"),
                pl.col("TransactionAmt")
                .fill_null(-999.0)
                .cast(pl.Float64)
                .alias("amount"),
                pl.col("isFraud").cast(pl.Int32).alias("is_fraud"),
                pl.lit("IEEE_KAGGLE").alias("source"),
            ]
        )

        return lf_tx.unique(subset=["transaction_id"])

    def process_vigilant_data(self):
        """Processes First-Party Chaos Simulator data."""
        file_path = self.raw_dir / "first_party_simulator_data.csv"

        lf = pl.scan_csv(file_path)

        lf = lf.with_columns(
            pl.when(pl.col("decision") == "BLOCK")
            .then(1)
            .otherwise(0)
            .alias("is_fraud")
        ).select(
            [
                pl.col("transaction_id").cast(pl.Utf8),
                pl.col("created_at")
                .str.slice(0, 19)
                .str.to_datetime(format="%Y-%m-%d %H:%M:%S")
                .dt.timestamp("ms")
                .cast(pl.Float64)
                .alias("timestamp"),
                pl.lit(0.0).alias("amount"),
                pl.col("is_fraud").cast(pl.Int32),
                pl.lit("VIGILANT_INTERNAL").alias("source"),
            ]
        )

        return lf.unique(subset=["transaction_id"])

    def combine_and_save(self):
        """Executes the data pipelines, concatenates the results, and saves the unified dataset."""
        print("Processing ULB Data...")
        lf_ulb = self.process_ulb_data()

        print("Processing IEEE Data...")
        lf_ieee = self.process_ieee_data()

        print("Processing VIGILANT Data...")
        lf_vigilant = self.process_vigilant_data()

        print("Concatenating datasets lazily...")
        lf_combined = pl.concat([lf_ulb, lf_ieee, lf_vigilant])

        lf_combined = lf_combined.sort("timestamp")

        lf_combined = lf_combined.fill_null(-999.0)

        out_path = self.out_dir / "unified_transactions.parquet"
        self.out_dir.mkdir(parents=True, exist_ok=True)

        print("Executing highly optimized Polars query...")
        lf_combined.collect(streaming=True).write_parquet(out_path)
        print(f"Unified dataset saved to {out_path}")

        return pl.read_parquet(out_path)
