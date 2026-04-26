import great_expectations as gx
import polars as pl
from src.data_pipeline.config import INTERMEDIATE_DIR


class DataValidator:
    """
    Enforces a strict Data Contract on the unified training dataset.
    Uses the Great Expectations V1.0+ API.
    """

    def __init__(self):
        self.data_path = INTERMEDIATE_DIR / "unified_transactions.parquet"
        self.context = gx.get_context()

    def run_validation(self) -> bool:
        if not self.data_path.exists():
            raise FileNotFoundError(
                f"Data not found at {self.data_path}. Run harmonizer first."
            )

        print("Loading data for validation...")
        df_unified = pl.read_parquet(self.data_path).to_pandas()

        # 1. Connect Data
        data_source = self.context.data_sources.add_pandas("unified_source")
        data_asset = data_source.add_dataframe_asset(name="unified_data")
        batch_definition = data_asset.add_batch_definition_whole_dataframe(
            "unified_batch"
        )
        batch = batch_definition.get_batch(batch_parameters={"dataframe": df_unified})

        # 2. Build Suite
        suite = gx.ExpectationSuite(name="fraud_suite")

        suite.add_expectation(
            gx.expectations.ExpectColumnToExist(column="transaction_id")
        )
        suite.add_expectation(gx.expectations.ExpectColumnToExist(column="amount"))
        suite.add_expectation(gx.expectations.ExpectColumnToExist(column="is_fraud"))
        suite.add_expectation(
            gx.expectations.ExpectColumnValuesToNotBeNull(column="transaction_id")
        )
        suite.add_expectation(
            gx.expectations.ExpectColumnValuesToNotBeNull(column="is_fraud")
        )
        suite.add_expectation(
            gx.expectations.ExpectColumnValuesToBeInSet(
                column="is_fraud", value_set=[0, 1]
            )
        )
        suite.add_expectation(
            gx.expectations.ExpectColumnValuesToBeBetween(
                column="amount", min_value=0.0
            )
        )
        suite.add_expectation(
            gx.expectations.ExpectColumnMeanToBeBetween(
                column="is_fraud", min_value=0.0005, max_value=0.05
            )
        )

        self.context.suites.add(suite)

        print("Executing Data Contract tests...")
        # 3. Validate
        validation_results = batch.validate(suite)

        if not validation_results["success"]:
            print("\n DATA CONTRACT FAILED!")
            for result in validation_results["results"]:
                if not result["success"]:
                    print(
                        f"Failed Rule: {result['expectation_config']['type']} on {result['expectation_config']['kwargs']}"
                    )
            raise ValueError("Data validation failed. Check logs above.")

        print(" Data Contract Passed. Data is mathematically sound.")
        return True
