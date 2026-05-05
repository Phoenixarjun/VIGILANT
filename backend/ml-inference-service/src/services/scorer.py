import onnxruntime as ort
import numpy as np
import time
from typing import List, Dict, Tuple

class ONNXRunner:
    def __init__(self, model_path: str, expected_features: List[str]):
        """
        Initialize the ONNX Runner with the model path and the strictly ordered list of expected features.
        """
        self.model_path = model_path
        self.expected_features = expected_features
        self.session = ort.InferenceSession(model_path)
        self.input_name = self.session.get_inputs()[0].name
        self.output_name = self.session.get_outputs()[0].name

    def align_features(self, raw_features: Dict[str, float]) -> np.ndarray:
        """
        Aligns a dictionary of features into a 1D NumPy array based on the expected_features list.
        Missing features are imputed with 0.0.
        """
        aligned = np.zeros(len(self.expected_features), dtype=np.float32)
        for i, feature_name in enumerate(self.expected_features):
            aligned[i] = raw_features.get(feature_name, 0.0)
        
        # ONNX expects a 2D array for batch inference: shape (1, num_features)
        return np.expand_dims(aligned, axis=0)

    def predict(self, raw_features: Dict[str, float]) -> Tuple[float, float]:
        """
        Takes raw features, aligns them, runs the ONNX session, and returns (score, latency_ms).
        """
        input_data = self.align_features(raw_features)
        
        start_time = time.perf_counter()
        result = self.session.run([self.output_name], {self.input_name: input_data})
        execution_time_ms = (time.perf_counter() - start_time) * 1000
        
        # Extract the probability of the positive class (class 1)
        # The output format depends on the model (e.g., XGBoost returns an array of probabilities)
        score = result[0][0][1] if len(result[0][0]) > 1 else result[0][0][0]
        
        return float(score), execution_time_ms
