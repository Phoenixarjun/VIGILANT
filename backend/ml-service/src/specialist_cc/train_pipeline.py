import polars as pl
import xgboost as xgb
import onnxmltools
from onnxmltools.convert.common.data_types import FloatTensorType
import json
from src.specialist_cc.config import RAW_DATA_PATH, ARTIFACT_DIR, CHAMPION_PARAMS
from src.specialist_cc.features_heuristic import HeuristicEngineer
from src.specialist_cc.features_spatial import SpatialEngineer
from src.specialist_cc.features_latent import LatentEngineer

def run_pipeline():
    print("1. Ingesting Data...")
    df = pl.read_csv(RAW_DATA_PATH, schema_overrides={"Time": pl.Float64, "Amount": pl.Float64})
    df = df.rename({"Class": "isFraud"})
    
    print("2. Engineering Heuristics...")
    df = HeuristicEngineer.engineer_features(df)
    
    print("3. Chronological Split...")
    split_idx = int(df.height * 0.8)
    train_df = df.slice(0, split_idx)
    val_df = df.slice(split_idx, df.height - split_idx)
    
    print("4. Spatial Engineering (Mahalanobis & iForest)...")
    spatial_eng = SpatialEngineer()
    spatial_eng.fit(train_df)
    train_df = spatial_eng.transform(train_df)
    val_df = spatial_eng.transform(val_df)
    
    print("5. Latent Engineering (Autoencoder)...")
    latent_eng = LatentEngineer()
    latent_eng.fit(train_df)
    train_df = latent_eng.transform(train_df)
    val_df = latent_eng.transform(val_df)
    
    print("6. Formatting Matrix...")
    drop_cols = ["isFraud"] # Keeping Time and Amount as per notebook
    features = [c for c in train_df.columns if c not in drop_cols]
    
    X_train = train_df.select(features).to_pandas()
    y_train = train_df.select("isFraud").to_pandas()["isFraud"]
    X_val = val_df.select(features).to_pandas()
    y_val = val_df.select("isFraud").to_pandas()["isFraud"]
    
    print("7. Training Champion XGBoost...")
    model = xgb.XGBClassifier(**CHAMPION_PARAMS)
    model.fit(X_train, y_train)
    
    from sklearn.metrics import average_precision_score
    y_pred_proba = model.predict_proba(X_val)[:, 1]
    pr_auc = average_precision_score(y_val, y_pred_proba)
    print(f"🏆 Validation PR-AUC: {pr_auc:.4f}")

    with open(ARTIFACT_DIR / "vigilantCC_metrics.json", "w") as f:
        json.dump({"pr_auc": round(pr_auc, 4)}, f)

    print("8. Exporting Artifacts...")
    model.save_model(ARTIFACT_DIR / "vigilantCC.json")
    
    with open(ARTIFACT_DIR / "vigilantCC_features.json", "w") as f:
        json.dump({"expected_features": list(X_train.columns)}, f)
        
    booster = model.get_booster()
    booster.feature_names = None
    initial_types = [('float_input', FloatTensorType([None, len(X_train.columns)]))]
    onnx_model = onnxmltools.convert_xgboost(booster, initial_types=initial_types, target_opset=15)
    onnxmltools.utils.save_model(onnx_model, ARTIFACT_DIR / "vigilantCC.onnx")
    
    print(f"✅ CC Pipeline Complete. Artifacts at {ARTIFACT_DIR}/")

if __name__ == "__main__":
    run_pipeline()
