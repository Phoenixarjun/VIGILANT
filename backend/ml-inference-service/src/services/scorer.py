import onnxruntime as ort
import numpy as np
import time
import logging
from typing import List, Dict, Tuple, Any

logger = logging.getLogger(__name__)

class ONNXRunner:
    def __init__(self, model_path: str, expected_features: List[str]):
        """
        Initialize the ONNX Runner with the model path and the strictly ordered list of expected features.
        """
        self.model_path = model_path
        self.expected_features = expected_features
        self.session = ort.InferenceSession(model_path)
        self.input_name = self.session.get_inputs()[0].name
        
        # Determine the correct output. Many models return [label, probabilities].
        # We want the probabilities (typically the second output or named 'probabilities').
        outputs = self.session.get_outputs()
        self.output_name = outputs[0].name
        for out in outputs:
            if "prob" in out.name.lower():
                self.output_name = out.name
                break
        
        logger.info(f"Model {model_path} initialized. Input: {self.input_name}, Output: {self.output_name}")
        logger.info(f"All Outputs: {[o.name for o in outputs]}")

    def align_features(self, raw_features: Dict[str, Any]) -> np.ndarray:
        """
        Aligns a dictionary of features into a 1D NumPy array based on the expected_features list.
        Missing features or non-numeric features are safely imputed with 0.0.
        """
        aligned = np.zeros(len(self.expected_features), dtype=np.float32)
        for i, feature_name in enumerate(self.expected_features):
            val = raw_features.get(feature_name, 0.0)
            try:
                # Attempt to convert to float to handle numeric-like strings or nulls
                aligned[i] = float(val) if val is not None else 0.0
            except (ValueError, TypeError):
                # If it's a string like "US" or something that can't be a float,
                # we default to 0.0 because the ONNX model expects a numeric array.
                aligned[i] = 0.0
        
        # ONNX expects a 2D array for batch inference: shape (1, num_features)
        return np.expand_dims(aligned, axis=0)

    def predict(self, raw_features: Dict[str, Any]) -> Tuple[float, float]:
        """
        Takes raw features, aligns them, runs the ONNX session, and returns (score, latency_ms).
        """
        input_data = self.align_features(raw_features)
        
        start_time = time.perf_counter()
        try:
            result = self.session.run([self.output_name], {self.input_name: input_data})
        except Exception as e:
            logger.error(f"ONNX session.run failed for model {self.model_path}: {str(e)}")
            raise e
        execution_time_ms = (time.perf_counter() - start_time) * 1000
        
        # Extract the probability of the positive class (class 1)
        # result[0] is the first output. For many classifiers, it's (batch, classes)
        output = result[0]
        
        try:
            # Handle standard (batch, classes) probability output
            if len(output.shape) == 2:
                # Shape (1, 2) -> typically [prob_class_0, prob_class_1]
                if output.shape[1] > 1:
                    score = output[0][1]
                else:
                    # Single output (batch, 1) -> likely a raw sigmoid/logit or single prob
                    score = output[0][0]
            elif len(output.shape) == 1:
                # Single sample output
                score = output[1] if output.shape[0] > 1 else output[0]
            else:
                score = output.flatten()[0]
        except Exception as e:
            logger.error(f"Failed to parse ONNX output for {self.model_path}: {str(e)}")
            score = 0.0
        
        return float(score), execution_time_ms
