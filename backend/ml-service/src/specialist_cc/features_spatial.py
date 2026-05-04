import polars as pl
from sklearn.ensemble import IsolationForest

class SpatialEngineer:
    """Computes Orthogonal Mahalanobis and Isolation Forest anomalies. Stateful to prevent leakage."""
    
    def __init__(self):
        self.centroid = None
        self.variances = None
        self.iforest = IsolationForest(n_estimators=200, max_samples=256, random_state=42, n_jobs=-1)
        self.v_cols = [f"V{i}" for i in range(1, 29)]
        
    def fit(self, train_df: pl.DataFrame):
        train_legit = train_df.filter(pl.col("isFraud") == 0)
        
        # Mahalanobis State
        self.centroid = {c: train_legit.get_column(c).mean() for c in self.v_cols}
        self.variances = {c: train_legit.get_column(c).var() for c in self.v_cols}
        
        # iForest State
        X_legit_v = train_legit.select(self.v_cols).to_numpy()
        self.iforest.fit(X_legit_v)
        
    def transform(self, df: pl.DataFrame) -> pl.DataFrame:
        # 1. Mahalanobis Distance
        expressions = []
        for col in self.v_cols:
            expr = ((pl.col(col) - self.centroid[col]) ** 2) / (self.variances[col] + 1e-9)
            expressions.append(expr)
        
        mahalanobis_expr = pl.sum_horizontal(expressions).sqrt().cast(pl.Float32).alias("Mahalanobis_Distance")
        df = df.with_columns(mahalanobis_expr)
        
        # 2. iForest Distance
        X_v = df.select(self.v_cols).to_numpy()
        iforest_scores = -1.0 * self.iforest.decision_function(X_v)
        df = df.with_columns(pl.Series("iForest_Anomaly_Score", iforest_scores).cast(pl.Float32))
        
        return df
