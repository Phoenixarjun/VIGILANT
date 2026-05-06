import polars as pl

class HeuristicEngineer:
    """
    Implements all deterministic, stateless feature engineering from the IEEE research notebook.
    Corresponds to Cells 5, 7 of 06_model_pipeline_ieee.ipynb.
    Uses Polars lazy-style transforms for memory efficiency.
    """

    @staticmethod
    def engineer_features(df: pl.DataFrame) -> pl.DataFrame:
        # ── Chronological sort ──────────────────────────────────────────────────
        df = df.sort("TransactionDT")

        # ── UIDs ─────────────────────────────────────────────────────────────────
        # Fine-grained: card1 + card2 + addr1 + email
        # Coarse-grained: card1 + addr1 (survives email churn)
        df = df.with_columns([
            pl.concat_str([
                pl.col("card1").cast(pl.Utf8).fill_null("na"),
                pl.col("card2").cast(pl.Utf8).fill_null("na"),
                pl.col("addr1").cast(pl.Utf8).fill_null("na"),
                pl.col("P_emaildomain").fill_null("na"),
            ], separator="_").alias("uid"),

            pl.concat_str([
                pl.col("card1").cast(pl.Utf8).fill_null("na"),
                pl.col("addr1").cast(pl.Utf8).fill_null("na"),
            ], separator="_").alias("uid_coarse"),
        ])

        # Composite categorical keys for target encoding
        if "card1" in df.columns and "card2" in df.columns:
            df = df.with_columns([
                pl.concat_str([
                    pl.col("card1").cast(pl.Utf8).fill_null("na"),
                    pl.col("card2").cast(pl.Utf8).fill_null("na"),
                ], separator="_").alias("card1_card2")
            ])

        if "card1" in df.columns and "addr1" in df.columns:
            df = df.with_columns([
                pl.concat_str([
                    pl.col("card1").cast(pl.Utf8).fill_null("na"),
                    pl.col("addr1").cast(pl.Utf8).fill_null("na"),
                ], separator="_").alias("card1_addr1")
            ])

        # ── UID behavioural / velocity features ─────────────────────────────────
        df = df.with_columns([
            pl.col("uid").count().over("uid").cast(pl.Float32).alias("uid_tx_count"),
            pl.col("TransactionAmt").mean().over("uid").cast(pl.Float32).alias("uid_amt_mean"),
            pl.col("TransactionAmt").std().over("uid").cast(pl.Float32).alias("uid_amt_std"),

            # Z-score: how unusual is this transaction vs the card's own history?
            ((pl.col("TransactionAmt") - pl.col("TransactionAmt").mean().over("uid")) /
             (pl.col("TransactionAmt").std().over("uid") + 1e-9)
             ).cast(pl.Float32).alias("uid_amt_z_score"),

            # Is this the very first transaction on this uid?
            (pl.col("TransactionDT").rank(method="ordinal").over("uid") == 1
             ).cast(pl.Float32).alias("uid_is_first_tx"),

            # How many distinct product codes has this uid used?
            pl.col("ProductCD").n_unique().over("uid").cast(pl.Float32).alias("uid_product_diversity"),

            # How many distinct addresses has card1 been associated with?
            pl.col("addr1").n_unique().over("card1").cast(pl.Float32).alias("card1_addr_diversity"),

            # Time since last transaction on this uid
            (pl.col("TransactionDT") - pl.col("TransactionDT").shift(1).over("uid")
             ).cast(pl.Float32).alias("uid_time_since_last_tx"),

            # Account age within the dataset
            (pl.col("TransactionDT") - pl.col("TransactionDT").min().over("uid")
             ).cast(pl.Float32).alias("uid_account_age_in_dataset"),
        ])

        # Clean up the shift-nulls and compute a log-scale velocity feature
        df = df.with_columns([
            pl.col("uid_time_since_last_tx").fill_null(-1.0).cast(pl.Float32),
            (pl.col("uid_time_since_last_tx").fill_null(0.0) + 1.0
             ).log().cast(pl.Float32).alias("uid_time_since_last_tx_log"),
        ])

        # ── C-column velocity ratios ─────────────────────────────────────────────
        c_exprs = []
        if "C1" in df.columns and "C2" in df.columns:
            c_exprs.extend([
                (pl.col("C1") / (pl.col("C2") + 1e-5)).cast(pl.Float32).alias("C1_C2_ratio"),
                (pl.col("C1") * pl.col("C2")).cast(pl.Float32).alias("C1_C2_magnitude"),
            ])
        if "C13" in df.columns and "C14" in df.columns:
            c_exprs.append(
                (pl.col("C13") / (pl.col("C14") + 1e-5)).cast(pl.Float32).alias("C13_C14_ratio")
            )
        if c_exprs:
            df = df.with_columns(c_exprs)

        # ── Browser fingerprinting ───────────────────────────────────────────────
        browser_exprs = []
        if "id_31" in df.columns:
            browser_exprs.extend([
                pl.col("id_31").str.to_lowercase().str.contains("safari").fill_null(False).cast(pl.Int8).alias("is_safari"),
                pl.col("id_31").str.to_lowercase().str.contains("chrome").fill_null(False).cast(pl.Int8).alias("is_chrome"),
                pl.col("id_31").str.to_lowercase().str.contains("edge").fill_null(False).cast(pl.Int8).alias("is_edge"),
            ])
        if "id_33" in df.columns:
            browser_exprs.extend([
                pl.col("id_33").str.split("x").list.get(0).cast(pl.Float32, strict=False).alias("Screen_Width"),
                pl.col("id_33").str.split("x").list.get(1).cast(pl.Float32, strict=False).alias("Screen_Height"),
            ])
        if browser_exprs:
            df = df.with_columns(browser_exprs)
        if "Screen_Width" in df.columns and "Screen_Height" in df.columns:
            df = df.with_columns([
                (pl.col("Screen_Width") / (pl.col("Screen_Height") + 1e-5)
                 ).cast(pl.Float32).alias("Screen_Aspect_Ratio")
            ])

        # ── OS / Browser base categories ─────────────────────────────────────────
        if "id_30" in df.columns:
            df = df.with_columns([
                pl.col("id_30").str.split(" ").list.get(0).alias("OS_Base")
            ])
        if "id_31" in df.columns:
            df = df.with_columns([
                pl.col("id_31").str.split(" ").list.get(0).alias("Browser_Base")
            ])

        # ── High-value V-columns ─────────────────────────────────────────────────
        HIGH_VALUE_V_COLS = [
            "V258", "V257", "V201", "V169", "V127", "V133",
            "V307", "V308", "V313", "V314", "V315", "V316", "V317",
            "V78", "V82",
        ]
        v_to_keep = [v for v in HIGH_VALUE_V_COLS if v in df.columns]
        if v_to_keep:
            df = df.with_columns([
                pl.col(v).fill_null(-999.0).cast(pl.Float32) for v in v_to_keep
            ])

        if "V257" in df.columns and "V258" in df.columns:
            df = df.with_columns([
                (pl.col("V257") / (pl.col("V258") + 1.0)).cast(pl.Float32).alias("V257_V258_ratio"),
                (pl.col("V258") == 1.0).cast(pl.Float32).alias("V258_is_first"),
            ])

        # ── D-column temporal forensics ──────────────────────────────────────────
        df = df.with_columns([
            (pl.col("TransactionDT") / 86400.0).cast(pl.Float32).alias("tx_day")
        ])
        d_exprs = []

        if "D1" in df.columns:
            d_exprs.extend([
                (pl.col("D1") == 0.0).cast(pl.Float32).alias("D1_is_new_account"),
                (pl.col("D1") / (pl.col("tx_day") + 1.0)).cast(pl.Float32).alias("D1_normalized"),
                pl.col("D1").is_null().cast(pl.Float32).alias("D1_is_null"),
            ])

        if "D10" in df.columns:
            d_exprs.extend([
                (pl.col("D10") == 0.0).cast(pl.Float32).alias("D10_same_day"),
                pl.col("D10").log1p().cast(pl.Float32).alias("D10_log"),
                pl.col("D10").is_null().cast(pl.Float32).alias("D10_is_null"),
            ])

        if "D1" in df.columns and "D15" in df.columns:
            d_exprs.extend([
                ((pl.col("D15") - pl.col("D1")) / (pl.col("D1") + 1e-5)
                 ).cast(pl.Float32).alias("D15_D1_ratio_advanced"),
                (pl.col("D15") - pl.col("D1")).cast(pl.Float32).alias("D15_D1_diff"),
            ])

        if "D3" in df.columns and "ProductCD" in df.columns:
            d_exprs.append(
                (pl.col("D3") - pl.col("D3").mean().over("ProductCD")
                 ).cast(pl.Float32).alias("D3_ProductCD_stationary")
            )

        if d_exprs:
            df = df.with_columns(d_exprs)

        return df
