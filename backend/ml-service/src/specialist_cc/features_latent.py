import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import DataLoader, TensorDataset
from sklearn.preprocessing import StandardScaler
import polars as pl
from .config import DEVICE

class CCAutoencoder(nn.Module):
    def __init__(self, input_dim):
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Linear(input_dim, 16), nn.LeakyReLU(0.1), nn.BatchNorm1d(16),
            nn.Linear(16, 8), nn.LeakyReLU(0.1)
        )
        self.decoder = nn.Sequential(
            nn.Linear(8, 16), nn.LeakyReLU(0.1), nn.BatchNorm1d(16),
            nn.Linear(16, input_dim)
        )
    def forward(self, x):
        return self.decoder(self.encoder(x))

class LatentEngineer:
    """Trains Autoencoder and extracts MSE. Stateful scaler prevents variance leakage."""
    def __init__(self):
        self.scaler = StandardScaler()
        self.model = None
        self.criterion = nn.MSELoss(reduction='none')
        self.nn_features = None
        
    def fit(self, train_df: pl.DataFrame):
        train_legit = train_df.filter(pl.col("isFraud") == 0)
        self.nn_features = [c for c in train_df.columns if c not in ["isFraud", "Time", "Amount"] and train_df[c].dtype in [pl.Float32, pl.Float64, pl.Int32, pl.Int64]]
        
        X_legit_num = train_legit.select(self.nn_features).to_numpy()
        X_scaled = self.scaler.fit_transform(X_legit_num)
        
        self.model = CCAutoencoder(X_scaled.shape[1]).to(DEVICE)
        optimizer = optim.AdamW(self.model.parameters(), lr=0.005, weight_decay=1e-5)
        
        tensor_data = torch.FloatTensor(X_scaled).to(DEVICE)
        dataset = TensorDataset(tensor_data, tensor_data)
        loader = DataLoader(dataset, batch_size=2048, shuffle=True)
        
        self.model.train()
        for _ in range(10):
            for batch_x, _ in loader:
                optimizer.zero_grad()
                loss = nn.MSELoss()(self.model(batch_x), batch_x)
                loss.backward()
                optimizer.step()
                
    def transform(self, df: pl.DataFrame) -> pl.DataFrame:
        self.model.eval()
        X_num = df.select(self.nn_features).to_numpy()
        X_scaled = self.scaler.transform(X_num)
        
        with torch.no_grad():
            X_tensor = torch.FloatTensor(X_scaled).to(DEVICE)
            recon = self.model(X_tensor)
            mse_per_row = self.criterion(recon, X_tensor).mean(dim=1).cpu().numpy()
            
        return df.with_columns(pl.Series("AE_Reconstruction_Error", mse_per_row).cast(pl.Float32))
